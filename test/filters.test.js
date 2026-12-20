import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractAttributes, selectionsFromQuery, applyFilters, facetCounts } from '../shared/filters.js';
import { cleanQuery, normalizeCondition, toNumber } from '../shared/text.js';
import { CATEGORIES } from '../shared/categories.js';
import { heuristicUnderstand, detectCategory } from '../shared/pipeline.js';
import { demoSearch } from '../shared/demo.js';

const cat = (id) => CATEGORIES.find((c) => c.id === id).filters;

test('reads seats, material, shape and features from a table title', () => {
  const a = extractAttributes('Hartwell Solid Oak Extendable Dining Table, Seats 6-8, Rectangular', cat('dining-table'));
  assert.deepEqual(a, { seats: [6, 8], material: ['oak'], shape: ['rectangular'], extendable: true });
});

test('numeric patterns handle inches, GB and TB', () => {
  const tv = extractAttributes('Lumina 65" 4K QLED Smart TV, 120Hz', cat('tv'));
  assert.deepEqual(tv.screen, [65, 65]);
  assert.deepEqual(tv.display, ['qled']);
  const lap = extractAttributes('Talon 17.3" Gaming Laptop, 16GB RAM, 1TB SSD', cat('laptop'));
  assert.deepEqual(lap.screen, [17.3, 17.3]);
  assert.deepEqual(lap.ram, [16, 16]);
  assert.deepEqual(lap.storage, [1000, 1000]);
});

test('excluded keywords keep similar values apart', () => {
  assert.deepEqual(extractAttributes('Hybrid Mattress, California King', cat('mattress')).size, ['cal-king']);
  assert.deepEqual(extractAttributes('Vireo 75" 4K Mini-LED TV', cat('tv')).display, ['mini-led']);
});

test('the query itself pre-selects filters', () => {
  const sel = selectionsFromQuery('dining table big enough for 6-8 people made of oak', cat('dining-table'));
  assert.deepEqual(sel, { seats: ['5-6', '7-8'], material: ['oak'] });
  assert.deepEqual(selectionsFromQuery('65 inch tv', cat('tv')), { screen: ['60-65'] });
  assert.deepEqual(selectionsFromQuery('noise cancelling headphones', cat('headphones')), { anc: ['yes'] });
});

test('cleanQuery turns a sentence into store-friendly keywords', () => {
  assert.equal(cleanQuery('A dining table big enough for 6-8 people made of oak'), 'dining table oak');
  assert.equal(cleanQuery('cheap 65" tv'), '65" tv');
  assert.equal(cleanQuery('for the'), 'for the', 'never returns an empty query');
});

test('text helpers', () => {
  assert.equal(toNumber('$1,299.99'), 1299.99);
  assert.equal(toNumber(null), null);
  assert.equal(normalizeCondition('Certified - Refurbished'), 'Refurbished');
  assert.equal(normalizeCondition('Pre-Owned'), 'Used');
  assert.equal(normalizeCondition('Open box'), 'Open box');
  assert.equal(normalizeCondition(undefined), 'New');
});

test('category detection prefers the most specific match', () => {
  assert.equal(detectCategory('gaming chair').id, 'office-chair');
  assert.equal(detectCategory('sleeper sofa').id, 'sofa');
  assert.equal(detectCategory('garden hose'), null);
  assert.equal(heuristicUnderstand('garden hose').filters.length, 0);
});

test('filters and facet counts work together', () => {
  const filters = cat('dining-table');
  const items = [
    { id: 1, title: 'Oak table seats 6', price: 500, discount: 0.3, store: 'A', condition: 'New', shipping: 0 },
    { id: 2, title: 'Walnut table seats 8', price: 900, discount: 0.1, store: 'B', condition: 'New', shipping: 20 },
    { id: 3, title: 'Oak table seats 8', price: 700, discount: 0, store: 'B', condition: 'Used', shipping: null },
  ].map((it) => ({ ...it, attrs: extractAttributes(it.title, filters) }));
  const sel = { material: ['oak'] };
  assert.deepEqual(applyFilters(items, filters, sel).map((i) => i.id), [1, 3]);
  assert.deepEqual(applyFilters(items, filters, sel, { freeShipping: true }).map((i) => i.id), [1]);
  assert.deepEqual(applyFilters(items, filters, sel, { minDiscount: 0.25 }).map((i) => i.id), [1]);
  assert.deepEqual(applyFilters(items, filters, { seats: ['7-8'] }, { maxPrice: 800 }).map((i) => i.id), [3]);
  const counts = facetCounts(items, filters, sel);
  assert.equal(counts.material.walnut, 1, 'a filter ignores its own selection when counting');
  assert.equal(counts.seats['7-8'], 1);
  assert.deepEqual(counts.store, { A: 1, B: 1 });
});

test('demo search end to end', () => {
  const r = demoSearch('oak dining table for 6-8 people');
  assert.equal(r.mode, 'demo');
  assert.equal(r.category, 'Dining tables');
  assert.deepEqual(r.selected, { seats: ['5-6', '7-8'], material: ['oak'] });
  assert.ok(r.items.length > 5);
  assert.ok(r.items.every((i) => typeof i.discount === 'number' && Array.isArray(i.flags)));
  assert.equal(demoSearch('zzzz qqqq').items.length, 0);
});
