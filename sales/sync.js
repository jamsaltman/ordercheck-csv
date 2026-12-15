/* Offline proof. The caller provides a snapshot reader and an Airtable-style writer.
   No accounts, personal information, credentials or network access are needed. */
'use strict';

function mapSale(sale) {
  const { id, email, created_at, product_id, price } = sale;
  for (const value of [id, email, product_id]) {
    if (typeof value !== 'string' || !value.trim()) throw Error('Missing a required sale field.');
  }
  if (!Number.isSafeInteger(price) || price < 0) throw Error('Expected an integer price in USD cents.');
  if (typeof created_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(created_at)
      || !Number.isFinite(Date.parse(created_at)) || new Date(created_at).toISOString().slice(0,10) !== created_at.slice(0,10)) {
    throw Error('Expected a UTC sale timestamp.');
  }
  const status = sale.chargedback || (sale.disputed && !sale.dispute_won) ? 'Disputed' :
    sale.refunded ? 'Refunded' : sale.partially_refunded ? 'Partial refund' : 'Sale';
  return {
    'Sale ID': id, 'Email': email, 'Sold at': new Date(created_at).toISOString(),
    'Product ID': product_id, 'Original USD': price / 100, 'Status': status,
    'Can contact': sale.can_contact === true && status === 'Sale'
  };
}

function planSales(pages, existing) {
  const current = new Map(), seenKeys = new Set();
  let cursor, skipped = 0;
  do {
    const page = pages(cursor);
    if (page?.success !== true || !Array.isArray(page.sales)) throw Error('Incomplete sales response.');
    for (const sale of page.sales) {
      if (sale.test === true || sale.is_preorder_authorization === true) { skipped++; continue; }
      const row = mapSale(sale);
      const prior = current.get(sale.id);
      if (prior && JSON.stringify(prior) !== JSON.stringify(row)) throw Error('Conflicting snapshots. Re-read this sale first.');
      current.set(sale.id, row);
    }
    cursor = page.next_page_key;
    if (!cursor && page.next_page_url) throw Error('Missing the next page key.');
    if (cursor && (typeof cursor !== 'string' || seenKeys.has(cursor))) throw Error('Invalid page key.');
    if (cursor) seenKeys.add(cursor);
  } while (cursor);

  const records = [];
  let added = 0, changed = 0;
  for (const [id, fields] of current) {
    const previous = existing.get(id);
    if (!previous) added++;
    else if (Object.keys(fields).some(k => fields[k] !== previous[k])) changed++;
    else continue;
    records.push({fields});
  }
  const requests = [];
  for (let i=0; i<records.length; i+=10) {
    requests.push({performUpsert: {fieldsToMergeOn: ['Sale ID']}, records: records.slice(i, i+10)});
  }
  return { requests, added, changed, skipped, unchanged: current.size - added - changed };
}

function applyLocally(table, requests) {
  const result = new Map(table);
  for (const request of requests) for (const {fields} of request.records) {
    const id = fields['Sale ID'];
    result.set(id, {...result.get(id), ...fields});
  }
  return result;
}

// Invented records. The same buyer has two distinct purchases.
// The records on pages 1 and 2 overlap to exercise duplicate protection.
function samplePages({refund=false, missed=false} = {}) {
  const first = {id:'S-1001', email:'ari@example.com', product_id:'brushes-01',
    price:2499, created_at:'2026-12-10T14:03:00Z', can_contact:true, refunded:refund};
  const second = {id:'S-1002', email:'mina@example.com', product_id:'icons-02',
    price:1200, created_at:'2026-12-10T15:18:00Z', can_contact:false};
  const third = {id:'S-1003', email:'ari@example.com', product_id:'icons-02',
    price:1200, created_at:'2026-12-11T09:42:00Z', can_contact:true};
  const extra = {id:'S-1004', email:'sam@example.com', product_id:'brushes-01',
    price:2499, created_at:'2026-12-12T10:10:00Z', can_contact:true};
  return key => {
    if (key === undefined) return {success:true, sales:[first, second], next_page_key:'page-2'};
    if (key === 'page-2') return {success:true, sales:[second, third, {...first, id:'TEST', test:true}, ...(missed ? [extra] : [])]};
    throw Error('Unknown sample page.');
  };
}

if (typeof module !== 'undefined') module.exports = {mapSale, planSales, applyLocally, samplePages};
