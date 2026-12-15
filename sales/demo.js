'use strict';
const ui = id => document.getElementById(id);
let table = new Map();
let refund = false;
let missed = false;

function update(reason) {
  const plan = planSales(samplePages({refund, missed}), table);
  table = applyLocally(table, plan.requests);
  const updated = new Set(plan.requests.flatMap(r => r.records.map(x => x.fields['Sale ID'])));
  const messages = {
    initial: 'Imported 3 sales. One duplicate and one test order skipped.',
    refund: 'S-1001 was refunded. Its original price is preserved.',
    recover: 'Found S-1004 on the next scan. Added one missing row.',
    replay: 'Same sales again. No new rows and no writes needed.'
  };
  ui('result').textContent = messages[reason];
  ui('total').textContent = table.size + ' rows';
  ui('payload').textContent = plan.requests.length ?
    JSON.stringify(plan.requests[0], null, 2) : 'No request needed. All rows already match.';
  ui('refund').disabled = refund;
  ui('recover').disabled = missed;
  const body = ui('sales');
  body.replaceChildren();
  for (const row of table.values()) {
    const tr = body.insertRow();
    if (reason !== 'initial' && updated.has(row['Sale ID'])) tr.className = 'flash';
    const when = row['Sold at'].slice(0, 16).replace('T', ' ');
    const values = [row['Sale ID'],row.Email,when,row['Product ID'],'$'+row['Original USD'].toFixed(2)];
    values.forEach(v => { tr.insertCell().textContent = v; });
    for (const detail of [row['Sale ID']+' · '+row['Product ID'],when+' UTC']) {
      const el = document.createElement('small');
      el.textContent = detail;
      tr.cells[1].append(el);
    }
    const badge = document.createElement('span');
    badge.className = 'badge ' + (row.Status === 'Sale' ? 'updated' : 'review');
    badge.textContent = row.Status;
    tr.insertCell().append(badge);
  }
}

ui('replay').onclick = () => update('replay');
ui('refund').onclick = () => {refund = true; update('refund');};
ui('recover').onclick = () => {missed = true; update('recover');};
ui('reset').onclick = () => {
  table = new Map();
  refund = missed = false;
  ui('request').open = false;
  update('initial');
};
ui('export').onclick = () => {
  const rows = [...table.values()];
  const quote = x => '"' + String(x).replaceAll('"','""') + '"';
  const content = [Object.keys(rows[0]),...rows.map(r=>Object.values(r))]
    .map(row=>row.map(quote).join(',')).join('\r\n') + '\r\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
  a.download = 'ordercheck-demo-sales.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
};
update('initial');
