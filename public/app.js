// DealFinder web app. Talks to the server's /api/search when one is running;
// otherwise (for example, opened as a standalone preview) it runs the same
// search pipeline in the browser against the demo catalog.
import { applyFilters, facetCounts } from './shared/filters.js';
import { sortItems, formatMoney } from './shared/deals.js';
import { escapeHtml as esc, slug } from './shared/text.js';
import { GLYPHS } from './shared/categories.js';
import { demoSearch } from './shared/demo.js';

const $ = (id) => document.getElementById(id);
const EXAMPLES = ['Oak dining table for 6-8 people', '65 inch OLED TV', 'Noise cancelling headphones', 'Queen hybrid mattress', 'Ergonomic office chair', 'Espresso machine'];
const DEMO_START = 'Oak dining table for 6-8 people';
const DISCOUNTS = [0, 0.1, 0.25, 0.4, 0.6];

const GLYPH_SVG = {
  table: '<path d="M2.5 8h19v2.5h-19zM4.5 10.5V20M19.5 10.5V20M8.5 10.5v5M15.5 10.5v5"/>',
  sofa: '<path d="M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11"/><path d="M3 12.5a2 2 0 0 1 4 0V15h10v-2.5a2 2 0 0 1 4 0V18H3zM5 18v2M19 18v2"/>',
  tv: '<rect x="2.5" y="4" width="19" height="12.5" rx="1.5"/><path d="M8 20.5h8M12 16.5v4"/>',
  laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="1.2"/><path d="M2 19h20"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5"/>',
  mattress: '<rect x="2.5" y="8.5" width="19" height="8" rx="2"/><path d="M2.5 12.5h19M5 16.5v2.5M19 16.5v2.5"/>',
  coffee: '<path d="M5 8.5h11v5.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.8a2.2 2.2 0 0 1 0 4.4H16M8.5 3.5v2.5M11.5 3.5v2.5"/>',
  chair: '<path d="M7.5 3h9L15.5 12h-7z"/><path d="M5.5 12h13M12 12v6M8 21l4-3 4 3"/>',
  tag: '<path d="M3 12.5V4.5A1.5 1.5 0 0 1 4.5 3h8L21 11.5 12.5 20z"/><circle cx="8" cy="8" r="1.6"/>',
};
const GUESS = [
  [/table/, 'table'], [/sofa|couch|sectional|loveseat/, 'sofa'], [/\btvs?\b|television/, 'tv'], [/laptop|notebook|chromebook|computer/, 'laptop'],
  [/headphone|earbud|headset/, 'headphones'], [/mattress|bed/, 'mattress'], [/coffee|espresso/, 'coffee'], [/chair/, 'chair'],
];

const state = { q: '', data: null, sel: {}, u: blankU(), sort: 'discount', demote: true, allStores: false, shown: [] };
let backend = null; // /api/status payload when a server is running
let searchSeq = 0;

function blankU() {
  return { minPrice: null, maxPrice: null, minDiscount: 0, stores: [], conditions: [], freeShipping: false };
}
const money = (n) => formatMoney(n, state.data?.items?.[0]?.currency ?? 'USD');
const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

function glyphFor(it) {
  const name = GLYPHS[it.cat] ?? GLYPHS[state.data?.categoryId];
  if (name) return name;
  const text = `${state.data?.category ?? ''} ${state.q}`.toLowerCase();
  return GUESS.find(([re]) => re.test(text))?.[1] ?? 'tag';
}
const glyph = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH_SVG[name] ?? GLYPH_SVG.tag}</svg>`;

/* ---------------- landing ---------------- */

function renderLanding() {
  $('examples').innerHTML = EXAMPLES.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('');
  let line;
  if (!backend) line = 'Preview running on a demo catalog of invented stores and prices.';
  else {
    const live = backend.sources.filter((s) => s.configured && s.id !== 'demo').map((s) => s.label);
    line = live.length
      ? `Searching ${listJoin(live)}.`
      : 'Running on the demo catalog (invented stores and prices). Add store API keys to search real listings.';
    line += backend.ai?.enabled ? ' Filters are designed by Claude for each search.' : '';
  }
  $('sources-line').textContent = line;
}

/* ---------------- search ---------------- */

async function detectBackend() {
  try {
    const r = await fetch('/api/status', { headers: { accept: 'application/json' } });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j?.sources) ? j : null;
  } catch {
    return null;
  }
}

async function fetchResults(q) {
  if (!backend) return demoSearch(q);
  const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Search failed (HTTP ${r.status})`);
  return j;
}

