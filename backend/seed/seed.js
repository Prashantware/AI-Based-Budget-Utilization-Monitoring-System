/**
 * Seeds departments, users, one annual budget per department for the CURRENT financial year,
 * realistic expenditure transactions, and runs the monitoring engine once.
 *
 * Allocations come from seed/allocations.json (public Union Budget figures).
 * Transactions are generated deterministically (fixed random seed) around a spending
 * "profile" per department so that every alert type is demonstrated:
 *   MORTH -> Deviation, AGRI -> Spike, EDU & MOHFW -> Under-utilization,
 *   MOHUA -> Overspending, JAL -> Inactivity.
 * For real use, replace/import actual expenditure data (e.g. CGA monthly accounts).
 *
 * Run:  npm run seed      (WARNING: wipes existing data)
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Department = require('../models/Department');
const Budget = require('../models/Budget');
const Expenditure = require('../models/Expenditure');
const Alert = require('../models/Alert');
const AuditLog = require('../models/AuditLog');
const Setting = require('../models/Setting');
const { evaluateBudget } = require('../services/monitoring');
const { currentFinancialYear, round2 } = require('../utils/helpers');
const data = require('./allocations.json');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATS = ['Salaries & Wages', 'Capital Works', 'Grants & Subsidies', 'Procurement', 'Maintenance', 'Administrative'];
const DAY = 86400000;

(async () => {
  await connectDB();
  await Promise.all([User, Department, Budget, Expenditure, Alert, AuditLog, Setting].map((m) => m.deleteMany({})));

  const fy = currentFinancialYear();
  const now = new Date();
  const elapsed = (now - fy.start) / (fy.end - fy.start);
  console.log(`Seeding financial year ${fy.label} (${(elapsed * 100).toFixed(1)}% elapsed)`);

  const admin = await User.create({ name: 'System Admin', email: 'admin@budget.gov.in', password: 'Admin@123', role: 'admin' });
  await User.create({ name: 'Finance Officer', email: 'finance@budget.gov.in', password: 'Finance@123', role: 'finance_officer' });

  const rand = mulberry32(20261213);
  const credentials = [];

  for (const d of data.departments) {
    const dept = await Department.create({ name: d.name, code: d.code, description: `Union Government - ${d.name}` });
    const head = await User.create({
      name: `${d.code} Department Head`, email: `head.${d.code.toLowerCase()}@budget.gov.in`,
      password: 'Head@1234', role: 'department_head', department: dept._id,
    });
    credentials.push(head.email);

    const budget = await Budget.create({
      title: `${d.name} - Annual Allocation ${fy.label}`, financialYear: fy.label, type: 'annual', department: dept._id,
      allocated: d.allocated, startDate: fy.start, endDate: fy.end, allocationDate: fy.start,
      notes: 'Source: Union Budget Expenditure Budget (rounded)', createdBy: admin._id,
    });

    // Generate transactions between FY start and the cut-off date
    const cutoff = new Date(now.getTime() - (d.stopDaysAgo || 1) * DAY);
    const span = cutoff - fy.start;
    const target = d.allocated * elapsed * d.profile;
    const n = 36;
    const weights = Array.from({ length: n }, () => 0.6 + rand() * 0.8);
    if (d.spike) weights[n - 8] *= 9; // one abnormal transaction
    const wsum = weights.reduce((a, b) => a + b, 0);
    const docs = [];
    let running = 0;
    for (let i = 0; i < n; i++) {
      const date = new Date(fy.start.getTime() + (span * (i + 0.5 + (rand() - 0.5) * 0.6)) / n);
      let amount = round2((target * weights[i]) / wsum);
      if (i === n - 1) amount = round2(target - running);
      running += amount;
      const cat = CATS[Math.floor(rand() * CATS.length)];
      docs.push({
        budget: budget._id, department: dept._id, amount: Math.max(amount, 0.01), category: cat, date,
        description: `${cat} - ${d.name}`, vendor: cat === 'Salaries & Wages' ? 'Pay & Accounts Office' : undefined,
        documentRef: `VCH-${fy.startYear}-${d.code}-${String(i + 1).padStart(4, '0')}`, recordedBy: head._id,
      });
    }
    await Expenditure.insertMany(docs);
    await evaluateBudget(budget, { now });
  }

  const alerts = await Alert.aggregate([{ $group: { _id: '$type', n: { $sum: 1 } } }]);
  console.log('\nAlerts generated:', alerts.map((a) => `${a._id}=${a.n}`).join(', '));
  console.log('\nLogin credentials');
  console.log('  Admin           admin@budget.gov.in    / Admin@123');
  console.log('  Finance Officer finance@budget.gov.in  / Finance@123');
  console.log('  Dept Heads      e.g. ' + credentials.slice(0, 3).join(', ') + ' ...  / Head@1234');
  console.log('\n(Change these passwords before any real deployment.)');
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
