# DealFinder

A search engine for discounts. Type any product, brand or model, like "oak dining
table for 6-8 people", and the most heavily discounted listing comes first. The
filters change with what you search: seating, wood type and shape for dining
tables; screen size and display type for TVs; size and firmness for mattresses.

DealFinder is a working name. Change it in `public/index.html`.

## Run it

You need [Node.js](https://nodejs.org) 20.12 or newer.

```bash
npm install
```

```bash
npm start
```

Open http://localhost:3000. Until you add store keys, the app searches a built-in
**demo catalog** of invented stores and prices, and says so on the page.

## How a search works

1. **Understand the search.** Claude decides what kind of product it is, designs
   3 to 6 filters that matter for it, and pre-selects the ones your words already
   ask for ("for 6-8 people" ticks the 5–6 and 7–8 seat ranges; "oak" ticks Oak).
   Without Claude, built-in filter sets for common categories take over
   (`shared/categories.js`).
2. **Search the stores.** Every connected source is queried in parallel, at the
   same time as step 1, with a cleaned-up keyword version of your search.
3. **Read every listing.** Claude tags each listing with filter values ("7-piece
   dining set" means a table that seats 6) and drops listings that aren't the
   product, like table covers or replacement parts. Without Claude, keyword
   matching does the tagging.
4. **Check the discounts.** Discount = how far the price is below the store's
   "was" or list price. Stores sometimes inflate that list price, so a listing is
   flagged when its "was" price is far above what other listings for the same
   search claim, or when a new item claims 85% or more off. Flagged listings are
   moved below trustworthy deals; a checkbox turns that off.
5. **Rank.** The biggest real discount comes first. You can also sort by dollars
   saved, lowest price or best match.

Filters are applied in the browser, so ticking one is instant, and every option
shows how many results it would leave.

## Connect real stores

No service can live-search every web shop. Shopping APIs are the practical way
in: they return price, "was" price, store and link for each listing. Add any of
these to a `.env` file (copy `.env.example`), then restart.

| Source | What it covers | Cost | Settings |
|---|---|---|---|
| Google Shopping via [SerpAPI](https://serpapi.com/google-shopping-api) | Thousands of retailers: the closest thing to "the whole internet" | Paid, with a small free tier | `SERPAPI_KEY` |
| [eBay Browse API](https://developer.ebay.com/api-docs/buy/browse/overview.html) | eBay fixed-price listings, new and used | Free developer account | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` |
| [Best Buy Products API](https://developer.bestbuy.com) | Best Buy, with reliable regular and sale prices | Free key, US only | `BESTBUY_API_KEY` |

To add another source (Walmart, an affiliate network product feed, a single
store), copy a file in `server/providers/`, return listings in the same shape,
and add it to `server/providers/index.js`.

> The eBay connector follows eBay's published API definition. The SerpAPI and
> Best Buy connectors follow those services' documented response formats. All
> three are tested against sample responses only, not yet against the live
> services. Check the first real searches after you add keys.

## Turn on Claude-designed filters

Sign in once with the Anthropic CLI (`ant auth login`), then set `AI=on` in
`.env`. Or put an API key from the [Claude Console](https://platform.claude.com)
in `.env` as `ANTHROPIC_API_KEY`.

- The model is `claude-opus-5-5` at low effort. Change it with `CLAUDE_MODEL`;
  `claude-haiku-5-5` is faster and cheaper, if you're willing to trade some
  accuracy.
- Requests use structured outputs, so replies always parse. If the model
  declines a request, the API retries it on another model (server-side
  fallback).
- If Claude is unavailable, the search still works with the built-in rules, and
  the page says so.

## Project layout

```
server/
  index.js          web server: /api/search, /api/status, static files
  search.js         one search, end to end (sources + Claude + ranking)
  ai.js             Claude: filter design and listing tagging
  config.js         settings from .env
  providers/        one file per store source, plus the demo catalog
shared/             used by both the server and the browser
  deals.js          discount maths, inflated-price check, sorting
  filters.js        reading attributes from listings, filtering, counts
  categories.js     built-in filter sets
  pipeline.js       steps shared by every search
  demo.js           demo catalog and in-browser demo search
public/             the web page (index.html, app.js, styles.css)
test/               npm test
```

## Tests

```bash
npm test
```

## Next steps worth considering

- **Price history.** The strongest defence against fake discounts is knowing
  what an item actually sold for over the past months. Store each search's
  prices (SQLite is enough to start) and compare against them.
- **Same product, many stores.** Group identical products (by model number or
  GTIN) so you can see every store's price side by side.
- **Affiliate links.** eBay Partner Network and most retailers' affiliate
  programs pay a commission on sales you refer, which is how deal sites usually
  make money.
- **Deploy.** Any Node host works (Render, Railway, Fly.io, a VPS). Set
  `HOST=0.0.0.0`, add your keys as environment variables, and keep
  `SEARCHES_PER_MINUTE` low so visitors can't run up your API bill.
- **Phone app.** The page already works on phones; it can be wrapped as an
  installable app later.
