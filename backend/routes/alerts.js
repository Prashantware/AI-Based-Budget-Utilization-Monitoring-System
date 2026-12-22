const express = require('express');
const Alert = require('../models/Alert');
const { protect, authorize, scope, isHead } = require('../middleware/auth');
const { asyncHandler, bad, idParam, isId } = require('../utils/helpers');
const { runFullScan } = require('../services/monitoring');
const logAudit = require('../utils/audit');

const router = express.Router();
router.param('id', idParam);
router.use(protect);

router.get('/', asyncHandler(async (req, res) => {
  const f = { ...scope(req) };
  for (const k of ['status', 'severity', 'type']) if (req.query[k]) f[k] = String(req.query[k]);
  if (req.query.department && isId(req.query.department) && !isHead(req)) f.department = req.query.department;
  const alerts = await Alert.find(f).populate('department', 'name code').populate('budget', 'title financialYear')
    .populate('resolvedBy', 'name').sort({ createdAt: -1 }).limit(500).lean();
  res.json(alerts);
}));

router.post('/scan', authorize('admin', 'finance_officer'), asyncHandler(async (req, res) => {
  const result = await runFullScan();
  await logAudit(req, { action: 'SCAN', entity: 'Alert', summary: `Manual scan: ${result.budgetsScanned} budgets, ${result.alertsCreated} new alerts` });
  res.json(result);
}));

async function load(req, res) {
  const alert = await Alert.findOne({ _id: req.params.id, ...scope(req) });
  if (!alert) { res.status(404).json({ message: 'Alert not found' }); return null; }
  return alert;
}

router.patch('/:id/acknowledge', asyncHandler(async (req, res) => {
  const alert = await load(req, res);
  if (!alert) return;
  if (alert.status !== 'open') return bad(res, 'Only open alerts can be acknowledged');
  Object.assign(alert, { status: 'acknowledged', acknowledgedAt: new Date(), acknowledgedBy: req.user._id });
  await alert.save();
  await logAudit(req, { action: 'ACKNOWLEDGE', entity: 'Alert', entityId: String(alert._id), summary: `Acknowledged ${alert.type} alert` });
  res.json(alert);
}));

router.patch('/:id/resolve', authorize('admin', 'finance_officer'), asyncHandler(async (req, res) => {
  const alert = await load(req, res);
  if (!alert) return;
  if (alert.status === 'resolved') return bad(res, 'Alert is already resolved');
  Object.assign(alert, { status: 'resolved', resolvedAt: new Date(), resolvedBy: req.user._id, resolutionNote: String(req.body.note || '').slice(0, 300) });
  await alert.save();
  await logAudit(req, { action: 'RESOLVE', entity: 'Alert', entityId: String(alert._id), summary: `Resolved ${alert.type} alert`, after: { note: alert.resolutionNote } });
  res.json(alert);
}));

module.exports = router;
