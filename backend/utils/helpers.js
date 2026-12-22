const mongoose = require('mongoose');

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const oid = (id) => new mongoose.Types.ObjectId(String(id));
const isId = (id) => mongoose.isValidObjectId(id);

// router.param('id', idParam) -> rejects malformed ids with 400
const idParam = (req, res, next, id) =>
  isId(id) ? next() : res.status(400).json({ message: 'Invalid id' });

// Indian financial year (Apr-Mar) helpers
function currentFinancialYear(now = new Date()) {
  const y = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return {
    label: `${y}-${String((y + 1) % 100).padStart(2, '0')}`,
    start: new Date(Date.UTC(y, 3, 1)),
    end: new Date(Date.UTC(y + 1, 2, 31, 23, 59, 59)),
    startYear: y,
  };
}

function bad(res, message) {
  return res.status(400).json({ message });
}

module.exports = { round2, asyncHandler, oid, isId, idParam, currentFinancialYear, bad };
