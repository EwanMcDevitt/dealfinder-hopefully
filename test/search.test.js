// The search orchestrator and the Claude integration, with a stand-in Claude client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSearch, TtlCache } from '../server/search.js';
import { createAI, toFilters } from '../server/ai.js';
import { loadConfig } from '../server/config.js';

const cfg = { ...loadConfig({}), aiEnabled: true, cacheMinutes: 5 };

const listings = [
  { id: 'p:1', source: 'p', title: 'Oak Dining Table Seats 8', price: 500, was: 800, store: 'A', condition: 'New', shipping: 0 },
  { id: 'p:2', source: 'p', title: 'Vinyl cover for dining table', price: 20, was: 40, store: 'B', condition: 'New', shipping: 0 },
  { id: 'p:3', source: 'p', title: 'Walnut Dining Table', price: 600, was: null, store: 'A', condition: 'New', shipping: 0 },
];
const provider = (items = listings, calls = { n: 0 }) => ({
  id: 'p',
  label: 'Test store',
  calls,
  search: async () => (calls.n++, items.map((i) => ({ ...i }))),
});

const UNDERSTOOD = {
  is_product: true,
  category: 'Dining tables',
  search_query: 'oak dining table',
  filters: [
    { id: 'seats', label: 'Seats', kind: 'number', unit: 'people', keywords: [], options: [
      { value: '4', label: 'Up to 4', keywords: [], min: null, max: 4 },
      { value: '6', label: '5–6', keywords: [], min: 5, max: 6 },
      { value: '8', label: '7–8', keywords: [], min: 7, max: 8 },
    ] },
    { id: 'material', label: 'Material', kind: 'options', unit: '', keywords: [], options: [
      { value: 'oak', label: 'Oak', keywords: ['oak'], min: null, max: null },
      { value: 'walnut', label: 'Walnut', keywords: ['walnut'], min: null, max: null },
    ] },
    { id: 'price', label: 'Price', kind: 'options', unit: '', keywords: [], options: [] },
  ],
  selected: [{ filter: 'seats', values: ['8'] }, { filter: 'material', values: ['oak', 'teak'] }],
};
const EXTRACTED = {
  options: [{ filter: 'material', value: 'oak', items: [0] }, { filter: 'material', value: 'walnut', items: [2] }, { filter: 'material', value: 'pine', items: [1] }],
  numbers: [{ filter: 'seats', item: 0, low: 8, high: 8 }, { filter: 'seats', item: 99, low: 1, high: 1 }],
  flags: [],
  not_matching: [1],
};

function fakeClient(handler) {
  const calls = [];
  const create = async (params) => {
    calls.push(params);
    const reply = await handler(params);
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply) }] };
  };
  return { calls, messages: { create }, beta: { messages: { create } } };
}
const smartClient = () => fakeClient((p) => (p.system.includes('set up search filters') ? UNDERSTOOD : EXTRACTED));

test('with Claude: designed filters, tagged listings, off-target listings removed', async () => {
  const client = smartClient();
  const search = createSearch({ cfg, providers: [provider()], ai: createAI(cfg, { client }) });
  const r = await search('oak table for 8');

  assert.deepEqual(r.ai, { understanding: 'claude', extraction: 'claude' });
  assert.equal(r.category, 'Dining tables');
  assert.deepEqual(r.filters.map((f) => f.id), ['seats', 'material'], 'reserved "price" filter is dropped');
  assert.deepEqual(r.selected, { seats: ['8'], material: ['oak'] }, 'unknown value "teak" is dropped');
  assert.equal(r.hidden, 1);
  assert.deepEqual(r.items.map((i) => i.id), ['p:1', 'p:3']);
  assert.deepEqual(r.items[0].attrs, { material: ['oak'], seats: [8, 8] });
  assert.deepEqual(r.items[1].attrs, { material: ['walnut'] });

  const [first] = client.calls;
  assert.equal(first.model, 'claude-opus-5-5');
  assert.deepEqual(first.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(first.fallbacks, 'default');
  assert.equal(first.output_config.effort, 'low');
  assert.equal(first.output_config.format.type, 'json_schema');
});

test('if Claude fails, built-in rules take over and results still come back', async () => {
  const client = fakeClient(() => {
    throw new Error('overloaded');
  });
  const search = createSearch({ cfg, providers: [provider()], ai: createAI(cfg, { client }) });
  const r = await search('oak dining table');
  assert.equal(r.ai.understanding, 'rules');
  assert.equal(r.ai.extraction, 'keywords');
  assert.equal(r.ai.error, 'overloaded');
  assert.equal(r.category, 'Dining tables');
  assert.equal(r.items.length, 3);
  assert.deepEqual(r.items.find((i) => i.id === 'p:1').attrs.material, ['oak']);
});

test('Haiku is called without the fallback beta', async () => {
  const haikuCfg = { ...cfg, claudeModel: 'claude-haiku-5-5' };
  const client = smartClient();
  await createSearch({ cfg: haikuCfg, providers: [provider()], ai: createAI(haikuCfg, { client }) })('table');
  assert.equal(client.calls[0].model, 'claude-haiku-5-5');
  assert.equal(client.calls[0].betas, undefined);
  assert.equal(client.calls[0].fallbacks, undefined);
});

test('a failing store is reported without hiding the others, and keys are redacted', async () => {
  const broken = { id: 'x', label: 'Broken', search: async () => { throw new Error('GET https://x.test/?api_key=SECRET123 failed'); } };
  const r = await createSearch({ cfg: { ...cfg, aiEnabled: false }, providers: [broken, provider()] })('dining table');
  const bad = r.sources.find((s) => s.id === 'x');
  assert.equal(bad.ok, false);
  assert.doesNotMatch(bad.error, /SECRET123/);
  assert.equal(r.items.length, 3);
  assert.equal(r.mode, 'live');
});

test('repeat searches are served from the cache', async () => {
  const calls = { n: 0 };
  const search = createSearch({ cfg, providers: [provider(listings, calls)], cache: new TtlCache(60_000) });
  await search('Oak table');
  const again = await search('oak   table ');
  assert.equal(calls.n, 1);
  assert.equal(again.cached, true);
});

test('malformed filter designs are cleaned up', () => {
  const f = toFilters({
    filters: [
      { id: 'Screen Size', label: 'Screen size', kind: 'number', unit: 'in', keywords: [], options: [{ value: 'a', label: 'A', keywords: [], min: null, max: null }, { value: 'b', label: 'B', keywords: [], min: 1, max: 2 }] },
      { id: 'anc', label: 'Noise cancelling', kind: 'boolean', unit: '', keywords: ['ANC', 'anc'], options: [] },
      { id: 'color', label: 'Colour', kind: 'options', unit: '', keywords: [], options: [{ value: 'Black', label: 'Black', keywords: [], min: null, max: null }] },
    ],
  });
  assert.deepEqual(f.map((x) => x.id), ['anc'], 'number filter without ranges and one-option filter are dropped');
  assert.deepEqual(f[0].keywords, ['anc']);
});
