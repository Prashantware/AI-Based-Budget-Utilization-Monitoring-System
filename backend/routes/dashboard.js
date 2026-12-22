const express = require('express');
const Budget = require('../models/Budget');
const Expenditure = require('../models/Expenditure');
const Alert = require('../models/Alert');
const { protect, scope } = require('../middleware/auth');
const { asyncHandler, round2, currentFinancialYear } = require('../utils/helpers');
const { departmentSummary, decorateBudgets } = require('../services/summary');
const { utilizationPct } = require('../services/monitoring');

const router = express.Router();
router.use(protect);

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

router.get('/summary', asyncHandler(async (req, res) => {
  const sc = scope(req);
  let fy = req.query.financialYear;
  if (!fy) {
    const years = (await Budget.distinct('financialYear', sc)).sort().reverse();
    const cur = currentFinancialYear().label;
    fy = years.includes(cur) ? cur : years[0] || cur;
  }
  const budgets = await Budget.find({ ...sc, financialYear: fy }).lean();
  const ids = budgets.map((b) => b._id);
  const decorated = await decorateBudgets(budgets);

  const allocated = round2(decorated.reduce((a, b) => a + b.allocated, 0));
  const spent = round2(decorated.reduce((a, b) => a + b.spent, 0));

  const [departments, categories, monthly, alertsAll] = await Promise.all([
    departmentSummary(sc, fy),
    Expenditure.aggregate([
      { $match: { budget: { $in: ids } } },
      { $group: { _id: '$category', total: { $sum: '$amount' } } },
      { $sort: { total: -1 } },
    ]),
    Expenditure.aggregate([
      { $match: { budget: { $in: ids } } },
      { $group: { _id: { y: { $year: '$date' }, m: { $month: '$date' } }, total: { $sum: '$amount' } } },
    ]),
    Alert.find({ budget: { $in: ids } }).populate('department', 'name code').sort({ createdAt: -1 }).lean(),
  ]);

  // Monthly trend: cumulative actual vs straight-line plan
  const startYear = parseInt(fy.slice(0, 4), 10);
  const byMonth = new Map(monthly.map((r) => [`${r._id.y}-${r._id.m}`, r.total]));
  const now = new Date();
  let cum = 0;
  const trend = MONTHS.map((label, i) => {
    const calMonth = ((i + 3) % 12) + 1;
    const year = i < 9 ? startYear : startYear + 1;
    const monthStart = new Date(Date.UTC(year, calMonth - 1, 1));
    cum += byMonth.get(`${year}-${calMonth}`) || 0;
    return { label: `${label} ${String(year).slice(2)}`, actual: monthStart <= now ? round2(cum) : null, planned: round2((allocated * (i + 1)) / 12) };
  });

  const open = alertsAll.filter((a) => a.status !== 'resolved');
  const bySeverity = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  open.forEach((a) => { bySeverity[a.severity] += 1; });

  const underBudgets = new Set(open.filter((a) => a.type === 'Under-utilization').map((a) => String(a.budget)));
  const underUtilizedFunds = round2(decorated.filter((b) => underBudgets.has(String(b._id))).reduce((a, b) => a + b.remaining, 0));
  const responded = alertsAll.filter((a) => a.status === 'resolved' && a.resolvedBy && a.resolvedAt);
  const avgResponseHours = responded.length
    ? round2(responded.reduce((a, x) => a + (new Date(x.resolvedAt) - new Date(x.createdAt)), 0) / responded.length / 3600000)
    : null;

  res.json({
    financialYear: fy,
    totals: { allocated, spent, remaining: round2(allocated - spent), utilizationPct: utilizationPct(spent, allocated), budgets: budgets.length },
    kpis: { anomaliesDetected: alertsAll.length, openAlerts: open.length, underUtilizedFunds, avgResponseHours, resolvedAlerts: responded.length },
    alertsBySeverity: bySeverity,
    departments,
    categories: categories.map((c) => ({ category: c._id, total: round2(c.total) })),
    trend,
    recentAlerts: open.slice(0, 6),
  });
}));

module.exports = router;
