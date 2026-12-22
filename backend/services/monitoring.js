/**
 * Monitoring & anomaly detection engine.
 *  - evaluateRules / detectSpikes are PURE functions (easy to unit test).
 *  - evaluateBudget / runFullScan talk to MongoDB and create / update alerts.
 *
 * "AI" part = statistical anomaly detection (running mean / standard deviation
 * for spending spikes) + configurable rule engine. Thresholds are editable by Admin.
 */
const Budget = require('../models/Budget');
const Expenditure = require('../models/Expenditure');
const Alert = require('../models/Alert');
const Setting = require('../models/Setting');
const { round2 } = require('../utils/helpers');

const DEFAULT_THRESHOLDS = {
  underUtilizationPct: 40, // flag if utilization below this ...
  timeElapsedPct: 70, // ... once this much of the budget period has elapsed
  overspendPct: 100, // utilization above this = overspending
  deviationPoints: 20, // utilization% minus time-elapsed% above this = deviation from plan
  spikeMultiplier: 3, // transaction > N x average of previous transactions = spike
  spikeMinTransactions: 5, // need at least this many earlier transactions to judge a spike
  inactivityDays: 45, // no spending for this many days = inactivity
};

const DAY = 24 * 60 * 60 * 1000;
const fmt = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function timeElapsedPct(startDate, endDate, now = new Date()) {
  const s = +new Date(startDate);
  const e = +new Date(endDate);
  if (e <= s) return 100;
  return round2(Math.min(100, Math.max(0, ((+now - s) / (e - s)) * 100)));
}

function utilizationPct(spent, allocated) {
  if (!allocated || allocated <= 0) return spent > 0 ? 100 : 0;
  return round2((spent / allocated) * 100);
}

function evaluateRules({ allocated, spent, startDate, endDate, lastExpenditureDate, now = new Date(), thresholds }) {
  const t = { ...DEFAULT_THRESHOLDS, ...(thresholds || {}) };
  const util = utilizationPct(spent, allocated);
  const elapsed = timeElapsedPct(startDate, endDate, now);
  const findings = [];
  const metrics = { allocated: round2(allocated), spent: round2(spent), utilizationPct: util, timeElapsedPct: elapsed };

  // 1. Overspending
  if (util > t.overspendPct) {
    findings.push({
      type: 'Overspending',
      severity: util > t.overspendPct + 10 ? 'Critical' : 'High',
      message: `Spending is ${util}% of allocation (Rs ${fmt(spent)} Cr of Rs ${fmt(allocated)} Cr) - budget exceeded by Rs ${fmt(spent - allocated)} Cr.`,
      metrics,
    });
  } else if (util - elapsed > t.deviationPoints && elapsed < 100) {
    // 2. Deviation from planned (time-proportional) spending
    const gap = round2(util - elapsed);
    findings.push({
      type: 'Deviation',
      severity: gap > t.deviationPoints * 1.5 ? 'High' : 'Medium',
      message: `Utilization (${util}%) is ${gap} points ahead of the time elapsed (${elapsed}%). Funds may run out before the period ends.`,
      metrics: { ...metrics, gap },
    });
  }

  // 3. Under-utilization
  if (elapsed >= t.timeElapsedPct && util < t.underUtilizationPct) {
    const gap = round2(t.underUtilizationPct - util);
    let severity = gap > t.underUtilizationPct / 2 ? 'High' : 'Medium';
    if (elapsed >= 90 && severity === 'High') severity = 'Critical';
    findings.push({
      type: 'Under-utilization',
      severity,
      message: `Only ${util}% utilized after ${elapsed}% of the period (threshold: ${t.underUtilizationPct}% after ${t.timeElapsedPct}%). Unspent: Rs ${fmt(allocated - spent)} Cr.`,
      metrics: { ...metrics, unspent: round2(allocated - spent) },
    });
  }

  // 4. Prolonged inactivity (only while the period is running)
  if (elapsed > 0 && elapsed < 100) {
    const ref = lastExpenditureDate ? new Date(lastExpenditureDate) : new Date(startDate);
    const days = Math.floor((+now - +ref) / DAY);
    if (days > t.inactivityDays) {
      findings.push({
        type: 'Inactivity',
        severity: days > t.inactivityDays * 2 ? 'High' : 'Medium',
        message: lastExpenditureDate
          ? `No expenditure recorded for ${days} days (limit: ${t.inactivityDays} days).`
          : `No expenditure recorded since the budget started (${days} days).`,
        metrics: { ...metrics, daysInactive: days },
      });
    }
  }

  return { utilizationPct: util, timeElapsedPct: elapsed, findings };
}

