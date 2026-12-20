// Discount maths and ranking.
//
// A listing's discount is how far its current price sits below the "was" /
// list price the store shows. Stores sometimes inflate that list price to make
// a discount look bigger, so we compare each claimed list price with what the
// other listings in the same search actually sell for, and flag the ones that
// don't add up. Flagged listings are moved below trustworthy deals by default.

export const FLAG_TEXT = {
  inflated: 'The "was" price looks inflated compared with similar listings',
};

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// Adds discount, savings and flags to every item (mutates and returns them).
export function annotateDeals(items) {
  const sorted = (arr) => arr.filter((p) => p > 0).sort((a, b) => a - b);
  const prices = sorted(items.map((i) => i.price));
  // What listings in this search claim as their regular price (or charge, if not on sale).
  const listPrices = sorted(items.map((i) => (i.was > i.price ? i.was : i.price)));
  const stats =
    prices.length >= 6 ? { median: quantile(prices, 0.5), listP75: quantile(listPrices, 0.75), count: prices.length } : null;

  for (const it of items) {
    const was = it.was && it.was > it.price ? it.was : null;
    it.was = was;
    it.discount = was ? (was - it.price) / was : 0;
    it.savings = was ? was - it.price : 0;
    it.flags = [];
    if (was) {
      const farAboveMarket = stats && was > 2.5 * stats.listP75 && it.discount >= 0.5;
      const tooGoodToBeTrue = it.discount >= 0.85 && it.condition === 'New';
      if (farAboveMarket || tooGoodToBeTrue) {
        it.flags.push('inflated');
        if (stats) it.typicalPrice = Math.round(stats.median);
      }
    }
  }
  return { items, stats };
}

export const SORTS = {
  discount: 'Biggest % off',
  savings: 'Biggest $ off',
  price: 'Lowest price',
  relevance: 'Best match',
};

// Sorts a copy. `demoteSuspicious` moves flagged discounts below trustworthy ones.
export function sortItems(items, mode = 'discount', { demoteSuspicious = true } = {}) {
  const tier = (it) => {
    if (!it.discount) return 2;
    if (demoteSuspicious && it.flags?.length) return 1;
    return 0;
  };
  const byRank = (a, b) => (a.rank ?? 0) - (b.rank ?? 0);
  const cmp = {
    discount: (a, b) => tier(a) - tier(b) || b.discount - a.discount || b.savings - a.savings || a.price - b.price,
    savings: (a, b) => tier(a) - tier(b) || b.savings - a.savings || b.discount - a.discount,
    price: (a, b) => a.price - b.price,
    relevance: byRank,
  }[mode] ?? byRank;
  return [...items].sort((a, b) => cmp(a, b) || byRank(a, b));
}

export function formatMoney(n, currency = 'USD') {
  if (n == null || !Number.isFinite(n)) return '';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: n >= 100 ? 0 : 2,
      minimumFractionDigits: n >= 100 ? 0 : 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}
