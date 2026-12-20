// Best Buy Products API (https://developer.bestbuy.com). Free API key; US only.
// Best Buy reports regular and sale prices directly, so discounts are reliable.
import { toNumber, normalizeCondition } from '../../shared/text.js';

export const id = 'bestbuy';
export const label = 'Best Buy';
export const isConfigured = (cfg) => Boolean(cfg.bestbuyKey);

const FIELDS = [
  'sku', 'name', 'salePrice', 'regularPrice', 'onSale', 'url', 'image', 'thumbnailImage',
  'customerReviewAverage', 'customerReviewCount', 'freeShipping', 'shippingCost', 'condition', 'shortDescription',
].join(',');

export async function search(query, cfg, { signal, fetch = globalThis.fetch } = {}) {
  const words = query.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return [];
  const expr = words.map((w) => `search=${encodeURIComponent(w)}`).join('&');
  const url = new URL(`https://api.bestbuy.com/v1/products((${expr}))`);
  url.search = new URLSearchParams({ apiKey: cfg.bestbuyKey, format: 'json', pageSize: '50', show: FIELDS });
  const res = await fetch(url, { signal });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message || `Best Buy HTTP ${res.status}`);
  return normalize(json);
}

export function normalize(json) {
  return (json.products ?? [])
    .map((r) => ({
      id: `bestbuy:${r.sku}`,
      source: id,
      title: r.name,
      url: r.url ?? null,
      image: r.image ?? r.thumbnailImage ?? null,
      store: 'Best Buy',
      price: toNumber(r.salePrice),
      was: toNumber(r.regularPrice),
      currency: 'USD',
      condition: normalizeCondition(r.condition),
      shipping: r.freeShipping ? 0 : toNumber(r.shippingCost),
      rating: toNumber(r.customerReviewAverage),
      reviews: toNumber(r.customerReviewCount),
      description: r.shortDescription ?? '',
    }))
    .filter((it) => it.title && it.price > 0);
}
