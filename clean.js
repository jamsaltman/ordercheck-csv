// Dependency-free browser engine. test-browser.cjs compares it with the Python CLI.
const fields = ['order_id', 'date', 'city', 'amount', 'customer'];

function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false, ended = false, start = true;
  const pushField = () => {
    if (row.length === 5) throw Error('Too many columns in record ' + (rows.length + 1) + '.');
    row.push(field);
    field = '';
    ended = false;
    start = true;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; ended = true; }
    } else if (c === ',') pushField();
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i+1] === '\n') i++;
      if (row.length || !start) pushField();
      rows.push(row);
      if (rows.length > 50001) throw Error('Use the Python script for more than 50,000 rows.');
      row = [];
    } else if (ended) throw Error('Unexpected text after a closing quote in record ' + (rows.length + 1));
    else if (start && c === '"') { quoted = true; start = false; }
    else { field += c; start = false; }
  }
  if (quoted) throw Error('Unclosed quote in record ' + (rows.length + 1));
  if (row.length || !start) { pushField(); rows.push(row); }
  return rows;
}

function normalizeDate(value) {
  const first = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(value);
  const last = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(value);
  if (!first && !last) throw Error('Use YYYY-MM-DD, YYYY/M/D or M-D-YYYY.');
  const [y, m, d] = first ? [+first[1], +first[3], +first[4]] : [+last[3], +last[1], +last[2]];
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  if (y < 1 || date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    throw Error('Invalid calendar date.');
  }
  return date.toISOString().slice(0, 10);
}

function normalizeAmount(value, currencies) {
  if (!value) return '';
  const match = /^(-?)([$¥￥]?)\s*(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw Error('Check amount format and use at most two decimal places.');
  if (match[2]) currencies.add(match[2].replace('￥', '¥'));
  if (currencies.size > 1) throw Error('Mixed currency symbols. Split the file by currency.');
  const digits = match[3].replaceAll(',', '').replace(/^0+(?=\d)/, '');
  const cents = (match[4] || '').padEnd(2, '0');
  const sign = digits === '0' && cents === '00' ? '' : match[1];
  return sign + digits + '.' + cents;
}

function reconcile(text) {
  const records = parseCSV(text.replace(/^\uFEFF/, ''));
  const header = (records.shift() || []).map(h => h.trim());
  if (header.length !== 5 || !fields.every(f => header.includes(f))) {
    throw Error('Check the header. Use order_id, date, city, amount and customer once each.');
  }
  const seen = new Map(), orders = new Map(), currencies = new Set(), all = [], kept = [];
  records.forEach((values, i) => {
    const record = i + 2;
    if (!values.length) return;
    try {
      if (values.length !== 5) throw Error('Expected five columns. Quote amounts containing commas.');
      const raw = Object.fromEntries(fields.map(f => [f, values[header.indexOf(f)]]));
      const data = Object.fromEntries(fields.map(f => [f, raw[f].trim()]));
      for (const f of ['order_id', 'city', 'customer']) {
        if (/^[=+@-]|\0/.test(data[f])) throw Error('Unsafe spreadsheet text in ' + f + '.');
      }
      if (!data.order_id) throw Error('Missing order ID.');
      data.date = normalizeDate(data.date);
      data.amount = normalizeAmount(data.amount, currencies);
      if (/^(?:[a-z]+|[A-Z]+)$/.test(data.city)) {
        data.city = data.city[0].toUpperCase() + data.city.slice(1).toLowerCase();
      }
      const key = JSON.stringify(data);
      const entry = { record, data, raw, duplicate: seen.get(key),
        changed: fields.filter(f => raw[f] !== data[f]), missing: fields.filter(f => !data[f]) };
      all.push(entry);
      if (entry.duplicate) return;
      seen.set(key, record);
      if (!orders.has(data.order_id)) orders.set(data.order_id, []);
      orders.get(data.order_id).push(record);
      kept.push(entry);
    } catch (e) { throw Error('Record ' + record + ' · ' + e.message); }
  });
  for (const entry of all) {
    const group = orders.get(entry.data.order_id);
    entry.conflicts = group.length > 1 ? group : [];
    entry.status = entry.duplicate ? 'Removed' : entry.conflicts.length || entry.missing.length ?
      'Review' : entry.changed.length ? 'Updated' : 'Unchanged';
  }
  return { all, kept, removed: all.filter(r => r.duplicate), review: kept.filter(r => r.status === 'Review'),
    conflicts: [...orders.values()].filter(group => group.length > 1), count: orders.size };
}

function cleaned(result) {
  const quote = text => /[,"\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  return fields.join(',') + '\r\n' + result.kept.map(({data}) =>
    fields.map(f => quote(data[f])).join(',') + '\r\n').join('');
}

function audit(result) {
  const {all, kept, removed, review, conflicts, count} = result;
  const log = [
    '# OrderCheck audit', '',
    all.length + ' input − ' + removed.length + ' duplicates = ' + kept.length + ' retained.',
    count + ' distinct order IDs. ' + conflicts.length + ' conflicting IDs. ' + review.length + ' retained records need review.',
    '', 'Source numbers count CSV records including the header as 1. Empty lines are skipped.',
    'Dates use year first or month-day-year. Single-word ASCII cities in all caps or lowercase become title case.',
    'Amounts have two decimal places. Blanks stay blank. No currency conversion or rounding.',
    'All five normalized fields must match to drop a duplicate. Conflicting versions stay in the output.',
    '', '## Removed duplicates', '',
    ...(removed.length ? removed.map(r => '- Source ' + r.record + ' duplicates source ' + r.duplicate + '.') : ['None.']),
    '', '## Conflicting IDs', '',
    ...(conflicts.length ? conflicts.map(group => '- Review sources ' + group.join(', ') + '.') : ['None.']),
    '', '## Retained records', '', '| Source | Output | Changed fields | Blank fields |', '| ---: | ---: | --- | --- |'
  ];
  kept.forEach((r, i) => log.push('| ' + r.record + ' | ' + (i+2) + ' | ' +
      (r.changed.join(', ') || '—') + ' | ' + (r.missing.join(', ') || '—') + ' |'));
  return log.join('\n') + '\n';
}

if (typeof module !== 'undefined') module.exports = { reconcile, cleaned, audit };
