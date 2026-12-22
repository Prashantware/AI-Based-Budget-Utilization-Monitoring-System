const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

exports.protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Not authenticated' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).populate('department', 'name code');
    if (!user || !user.active) return res.status(401).json({ message: 'Account not available' });
    req.user = user;
    next();
  } catch (e) {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};

exports.authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ message: 'You do not have permission for this action' });

// Mongo filter restricting Department Heads to their own department.
// A head without a department matches nothing (never everything).
exports.scope = (req, field = 'department') => {
  if (req.user.role !== 'department_head') return {};
  return req.user.department
    ? { [field]: req.user.department._id }
    : { [field]: new mongoose.Types.ObjectId() };
};

exports.isHead = (req) => req.user.role === 'department_head';
