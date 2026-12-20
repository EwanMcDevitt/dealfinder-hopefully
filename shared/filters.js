// Filter engine: read attributes out of listing text, apply selections, count facets.
import { norm, hasKeyword } from './text.js';
import { COLOR_FILTER } from './categories.js';

export const itemText = (it) => `${it.title ?? ''} ${it.description ?? ''}`;

const optionKeywords = (o) => (o.keywords?.length ? o.keywords : [o.label, o.value]);

// Numeric value (or range) found in raw text using a filter's patterns. Returns [lo, hi] or undefined.
export function extractNumber(rawLower, filter) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of filter.patterns ?? []) {
    const spec = typeof p === 'string' ? { re: p } : p;
    let re;
    try {
      re = new RegExp(spec.re, 'gi');
    } catch {
      continue;
    }
    for (const m of rawLower.matchAll(re)) {
      const nums = spec.value != null ? [spec.value] : m.slice(1).filter(Boolean).map((n) => Number(n) * (spec.scale ?? 1));
      for (const n of nums) {
        if (!Number.isFinite(n)) continue;
        if (filter.range && (n < filter.range[0] || n > filter.range[1])) continue;
        lo = Math.min(lo, n);
        hi = Math.max(hi, n);
      }
    }
  }
  return lo <= hi ? [lo, hi] : undefined;
}

// Attribute values for one piece of text, keyed by filter id.
//   options  -> array of option values      boolean -> true
//   numeric  -> [low, high]                 unknown -> key absent
export function extractAttributes(text, filters) {
  const n = norm(text);
  const raw = String(text ?? '').toLowerCase();
  const attrs = {};
  for (const f of filters) {
    if (f.type === 'boolean') {
      if ((f.keywords ?? [f.label]).some((k) => hasKeyword(n, k))) attrs[f.id] = true;
    } else if (f.numeric) {
      const r = extractNumber(raw, f);
      if (r) attrs[f.id] = r;
    } else {
      const vals = (f.options ?? [])
        .filter((o) => optionKeywords(o).some((k) => hasKeyword(n, k)) && !(o.not ?? []).some((k) => hasKeyword(n, k)))
        .map((o) => o.value);
      if (vals.length) attrs[f.id] = vals;
    }
  }
  return attrs;
}

export const overlaps = (range, o) => range[0] <= (o.max ?? Infinity) && range[1] >= (o.min ?? -Infinity);

// Filters the shopper's own words already ask for ("for 6-8 people", "oak").
export function selectionsFromQuery(query, filters) {
  const attrs = extractAttributes(query, filters);
  const sel = {};
  for (const f of filters) {
    const a = attrs[f.id];
    if (a == null) continue;
    if (f.type === 'boolean') sel[f.id] = ['yes'];
    else if (f.numeric) {
      const vals = f.options.filter((o) => overlaps(a, o)).map((o) => o.value);
      if (vals.length) sel[f.id] = vals;
    } else sel[f.id] = a;
  }
  return sel;
}

export function matchFilter(item, f, values) {
  if (!values?.length) return true;
  const a = item.attrs?.[f.id];
  if (a == null) return false;
  if (f.type === 'boolean') return a === true;
  if (f.numeric) return f.options.some((o) => values.includes(o.value) && overlaps(a, o));
  return a.some((v) => values.includes(v));
}

// Universal filters every search gets: price, discount, store, condition, shipping.
export function matchUniversal(it, u = {}, skip) {
  if (skip !== 'price') {
    if (u.minPrice != null && it.price < u.minPrice) return false;
    if (u.maxPrice != null && it.price > u.maxPrice) return false;
  }
  if (skip !== 'discount' && u.minDiscount && !(it.discount >= u.minDiscount)) return false;
  if (skip !== 'store' && u.stores?.length && !u.stores.includes(it.store)) return false;
  if (skip !== 'condition' && u.conditions?.length && !u.conditions.includes(it.condition)) return false;
  if (skip !== 'shipping' && u.freeShipping && it.shipping !== 0) return false;
  return true;
}

// `sel` maps filter id -> selected values. `skip` leaves one filter out (for facet counts).
export function applyFilters(items, filters, sel = {}, u = {}, skip) {
  return items.filter((it) => matchUniversal(it, u, skip) && filters.every((f) => f.id === skip || matchFilter(it, f, sel[f.id])));
}

// How many results each option would have, given every *other* active filter.
export function facetCounts(items, filters, sel = {}, u = {}) {
  const out = {};
  for (const f of filters) {
    const pool = applyFilters(items, filters, sel, u, f.id);
    const counts = {};
    const values = f.type === 'boolean' ? ['yes'] : f.options.map((o) => o.value);
    for (const v of values) counts[v] = pool.filter((it) => matchFilter(it, f, [v])).length;
    out[f.id] = counts;
  }
  for (const key of ['store', 'condition']) {
    const pool = applyFilters(items, filters, sel, u, key);
    const counts = {};
    for (const it of pool) counts[it[key]] = (counts[it[key]] ?? 0) + 1;
    out[key] = counts;
  }
  out.shipping = { free: applyFilters(items, filters, sel, u, 'shipping').filter((it) => it.shipping === 0).length };
  const dpool = applyFilters(items, filters, sel, u, 'discount');
  out.discount = Object.fromEntries([0.1, 0.25, 0.4, 0.6].map((d) => [d, dpool.filter((it) => it.discount >= d).length]));
  return out;
}

// When nothing is known about the category, offer a colour filter if listings mention colours.
export function genericFilters(items) {
  const counts = {};
  for (const it of items) {
    for (const v of extractAttributes(itemText(it), [COLOR_FILTER]).color ?? []) counts[v] = (counts[v] ?? 0) + 1;
  }
  const options = COLOR_FILTER.options.filter((o) => counts[o.value] >= 2);
  return options.length >= 2 ? { ...COLOR_FILTER, options } : null;
}
