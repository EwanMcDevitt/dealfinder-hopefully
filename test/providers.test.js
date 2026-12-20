// Store connectors, tested against sample responses in each API's documented format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as serpapi from '../server/providers/serpapi.js';
import * as ebay from '../server/providers/ebay.js';
import * as bestbuy from '../server/providers/bestbuy.js';

test('SerpAPI Google Shopping results are normalized', () => {
  const items = serpapi.normalize({
    shopping_results: [
      {
        position: 1, title: 'Solid Oak Dining Table', product_id: '123', product_link: 'https://www.google.com/shopping/product/123',
        source: 'Example Furniture', price: '$899.00', extracted_price: 899, old_price: '$1,299.00', extracted_old_price: 1299,
        rating: 4.6, reviews: 120, thumbnail: 'https://img.example/1.jpg', delivery: 'Free delivery', extensions: ['Seats 8'],
      },
      { position: 2, title: 'Used oak table', price: '$300.00', extracted_price: 300, source: 'eBay', second_hand_condition: 'used', delivery: '$49.99 delivery' },
      { position: 3, title: 'No price', source: 'X' },
    ],
  });
  assert.equal(items.length, 2);
  assert.deepEqual(
    { ...items[0], id: undefined },
    {
      id: undefined, source: 'google', title: 'Solid Oak Dining Table', url: 'https://www.google.com/shopping/product/123',
      image: 'https://img.example/1.jpg', store: 'Example Furniture', price: 899, was: 1299, currency: 'USD', condition: 'New',
      shipping: 0, rating: 4.6, reviews: 120, description: 'Seats 8',
    },
  );
  assert.equal(items[1].condition, 'Used');
  assert.equal(items[1].shipping, 49.99);
});

test('eBay Browse API item summaries are normalized', () => {
  const [it] = ebay.normalize({
    itemSummaries: [
      {
        itemId: 'v1|1|0', title: 'Oak Dining Table Seats 6', price: { value: '450.00', currency: 'USD' },
        marketingPrice: { originalPrice: { value: '600.00', currency: 'USD' }, discountPercentage: '25', priceTreatment: 'STRIKETHROUGH' },
        image: { imageUrl: 'https://i.ebayimg.com/x.jpg' }, itemWebUrl: 'https://www.ebay.com/itm/1', condition: 'Open box',
        shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '0.00', currency: 'USD' } }],
        seller: { username: 'woodshop' },
      },
    ],
  });
  assert.equal(it.price, 450);
  assert.equal(it.was, 600);
  assert.equal(it.condition, 'Open box');
  assert.equal(it.shipping, 0);
  assert.equal(it.store, 'eBay');
  assert.equal(it.seller, 'woodshop');
  assert.equal(it.url, 'https://www.ebay.com/itm/1');
});

test('Best Buy products are normalized', () => {
  const [it] = bestbuy.normalize({
    products: [
      { sku: 1, name: '65" OLED TV', salePrice: 1299.99, regularPrice: 1999.99, onSale: true, url: 'https://www.bestbuy.com/site/1.p', image: 'https://pisces.bbystatic.com/1.jpg', customerReviewAverage: 4.7, customerReviewCount: 900, freeShipping: true, condition: 'New' },
    ],
  });
  assert.equal(it.price, 1299.99);
  assert.equal(it.was, 1999.99);
  assert.equal(it.shipping, 0);
  assert.equal(it.store, 'Best Buy');
});

test('eBay search gets a token, then searches with it', async () => {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 7200 }));
    return new Response(JSON.stringify({ itemSummaries: [{ itemId: '1', title: 'Table', price: { value: '10', currency: 'USD' } }] }));
  };
  const cfg = { ebayClientId: 'id', ebayClientSecret: 'secret', ebayEnv: 'production', ebayMarketplace: 'EBAY_US' };
  const items = await ebay.search('oak table', cfg, { fetch });
  assert.equal(items.length, 1);
  assert.match(calls[0].init.headers.Authorization, /^Basic /);
  assert.equal(calls[1].init.headers.Authorization, 'Bearer tok');
  assert.match(calls[1].url, /q=oak\+table/);
});

test('SerpAPI errors are reported, not swallowed', async () => {
  const fetch = async () => new Response(JSON.stringify({ error: 'Invalid API key.' }), { status: 401 });
  await assert.rejects(serpapi.search('tv', { serpapiKey: 'bad', country: 'us' }, { fetch }), /Invalid API key/);
});
