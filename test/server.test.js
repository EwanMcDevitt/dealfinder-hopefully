import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/index.js';
import { loadConfig } from '../server/config.js';

let base;
let server;
before(async () => {
  ({ server } = createServer({ ...loadConfig({}), demo: 'on', aiEnabled: false, searchesPerMinute: 5 }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('status lists sources and AI state', async () => {
  const j = await (await fetch(`${base}/api/status`)).json();
  assert.equal(j.ai.enabled, false);
  assert.deepEqual(j.sources.map((s) => s.id), ['google', 'ebay', 'bestbuy', 'demo']);
});

test('search returns ranked, filterable results', async () => {
  const res = await fetch(`${base}/api/search?q=${encodeURIComponent('65 inch tv')}`);
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.category, 'TVs');
  assert.deepEqual(j.selected, { screen: ['60-65'] });
  assert.ok(j.items.length > 0);
});

test('empty searches are rejected politely', async () => {
  const res = await fetch(`${base}/api/search?q=%20`);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /Type something/);
});

test('serves the app and shared modules, but nothing outside them', async () => {
  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/shared/deals.js`)).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await fetch(`${base}/shared/..%2f..%2fpackage.json`)).status, 403);
  assert.equal((await fetch(`${base}/nope.js`)).status, 404);
});

test('too many searches from one address are slowed down', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await fetch(`${base}/api/search?q=sofa${i}`);
  assert.equal(last.status, 429);
});
