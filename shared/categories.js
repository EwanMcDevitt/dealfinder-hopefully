// Built-in filter sets for common product categories.
//
// With Claude connected, filters are designed on the fly for whatever is
// searched. These built-in sets are the fallback (and power the demo), so the
// app still shows sensible filters with no AI key.
//
// Filter shape (the same shape Claude is asked to produce):
//   { id, label, type: 'options' | 'boolean', unit?, numeric?, patterns?, keywords?, options? }
//   options: [{ value, label, keywords?, not?, min?, max? }]
//   - plain options match when one of their keywords appears in a listing's title/description
//   - numeric filters read a number (or range) from the text with `patterns`,
//     then match the buckets it overlaps (min/max; null = open-ended)
//   - boolean filters match when any of `keywords` appears

const RANGE = '(?:\\s*(?:-|–|to)\\s*(\\d{1,2}))?';

export const COLOR_FILTER = {
  id: 'color',
  label: 'Colour',
  type: 'options',
  options: [
    { value: 'black', label: 'Black', keywords: ['black', 'onyx'] },
    { value: 'white', label: 'White', keywords: ['white'], not: ['white oak'] },
    { value: 'gray', label: 'Gray', keywords: ['gray', 'grey', 'charcoal', 'slate'] },
    { value: 'silver', label: 'Silver', keywords: ['silver', 'chrome', 'stainless'] },
    { value: 'blue', label: 'Blue', keywords: ['blue', 'navy'] },
    { value: 'green', label: 'Green', keywords: ['green', 'emerald', 'olive', 'sage'] },
    { value: 'red', label: 'Red', keywords: ['red', 'burgundy'] },
    { value: 'brown', label: 'Brown', keywords: ['brown', 'cognac', 'tan', 'espresso'] },
    { value: 'beige', label: 'Beige', keywords: ['beige', 'ivory', 'cream', 'oatmeal'] },
    { value: 'pink', label: 'Pink', keywords: ['pink', 'blush'] },
  ],
};

