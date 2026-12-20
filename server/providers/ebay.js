// eBay Browse API (https://developer.ebay.com/api-docs/buy/browse/overview.html).
// Free with an eBay developer account. Uses an application token (client credentials).
import { toNumber, normalizeCondition } from '../../shared/text.js';

export const id = 'ebay';
export const label = 'eBay';
export const isConfigured = (cfg) => Boolean(cfg.ebayClientId && cfg.ebayClientSecret);

const host = (cfg) => (cfg.ebayEnv === 'sandbox' ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com');

let token = null; // { value, expires, key }

async function getToken(cfg, fetch, signal) {
  const key = `${cfg.ebayEnv}:${cfg.ebayClientId}`;
  if (token && token.key === key && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${cfg.ebayClientId}:${cfg.ebayClientSecret}`).toString('base64');
  const res = await fetch(`${host(cfg)}/identity/v1/oauth2/token`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${basic}` },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error(json.error_description || `eBay token HTTP ${res.status}`);
  token = { value: json.access_token, expires: Date.now() + (json.expires_in ?? 7200) * 1000, key };
  return token.value;
}

export async function search(query, cfg, { signal, fetch = globalThis.fetch } = {}) {
  const bearer = await getToken(cfg, fetch, signal);
  const url = new URL(`${host(cfg)}/buy/browse/v1/item_summary/search`);
  url.search = new URLSearchParams({
    q: query,
    limit: '50',
    // Fixed-price listings only: an auction's price is just the current bid.
    filter: 'buyingOptions:{FIXED_PRICE}',
  });
  const res = await fetch(url, {
    signal,
    headers: { Authorization: `Bearer ${bearer}`, 'X-EBAY-C-MARKETPLACE-ID': cfg.ebayMarketplace },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.errors?.[0]?.message || `eBay HTTP ${res.status}`);
  return normalize(json);
}

export function normalize(json) {
  return (json.itemSummaries ?? [])
    .map((r) => {
      const ship = r.shippingOptions?.[0];
      return {
        id: `ebay:${r.itemId}`,
        source: id,
        title: r.title,
        url: r.itemAffiliateWebUrl ?? r.itemWebUrl ?? null,
        image: r.image?.imageUrl ?? r.thumbnailImages?.[0]?.imageUrl ?? null,
        store: 'eBay',
        seller: r.seller?.username ?? null,
        price: toNumber(r.price?.value),
        was: toNumber(r.marketingPrice?.originalPrice?.value),
        currency: r.price?.currency ?? 'USD',
        condition: normalizeCondition(r.condition),
        shipping: ship?.shippingCostType === 'CALCULATED' ? null : toNumber(ship?.shippingCost?.value),
        rating: null,
        reviews: null,
        description: r.shortDescription ?? '',
      };
    })
    .filter((it) => it.title && it.price > 0);
}
