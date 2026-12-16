'use strict';
const byId = id => document.getElementById(id);
const pageSize = 6;
let data, mode, page, revision = 0;
const filters = document.querySelectorAll('[data-mode]');
const examples = document.querySelectorAll('[data-order]');

function addCell(row, text, cls) {
  const cell = row.insertCell();
  cell.textContent = text;
  if (cls) cell.className = cls;
  return cell;
}

function render() {
  const search = byId('query').value.toLowerCase().trim();
  for (const btn of examples) {
    btn.setAttribute('aria-pressed', String(mode === 'all' && search === btn.dataset.order));
  }
  const shown = data[mode].filter(item => item.data.order_id.toLowerCase().includes(search));
  const start = page * pageSize;
  const end = Math.min(start + pageSize, shown.length);
  const table = byId('rows');
  table.replaceChildren();
  for (const item of shown.slice(start, end)) {
    const row = table.insertRow();
    const {record, data: values, raw, changed, missing, duplicate, status, conflicts} = item;
    addCell(row, record, 'num');
    const id = addCell(row, values.order_id, 'order');
    const source = document.createElement('span');
    source.textContent = 'Row ' + record;
    id.append(source);
    for (const field of ['date', 'city', 'customer', 'amount']) {
      const cell = addCell(row, values[field] || '—', field === 'amount' ? 'money' : '');
      if (changed.includes(field)) cell.title = 'Original value: ' + raw[field];
    }
    const notes = [];
    if (duplicate) notes.push('Copy of row ' + duplicate);
    else {
      if (conflicts.length) notes.push('Differs from row ' +
        (record === conflicts[0] ? conflicts[1] : conflicts[0]) +
        (conflicts.length > 2 ? ' and ' + (conflicts.length - 2) + ' more' : ''));
      if (missing.length) notes.push('Missing ' + missing.join(', '));
    }
    const cell = row.insertCell();
    const badge = document.createElement('span');
    badge.className = 'badge ' + status.toLowerCase();
    badge.textContent = status;
    cell.append(badge);
    if (notes.length) {
      const note = document.createElement('small');
      note.textContent = notes.join(' · ');
      cell.append(note);
    }
  }
  if (!shown.length) addCell(table.insertRow(), 'No matching orders', 'empty').colSpan = 7;
  byId('counts').textContent = (shown.length ? (start + 1) + '–' + end : '0') + ' of ' + shown.length + ' rows';
  byId('prev').disabled = !page;
  byId('next').disabled = end >= shown.length;
}

function selectFilter(key) {
  mode = key;
  page = 0;
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === key)));
  render();
}

function loadData(text, name, sample) {
  const next = reconcile(text);
  if (!next.all.length) throw Error('No orders found. Include at least one data row.');
  data = next;
  byId('filename').textContent = name;
  byId('sample').hidden = !sample;
  byId('example').hidden = !sample;
  byId('reset').hidden = sample;
  byId('error').hidden = true;
  byId('query').value = '';
  byId('total').textContent = data.all.length;
  byId('kept').textContent = data.kept.length;
  byId('dups').textContent = data.removed.length;
  byId('review').textContent = data.review.length;
  selectFilter('all');
}

function reset() {
  revision++;
  byId('file').value = '';
  loadData(byId('fixture').content.textContent, 'example.csv', true);
}

function download(name, contents, type) {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([contents], {type}));
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000);
}

byId('choose').onclick = () => byId('file').click();
byId('reset').onclick = reset;
byId('file').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  const current = ++revision;
  e.target.value = '';
  try {
    if (file.size > 5000000) throw Error('Choose a CSV smaller than 5 MB or use the Python script.');
    const bytes = await file.arrayBuffer();
    const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
    if (revision === current) loadData(text, file.name, false);
  } catch (error) {
    if (revision !== current) return;
    reset();
    byId('error').textContent = 'File rejected. ' + error.message + ' Showing sample data.';
    byId('error').hidden = false;
  }
};
filters.forEach(button => button.onclick = () => selectFilter(button.dataset.mode));
examples.forEach(button => button.onclick = () => {
  byId('query').value = button.getAttribute('aria-pressed') === 'true' ? '' : button.dataset.order;
  selectFilter('all');
});
byId('query').oninput = () => { page = 0; render(); };
byId('prev').onclick = () => { page--; render(); };
byId('next').onclick = () => { page++; render(); };
byId('save').onclick = () => download('cleaned-sales.csv', cleaned(data), 'text/csv;charset=utf-8');
byId('log').onclick = () => download('changelog.md', audit(data), 'text/markdown;charset=utf-8');
document.querySelectorAll('[data-dialog]').forEach(btn => btn.onclick = () => byId(btn.dataset.dialog).showModal());
document.querySelectorAll('[data-close]').forEach(btn => btn.onclick = () => btn.closest('dialog').close());
reset();
