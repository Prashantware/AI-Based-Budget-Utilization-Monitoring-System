function escapeCell(v) {
  if (v === null || v === undefined) return '';
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// columns: [{ header, key | get(row) }]
function toCsv(rows, columns) {
  const head = columns.map((c) => escapeCell(c.header)).join(',');
  const lines = rows.map((r) =>
    columns.map((c) => escapeCell(c.get ? c.get(r) : r[c.key])).join(',')
  );
  return '\uFEFF' + [head, ...lines].join('\r\n');
}

module.exports = { toCsv };