export const CATEGORIES = [
  {
    id: 'dining-table',
    label: 'Dining tables',
    glyph: 'table',
    match: ['dining table', 'dining room table', 'kitchen table', 'dinner table', 'dining set', 'farmhouse table'],
    filters: [
      {
        id: 'seats',
        label: 'Seats',
        type: 'options',
        numeric: true,
        unit: 'people',
        patterns: [
          `seats?\\s*(?:up to\\s*)?(\\d{1,2})${RANGE}`,
          `(\\d{1,2})${RANGE}[\\s-]*(?:person|people|seater|guests)`,
          `for\\s+(\\d{1,2})${RANGE}(?=\\s*(?:people|persons|guests|\\)|,|$))`,
        ],
        options: [
          { value: '2-4', label: '2–4 people', min: 1, max: 4 },
          { value: '5-6', label: '5–6 people', min: 5, max: 6 },
          { value: '7-8', label: '7–8 people', min: 7, max: 8 },
          { value: '9-10', label: '9–10 people', min: 9, max: 10 },
          { value: '11+', label: '11+ people', min: 11, max: null },
        ],
      },
      {
        id: 'material',
        label: 'Material',
        type: 'options',
        options: [
          { value: 'oak', label: 'Oak', keywords: ['oak'] },
          { value: 'walnut', label: 'Walnut', keywords: ['walnut'] },
          { value: 'pine', label: 'Pine', keywords: ['pine'] },
          { value: 'acacia', label: 'Acacia', keywords: ['acacia'] },
          { value: 'mango', label: 'Mango wood', keywords: ['mango wood', 'mango'] },
          { value: 'teak', label: 'Teak', keywords: ['teak'] },
          { value: 'cherry', label: 'Cherry', keywords: ['cherry'] },
          { value: 'ash', label: 'Ash', keywords: ['ash wood', 'ash'] },
          { value: 'reclaimed', label: 'Reclaimed wood', keywords: ['reclaimed'] },
          { value: 'marble', label: 'Marble', keywords: ['marble'] },
          { value: 'glass', label: 'Glass', keywords: ['glass'] },
          { value: 'metal', label: 'Metal', keywords: ['metal', 'steel', 'iron'] },
        ],
      },
      {
        id: 'shape',
        label: 'Shape',
        type: 'options',
        options: [
          { value: 'rectangular', label: 'Rectangular', keywords: ['rectangular', 'rectangle'] },
          { value: 'round', label: 'Round', keywords: ['round', 'circular'] },
          { value: 'oval', label: 'Oval', keywords: ['oval'] },
          { value: 'square', label: 'Square', keywords: ['square'] },
        ],
      },
      { id: 'extendable', label: 'Extendable', type: 'boolean', keywords: ['extendable', 'extending', 'extension', 'butterfly leaf', 'drop leaf'] },
      {
        id: 'style',
        label: 'Style',
        type: 'options',
        options: [
          { value: 'farmhouse', label: 'Farmhouse', keywords: ['farmhouse', 'rustic'] },
          { value: 'modern', label: 'Modern', keywords: ['modern', 'contemporary'], not: ['mid century modern'] },
          { value: 'mid-century', label: 'Mid-century', keywords: ['mid century'] },
          { value: 'industrial', label: 'Industrial', keywords: ['industrial'] },
          { value: 'traditional', label: 'Traditional', keywords: ['traditional', 'classic'] },
          { value: 'scandinavian', label: 'Scandinavian', keywords: ['scandinavian', 'nordic'] },
        ],
      },
    ],
  },
  {
    id: 'sofa',
    label: 'Sofas',
    glyph: 'sofa',
    match: ['sofa', 'couch', 'sectional', 'loveseat', 'settee', 'sleeper sofa'],
    filters: [
      {
        id: 'seats',
        label: 'Seats',
        type: 'options',
        numeric: true,
        unit: 'people',
        patterns: [`(\\d)[\\s-]*(?:seats?|seater|person)`, `seats\\s*(\\d)`, { re: 'loveseat', value: 2 }],
        options: [
          { value: '2', label: '2 seats', min: 1, max: 2 },
          { value: '3', label: '3 seats', min: 3, max: 3 },
          { value: '4+', label: '4+ seats', min: 4, max: null },
        ],
      },
      {
        id: 'config',
        label: 'Type',
        type: 'options',
        options: [
          { value: 'sectional', label: 'Sectional', keywords: ['sectional', 'l shaped', 'modular'] },
          { value: 'loveseat', label: 'Loveseat', keywords: ['loveseat'] },
          { value: 'sleeper', label: 'Sleeper', keywords: ['sleeper', 'sofa bed', 'pull out'] },
          { value: 'reclining', label: 'Reclining', keywords: ['reclining', 'recliner', 'power recline'] },
        ],
      },
      {
        id: 'upholstery',
        label: 'Upholstery',
        type: 'options',
        options: [
          { value: 'leather', label: 'Leather', keywords: ['leather', 'top grain'], not: ['faux leather', 'vegan leather', 'pu leather'] },
          { value: 'faux-leather', label: 'Faux leather', keywords: ['faux leather', 'vegan leather', 'pu leather'] },
          { value: 'velvet', label: 'Velvet', keywords: ['velvet'] },
          { value: 'linen', label: 'Linen', keywords: ['linen'] },
          { value: 'performance', label: 'Performance fabric', keywords: ['performance fabric', 'performance'] },
          { value: 'boucle', label: 'Bouclé', keywords: ['boucle'] },
        ],
      },
      COLOR_FILTER,
    ],
  },
  {
    id: 'tv',
    label: 'TVs',
    glyph: 'tv',
    match: ['tv', 'tvs', 'television', 'smart tv', 'oled tv', 'qled'],
    filters: [
      {
        id: 'screen',
        label: 'Screen size',
        type: 'options',
        numeric: true,
        unit: 'inches',
        range: [19, 120],
        patterns: [`(\\d{2,3})(?:\\.\\d)?\\s*(?:"|''|”|″|-?\\s?inch(?:es)?\\b|-?in\\b|\\s?class\\b)`],
        options: [
          { value: 'u43', label: '43" and under', min: null, max: 43 },
          { value: '50-55', label: '48–55"', min: 44, max: 57 },
          { value: '60-65', label: '58–65"', min: 58, max: 67 },
          { value: '70-77', label: '70–77"', min: 68, max: 79 },
          { value: '80+', label: '80" and up', min: 80, max: null },
        ],
      },
      {
        id: 'display',
        label: 'Display',
        type: 'options',
        options: [
          { value: 'oled', label: 'OLED', keywords: ['oled'] },
          { value: 'qled', label: 'QLED', keywords: ['qled'] },
          { value: 'mini-led', label: 'Mini-LED', keywords: ['mini led'] },
          { value: 'led', label: 'LED', keywords: ['led', 'lcd'], not: ['mini led', 'oled', 'qled'] },
        ],
      },
      {
        id: 'resolution',
        label: 'Resolution',
        type: 'options',
        options: [
          { value: '4k', label: '4K', keywords: ['4k', 'uhd', '2160p'] },
          { value: '8k', label: '8K', keywords: ['8k'] },
          { value: '1080p', label: '1080p', keywords: ['1080p', 'full hd', 'fhd'] },
        ],
      },
      { id: 'hfr', label: '120Hz or faster', type: 'boolean', keywords: ['120hz', '144hz', '165hz', '240hz'] },
    ],
  },
  {
    id: 'laptop',
    label: 'Laptops',
    glyph: 'laptop',
    match: ['laptop', 'laptops', 'notebook computer', 'chromebook', 'ultrabook', 'macbook'],
    filters: [
      {
        id: 'screen',
        label: 'Screen size',
        type: 'options',
        numeric: true,
        unit: 'inches',
        range: [10, 19],
        patterns: [`(\\d{2}(?:\\.\\d)?)\\s*(?:"|”|″|-?\\s?inch(?:es)?\\b|-?in\\b)`],
        options: [
          { value: '13-14', label: '13–14"', min: null, max: 14.5 },
          { value: '15-16', label: '15–16"', min: 14.6, max: 16.5 },
          { value: '17+', label: '17" and up', min: 16.6, max: null },
        ],
      },
      {
        id: 'ram',
        label: 'Memory (RAM)',
        type: 'options',
        numeric: true,
        unit: 'GB',
        range: [2, 256],
        patterns: [`(\\d{1,3})\\s*gb\\s*(?:of\\s*)?(?:ram|memory|ddr\\d|lpddr\\w*|unified)`],
        options: [
          { value: 'u8', label: '8 GB or less', min: null, max: 8 },
          { value: '16', label: '16 GB', min: 9, max: 16 },
          { value: '32+', label: '32 GB or more', min: 17, max: null },
        ],
      },
      {
        id: 'storage',
        label: 'Storage',
        type: 'options',
        numeric: true,
        unit: 'GB',
        patterns: [`(\\d{3,4})\\s*gb\\s*(?:ssd|storage|emmc|hdd|nvme)`, { re: `(\\d(?:\\.\\d)?)\\s*tb\\b`, scale: 1000 }],
        options: [
          { value: 'u256', label: '256 GB or less', min: null, max: 256 },
          { value: '512', label: '512 GB', min: 257, max: 512 },
          { value: '1tb+', label: '1 TB or more', min: 513, max: null },
        ],
      },
      {
        id: 'cpu',
        label: 'Processor',
        type: 'options',
        options: [
          { value: 'intel', label: 'Intel', keywords: ['intel', 'core i5', 'core i7', 'core i9', 'core ultra'] },
          { value: 'amd', label: 'AMD Ryzen', keywords: ['amd', 'ryzen'] },
          { value: 'arm', label: 'ARM', keywords: ['arm processor', 'arm'] },
        ],
      },
      {
        id: 'kind',
        label: 'Type',
        type: 'options',
        options: [
          { value: 'gaming', label: 'Gaming', keywords: ['gaming'] },
          { value: '2-in-1', label: '2-in-1', keywords: ['2 in 1', 'convertible'] },
          { value: 'thin', label: 'Thin & light', keywords: ['ultrabook', 'thin and light', 'thin light'] },
          { value: 'chromebook', label: 'Chromebook', keywords: ['chromebook'] },
        ],
      },
    ],
  },
  {
    id: 'headphones',
    label: 'Headphones',
    glyph: 'headphones',
    match: ['headphones', 'headphone', 'earbuds', 'earbud', 'earphones', 'headset', 'airpods'],
    filters: [
      {
        id: 'fit',
        label: 'Style',
        type: 'options',
        options: [
          { value: 'over-ear', label: 'Over-ear', keywords: ['over ear', 'headset'] },
          { value: 'on-ear', label: 'On-ear', keywords: ['on ear'] },
          { value: 'in-ear', label: 'Earbuds', keywords: ['earbuds', 'earbud', 'in ear'], not: ['open ear'] },
          { value: 'open-ear', label: 'Open-ear', keywords: ['open ear', 'bone conduction'] },
        ],
      },
      { id: 'anc', label: 'Noise cancelling', type: 'boolean', keywords: ['noise cancelling', 'noise canceling', 'anc', 'active noise'] },
      { id: 'wireless', label: 'Wireless', type: 'boolean', keywords: ['wireless', 'bluetooth'] },
      { id: 'mic', label: 'Built-in mic', type: 'boolean', keywords: ['mic', 'microphone', 'headset'] },
    ],
  },
  {
    id: 'mattress',
    label: 'Mattresses',
    glyph: 'mattress',
    match: ['mattress', 'mattresses'],
    filters: [
      {
        id: 'size',
        label: 'Size',
        type: 'options',
        options: [
          { value: 'twin', label: 'Twin', keywords: ['twin'] },
          { value: 'full', label: 'Full', keywords: ['full', 'double'] },
          { value: 'queen', label: 'Queen', keywords: ['queen'] },
          { value: 'king', label: 'King', keywords: ['king'], not: ['california king', 'cal king'] },
          { value: 'cal-king', label: 'California king', keywords: ['california king', 'cal king'] },
        ],
      },
      {
        id: 'type',
        label: 'Type',
        type: 'options',
        options: [
          { value: 'memory-foam', label: 'Memory foam', keywords: ['memory foam'] },
          { value: 'hybrid', label: 'Hybrid', keywords: ['hybrid'] },
          { value: 'innerspring', label: 'Innerspring', keywords: ['innerspring'] },
          { value: 'latex', label: 'Latex', keywords: ['latex'] },
        ],
      },
      {
        id: 'firmness',
        label: 'Firmness',
        type: 'options',
        options: [
          { value: 'soft', label: 'Soft', keywords: ['soft', 'plush'] },
          { value: 'medium', label: 'Medium', keywords: ['medium'] },
          { value: 'firm', label: 'Firm', keywords: ['firm'] },
        ],
      },
    ],
  },
  {
    id: 'coffee-maker',
    label: 'Coffee makers',
    glyph: 'coffee',
    match: ['coffee maker', 'coffee machine', 'espresso machine', 'espresso maker', 'french press', 'cold brew', 'coffee makers'],
    filters: [
      {
        id: 'type',
        label: 'Type',
        type: 'options',
        options: [
          { value: 'drip', label: 'Drip', keywords: ['drip'] },
          { value: 'espresso', label: 'Espresso', keywords: ['espresso'] },
          { value: 'single-serve', label: 'Single-serve / pod', keywords: ['single serve', 'pod'] },
          { value: 'french-press', label: 'French press', keywords: ['french press'] },
          { value: 'cold-brew', label: 'Cold brew', keywords: ['cold brew'] },
        ],
      },
      {
        id: 'cups',
        label: 'Capacity',
        type: 'options',
        numeric: true,
        unit: 'cups',
        range: [1, 20],
        patterns: [`(\\d{1,2})[\\s-]*cups?`],
        options: [
          { value: '1-4', label: '1–4 cups', min: 1, max: 4 },
          { value: '5-10', label: '5–10 cups', min: 5, max: 10 },
          { value: '11+', label: '11+ cups', min: 11, max: null },
        ],
      },
      { id: 'grinder', label: 'Built-in grinder', type: 'boolean', keywords: ['grinder', 'bean to cup'] },
      { id: 'frother', label: 'Milk frother', type: 'boolean', keywords: ['frother', 'steam wand'] },
    ],
  },
  {
    id: 'office-chair',
    label: 'Office chairs',
    glyph: 'chair',
    match: ['office chair', 'desk chair', 'gaming chair', 'ergonomic chair', 'task chair'],
    filters: [
      {
        id: 'kind',
        label: 'Type',
        type: 'options',
        options: [
          { value: 'ergonomic', label: 'Ergonomic', keywords: ['ergonomic'] },
          { value: 'gaming', label: 'Gaming', keywords: ['gaming'] },
          { value: 'executive', label: 'Executive', keywords: ['executive'] },
          { value: 'task', label: 'Task', keywords: ['task'] },
        ],
      },
      {
        id: 'material',
        label: 'Material',
        type: 'options',
        options: [
          { value: 'mesh', label: 'Mesh', keywords: ['mesh'] },
          { value: 'leather', label: 'Leather', keywords: ['leather'] },
          { value: 'fabric', label: 'Fabric', keywords: ['fabric'] },
        ],
      },
      { id: 'lumbar', label: 'Lumbar support', type: 'boolean', keywords: ['lumbar'] },
      { id: 'headrest', label: 'Headrest', type: 'boolean', keywords: ['headrest', 'high back'] },
    ],
  },
];

export const GLYPHS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.glyph]));
