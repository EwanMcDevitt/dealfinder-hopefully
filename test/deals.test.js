import { test } from 'node:test';
import assert from 'node:assert/strict';
import { annotateDeals, sortItems } from '../shared/deals.js';

const item = (id, price, was, extra = {}) => ({ id, title: id, price, was, condition: 'New', rank: 0, ...extra });

test('discount and savings come from the was price', () => {
  const [a, b, c] = annotateDeals([item('a', 60, 100), item('b', 50, null), item('c', 120, 100)]).items;
  assert.equal(a.discount, 0.4);
  assert.equal(a.savings, 40);
  assert.equal(b.discount, 0);
  assert.equal(c.discount, 0, 'a was price below the current price is ignored');
  assert.equal(c.was, null);
});

test('a was price far above what similar listings claim is flagged', () => {
  const items = [
    item('fair1', 700, 1000), item('fair2', 800, 1100), item('fair3', 650, 900), item('fair4', 900, null),
    item('fair5', 750, 1000), item('inflated', 950, 5000),
  ];
  annotateDeals(items);
  assert.deepEqual(items.find((i) => i.id === 'inflated').flags, ['inflated']);
  assert.ok(items.filter((i) => i.id !== 'inflated').every((i) => i.flags.length === 0));
  assert.ok(items.find((i) => i.id === 'inflated').typicalPrice > 0);
});

test('a near-total discount on a new item is flagged even with few listings', () => {
  const [x, used] = annotateDeals([item('x', 39, 299), item('used', 30, 299, { condition: 'Used' })]).items;
  assert.deepEqual(x.flags, ['inflated']);
  assert.deepEqual(used.flags, [], 'used items can legitimately be far below the new price');
});

test('sorting puts trustworthy discounts first, then flagged ones, then no discount', () => {
  const items = annotateDeals([
    item('none', 10, null, { rank: 0 }),
    item('small', 90, 100, { rank: 1 }),
    item('big', 50, 100, { rank: 2 }),
    item('fake', 20, 1000, { rank: 3 }),
  ]).items;
  assert.deepEqual(sortItems(items, 'discount').map((i) => i.id), ['big', 'small', 'fake', 'none']);
  assert.deepEqual(sortItems(items, 'discount', { demoteSuspicious: false }).map((i) => i.id), ['fake', 'big', 'small', 'none']);
  assert.deepEqual(sortItems(items, 'price').map((i) => i.id), ['none', 'fake', 'big', 'small']);
  assert.deepEqual(sortItems(items, 'relevance').map((i) => i.id), ['none', 'small', 'big', 'fake']);
});
