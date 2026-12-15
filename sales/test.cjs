const { test } = require('node:test');
const assert = require('node:assert/strict');
const {mapSale, planSales, applyLocally, samplePages} = require('./sync.js');

const sale = samplePages()().sales[0];
function plan(source, table = new Map()) {
  return planSales(() => ({success:true, sales:source}), table);
}

test('two pages, one repeat and one test event produce three sale IDs', () => {
  const initial = planSales(samplePages(), new Map());
  assert.equal(initial.added, 3);
  assert.equal(initial.skipped, 1);
  const table = applyLocally(new Map(), initial.requests);
  assert.equal(table.size, 3);
  assert.equal([...table.values()].filter(r=>r.Email === 'ari@example.com').length,2);
  assert.equal(table.get('S-1002')['Can contact'], false);
  assert.equal(planSales(samplePages(), table).requests.length,0);
});

test('an older refunded purchase updates in place and keeps manual columns', () => {
  const existing = applyLocally(new Map(), planSales(samplePages(), new Map()).requests);
  existing.get('S-1001').Note = 'internal';
  const p = planSales(samplePages({refund:true}),existing);
  assert.deepEqual([p.added,p.changed,p.unchanged],[0,1,2]);
  const revised = applyLocally(existing,p.requests);
  assert.equal(revised.size,3);
  const row = revised.get('S-1001');
  assert.equal(row.Status,'Refunded');
  assert.equal(row.Note,'internal');
  assert.equal(row['Original USD'],24.99);
  assert.equal(row['Can contact'],false);
  assert.equal(planSales(samplePages({refund:true,missed:true}),revised).added,1);
});

test('IDs, UTC sale time and original USD cents survive mapping, unrelated fields do not', () => {
  const r = mapSale({...sale, currency:'jpy', price:1, unrelated:'ignored'});
  assert.deepEqual([r['Original USD'],r['Sold at'],r['Product ID']],[0.01,'2026-12-10T14:03:00.000Z','brushes-01']);
  assert.equal(mapSale({...sale, price:0})['Original USD'],0);
  assert.equal('unrelated' in r,false);
  for (const flag of ['partially_refunded','disputed','chargedback']) assert.equal(mapSale({...sale,[flag]:true})['Can contact'],false);
});

test('scan stops on bad records, conflicting versions or partial pages', () => {
  for (const bad of [{id:''},{price:1.5},{price:null},{created_at:'2025-02-29T00:00:00Z'},{email:''}]) {
    assert.throws(()=>plan([sale,{...sale,...bad}]));
  }
  assert.throws(()=>plan([sale,{...sale,price:3500}]), /Conflicting/);
  assert.throws(()=>planSales(()=>({success:false}),new Map()));
  assert.throws(()=>planSales(()=>({success:true, sales:[], next_page_key:'same'}),new Map()));
  assert.throws(()=>planSales(()=>({success:true, sales:[], next_page_url:'/next'}),new Map()));
});

test('batches of at most ten match by sale ID and replay after interrupted writes', () => {
  const rows = Array.from({length:23},(_,i)=>({...sale,id:String(i)}));
  const p = plan(rows);
  assert.deepEqual(p.requests.map(q=>q.records.length),[10,10,3]);
  for (const q of p.requests) assert.deepEqual(q.performUpsert.fieldsToMergeOn,['Sale ID']);
  const first = applyLocally(new Map(),p.requests.slice(0,1));
  const retry = plan(rows, first);
  assert.equal(retry.added,13);
  assert.equal(applyLocally(first,retry.requests).size,23);
});