// list must be sorted by date ascending: [{ _id, amount, date }]
function detectSpikes(list, thresholds) {
  const t = { ...DEFAULT_THRESHOLDS, ...(thresholds || {}) };
  const out = [];
  let n = 0, sum = 0, sumsq = 0;
  for (const e of list) {
    if (n >= t.spikeMinTransactions) {
      const mean = sum / n;
      const std = Math.sqrt(Math.max(0, sumsq / n - mean * mean));
      if (mean > 0 && e.amount > mean * t.spikeMultiplier) {
        out.push({
          expenditure: e,
          mean: round2(mean),
          ratio: round2(e.amount / mean),
          zScore: std > 0 ? round2((e.amount - mean) / std) : null,
        });
      }
    }
    n += 1; sum += e.amount; sumsq += e.amount * e.amount;
  }
  return out;
}

async function getThresholds() {
  const doc = await Setting.findOne({ key: 'thresholds' }).lean();
  return { ...DEFAULT_THRESHOLDS, ...(doc ? doc.value : {}) };
}

const OPEN = ['open', 'acknowledged'];

async function upsertAlert(budget, f) {
  const existing = await Alert.findOne({ budget: budget._id, type: f.type, status: { $in: OPEN } });
  if (existing) {
    existing.severity = f.severity;
    existing.message = f.message;
    existing.metrics = f.metrics;
    await existing.save();
    return { alert: existing, created: false };
  }
  const alert = await Alert.create({
    budget: budget._id, department: budget.department, type: f.type,
    severity: f.severity, message: f.message, metrics: f.metrics,
  });
  return { alert, created: true };
}

async function autoResolve(budgetId, type) {
  await Alert.updateMany(
    { budget: budgetId, type, status: { $in: OPEN } },
    { status: 'resolved', resolvedAt: new Date(), resolutionNote: 'Auto-resolved: condition no longer applies' }
  );
}

// Evaluates one budget; returns the list of NEWLY created alerts.
async function evaluateBudget(budgetOrId, { now = new Date() } = {}) {
  const budget = budgetOrId._id ? budgetOrId : await Budget.findById(budgetOrId);
  if (!budget || budget.status !== 'active') return [];
  const thresholds = await getThresholds();
  const exps = await Expenditure.find({ budget: budget._id }).sort({ date: 1, _id: 1 }).select('amount date').lean();
  const spent = round2(exps.reduce((a, e) => a + e.amount, 0));
  const last = exps.length ? exps[exps.length - 1].date : null;

  const result = evaluateRules({
    allocated: budget.allocated, spent, startDate: budget.startDate, endDate: budget.endDate,
    lastExpenditureDate: last, now, thresholds,
  });

  const created = [];
  for (const type of ['Overspending', 'Deviation', 'Under-utilization', 'Inactivity']) {
    const f = result.findings.find((x) => x.type === type);
    if (f) {
      const r = await upsertAlert(budget, f);
      if (r.created) created.push(r.alert);
    } else {
      await autoResolve(budget._id, type);
    }
  }

  for (const s of detectSpikes(exps, thresholds)) {
    const known = await Alert.exists({ type: 'Spike', expenditure: s.expenditure._id });
    if (known) continue;
    const alert = await Alert.create({
      budget: budget._id, department: budget.department, expenditure: s.expenditure._id, type: 'Spike',
      severity: s.ratio >= thresholds.spikeMultiplier * 2 ? 'Critical' : s.ratio >= thresholds.spikeMultiplier * 1.5 ? 'High' : 'Medium',
      message: `Unusual transaction of Rs ${fmt(s.expenditure.amount)} Cr on ${new Date(s.expenditure.date).toISOString().slice(0, 10)} is ${s.ratio}x the average of earlier transactions (Rs ${fmt(s.mean)} Cr).`,
      metrics: { amount: s.expenditure.amount, average: s.mean, ratio: s.ratio, zScore: s.zScore },
    });
    created.push(alert);
  }
  return created;
}

async function runFullScan() {
  const budgets = await Budget.find({ status: 'active' });
  let alertsCreated = 0;
  for (const b of budgets) alertsCreated += (await evaluateBudget(b)).length;
  return { budgetsScanned: budgets.length, alertsCreated, scannedAt: new Date() };
}

module.exports = {
  DEFAULT_THRESHOLDS, timeElapsedPct, utilizationPct, evaluateRules, detectSpikes,
  getThresholds, evaluateBudget, runFullScan,
};
