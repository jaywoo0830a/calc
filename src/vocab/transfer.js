const fields = ['word', 'meaning', 'topic', 'example', 'related'];
export function exportRows(data) {
  const rows = data.senses.map((s) => ({
    ...s,
    example: s.example || data.sources.find((c) => c.id === s.source)?.sentence || '',
  }));
  const seen = new Set(rows.map((r) => r.word));
  return [...rows, ...data.words.filter((w) => !seen.has(w.word))].map((r) =>
    Object.fromEntries(fields.map((k) => [k, r[k] || ''])),
  );
}
export function csv(rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  };
  return [fields.join(','), ...rows.map((row) => fields.map((k) => cell(row[k])).join(','))].join('\r\n');
}
export function parseRows(raw, json) {
  const text = raw.replace(/^\uFEFF/, '').trim();
  if (json) {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows)) throw Error('Expected a JSON array of entries.');
    return rows;
  }
  const rows = [];
  let row = [],
    cell = '',
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n';
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === ',' || ch === '\n')) {
      row.push(cell.trim());
      cell = '';
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else cell += ch;
  }
  const header = rows.shift()?.map((s) => s.toLowerCase());
  if (quoted || !header?.includes('word') || rows.some((r) => r.length !== header.length))
    throw Error('Check CSV quotes, column count and the word header.');
  return rows.map((r) => Object.fromEntries(fields.map((k) => [k, r[header.indexOf(k)] || ''])));
}
export function download(data, format) {
  const rows = exportRows(data);
  const body = format === 'csv' ? csv(rows) : JSON.stringify(rows, null, 2);
  const url = URL.createObjectURL(new Blob([body], { type: format === 'csv' ? 'text/csv' : 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'vocabulary.' + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
