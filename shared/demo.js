// Demo catalog: invented products and stores, so the app works before any
// store API keys are added. Never presented as real offers: the UI labels it.
//
// Row format: [title, price, was price (null = no sale), store, rating, reviews, condition, shipping]
// condition: n = new, o = open box, r = refurbished, u = used.   shipping: 0 = free, null = unknown
import { norm, hasKeyword, cleanQuery } from './text.js';
import { heuristicUnderstand, finalizeResults, buildResponse } from './pipeline.js';

const RAW = {
  'dining-table': [
    ['Hartwell Solid Oak Extendable Dining Table, Seats 6-8, Rectangular', 689, 1249, 'Northline Home', 4.6, 812, 'n', 0],
    ['Brookside Farmhouse Oak Trestle Dining Table, Seats 8', 899, 1399, 'Hearth & Grain', 4.7, 341, 'n', 0],
    ['Grand Estate Solid Oak Dining Table, Seats 8, Rectangular', 949, 4999, 'Outlet Row', 3.9, 57, 'n', 89],
    ['Linnea Round White Oak Pedestal Dining Table, Seats 4', 429, 649, 'Cedar Street Furniture', 4.5, 226, 'n', 0],
    ['Mercer Mid-Century Walnut Oval Dining Table, Seats 6', 799, 1099, 'Northline Home', 4.4, 158, 'n', 0],
    ['Arden Reclaimed Pine Farmhouse Table, Seats 6', 519, 579, 'Hearth & Grain', 4.3, 97, 'n', 49],
    ['Sorrel Acacia Wood Live Edge Dining Table, Seats 6-8, Rectangular', 739, 1329, 'Bargain Barn', 4.2, 412, 'n', 0],
    ['Calder Marble Top Round Dining Table with Metal Base, Seats 4', 649, 1150, 'Cedar Street Furniture', 4.6, 88, 'n', 0],
    ['Vista Tempered Glass Dining Table, Seats 4, Rectangular, Chrome Base', 199, 279, 'Bargain Barn', 4.0, 1290, 'n', 0],
    ['Halvard Extendable Oak Dining Table with Butterfly Leaf, Seats 6-10', 1049, 2099, 'Northline Home', 4.8, 203, 'n', 0],
    ['Monroe Industrial Mango Wood Dining Table, Seats 8, Metal Legs', 1189, null, 'Hearth & Grain', 4.5, 64, 'n', 0],
    ['Ellery Square Teak Dining Table, Seats 4-6', 389, 899, 'Outlet Row', 4.1, 33, 'o', 59],
    ['Oak Dining Table, Seats 8, Minor Scratches', 260, null, 'Marketplace seller', null, null, 'u', null],
    ['Pemberton Traditional Cherry Double Pedestal Table, Seats 10', 1399, 2199, 'Cedar Street Furniture', 4.7, 71, 'n', 0],
    ['Nordic Ash Wood Round Dining Table, Seats 4, Scandinavian', 349, 499, 'Bargain Barn', 4.3, 540, 'n', 0],
  ],
  sofa: [
    ['Aldridge 3-Seat Performance Fabric Sofa, Slate Gray', 699, 1199, 'Northline Home', 4.5, 1022, 'n', 0],
    ['Kensington Top-Grain Leather Sofa, 3 Seats, Cognac', 1299, 2499, 'Cedar Street Furniture', 4.6, 318, 'n', 0],
    ['Marlow Velvet Loveseat, Emerald Green', 449, 599, 'Bargain Barn', 4.2, 655, 'n', 0],
    ['Haven Modular Sectional, L-Shaped, Seats 5, Boucle, Ivory', 1599, 2899, 'Hearth & Grain', 4.4, 142, 'n', 0],
    ['Remy Sleeper Sofa with Pull-Out Queen Bed, Linen, Beige', 879, 1049, 'Northline Home', 4.1, 389, 'n', 0],
    ['Oslo Mid-Century Linen Sofa, 3 Seats, Charcoal', 599, null, 'Bargain Barn', 4.3, 211, 'n', 0],
    ['Bexley Reclining Sectional, Seats 6, Faux Leather, Black', 1149, 1899, 'Outlet Row', 4.0, 96, 'n', 149],
    ['Juno Compact Loveseat, Performance Fabric, Navy Blue', 279, 529, 'Outlet Row', 4.2, 47, 'o', 0],
  ],
  tv: [
    ['Lumina 65" 4K QLED Smart TV, 120Hz', 549, 3999, 'Outlet Row', 3.8, 210, 'n', 0],
    ['Arcadia 55" OLED 4K Smart TV, 120Hz', 899, 1499, 'Pixel Depot', 4.8, 2310, 'n', 0],
    ['Vireo 75" 4K Mini-LED Smart TV, 144Hz', 1099, 1799, 'Volt & Co.', 4.6, 875, 'n', 0],
    ['Northstar 43" 1080p LED Smart TV', 179, 229, 'Bargain Barn', 4.3, 5120, 'n', 0],
    ['Arcadia 65" OLED 4K Smart TV, 120Hz', 1299, 2199, 'Pixel Depot', 4.8, 1764, 'n', 0],
    ['Vireo 85" 4K QLED Smart TV, 120Hz', 1399, 1999, 'Volt & Co.', 4.5, 402, 'n', 0],
    ['Lumina 50" 4K LED Smart TV', 249, 329, 'Bargain Barn', 4.2, 3301, 'n', 0],
    ['Arcadia 77" OLED 4K Smart TV, 120Hz', 1349, 2999, 'Pixel Depot', 4.7, 129, 'r', 0],
  ],
  laptop: [
    ['Corvid 14" Ultrabook, Intel Core Ultra 7, 16GB RAM, 1TB SSD', 849, 1299, 'Pixel Depot', 4.6, 734, 'n', 0],
    ['Talon 16" Gaming Laptop, AMD Ryzen 9, 32GB RAM, 1TB SSD', 1399, 2199, 'Volt & Co.', 4.5, 412, 'n', 0],
    ['Corvid 13" 2-in-1 Touchscreen Laptop, Intel Core i5, 8GB RAM, 256GB SSD', 429, 699, 'Bargain Barn', 4.1, 980, 'n', 0],
    ['Meridian 15.6" Laptop, AMD Ryzen 5, 16GB RAM, 512GB SSD', 479, 649, 'Pixel Depot', 4.4, 2214, 'n', 0],
    ['Halcyon 14" Thin and Light Laptop, ARM Processor, 16GB RAM, 512GB SSD', 799, 999, 'Volt & Co.', 4.5, 301, 'n', 0],
    ['Talon 17.3" Gaming Laptop, Intel Core i7, 16GB RAM, 1TB SSD', 749, 1649, 'Outlet Row', 4.2, 88, 'r', 0],
    ['Meridian 15.6" Chromebook, 8GB RAM, 128GB Storage', 199, 329, 'Bargain Barn', 4.0, 1540, 'n', 0],
    ['Corvid 16" Creator Laptop, Intel Core Ultra 9, 32GB RAM, 2TB SSD', 1699, null, 'Pixel Depot', 4.7, 156, 'n', 0],
  ],
  headphones: [
    ['Sonance Wireless Noise Cancelling Over-Ear Headphones', 199, 379, 'Volt & Co.', 4.7, 6120, 'n', 0],
    ['Pulse True Wireless Earbuds, Active Noise Cancelling', 79, 149, 'Pixel Depot', 4.4, 2890, 'n', 0],
    ['Pulse Pro Wireless Earbuds, ANC, Wireless Charging Case', 39, 299, 'Outlet Row', 3.6, 74, 'n', 0],
    ['Aria Studio Wired Over-Ear Headphones', 89, 129, 'Pixel Depot', 4.6, 812, 'n', 0],
    ['Sonance On-Ear Wireless Headphones, Foldable', 59, 99, 'Bargain Barn', 4.2, 1433, 'n', 0],
    ['Kestrel Open-Ear Sport Earbuds, Wireless', 69, null, 'Volt & Co.', 4.1, 380, 'n', 0],
    ['Sonance Wireless Noise Cancelling Over-Ear Headphones', 129, 379, 'Outlet Row', 4.3, 140, 'r', 0],
    ['Aria Wireless Gaming Headset with Mic, Over-Ear', 69, 119, 'Bargain Barn', 4.3, 2050, 'n', 0],
  ],
  mattress: [
    ['Drift 12" Hybrid Mattress, Queen, Medium Firm', 599, 1199, 'SleepWell Direct', 4.6, 4021, 'n', 0],
    ['Drift 10" Memory Foam Mattress, King, Medium', 549, 899, 'SleepWell Direct', 4.4, 2210, 'n', 0],
    ['Cloudrest Latex Hybrid Mattress, Queen, Firm', 1099, 1899, 'Northline Home', 4.7, 655, 'n', 0],
    ['Basics 8" Innerspring Mattress, Twin', 149, 199, 'Bargain Barn', 4.0, 3105, 'n', 0],
    ['Cloudrest Plush Pillow-Top Hybrid Mattress, California King, Soft', 1249, 2099, 'Northline Home', 4.5, 290, 'n', 0],
    ['Drift 12" Hybrid Mattress, King, Medium Firm', 749, 1499, 'SleepWell Direct', 4.6, 1877, 'n', 0],
    ['Haven Memory Foam Mattress, Full, Firm', 299, 1999, 'Outlet Row', 3.7, 61, 'n', 0],
  ],
  'coffee-maker': [
    ['Brewline 12-Cup Programmable Drip Coffee Maker', 49, 89, 'Brew Supply Co.', 4.4, 3880, 'n', 0],
    ['Crema Pro Espresso Machine with Milk Frother', 299, 499, 'Brew Supply Co.', 4.6, 1204, 'n', 0],
    ['Crema Bean-to-Cup Espresso Machine, Built-In Grinder', 599, 899, 'Volt & Co.', 4.5, 433, 'n', 0],
    ['Pod Express Single-Serve Coffee Maker', 59, 99, 'Bargain Barn', 4.2, 5410, 'n', 0],
    ['Brewline 10-Cup Drip Coffee Maker with Grinder', 119, 149, 'Brew Supply Co.', 4.3, 702, 'n', 0],
    ['Steepwell Cold Brew Coffee Maker, 6 Cups', 24, 35, 'Bargain Barn', 4.5, 2290, 'n', 6],
    ['Copperline 8-Cup French Press, Stainless Steel', 29, null, 'Brew Supply Co.', 4.7, 1650, 'n', 0],
  ],
  'office-chair': [
    ['Contour Ergonomic Mesh Office Chair, Lumbar Support, Adjustable Arms', 229, 399, 'Northline Home', 4.5, 2740, 'n', 0],
    ['Atlas Executive Leather Office Chair, High Back', 189, 289, 'Bargain Barn', 4.2, 1980, 'n', 0],
    ['Rally Gaming Chair with Lumbar Pillow, Reclining', 139, 249, 'Volt & Co.', 4.3, 3410, 'n', 0],
    ['Contour Pro Ergonomic Mesh Chair, 4D Arms, Headrest', 449, 749, 'Northline Home', 4.7, 812, 'n', 0],
    ['Basics Fabric Task Chair, Armless', 69, 89, 'Bargain Barn', 4.0, 1204, 'n', 0],
    ['Contour Ergonomic Mesh Chair, Excellent Condition', 149, null, 'Marketplace seller', null, null, 'u', null],
  ],
};

