// node --test test-browser.cjs (Node 20+ and python3)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { reconcile, cleaned, audit } = require('./clean.js');
const header = 'order_id,date,city,amount,customer\n';

test('interactive fixture matches the downloadable example', () => {
  const example = readFileSync('example.csv', 'utf8');
  const template = readFileSync('index.html', 'utf8').split('<template id="fixture">')[1].split('</template>')[0];
  assert.equal(template.replaceAll('\r\n', '\n'), example.replaceAll('\r\n', '\n'));
  const result = reconcile(example);
  assert.deepEqual(result.removed.map(r => r.record), [5, 13]);
  assert.deepEqual(result.review.map(r => r.record), [4, 6, 7, 9]);
  assert.deepEqual(result.conflicts, [[6, 7]]);
});

test('browser and CLI engines produce identical data and logs', () => {
  for (const input of [
    readFileSync('example.csv', 'utf8'),
    header + '0001,2024/2/29,NARA,"￥99,999,999,999,999,999.8","A, B"\n\n0002,1-5-2026,Osaka,-0.00,"A ""B"""\n',
    '\uFEFFcity,date,order_id,customer,amount\r\nTokyo,12-11-2026,2,"Line\nbreak",-19.3\r\nTokyo,12-11-2026,2,,0.00',
    header + 'a,2026-2-2,Kobe,,Lee\na,02-02-2026,Kobe,,Lee\na,2026-02-02,Kobe,0,Lee',
  ]) {
    const expected = JSON.parse(execFileSync('python3', ['-c',
      'import sys,json,clean_sales; print(json.dumps(clean_sales.reconcile(sys.stdin.buffer.read().decode())))'
    ], {input, encoding:'utf8'}));
    const output = reconcile(input);
    assert.deepEqual([cleaned(output), audit(output)], expected);
  }
});

test('malformed files do not produce a partial export', () => {
  for (const row of ['1,2023-02-29,Osaka,5,Tao','2,2026-1-1,Tokyo,3.001,A',
    '3,2026/2/1,Nara,20, =2+2','4,12-6-2026,,20,"Unclosed',
    '1,1-1-2020,,,Lee,extra','2,2026/2/1,Nara,$3,A\n3,2026/2/1,Nara,¥12,A']) {
    assert.throws(() => reconcile(header + row));
  }
  assert.throws(() => reconcile('order_id,order_id,customer,city,date'));
});
