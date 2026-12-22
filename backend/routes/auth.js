const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { asyncHandler, bad } = require('../utils/helpers');
const logAudit = require('../utils/audit');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Try again in 15 minutes.' },
});

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const password = String(req.body.password || '');
  if (!email || !password) return bad(res, 'Email and password are required');

  const user = await User.findOne({ email }).select('+password').populate('department', 'name code');
  if (!user || !user.active || !(await user.matchPassword(password))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
  await logAudit(req, { user, action: 'LOGIN', entity: 'User', entityId: String(user._id), summary: `${user.name} logged in` });
  res.json({ token, user: user.toSafe() });
}));

router.get('/me', protect, (req, res) => res.json({ user: req.user.toSafe() }));

router.post('/change-password', protect, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || String(newPassword).length < 8) return bad(res, 'New password must be at least 8 characters');
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.matchPassword(String(currentPassword || '')))) return bad(res, 'Current password is incorrect');
  user.password = newPassword;
  await user.save();
  await logAudit(req, { action: 'UPDATE', entity: 'User', entityId: String(user._id), summary: 'Password changed' });
  res.json({ message: 'Password updated' });
}));

module.exports = router;
