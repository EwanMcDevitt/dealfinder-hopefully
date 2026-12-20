// Claude: designs the filters for whatever was searched, and reads each
// listing to tag it with those filter values (and to drop listings that
// aren't the product, like covers or replacement parts).
//
// Both calls return JSON constrained by a fixed schema (structured outputs),
// so the reply always parses. Fixed schemas are compiled once and cached by the
// API, which keeps repeat calls fast.
import Anthropic from '@anthropic-ai/sdk';
import { slug } from '../shared/text.js';

const RESERVED = new Set(['price', 'discount', 'store', 'condition', 'shipping', 'rating']);
const nullableNumber = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const strings = { type: 'array', items: { type: 'string' } };
const ints = { type: 'array', items: { type: 'integer' } };
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

const UNDERSTAND_SCHEMA = obj({
  is_product: { type: 'boolean' },
  category: { type: 'string' },
  search_query: { type: 'string' },
  filters: {
    type: 'array',
    items: obj({
      id: { type: 'string' },
      label: { type: 'string' },
      kind: { type: 'string', enum: ['options', 'number', 'boolean'] },
      unit: { type: 'string' },
      keywords: strings,
      options: {
        type: 'array',
        items: obj({ value: { type: 'string' }, label: { type: 'string' }, keywords: strings, min: nullableNumber, max: nullableNumber }),
      },
    }),
  },
  selected: { type: 'array', items: obj({ filter: { type: 'string' }, values: strings }) },
});

const EXTRACT_SCHEMA = obj({
  options: { type: 'array', items: obj({ filter: { type: 'string' }, value: { type: 'string' }, items: ints }) },
  numbers: { type: 'array', items: obj({ filter: { type: 'string' }, item: { type: 'integer' }, low: { type: 'number' }, high: { type: 'number' } }) },
  flags: { type: 'array', items: obj({ filter: { type: 'string' }, items: ints }) },
  not_matching: ints,
});

const UNDERSTAND_SYSTEM = `You set up search filters for a discount-finding shopping app. Shoppers type what they want to buy; the app gathers listings from online stores and ranks them by discount.

For the shopper's search, return:
- is_product: true if it is something people buy online (a product, or a bookable service such as car rental); false otherwise.
- category: a short plural name for what they are shopping for, such as "Dining tables".
- search_query: a concise keyword query for store search engines. Keep the product type, brand, model and key material; drop filler words and the sizes or capacities that the filters cover. Under 8 words.
- filters: the 3 to 6 attributes shoppers most often use to narrow down this kind of product, most important first. For dining tables: seating capacity, material, shape, extendable, style. For TVs: screen size, display type, resolution. Leave out price, discount, store, condition, shipping and rating; the app always has those.
  - kind "options": 3 to 10 values a listing title might mention. Give each value lowercase keywords that spot it in a title, including synonyms and abbreviations ("anc" for noise cancelling). Set min and max to null.
  - kind "number": a measurable quantity (seats, screen inches, GB of memory). Give 3 to 6 non-overlapping ranges as options with min and max (null for an open end), labelled like "7–8 people", and the unit. Keywords may be empty.
  - kind "boolean": a yes/no feature, with keywords. Options empty.
  Use short lowercase ids and values (letters, digits, hyphens).
- selected: values the shopper's own words already ask for, using the exact filter ids and values you gave. "Seats 6-8" selects every seating range that overlaps 6 to 8; "oak" selects oak; a boolean is selected with the value "yes". Empty if they asked for nothing specific.`;

const EXTRACT_SYSTEM = `You tag product listings for a shopping app's filters. You get the shopper's search, the filters with their allowed values, and numbered listings.

Use only what each listing's title and details state or clearly imply: "7-piece dining set" means a table that seats 6; "ANC" means noise cancelling; "white oak" is oak. When a listing doesn't say, leave it out of that filter rather than guessing.
- options: for each filter value, the numbers of the listings it applies to. A listing can have several values.
- numbers: for number filters, each listing's value in the filter's unit; low equals high for a single value ("seats 8" is 8 to 8, "seats 6-8" is 6 to 8).
- flags: for boolean filters, the numbers of the listings that have the feature.
- not_matching: the numbers of listings that are not the kind of product searched for, such as accessories, replacement parts, covers or unrelated items.`;

const cleanWords = (arr) => [...new Set((arr ?? []).map((k) => String(k).toLowerCase().trim()).filter(Boolean))].slice(0, 12);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Turn Claude's filter design into the app's filter shape, dropping anything malformed.
export function toFilters(raw) {
  const out = [];
  const ids = new Set();
  for (const f of raw?.filters ?? []) {
    const id = slug(f.id || f.label);
    if (ids.has(id) || RESERVED.has(id)) continue;
    const label = String(f.label || id).slice(0, 40);
    let filter = null;
    if (f.kind === 'boolean') {
      filter = { id, label, type: 'boolean', keywords: cleanWords(f.keywords) };
    } else {
      const seen = new Set();
      const options = (f.options ?? [])
        .map((o) => ({ value: slug(o.value || o.label), label: String(o.label || o.value).slice(0, 40), keywords: cleanWords(o.keywords), min: num(o.min), max: num(o.max) }))
        .filter((o) => !seen.has(o.value) && seen.add(o.value))
        .slice(0, 12);
      if (options.length < 2) continue;
      if (f.kind === 'number') {
        if (!options.every((o) => o.min != null || o.max != null)) continue;
        filter = { id, label, type: 'options', numeric: true, unit: f.unit || '', options };
      } else {
        filter = { id, label, type: 'options', options: options.map(({ min, max, ...o }) => o) };
      }
    }
    ids.add(id);
    out.push(filter);
    if (out.length >= 6) break;
  }
  return out;
}

