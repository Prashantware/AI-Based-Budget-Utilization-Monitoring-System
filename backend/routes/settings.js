const express = require('express');
const Setting = require('../models/Setting');
const { protect, authorize } = require('../middleware/auth');
const { asyncHandler, bad } = require('../utils/helpers');
const { DEFAULT_THRESHOLDS, getThresholds, runFullScan } = require('../services/monitoring');
const logAudit = require('../utils/audit');

const router = express.Router();
router.use(protect);

router.get('/thresholds', authorize('admin', 'finance_officer'), asyncHandler(async (req, res) => {
  res.json({ values: await getThresholds(), defaults: DEFAULT_THRESHOLDS });
}));

const LIMITS = {
  underUtilizationPct: [1, 100], timeElapsedPct: [1, 100], overspendPct: [50, 200],
  deviationPoints: [1, 100], spikeMultiplier: [1.5, 50], spikeMinTransactions: [2, 100], inactivityDays: [1, 365],
};

router.put('/thresholds', authorize('admin'), asyncHandler(async (req, res) => {
  const next = {};
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const v = Number(req.body[key]);
    if (!Number.isFinite(v) || v < min || v > max) return bad(res, `${key} must be a number between ${min} and ${max}`);
    next[key] = v;
  }
  const before = await getThresholds();
  await Setting.findOneAndUpdate({ key: 'thresholds' }, { key: 'thresholds', value: next }, { upsert: true, new: true });
  await logAudit(req, { action: 'UPDATE', entity: 'Thresholds', entityId: 'thresholds', summary: 'Changed monitoring threshold rules', before, after: next });
  const scan = await runFullScan(); // apply the new rules immediately
  res.json({ values: next, scan });
}));

module.exports = router;
