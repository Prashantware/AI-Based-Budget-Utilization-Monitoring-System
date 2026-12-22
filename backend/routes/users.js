const express = require('express');
const User = require('../models/User');
const Department = require('../models/Department');
const { protect, authorize } = require('../middleware/auth');
const { asyncHandler, bad, idParam, isId } = require('../utils/helpers');
const logAudit = require('../utils/audit');

const router = express.Router();
router.param('id', idParam);
router.use(protect, authorize('admin'));

const ROLES = ['admin', 'finance_officer', 'department_head'];

router.get('/', asyncHandler(async (req, res) => {
  const users = await User.find().populate('department', 'name code').sort({ role: 1, name: 1 });
  res.json(users.map((u) => u.toSafe()));
}));

async function validate(body, creating) {
  const { name, email, password, role, department } = body;
  if (!name || !email || !role) return 'Name, email and role are required';
  if (!/^\S+@\S+\.\S+$/.test(email)) return 'Invalid email address';
  if (!ROLES.includes(role)) return 'Invalid role';
  if (creating && (!password || String(password).length < 8)) return 'Password must be at least 8 characters';
  if (!creating && password && String(password).length < 8) return 'Password must be at least 8 characters';
  if (role === 'department_head') {
    if (!department || !isId(department) || !(await Department.exists({ _id: department }))) {
      return 'A Department Head must be mapped to a valid department';
    }
  }
  return null;
}

router.post('/', asyncHandler(async (req, res) => {
  const err = await validate(req.body, true);
  if (err) return bad(res, err);
  if (await User.exists({ email: req.body.email.toLowerCase() })) return bad(res, 'Email already in use');
  const { name, email, password, role, department } = req.body;
  const user = await User.create({ name, email, password, role, department: role === 'department_head' ? department : undefined });
  await logAudit(req, { action: 'CREATE', entity: 'User', entityId: String(user._id), summary: `Created user ${email} (${role})`, after: { name, email, role, department } });
  res.status(201).json(user.toSafe());
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const err = await validate(req.body, false);
  if (err) return bad(res, err);
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  if (String(user._id) === String(req.user._id) && (req.body.active === false || req.body.role !== 'admin')) {
    return bad(res, 'You cannot deactivate or demote your own account');
  }
  const before = { name: user.name, email: user.email, role: user.role, department: user.department, active: user.active };
  const { name, email, password, role, department, active } = req.body;
  Object.assign(user, { name, email, role, department: role === 'department_head' ? department : undefined });
  if (typeof active === 'boolean') user.active = active;
  if (password) user.password = password;
  await user.save();
  await logAudit(req, { action: 'UPDATE', entity: 'User', entityId: String(user._id), summary: `Updated user ${user.email}`, before, after: { name, email, role, department, active: user.active } });
  res.json(user.toSafe());
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) return bad(res, 'You cannot delete your own account');
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  await logAudit(req, { action: 'DELETE', entity: 'User', entityId: String(user._id), summary: `Deleted user ${user.email}`, before: { name: user.name, email: user.email, role: user.role } });
  res.json({ message: 'User deleted' });
}));

module.exports = router;
