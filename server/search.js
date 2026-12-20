// One search, end to end:
//   - store sources are queried in parallel, at the same time as Claude designs the filters
//   - Claude (or keyword rules) tags every listing with filter values
//   - listings are merged, deduped, discount-checked and returned
import { heuristicUnderstand, finalizeResults, mergeListings, buildResponse } from '../shared/pipeline.js';

export class UserError extends Error {}

export class TtlCache {
  constructor(ms, max = 200) {
    this.ms = ms;
    this.max = max;
    this.map = new Map();
  }
  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }
  set(key, value) {
    if (this.ms <= 0) return;
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { value, expires: Date.now() + this.ms });
  }
}

// Error text that is safe to show in the browser (never leaks a key in a URL).
export const safeMessage = (err) =>
  String(err?.message || err || 'Unknown error')
    .replace(/(api_?key|apikey|token)=[^&\s]+/gi, '$1=***')
    .slice(0, 200);

async function runProvider(p, query, cfg) {
  const t0 = performance.now();
  const status = { id: p.id, label: p.label };
  try {
    const items = await p.search(query, cfg, { signal: AbortSignal.timeout(cfg.timeoutMs) });
    return { items, status: { ...status, ok: true, count: items.length, ms: Math.round(performance.now() - t0) } };
  } catch (err) {
    const error = err?.name === 'TimeoutError' ? `No answer within ${cfg.timeoutMs / 1000}s` : safeMessage(err);
    return { items: [], status: { ...status, ok: false, count: 0, ms: Math.round(performance.now() - t0), error } };
  }
}

export function createSearch({ cfg, providers, ai = null, cache = new TtlCache(cfg.cacheMinutes * 60_000) }) {
  return async function search(rawQuery) {
    const query = String(rawQuery ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!query) throw new UserError('Type something to search for.');
    const key = query.toLowerCase();
    const cached = cache.get(key);
    if (cached) return { ...cached, cached: true };

    const t0 = performance.now();
    const rules = heuristicUnderstand(query);
    const aiInfo = { understanding: 'rules', extraction: 'keywords' };
    const note = (err) => (aiInfo.error ??= safeMessage(err));

    const [smart, results] = await Promise.all([
      ai ? ai.understand(query).catch((err) => (note(err), null)) : null,
      Promise.all(providers.map((p) => runProvider(p, rules.searchQuery, cfg))),
    ]);
    const understanding = smart ?? rules;
    if (smart) aiInfo.understanding = 'claude';

    const items = mergeListings(results.map((r) => r.items));
    let attrs;
    let notMatching;
    if (ai && items.length) {
      try {
        ({ attrs, notMatching } = await ai.extract(query, understanding, items));
        aiInfo.extraction = 'claude';
      } catch (err) {
        note(err);
      }
    }

    const result = finalizeResults({ items, understanding, attrs, notMatching });
    const response = buildResponse({
      query,
      understanding,
      result,
      sources: results.map((r) => r.status),
      mode: providers.some((p) => p.id !== 'demo') ? 'live' : 'demo',
      ai: aiInfo,
      tookMs: performance.now() - t0,
    });
    if (results.some((r) => r.status.ok)) cache.set(key, response);
    return response;
  };
}