export function toSelected(raw, filters) {
  const sel = {};
  for (const s of raw?.selected ?? []) {
    const f = filters.find((x) => x.id === slug(s.filter));
    if (!f) continue;
    const values = f.type === 'boolean' ? ['yes'] : (s.values ?? []).map(slug).filter((v) => f.options.some((o) => o.value === v));
    if (values.length) sel[f.id] = [...new Set(values)];
  }
  return sel;
}

// Apply one extraction reply to a chunk of listings.
export function readExtraction(raw, chunk, filters, attrs, notMatching) {
  const byId = Object.fromEntries(filters.map((f) => [f.id, f]));
  const at = (n) => (Number.isInteger(n) && n >= 0 && n < chunk.length ? attrs.get(chunk[n].id) : null);
  for (const o of raw?.options ?? []) {
    const f = byId[slug(o.filter)];
    const value = slug(o.value);
    if (!f || f.type !== 'options' || f.numeric || !f.options.some((x) => x.value === value)) continue;
    for (const n of o.items ?? []) {
      const a = at(n);
      if (a) a[f.id] = [...new Set([...(a[f.id] ?? []), value])];
    }
  }
  for (const r of raw?.numbers ?? []) {
    const f = byId[slug(r.filter)];
    const a = at(r.item);
    if (!f?.numeric || !a || !Number.isFinite(r.low) || !Number.isFinite(r.high)) continue;
    a[f.id] = [Math.min(r.low, r.high), Math.max(r.low, r.high)];
  }
  for (const r of raw?.flags ?? []) {
    const f = byId[slug(r.filter)];
    if (f?.type !== 'boolean') continue;
    for (const n of r.items ?? []) {
      const a = at(n);
      if (a) a[f.id] = true;
    }
  }
  for (const n of raw?.not_matching ?? []) if (at(n)) notMatching.add(chunk[n].id);
}

export function createAI(cfg, { client } = {}) {
  if (!cfg.aiEnabled) return null;
  const anthropic = client ?? new Anthropic({ maxRetries: 1, timeout: cfg.aiTimeoutMs });
  // Server-side fallback re-runs a declined request on another model; only some models take it.
  const canFallback = /^claude-(opus-5|sonnet-5-5|fable-5|mythos-5)/.test(cfg.claudeModel);

  async function ask(system, payload, schema) {
    const params = {
      model: cfg.claudeModel,
      max_tokens: 16000,
      system,
      messages: [{ role: 'user', content: JSON.stringify(payload) }],
      output_config: { ...(cfg.claudeEffort ? { effort: cfg.claudeEffort } : {}), format: { type: 'json_schema', schema } },
    };
    const res = canFallback
      ? await anthropic.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await anthropic.messages.create(params);
    if (res.stop_reason === 'refusal') throw new Error('Claude declined to answer');
    if (res.stop_reason === 'max_tokens') throw new Error('Claude ran out of output room');
    const text = res.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');
    return JSON.parse(text);
  }

  return {
    model: cfg.claudeModel,

    async understand(query) {
      const raw = await ask(UNDERSTAND_SYSTEM, { search: query }, UNDERSTAND_SCHEMA);
      const filters = toFilters(raw);
      return {
        source: 'claude',
        isProduct: raw.is_product !== false,
        category: String(raw.category || '').slice(0, 60) || null,
        categoryId: null,
        searchQuery: String(raw.search_query || query).slice(0, 120),
        filters,
        selected: toSelected(raw, filters),
      };
    },

    // Returns { attrs: Map(itemId -> attrs), notMatching: Set(itemId) }.
    // Listings are sent in parallel chunks to keep latency down; a chunk that
    // fails is simply left out of `attrs`, and keyword matching covers it.
    async extract(query, understanding, items) {
      const filters = understanding.filters;
      const compactFilters = filters.map((f) => ({
        id: f.id,
        kind: f.type === 'boolean' ? 'boolean' : f.numeric ? 'number' : 'options',
        unit: f.unit || undefined,
        values: f.type === 'boolean' ? undefined : f.options.map((o) => o.value),
      }));
      const attrs = new Map();
      const notMatching = new Set();
      const list = items.slice(0, cfg.aiMaxListings);
      const chunks = [];
      for (let i = 0; i < list.length; i += 40) chunks.push(list.slice(i, i + 40));
      const results = await Promise.allSettled(
        chunks.map(async (chunk) => {
          const raw = await ask(
            EXTRACT_SYSTEM,
            {
              search: query,
              category: understanding.category,
              filters: compactFilters,
              listings: chunk.map((it, n) => ({ n, title: it.title, details: it.description ? it.description.slice(0, 240) : undefined })),
            },
            EXTRACT_SCHEMA,
          );
          for (const it of chunk) attrs.set(it.id, {});
          readExtraction(raw, chunk, filters, attrs, notMatching);
        }),
      );
      const failed = results.find((r) => r.status === 'rejected');
      if (failed && attrs.size === 0) throw failed.reason;
      return { attrs, notMatching };
    },
  };
}
