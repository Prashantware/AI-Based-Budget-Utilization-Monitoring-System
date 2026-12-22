const Budget = require('../models/Budget');
const Expenditure = require('../models/Expenditure');
const Alert = require('../models/Alert');
const { round2 } = require('../utils/helpers');
const { timeElapsedPct, utilizationPct } = require('./monitoring');

// Map(budgetId -> { spent, count, last })
async function spentByBudget(budgetIds) {
  const rows = await Expenditure.aggregate([
    { $match: { budget: { $in: budgetIds } } },
    { $group: { _id: '$budget', spent: { $sum: '$amount' }, count: { $sum: 1 }, last: { $max: '$date' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { spent: round2(r.spent), count: r.count, last: r.last }]));
}

function decorate(budget, stats) {
  const s = stats || { spent: 0, count: 0, last: null };
  return {
    ...budget,
    spent: s.spent,
    remaining: round2(budget.allocated - s.spent),
    utilizationPct: utilizationPct(s.spent, budget.allocated),
    timeElapsedPct: timeElapsedPct(budget.startDate, budget.endDate),
    transactions: s.count,
    lastExpenditure: s.last,
  };
}

async function decorateBudgets(budgets) {
  const map = await spentByBudget(budgets.map((b) => b._id));
  return budgets.map((b) => decorate(b, map.get(String(b._id))));
}

// Department-wise summary for a financial year. `scope` is a Mongo filter on department.
async function departmentSummary(scope, financialYear) {
  const budgets = await Budget.find({ ...scope, financialYear }).populate('department', 'name code').lean();
  const decorated = await decorateBudgets(budgets);
  const alerts = await Alert.find({ budget: { $in: budgets.map((b) => b._id) }, status: { $in: ['open', 'acknowledged'] } }).lean();

  const byDept = new Map();
  for (const b of decorated) {
    const key = String(b.department._id);
    if (!byDept.has(key)) {
      byDept.set(key, { departmentId: key, department: b.department.name, code: b.department.code, allocated: 0, spent: 0, elapsedSum: 0, n: 0, openAlerts: 0, types: new Set() });
    }
    const d = byDept.get(key);
    d.allocated += b.allocated; d.spent += b.spent; d.elapsedSum += b.timeElapsedPct; d.n += 1;
  }
  const budgetDept = new Map(budgets.map((b) => [String(b._id), String(b.department._id)]));
  for (const a of alerts) {
    const d = byDept.get(budgetDept.get(String(a.budget)));
    if (d) { d.openAlerts += 1; d.types.add(a.type); }
  }

  return [...byDept.values()]
    .map((d) => {
      const util = utilizationPct(d.spent, d.allocated);
      let status = 'On track';
      if (d.types.has('Overspending')) status = 'Over budget';
      else if (d.types.has('Under-utilization')) status = 'Under-utilized';
      else if (d.types.has('Deviation')) status = 'Ahead of plan';
      else if (d.types.has('Inactivity')) status = 'Inactive';
      return {
        departmentId: d.departmentId, department: d.department, code: d.code,
        allocated: round2(d.allocated), spent: round2(d.spent), remaining: round2(d.allocated - d.spent),
        utilizationPct: util, timeElapsedPct: round2(d.elapsedSum / d.n), openAlerts: d.openAlerts, status,
      };
    })
    .sort((a, b) => b.allocated - a.allocated);
}

module.exports = { spentByBudget, decorate, decorateBudgets, departmentSummary };
