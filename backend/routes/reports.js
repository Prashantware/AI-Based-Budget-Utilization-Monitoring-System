const express = require('express');
const PDFDocument = require('pdfkit');
const Expenditure = require('../models/Expenditure');
const Budget = require('../models/Budget');
const { protect, scope } = require('../middleware/auth');
const { asyncHandler, currentFinancialYear } = require('../utils/helpers');
const { departmentSummary } = require('../services/summary');
const { toCsv } = require('../utils/csv');

const router = express.Router();
router.use(protect);

async function resolveFY(req) {
  if (req.query.financialYear) return String(req.query.financialYear);
  const years = (await Budget.distinct('financialYear', scope(req))).sort().reverse();
  const cur = currentFinancialYear().label;
  return years.includes(cur) ? cur : years[0] || cur;
}

const SUMMARY_COLS = [
  { header: 'Department', key: 'department' }, { header: 'Code', key: 'code' },
  { header: 'Allocated (Rs Cr)', key: 'allocated' }, { header: 'Spent (Rs Cr)', key: 'spent' },
  { header: 'Remaining (Rs Cr)', key: 'remaining' }, { header: 'Utilization %', key: 'utilizationPct' },
  { header: 'Time Elapsed %', key: 'timeElapsedPct' }, { header: 'Open Alerts', key: 'openAlerts' }, { header: 'Status', key: 'status' },
];

router.get('/department-summary', asyncHandler(async (req, res) => {
  const fy = await resolveFY(req);
  res.json({ financialYear: fy, rows: await departmentSummary(scope(req), fy) });
}));

router.get('/summary.csv', asyncHandler(async (req, res) => {
  const fy = await resolveFY(req);
  const rows = await departmentSummary(scope(req), fy);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="budget-summary-${fy}.csv"`);
  res.send(toCsv(rows, SUMMARY_COLS));
}));

router.get('/expenditures.csv', asyncHandler(async (req, res) => {
  const fy = await resolveFY(req);
  const budgets = await Budget.find({ ...scope(req), financialYear: fy }).select('_id').lean();
  const rows = await Expenditure.find({ budget: { $in: budgets.map((b) => b._id) } })
    .populate('department', 'name').populate('budget', 'title').sort({ date: 1 }).lean();
  const cols = [
    { header: 'Date', key: 'date' }, { header: 'Department', get: (r) => r.department && r.department.name },
    { header: 'Budget', get: (r) => r.budget && r.budget.title }, { header: 'Category', key: 'category' },
    { header: 'Amount (Rs Cr)', key: 'amount' }, { header: 'Vendor', key: 'vendor' },
    { header: 'Voucher / Document Ref', key: 'documentRef' }, { header: 'Description', key: 'description' },
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="expenditures-${fy}.csv"`);
  res.send(toCsv(rows, cols));
}));

router.get('/summary.pdf', asyncHandler(async (req, res) => {
  const fy = await resolveFY(req);
  const rows = await departmentSummary(scope(req), fy);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="budget-summary-${fy}.pdf"`);
  const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
  doc.pipe(res);
  doc.fontSize(18).text('Budget Utilization Summary', { align: 'left' });
  doc.fontSize(10).fillColor('#555').text(`Financial year ${fy}  |  Generated ${new Date().toLocaleString('en-IN')}  |  Amounts in Rs crore`);
  doc.moveDown();

  const cols = [
    ['Department', 210, 'left'], ['Allocated', 80, 'right'], ['Spent', 80, 'right'], ['Remaining', 80, 'right'],
    ['Util %', 55, 'right'], ['Time %', 55, 'right'], ['Alerts', 45, 'right'], ['Status', 90, 'left'],
  ];
  const row = (cells, y, bold, fill) => {
    let x = 36;
    if (fill) doc.rect(36, y - 3, 695, 17).fill(fill);
    doc.fillColor('#111').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
    cells.forEach((c, i) => { doc.text(String(c), x + 3, y, { width: cols[i][1] - 6, align: cols[i][2], lineBreak: false }); x += cols[i][1]; });
  };
  let y = doc.y;
  row(cols.map((c) => c[0]), y, true, '#e6ebf5');
  y += 20;
  const n = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const tot = { a: 0, s: 0 };
  for (const r of rows) {
    if (y > 520) { doc.addPage(); y = 40; }
    row([r.department, n(r.allocated), n(r.spent), n(r.remaining), r.utilizationPct, r.timeElapsedPct, r.openAlerts, r.status], y, false);
    tot.a += r.allocated; tot.s += r.spent;
    y += 18;
  }
  y += 4;
  row(['TOTAL', n(tot.a), n(tot.s), n(tot.a - tot.s), tot.a ? ((tot.s / tot.a) * 100).toFixed(2) : 0, '', '', ''], y, true, '#f2f4f8');
  doc.end();
}));

module.exports = router;