async function runSearch(q, { restore = null, push = true } = {}) {
  q = q.trim();
  if (!q) return;
  const seq = ++searchSeq;
  state.q = q;
  $('q').value = q;
  document.body.classList.remove('home');
  if (push) pushUrl(q);
  renderLoading();
  let data;
  try {
    data = await fetchResults(q);
  } catch (err) {
    if (seq === searchSeq) renderError(err.message);
    return;
  }
  if (seq !== searchSeq) return;
  state.data = data;
  state.sel = restore?.sel ?? structuredClone(data.selected ?? {});
  state.u = restore?.u ?? blankU();
  state.sort = restore?.sort ?? 'discount';
  state.demote = restore?.demote ?? true;
  state.allStores = false;
  $('sort').value = state.sort;
  render();
}

function goHome(push = true) {
  searchSeq++;
  state.q = '';
  state.data = null;
  $('q').value = '';
  document.body.classList.add('home');
  document.body.classList.remove('sheet');
  if (push) pushUrl('');
  $('q').focus();
}

function pushUrl(q) {
  if (!backend) return; // standalone previews keep their URL as is
  const search = q ? `?q=${encodeURIComponent(q)}` : '';
  if (location.search !== search) history.pushState({ q }, '', search || location.pathname);
}

/* ---------------- rendering ---------------- */

function renderLoading() {
  $('summary').innerHTML = `Searching for <b>${esc(state.q)}</b>…`;
  $('filter-groups').innerHTML = '<p class="fine">Working out the right filters…</p>';
  $('chips').innerHTML = '';
  $('notices').innerHTML = '';
  $('top-deal').innerHTML = '';
  $('sources').textContent = '';
  $('list').innerHTML = '<li class="skel"></li>'.repeat(4);
}

function renderError(message) {
  $('summary').textContent = '';
  $('filter-groups').innerHTML = '';
  $('list').innerHTML = `<li class="empty"><h3>Search failed</h3><p class="fine">${esc(message)}</p></li>`;
}

function render() {
  const d = state.data;
  if (!d) return;
  const shown = sortItems(applyFilters(d.items, d.filters, state.sel, state.u), state.sort, { demoteSuspicious: state.demote });
  state.shown = shown;
  const counts = facetCounts(d.items, d.filters, state.sel, state.u);
  keepFocus(() => renderFilters(d, counts));
  renderChips(d);
  renderNotices(d);
  renderResults(d, shown);
  const active = activeCount();
  $('summary').innerHTML =
    shown.length === d.items.length
      ? `<b>${shown.length}</b> ${shown.length === 1 ? 'listing' : 'listings'} for <b>${esc(d.query)}</b>`
      : `<b>${shown.length}</b> of ${d.items.length} listings for <b>${esc(d.query)}</b>`;
  $('open-filters').textContent = active ? `Filters (${active})` : 'Filters';
  $('show-results').textContent = `Show ${plural(shown.length, 'result')}`;
  $('clear-all').hidden = !active;
  const src = d.sources.map((s) => (s.ok ? `${s.label} (${s.count})` : `${s.label}: ${s.error}`));
  $('sources').textContent = `Searched ${src.join(' · ')} in ${d.tookMs < 1000 ? `${d.tookMs} ms` : `${(d.tookMs / 1000).toFixed(1)} s`}${d.cached ? ' (cached)' : ''}.`;
}

