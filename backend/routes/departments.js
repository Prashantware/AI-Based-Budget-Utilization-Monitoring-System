const express = require('express');
const Department = require('../models/Department');
const Budget = require('../models/Budget');
const User = require('../models/User');
const { protect, authorize, isHead } = require('../middleware/auth');
const { asyncHandler, bad, idParam } = require('../utils/helpers');
const logAudit = require('../utils/audit');

const router = express.Router();
router.param('id', idParam);
router.use(protect);

router.get('/', asyncHandler(async (req, res) => {
  const filter = isHead(req) ? { _id: req.user.department ? req.user.department._id : null } : {};
  res.json(await Department.find(filter).sort({ name: 1 }));
}));

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const { name, code, description } = req.body;
  if (!name || !code) return bad(res, 'Name and code are required');
  if (await Department.exists({ $or: [{ name }, { code: String(code).toUpperCase() }] })) return bad(res, 'Department name or code already exists');
  const d = await Department.create({ name, code, description });
  await logAudit(req, { action: 'CREATE', entity: 'Department', entityId: String(d._id), summary: `Created department ${d.name}`, after: d.toObject() });
  res.status(201).json(d);
}));

router.put('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const d = await Department.findById(req.params.id);
  if (!d) return res.status(404).json({ message: 'Department not found' });
  const before = d.toObject();
  const { name, code, description } = req.body;
  if (!name || !code) return bad(res, 'Name and code are required');
  Object.assign(d, { name, code, description });
  await d.save();
  await logAudit(req, { action: 'UPDATE', entity: 'Department', entityId: String(d._id), summary: `Updated department ${d.name}`, before, after: d.toObject() });
  res.json(d);
}));

router.delete('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  if (await Budget.exists({ department: req.params.id })) return bad(res, 'Cannot delete a department that has budgets');
  if (await User.exists({ department: req.params.id })) return bad(res, 'Cannot delete a department that has users mapped to it');
  const d = await Department.findByIdAndDelete(req.params.id);
  if (!d) return res.status(404).json({ message: 'Department not found' });
  await logAudit(req, { action: 'DELETE', entity: 'Department', entityId: String(d._id), summary: `Deleted department ${d.name}`, before: d.toObject() });
  res.json({ message: 'Department deleted' });
}));

module.exports = router;
