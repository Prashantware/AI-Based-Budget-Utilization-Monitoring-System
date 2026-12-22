const express = require('express');
const path = require('path');
const fs = require('fs');
const Expenditure = require('../models/Expenditure');
const Budget = require('../models/Budget');
const { protect, authorize, scope, isHead } = require('../middleware/auth');
const { upload, UPLOAD_DIR } = require('../middleware/upload');
const { asyncHandler, bad, idParam, isId, round2, oid } = require('../utils/helpers');
const { evaluateBudget } = require('../services/monitoring');
const logAudit = require('../utils/audit');

const router = express.Router();
router.param('id', idParam);
router.use(protect);

function buildFilter(req) {
  const f = { ...scope(req) };
  const q = req.query;
  if (q.budget && isId(q.budget)) f.budget = q.budget;
  if (q.department && isId(q.department) && !isHead(req)) f.department = q.department;
  if (q.category) f.category = String(q.category);
  if (q.from || q.to) {
    f.date = {};
    if (q.from) f.date.$gte = new Date(q.from);
    if (q.to) f.date.$lte = new Date(new Date(q.to).getTime() + 86399999);
  }
  if (q.q) {
    const rx = new RegExp(String(q.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    f.$or = [{ description: rx }, { vendor: rx }, { documentRef: rx }];
  }
  return f;
}

router.get('/categories', (req, res) => res.json(Expenditure.CATEGORIES));

router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const filter = buildFilter(req);
  const [items, total, agg] = await Promise.all([
    Expenditure.find(filter).populate('budget', 'title financialYear').populate('department', 'name code')
      .populate('recordedBy', 'name').sort({ date: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Expenditure.countDocuments(filter),
    Expenditure.aggregate([{ $match: { ...filter, ...(filter.budget ? { budget: oid(filter.budget) } : {}), ...(filter.department ? { department: oid(filter.department) } : {}) } },
      { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, totalAmount: round2(agg[0] ? agg[0].total : 0) });
}));

function parse(body) {
  const amount = Number(body.amount);
  if (!body.budget || !isId(body.budget)) return { error: 'Budget is required' };
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Amount must be a number greater than 0' };
  if (!Expenditure.CATEGORIES.includes(body.category)) return { error: 'Invalid category' };
  if (!body.date || isNaN(new Date(body.date))) return { error: 'A valid date is required' };
  if (new Date(body.date) > new Date(Date.now() + 86400000)) return { error: 'Expenditure date cannot be in the future' };
  return { amount: round2(amount) };
}

router.post('/', authorize('admin', 'finance_officer', 'department_head'), upload.single('document'), asyncHandler(async (req, res) => {
  const { error, amount } = parse(req.body);
  if (error) return bad(res, error);
  const budget = await Budget.findById(req.body.budget);
  if (!budget) return bad(res, 'Budget not found');
  if (budget.status !== 'active') return bad(res, 'Budget is closed');
  if (isHead(req) && String(budget.department) !== String(req.user.department && req.user.department._id)) {
    return res.status(403).json({ message: 'You can only record expenditure for your own department' });
  }
  const d = new Date(req.body.date);
  if (d < budget.startDate || d > budget.endDate) return bad(res, 'Expenditure date falls outside the budget period');

  const exp = await Expenditure.create({
    budget: budget._id, department: budget.department, amount, category: req.body.category, date: d,
    description: req.body.description, vendor: req.body.vendor, documentRef: req.body.documentRef,
    document: req.file ? { filename: req.file.filename, originalName: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size } : undefined,
    recordedBy: req.user._id,
  });
  await logAudit(req, { action: 'CREATE', entity: 'Expenditure', entityId: String(exp._id), summary: `Recorded Rs ${amount} Cr (${exp.category}) on "${budget.title}"`, after: exp.toObject() });
  const alerts = await evaluateBudget(budget);
  res.status(201).json({ expenditure: exp, newAlerts: alerts });
}));

router.put('/:id', authorize('admin', 'finance_officer'), upload.single('document'), asyncHandler(async (req, res) => {
  const exp = await Expenditure.findById(req.params.id);
  if (!exp) return res.status(404).json({ message: 'Expenditure not found' });
  const { error, amount } = parse({ ...req.body, budget: String(exp.budget) });
  if (error) return bad(res, error);
  const before = exp.toObject();
  Object.assign(exp, { amount, category: req.body.category, date: new Date(req.body.date), description: req.body.description, vendor: req.body.vendor, documentRef: req.body.documentRef });
  if (req.file) exp.document = { filename: req.file.filename, originalName: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size };
  await exp.save();
  await logAudit(req, { action: 'UPDATE', entity: 'Expenditure', entityId: String(exp._id), summary: `Updated expenditure (Rs ${amount} Cr)`, before, after: exp.toObject() });
  const alerts = await evaluateBudget(exp.budget);
  res.json({ expenditure: exp, newAlerts: alerts });
}));

router.delete('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const exp = await Expenditure.findByIdAndDelete(req.params.id);
  if (!exp) return res.status(404).json({ message: 'Expenditure not found' });
  if (exp.document && exp.document.filename) fs.unlink(path.join(UPLOAD_DIR, exp.document.filename), () => {});
  await logAudit(req, { action: 'DELETE', entity: 'Expenditure', entityId: String(exp._id), summary: `Deleted expenditure of Rs ${exp.amount} Cr`, before: exp.toObject() });
  await evaluateBudget(exp.budget);
  res.json({ message: 'Expenditure deleted' });
}));

// Supporting document download (authenticated + department-scoped)
router.get('/:id/document', asyncHandler(async (req, res) => {
  const exp = await Expenditure.findOne({ _id: req.params.id, ...scope(req) });
  if (!exp || !exp.document || !exp.document.filename) return res.status(404).json({ message: 'No document attached' });
  const file = path.join(UPLOAD_DIR, path.basename(exp.document.filename));
  if (!fs.existsSync(file)) return res.status(404).json({ message: 'File is no longer available on the server' });
  res.download(file, exp.document.originalName || exp.document.filename);
}));

module.exports = router;