// Re-rendering the filter panel shouldn't steal focus from whatever was being used.
function keepFocus(fn) {
  const el = document.activeElement;
  const id = el?.id && $('filters').contains(el) ? el.id : null;
  const caret = id && el.type === 'text' ? el.selectionStart : null;
  fn();
  const again = id && $(id);
  if (again) {
    again.focus();
    if (caret != null) again.setSelectionRange(caret, caret);
  }
}

const opt = (id, kind, key, value, label, n, checked) =>
  `<label class="opt${n || checked ? '' : ' zero'}"><input type="checkbox" id="${esc(id)}" data-kind="${kind}" data-key="${esc(key)}" value="${esc(value)}"${checked ? ' checked' : ''}><span>${esc(label)}</span><span class="n">${n}</span></label>`;

function renderFilters(d, counts) {
  const parts = [];
  if (d.category) {
    const who = d.ai?.understanding === 'claude' ? 'designed by Claude' : 'built in';
    parts.push(`<p class="for">Filters for <b>${esc(d.category)}</b> · ${who}</p>`);
  }
  const features = [];
  for (const f of d.filters) {
    const c = counts[f.id] ?? {};
    if (f.type === 'boolean') {
      const on = state.sel[f.id]?.includes('yes');
      if (c.yes || on) features.push(opt(`f-${f.id}-yes`, 'dyn', f.id, 'yes', f.label, c.yes ?? 0, on));
      continue;
    }
    const rows = f.options
      .map((o) => {
        const on = state.sel[f.id]?.includes(o.value);
        const n = c[o.value] ?? 0;
        return n || on ? opt(`f-${f.id}-${slug(o.value)}`, 'dyn', f.id, o.value, o.label, n, on) : '';
      })
      .join('');
    if (rows) parts.push(`<fieldset><legend>${esc(f.label)}</legend>${rows}</fieldset>`);
  }
  if (features.length) parts.push(`<fieldset><legend>Features</legend>${features.join('')}</fieldset>`);

  parts.push(
    `<fieldset><legend>Discount</legend><div class="seg">${DISCOUNTS.map((v) => {
      const label = v ? `${v * 100}%+ (${counts.discount[v] ?? 0})` : 'Any';
      return `<label><input type="radio" name="disc" id="disc-${v * 100}" value="${v}"${state.u.minDiscount === v ? ' checked' : ''}><span>${label}</span></label>`;
    }).join('')}</div></fieldset>`,
  );
  const pv = (v) => (v == null ? '' : esc(v));
  parts.push(
    `<fieldset><legend>Price</legend><div class="price-row"><input id="pmin" type="text" inputmode="decimal" placeholder="Min" aria-label="Minimum price" value="${pv(state.u.minPrice)}"><span class="fine">to</span><input id="pmax" type="text" inputmode="decimal" placeholder="Max" aria-label="Maximum price" value="${pv(state.u.maxPrice)}"></div></fieldset>`,
  );
  parts.push(listGroup('cond', 'Condition', counts.condition, state.u.conditions, Infinity));
  parts.push(listGroup('store', 'Store', counts.store, state.u.stores, state.allStores ? Infinity : 6));
  parts.push(`<fieldset><legend>Shipping</legend>${opt('free', 'ship', 'free', 'free', 'Free shipping', counts.shipping.free, state.u.freeShipping)}</fieldset>`);
  parts.push(
    `<fieldset><legend>Deal check</legend>${opt('demote', 'trust', 'demote', 'on', 'Move suspicious discounts down', '', state.demote)}<p class="hint">When a listing's "was" price is far above what similar items sell for, its discount is probably exaggerated.</p></fieldset>`,
  );
  $('filter-groups').innerHTML = parts.join('');
}

