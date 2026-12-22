const express = require('express');
const Budget = require('../models/Budget');
const Department = require('../models/Department');
const Expenditure = require('../models/Expenditure');
const Alert = require('../models/Alert');
const { protect, authorize, scope } = require('../middleware/auth');
const { asyncHandler, bad, idParam, isId, round2, currentFinancialYear } = require('../utils/helpers');
const { decorate, decorateBudgets, spentByBudget } = require('../services/summary');
const { evaluateBudget } = require('../services/monitoring');
const logAudit = require('../utils/audit');

const router = express.Router();
router.param('id', idParam);
router.use(protect);

router.get('/financial-years', asyncHandler(async (req, res) => {
  const years = await Budget.distinct('financialYear', scope(req));
  const current = currentFinancialYear().label;
  res.json({ years: years.sort().reverse(), current: years.includes(current) ? current : years.sort().reverse()[0] || current });
}));

router.get('/', asyncHandler(async (req, res) => {
  const filter = { ...scope(req) };
  if (req.query.financialYear) filter.financialYear = String(req.query.financialYear);
  if (req.query.department && isId(req.query.department) && req.user.role !== 'department_head') filter.department = req.query.department;
  if (req.query.status) filter.status = String(req.query.status);
  const budgets = await Budget.find(filter).populate('department', 'name code').sort({ financialYear: -1, title: 1 }).lean();
  res.json(await decorateBudgets(budgets));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const budget = await Budget.findOne({ _id: req.params.id, ...scope(req) }).populate('department', 'name code').lean();
  if (!budget) return res.status(404).json({ message: 'Budget not found' });
  const map = await spentByBudget([budget._id]);
  res.json(decorate(budget, map.get(String(budget._id))));
}));

function validate(b) {
  if (!b.title || !b.department || !b.financialYear || !b.startDate || !b.endDate) return 'Title, department, financial year, start and end dates are required';
  if (!isId(b.department)) return 'Invalid department';
  if (!/^\d{4}-\d{2}$/.test(b.financialYear)) return 'Financial year must look like 2026-27';
  const amount = Number(b.allocated);
  if (!Number.isFinite(amount) || amount <= 0) return 'Allocated amount must be a number greater than 0';
  if (new Date(b.endDate) <= new Date(b.startDate)) return 'End date must be after start date';
  if (b.type === 'quarterly' && !(Number(b.quarter) >= 1 && Number(b.quarter) <= 4)) return 'Quarter (1-4) is required for quarterly budgets';
  return null;
}

router.post('/', authorize('admin', 'finance_officer'), asyncHandler(async (req, res) => {
  const err = validate(req.body);
  if (err) return bad(res, err);
  if (!(await Department.exists({ _id: req.body.department }))) return bad(res, 'Department not found');
  const { title, department, financialYear, type, quarter, startDate, endDate, notes } = req.body;
  const budget = await Budget.create({
    title, department, financialYear, type: type || 'annual', quarter: type === 'quarterly' ? Number(quarter) : undefined,
    allocated: round2(req.body.allocated), startDate, endDate, notes, createdBy: req.user._id,
  });
  await logAudit(req, { action: 'CREATE', entity: 'Budget', entityId: String(budget._id), summary: `Created budget "${title}" (Rs ${budget.allocated} Cr)`, after: budget.toObject() });
  await evaluateBudget(budget);
  res.status(201).json(budget);
}));

router.put('/:id', authorize('admin', 'finance_officer'), asyncHandler(async (req, res) => {
  const err = validate(req.body);
  if (err) return bad(res, err);
  const budget = await Budget.findById(req.params.id);
  if (!budget) return res.status(404).json({ message: 'Budget not found' });
  const before = budget.toObject();
  const { title, department, financialYear, type, quarter, startDate, endDate, notes, status } = req.body;
  Object.assign(budget, {
    title, department, financialYear, type: type || 'annual', quarter: type === 'quarterly' ? Number(quarter) : undefined,
    allocated: round2(req.body.allocated), startDate, endDate, notes,
  });
  if (['active', 'closed'].includes(status)) budget.status = status;
  await budget.save();
  await logAudit(req, { action: 'UPDATE', entity: 'Budget', entityId: String(budget._id), summary: `Updated budget "${budget.title}"`, before, after: budget.toObject() });
  await evaluateBudget(budget);
  res.json(budget);
}));

router.delete('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  if (await Expenditure.exists({ budget: req.params.id })) return bad(res, 'Cannot delete a budget that has recorded expenditures. Close it instead.');
  const budget = await Budget.findByIdAndDelete(req.params.id);
  if (!budget) return res.status(404).json({ message: 'Budget not found' });
  await Alert.deleteMany({ budget: budget._id });
  await logAudit(req, { action: 'DELETE', entity: 'Budget', entityId: String(budget._id), summary: `Deleted budget "${budget.title}"`, before: budget.toObject() });
  res.json({ message: 'Budget deleted' });
}));

module.exports = router;
