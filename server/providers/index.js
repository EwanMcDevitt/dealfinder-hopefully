// Store sources. To add one (Walmart, an affiliate network feed, ...), copy a
// provider file, export { id, label, isConfigured, search }, and list it here.
import * as serpapi from './serpapi.js';
import * as ebay from './ebay.js';
import * as bestbuy from './bestbuy.js';
import * as demo from './demo.js';

export const LIVE_PROVIDERS = [serpapi, ebay, bestbuy];

export function activeProviders(cfg) {
  const live = LIVE_PROVIDERS.filter((p) => p.isConfigured(cfg));
  const useDemo = cfg.demo === 'on' || (cfg.demo === 'auto' && live.length === 0);
  return useDemo ? [...live, demo] : live;
}

export function providerStatus(cfg) {
  return [
    ...LIVE_PROVIDERS.map((p) => ({ id: p.id, label: p.label, configured: p.isConfigured(cfg) })),
    { id: demo.id, label: demo.label, configured: activeProviders(cfg).includes(demo) },
  ];
}