function listGroup(kind, label, counts, selected, limit) {
  const names = [...new Set([...Object.keys(counts), ...selected])].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || a.localeCompare(b));
  if (names.length < 2 && !selected.length) return '';
  const rows = names.slice(0, limit).map((name) => opt(`${kind}-${slug(name)}`, kind, kind, name, name, counts[name] ?? 0, selected.includes(name)));
  const more = names.length > limit ? `<button type="button" class="more" id="more-stores">Show all ${names.length} stores</button>` : '';
  return `<fieldset><legend>${label}</legend>${rows.join('')}${more}</fieldset>`;
}

function activeChips(d) {
  const chips = [];
  for (const f of d.filters) {
    for (const v of state.sel[f.id] ?? []) {
      const text = f.type === 'boolean' ? f.label : `${f.label}: ${f.options.find((o) => o.value === v)?.label ?? v}`;
      chips.push({ text, kind: 'dyn', key: f.id, value: v });
    }
  }
  const u = state.u;
  if (u.minDiscount) chips.push({ text: `${u.minDiscount * 100}%+ off`, kind: 'disc' });
  if (u.minPrice != null || u.maxPrice != null) {
    const text = u.minPrice != null && u.maxPrice != null ? `${money(u.minPrice)}–${money(u.maxPrice)}` : u.minPrice != null ? `Over ${money(u.minPrice)}` : `Under ${money(u.maxPrice)}`;
    chips.push({ text, kind: 'price' });
  }
  for (const c of u.conditions) chips.push({ text: c, kind: 'cond', value: c });
  for (const s of u.stores) chips.push({ text: s, kind: 'store', value: s });
  if (u.freeShipping) chips.push({ text: 'Free shipping', kind: 'ship' });
  return chips;
}
const activeCount = () => (state.data ? activeChips(state.data).length : 0);

function renderChips(d) {
  $('chips').innerHTML = activeChips(d)
    .map(
      (c) =>
        `<button type="button" class="chip" data-kind="${c.kind}" data-key="${esc(c.key ?? '')}" data-value="${esc(c.value ?? '')}" aria-label="Remove filter ${esc(c.text)}">${esc(c.text)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>`,
    )
    .join('');
}

function renderNotices(d) {
  const n = [];
  if (d.mode === 'demo') {
    n.push(`<p class="notice">Demo data: invented stores and prices, to show how the app works.${backend ? ' Add store API keys to search real listings.' : ''}</p>`);
  }
  if (!d.isProduct) n.push('<p class="notice warn">This doesn\'t look like something you can buy. DealFinder finds discounts on products.</p>');
  const failed = d.sources.filter((s) => !s.ok);
  if (failed.length && failed.length === d.sources.length) {
    n.push(`<p class="notice warn">No store could be searched: ${esc(failed.map((s) => `${s.label} (${s.error})`).join('; '))}</p>`);
  }
  if (d.ai?.error) n.push(`<p class="notice">Claude was unavailable this time (${esc(d.ai.error)}), so built-in filters were used.</p>`);
  if (d.hidden > 0) {
    const what = d.category ? d.category.toLowerCase() : 'what you searched for';
    n.push(`<p class="notice">Left out ${plural(d.hidden, 'listing')} that weren't ${esc(what)} (accessories, parts and the like).</p>`);
  }
  $('notices').innerHTML = n.join('');
}

function thumb(it) {
  const img = safeUrl(it.image);
  return `<div class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : glyph(glyphFor(it))}</div>`;
}

function titleHtml(it) {
  const url = safeUrl(it.url);
  return url ? `<a class="title" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>` : `<span class="title">${esc(it.title)}</span>`;
}