const COND = { n: 'New', o: 'Open box', r: 'Refurbished', u: 'Used' };

export const CATALOG = Object.entries(RAW).flatMap(([cat, rows]) =>
  rows.map(([title, price, was, store, rating, reviews, cond, ship], i) => ({
    id: `demo:${cat}:${i}`,
    source: 'demo',
    cat,
    title,
    url: null,
    image: null,
    store,
    price,
    was,
    currency: 'USD',
    condition: COND[cond],
    shipping: ship,
    rating,
    reviews,
    description: '',
  })),
);

// A tiny stand-in for a store search engine.
export function searchCatalog(query, understanding) {
  if (understanding?.categoryId) {
    return CATALOG.filter((it) => it.cat === understanding.categoryId).map((it) => ({ ...it }));
  }
  const words = norm(cleanQuery(query)).trim().split(' ').filter((w) => w.length > 1);
  if (!words.length) return [];
  return CATALOG.map((it) => {
    const t = norm(it.title);
    return { it, score: words.filter((w) => hasKeyword(t, w)).length };
  })
    .filter((x) => x.score >= Math.max(1, Math.ceil(words.length / 2)))
    .sort((a, b) => b.score - a.score)
    .map((x) => ({ ...x.it }));
}

// Whole search, in the browser, with no server: used when the page is opened
// on its own (for example as a shared preview).
export function demoSearch(query) {
  const t0 = Date.now();
  const understanding = heuristicUnderstand(query);
  const items = searchCatalog(query, understanding);
  items.forEach((it, i) => (it.rank = i));
  const result = finalizeResults({ items, understanding });
  return buildResponse({
    query,
    understanding,
    result,
    sources: [{ id: 'demo', label: 'Demo catalog', ok: true, count: items.length }],
    mode: 'demo',
    ai: { understanding: 'rules', extraction: 'keywords' },
    tookMs: Date.now() - t0,
  });
}
