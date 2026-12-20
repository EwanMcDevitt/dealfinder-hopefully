// Small text helpers shared by the server and the browser.

// Lowercase, strip accents and punctuation, pad with spaces so whole-word
// checks are a simple `includes(' word ')`.
export function norm(s) {
  const t = String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${t} `;
}

// True when `kw` appears in normalized text as a whole word or phrase
// (plural "s"/"es" forms count too).
export function hasKeyword(normText, kw) {
  const k = norm(kw).trim();
  if (!k) return false;
  return normText.includes(` ${k} `) || normText.includes(` ${k}s `) || normText.includes(` ${k}es `);
}

const STOP = new Set(
  ('a an the of for with without made out that which who to in on at by and or i im i\'m want wanted need ' +
    'looking look find show me my some any something cheap cheapest best good great deal deals discount discounted ' +
    'sale on-sale bargain big enough large small please can you get buy under around about').split(' '),
);

// Turn a conversational search ("a dining table big enough for 6-8 people made of oak")
// into the kind of keyword query store search engines handle well ("dining table oak").
// Capacity phrases are dropped here because they are handled by filters instead.
export function cleanQuery(q) {
  const raw = String(q ?? '').toLowerCase();
  const stripped = raw
    .replace(/\b(?:big|large) enough\b/g, ' ')
    .replace(
      /\b(?:that )?(?:for|seats?|seating|sleeps)\s+(?:up to\s+)?\d{1,2}(?:\s*(?:-|–|to|or)\s*\d{1,2})?(?:\s*(?:people|persons?|guests|adults))?\b/g,
      ' ',
    )
    .replace(/\b\d{1,2}\s*(?:-|–|to)\s*\d{1,2}\s*(?:people|persons?|guests)\b/g, ' ')
    .replace(/\b\d{1,2}\s*(?:people|persons?|guests)\b/g, ' ');
  const words = stripped
    .replace(/[^a-z0-9"'.\- ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
  const out = words.slice(0, 10).join(' ').trim();
  return out || String(q ?? '').trim();
}

export function slug(s) {
  return norm(s).trim().replace(/\s+/g, '-').slice(0, 40) || 'x';
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Parse "$1,299.99", "1299.99", 1299.99 -> 1299.99 (or null).
export function toNumber(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = String(v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

export function normalizeCondition(c) {
  const t = norm(c);
  if (!c || t.trim() === '') return 'New';
  if (t.includes(' open box ')) return 'Open box';
  if (t.includes(' refurb') || t.includes(' renewed ') || t.includes(' reconditioned ')) return 'Refurbished';
  if (t.includes(' used ') || t.includes(' pre owned ') || t.includes(' preowned ') || t.includes(' parts ') || t.includes(' second hand '))
    return 'Used';
  return 'New';
}
