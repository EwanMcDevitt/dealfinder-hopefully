// The steps every search goes through after listings are collected, shared by
// the server and the browser-only demo:
//   1. understand the query (category, filters, filters the query already implies)
//   2. tag each listing with filter attributes
//   3. drop listings that aren't the product searched for
//   4. compute discounts and flag suspicious ones
import { CATEGORIES } from './categories.js';
import { norm, hasKeyword, cleanQuery } from './text.js';
import { extractAttributes, selectionsFromQuery, genericFilters, itemText } from './filters.js';
import { annotateDeals } from './deals.js';

export function detectCategory(query) {
  const n = norm(query);
  let best = null;
  let bestLen = 0;
  for (const c of CATEGORIES) {
    for (const m of c.match) {
      if (m.length > bestLen && hasKeyword(n, m)) {
        best = c;
        bestLen = m.length;
      }
    }
  }
  return best;
}

// Rule-based understanding: used when Claude isn't configured or fails.
export function heuristicUnderstand(query) {
  const cat = detectCategory(query);
  const filters = cat ? cat.filters : [];
  return {
    source: 'rules',
    isProduct: true,
    category: cat?.label ?? null,
    categoryId: cat?.id ?? null,
    searchQuery: cleanQuery(query),
    filters,
    selected: selectionsFromQuery(query, filters),
  };
}

// attrs: optional Map(itemId -> attrs) from Claude; notMatching: optional Set of item ids to drop.
export function finalizeResults({ items, understanding, attrs, notMatching }) {
  let filters = understanding.filters ?? [];
  const kept = notMatching?.size ? items.filter((it) => !notMatching.has(it.id)) : [...items];
  if (!filters.length) {
    const g = genericFilters(kept);
    if (g) filters = [g];
  }
  for (const it of kept) it.attrs = attrs?.get(it.id) ?? extractAttributes(itemText(it), filters);
  annotateDeals(kept);

  // Keep only pre-selections that some listing can actually satisfy; otherwise
  // a filter we couldn't read from the listings would hide everything.
  const selected = {};
  for (const [fid, values] of Object.entries(understanding.selected ?? {})) {
    if (filters.some((f) => f.id === fid) && kept.some((it) => it.attrs?.[fid] != null)) selected[fid] = values;
  }
  return { filters, selected, items: kept, hidden: items.length - kept.length };
}

// Dedupe listings that are the same offer coming back from two sources.
export function mergeListings(lists) {
  const seen = new Set();
  const out = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  // Interleave sources so "Best match" order doesn't favour one store.
  for (let i = 0; i < max; i++) {
    for (const list of lists) {
      const it = list[i];
      if (!it) continue;
      const key = it.url ? `u:${it.url}` : `t:${norm(it.title).trim()}|${it.store}|${it.price}`;
      if (seen.has(key)) continue;
      seen.add(key);
      it.rank = out.length;
      out.push(it);
    }
  }
  return out;
}

export function buildResponse({ query, understanding, result, sources, mode, ai, tookMs }) {
  return {
    query,
    searchQuery: understanding.searchQuery,
    isProduct: understanding.isProduct !== false,
    category: understanding.category,
    categoryId: understanding.categoryId ?? null,
    filters: result.filters,
    selected: result.selected,
    items: result.items,
    hidden: result.hidden,
    sources,
    mode,
    ai,
    tookMs: Math.round(tookMs),
  };
}
