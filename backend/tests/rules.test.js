const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateRules, detectSpikes, timeElapsedPct, utilizationPct } = require('../services/monitoring');

const start = new Date(Date.UTC(2026, 3, 1));
const end = new Date(Date.UTC(2027, 2, 31, 23, 59, 59));
const at = (y, m, d) => new Date(Date.UTC(y, m, d));
const types = (r) => r.findings.map((f) => f.type);

test('utilization percentage is calculated exactly', () => {
  assert.equal(utilizationPct(250, 1000), 25);
  assert.equal(utilizationPct(333.33, 1000), 33.33);
  assert.equal(utilizationPct(0, 500), 0);
});

test('time elapsed is clamped between 0 and 100', () => {
  assert.equal(timeElapsedPct(start, end, at(2026, 0, 1)), 0);
  assert.equal(timeElapsedPct(start, end, at(2028, 0, 1)), 100);
  const mid = timeElapsedPct(start, end, at(2026, 9, 1));
  assert.ok(mid > 49 && mid < 51);
});

test('under-utilization: <40% used after 70% of time elapsed', () => {
  const now = at(2026, 11, 13); // ~71% elapsed
  const r = evaluateRules({ allocated: 1000, spent: 300, startDate: start, endDate: end, lastExpenditureDate: at(2026, 11, 10), now });
  assert.ok(types(r).includes('Under-utilization'));
});

test('no under-utilization when 45% used at 71% elapsed, or when too early', () => {
  const now = at(2026, 11, 13);
  const ok = evaluateRules({ allocated: 1000, spent: 450, startDate: start, endDate: end, lastExpenditureDate: at(2026, 11, 10), now });
  assert.ok(!types(ok).includes('Under-utilization'));
  const early = evaluateRules({ allocated: 1000, spent: 50, startDate: start, endDate: end, lastExpenditureDate: at(2026, 5, 20), now: at(2026, 5, 25) });
  assert.ok(!types(early).includes('Under-utilization'));
});

test('overspending when spent exceeds allocation', () => {
  const r = evaluateRules({ allocated: 1000, spent: 1030, startDate: start, endDate: end, lastExpenditureDate: at(2026, 11, 10), now: at(2026, 11, 13) });
  assert.ok(types(r).includes('Overspending'));
  assert.ok(!types(r).includes('Deviation'));
});

test('deviation when spending runs far ahead of time', () => {
  const r = evaluateRules({ allocated: 1000, spent: 920, startDate: start, endDate: end, lastExpenditureDate: at(2026, 11, 10), now: at(2026, 11, 13) });
  assert.ok(types(r).includes('Deviation'));
});

test('inactivity after configured number of days', () => {
  const r = evaluateRules({ allocated: 1000, spent: 500, startDate: start, endDate: end, lastExpenditureDate: at(2026, 9, 1), now: at(2026, 11, 13) });
  assert.ok(types(r).includes('Inactivity'));
});

test('spike detection needs history and flags >3x average', () => {
  const mk = (amounts) => amounts.map((amount, i) => ({ _id: i, amount, date: at(2026, 5, i + 1) }));
  assert.equal(detectSpikes(mk([10, 10, 10, 10, 10, 90])).length, 1);
  assert.equal(detectSpikes(mk([10, 10, 10, 90])).length, 0); // fewer than 5 earlier transactions
  assert.equal(detectSpikes(mk([10, 11, 9, 10, 12, 20])).length, 0);
});