function metaHtml(it) {
  const bits = [`<span>${esc(it.store)}${it.seller ? ` · ${esc(it.seller)}` : ''}</span>`];
  if (it.rating) bits.push(`<span>★ ${it.rating.toFixed(1)}${it.reviews ? ` (${it.reviews.toLocaleString('en-US')})` : ''}</span>`);
  if (it.shipping === 0) bits.push('<span>Free shipping</span>');
  else if (it.shipping > 0) bits.push(`<span>+${money(it.shipping)} shipping</span>`);
  if (it.condition && it.condition !== 'New') bits.push(`<span class="cond">${esc(it.condition)}</span>`);
  return `<div class="meta">${bits.join('')}</div>`;
}

function flagHtml(it) {
  if (!it.flags?.includes('inflated')) return '';
  const typical = it.typicalPrice ? `; similar listings sell for about ${money(it.typicalPrice)}` : '';
  return `<div class="flag">"Was" price looks inflated${typical}</div>`;
}

function itemHtml(it) {
  const pct = Math.round(it.discount * 100);
  const flagged = it.flags?.includes('inflated');
  const prices = it.was
    ? `<span class="was">${money(it.was)}</span><span class="save">Save ${money(it.savings)}</span>`
    : '<span class="nodisc">No sale price listed</span>';
  return `<li class="item">${thumb(it)}<div class="info">${titleHtml(it)}${metaHtml(it)}${flagHtml(it)}</div><div class="pricing">${pct ? `<span class="pct-off${flagged ? ' muted' : ''}">−${pct}%</span>` : ''}<span class="now">${money(it.price)}</span>${prices}</div></li>`;
}

function topHtml(it) {
  const url = safeUrl(it.url);
  const cta = url
    ? `<a class="cta" href="${esc(url)}" target="_blank" rel="noopener noreferrer">View deal at ${esc(it.store)} →</a>`
    : '<span class="cta off">Demo listing, no store link</span>';
  return `<article class="top"><div class="slab"><span class="lbl">Biggest discount found</span><span class="pct">${Math.round(it.discount * 100)}%</span><span class="off">off</span></div><div class="body">${thumb(it)}<div>${titleHtml(it)}${metaHtml(it)}<div class="prices"><span class="now">${money(it.price)}</span><span class="was">${money(it.was)}</span><span class="save">Save ${money(it.savings)}</span></div>${cta}</div></div></article>`;
}

function renderResults(d, shown) {
  if (!d.items.length) {
    $('top-deal').innerHTML = '';
    $('list').innerHTML = `<li class="empty"><h3>No listings found</h3><p class="fine">Try a shorter search, or a brand or product name.</p></li>`;
    return;
  }
  if (!shown.length) {
    $('top-deal').innerHTML = '';
    $('list').innerHTML = `<li class="empty"><h3>No listings match these filters</h3><p class="fine">Remove a filter to see more.</p><button type="button" class="primary" id="clear-empty">Clear all filters</button></li>`;
    return;
  }
  const first = shown[0];
  const showTop = state.sort === 'discount' && first.discount > 0 && !(state.demote && first.flags?.length);
  $('top-deal').innerHTML = showTop ? topHtml(first) : '';
  $('list').innerHTML = (showTop ? shown.slice(1) : shown).map(itemHtml).join('');
}

/* ---------------- events ---------------- */

function clearFilters() {
  state.sel = {};
  state.u = blankU();
  render();
}

function toggle(list, value, on) {
  const i = list.indexOf(value);
  if (on && i < 0) list.push(value);
  if (!on && i >= 0) list.splice(i, 1);
}

$('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('q').blur();
  runSearch($('q').value);
});
$('examples').addEventListener('click', (e) => {
  const q = e.target.closest('button')?.dataset.q;
  if (q) runSearch(q);
});
$('home-link').addEventListener('click', (e) => {
  e.preventDefault();
  goHome();
});
$('sort').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});

