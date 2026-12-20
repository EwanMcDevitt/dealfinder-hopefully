// Google Shopping results through SerpAPI (https://serpapi.com/google-shopping-api).
// Google Shopping aggregates thousands of retailers, so this is the source that
// comes closest to "searching the whole internet" for products.
import { toNumber, normalizeCondition } from '../../shared/text.js';

export const id = 'google';
export const label = 'Google Shopping';
export const isConfigured = (cfg) => Boolean(cfg.serpapiKey);

export async function search(query, cfg, { signal, fetch = globalThis.fetch } = {}) {
  const url = new URL('https://serpapi.com/search.json');
  url.search = new URLSearchParams({
    engine: 'google_shopping',
    q: query,
    gl: cfg.country,
    hl: 'en',
    api_key: cfg.serpapiKey,
  });
  const res = await fetch(url, { signal });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(json.error || `SerpAPI HTTP ${res.status}`);
  return normalize(json, cfg);
}

function shippingCost(delivery) {
  if (!delivery) return null;
  const t = String(delivery).toLowerCase();
  if (t.includes('free')) return 0;
  return toNumber(t);
}

export function normalize(json, cfg = {}) {
  const rows = [
    ...(json.shopping_results ?? []),
    ...(json.inline_shopping_results ?? []),
    ...(json.categorized_shopping_results ?? []).flatMap((c) => c.shopping_results ?? []),
  ];
  return rows
    .map((r, i) => {
      const price = toNumber(r.extracted_price ?? r.price);
      return {
        id: `google:${r.product_id ?? r.position ?? i}:${price}`,
        source: id,
        title: r.title,
        url: r.link ?? r.product_link ?? null,
        image: r.thumbnail ?? r.serpapi_thumbnail ?? null,
        store: r.source ?? 'Google Shopping',
        price,
        was: toNumber(r.extracted_old_price ?? r.old_price),
        currency: cfg.currency ?? 'USD',
        condition: normalizeCondition(r.second_hand_condition),
        shipping: shippingCost(r.delivery),
        rating: toNumber(r.rating),
        reviews: toNumber(r.reviews),
        description: [r.snippet, ...(r.extensions ?? [])].filter(Boolean).join(' · '),
      };
    })
    .filter((it) => it.title && it.price > 0);
}