$('filter-groups').addEventListener('change', (e) => {
  const t = e.target;
  const kind = t.dataset.kind;
  if (kind === 'dyn') {
    const list = (state.sel[t.dataset.key] ??= []);
    toggle(list, t.value, t.checked);
    if (!list.length) delete state.sel[t.dataset.key];
  } else if (kind === 'store') toggle(state.u.stores, t.value, t.checked);
  else if (kind === 'cond') toggle(state.u.conditions, t.value, t.checked);
  else if (kind === 'ship') state.u.freeShipping = t.checked;
  else if (kind === 'trust') state.demote = t.checked;
  else if (t.name === 'disc') state.u.minDiscount = Number(t.value);
  else return;
  render();
});

let priceTimer;
$('filter-groups').addEventListener('input', (e) => {
  if (e.target.id !== 'pmin' && e.target.id !== 'pmax') return;
  clearTimeout(priceTimer);
  priceTimer = setTimeout(() => {
    const read = (id) => {
      const v = parseFloat($(id).value.replace(/[^0-9.]/g, ''));
      return Number.isFinite(v) ? v : null;
    };
    state.u.minPrice = read('pmin');
    state.u.maxPrice = read('pmax');
    render();
  }, 400);
});

$('filters').addEventListener('click', (e) => {
  if (e.target.id === 'more-stores') {
    state.allStores = true;
    render();
  }
});
$('clear-all').addEventListener('click', clearFilters);
$('main').addEventListener('click', (e) => {
  if (e.target.id === 'clear-empty') return clearFilters();
  const chip = e.target.closest('.chip');
  if (!chip) return;
  const { kind, key, value } = chip.dataset;
  if (kind === 'dyn') {
    state.sel[key] = (state.sel[key] ?? []).filter((v) => v !== value);
    if (!state.sel[key].length) delete state.sel[key];
  } else if (kind === 'disc') state.u.minDiscount = 0;
  else if (kind === 'price') Object.assign(state.u, { minPrice: null, maxPrice: null });
  else if (kind === 'cond') toggle(state.u.conditions, value, false);
  else if (kind === 'store') toggle(state.u.stores, value, false);
  else if (kind === 'ship') state.u.freeShipping = false;
  render();
});

// Broken product images fall back to the category drawing.
$('main').addEventListener(
  'error',
  (e) => {
    if (e.target.tagName === 'IMG') e.target.outerHTML = glyph(glyphFor({}));
  },
  true,
);

// Phone-sized filter sheet.
$('open-filters').addEventListener('click', () => document.body.classList.add('sheet'));
for (const id of ['close-filters', 'show-results']) $(id).addEventListener('click', () => document.body.classList.remove('sheet'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.body.classList.remove('sheet');
});

window.addEventListener('popstate', () => {
  const q = new URLSearchParams(location.search).get('q');
  if (q) runSearch(q, { push: false });
  else goHome(false);
});

// Copy-as-table export of the current results (used by Claude's page viewer).
addEventListener('claude:export', (e) =>
  e.detail.setRows(
    '#list',
    state.shown.map((it) => ({
      Product: it.title,
      Store: it.store,
      Price: money(it.price),
      'Regular price': it.was ? money(it.was) : '',
      Discount: it.discount ? `${Math.round(it.discount * 100)}%` : '',
      Condition: it.condition,
      Note: it.flags?.includes('inflated') ? '"Was" price looks inflated' : '',
      Link: safeUrl(it.url) ?? '',
    })),
  ),
);

/* ---------------- start ---------------- */

const hot = self.claude?.hot;
hot?.snapshot?.(() => (state.q ? { q: state.q, sel: state.sel, u: state.u, sort: state.sort, demote: state.demote } : {}));

async function start(saved = {}) {
  backend = await detectBackend();
  renderLanding();
  const urlQ = backend ? new URLSearchParams(location.search).get('q') : null;
  const q = saved?.q || urlQ || (backend ? '' : DEMO_START);
  if (q) runSearch(q, { restore: saved?.q ? saved : null, push: false });
  else $('q').focus();
}
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
