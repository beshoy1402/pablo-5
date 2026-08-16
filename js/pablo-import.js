/* Pablo Cafe menu importer
   Imports the public WooCommerce Store API into the site's Firestore collections.

   IMPORTANT:
   pablocafe.net does not expose the WooCommerce Store API with the CORS headers
   required by a GitHub Pages browser app. The importer therefore tries the
   official API directly first, then falls back to HTTPS CORS relays.
*/
import { setDocById } from './db.js';

const SOURCE = 'https://pablocafe.net/wp-json/wc/store/v1';
const PAGE_SIZE = 100;
const REQUEST_TIMEOUT = 30000;
const PROXIES = [
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`
];

const slugify = (s) => String(s || '').toLowerCase().trim()
  .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '').slice(0, 80) || 'item';
const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const price = (p) => Number(p || 0) / 100;
const categoryId = (name) => `pablo-cat-${slugify(name)}`;
const itemId = (id, name) => `pablo-item-${id || slugify(name)}`;
const modifierId = (productId, name) => `pablo-mod-${productId}-${slugify(name)}`;

function timeoutSignal(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { controller, timer };
}

async function requestJson(url) {
  const attempts = [
    { label: 'official API', url },
    ...PROXIES.map((makeUrl, i) => ({ label: `CORS relay ${i + 1}`, url: makeUrl(url) }))
  ];

  let lastError = null;
  for (const attempt of attempts) {
    const { controller, timer } = timeoutSignal(REQUEST_TIMEOUT);
    try {
      const res = await fetch(attempt.url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store'
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`${attempt.label} returned HTTP ${res.status}`);
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new Error(`${attempt.label} returned invalid JSON`);
      }
    } catch (err) {
      clearTimeout(timer);
      lastError = err?.name === 'AbortError'
        ? new Error(`${attempt.label} timed out`)
        : err;
      console.warn('[Pablo importer]', attempt.label, lastError);
    }
  }

  throw new Error(`Unable to reach Pablo's menu API. ${lastError?.message || 'Network/CORS error'}`);
}

async function api(path) {
  return requestJson(`${SOURCE}${path}`);
}

async function allProducts() {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const rows = await api(`/products?per_page=${PAGE_SIZE}&page=${page}`);
    if (!Array.isArray(rows)) throw new Error('Pablo products response was not a list');
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

async function allCategories() {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const rows = await api(`/products/categories?per_page=${PAGE_SIZE}&page=${page}`);
    if (!Array.isArray(rows)) throw new Error('Pablo categories response was not a list');
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

function imageOf(product) {
  return product.images?.[0]?.src || '';
}

function productCategory(product) {
  const cats = product.categories || [];
  return cats.find(c => c && c.name)?.name || 'Uncategorized';
}

function productAttributes(product) {
  return (product.attributes || []).filter(a => a?.name && Array.isArray(a.options) && a.options.length);
}

function productPrice(product) {
  // WooCommerce variable products can expose a price range rather than prices.price.
  const direct = Number(product.prices?.price);
  if (Number.isFinite(direct) && direct > 0) return direct / 100;

  const min = Number(product.prices?.price_range?.min_amount);
  if (Number.isFinite(min) && min > 0) return min / 100;

  const max = Number(product.prices?.price_range?.max_amount);
  if (Number.isFinite(max) && max > 0) return max / 100;

  return 0;
}

export async function importPabloMenu({ progress = () => {} } = {}) {
  progress('Connecting to Pablo menu…');
  const sourceCategories = await allCategories();
  progress(`Found ${sourceCategories.length} Pablo categories.`);

  for (let i = 0; i < sourceCategories.length; i++) {
    const c = sourceCategories[i];
    await setDocById('categories', categoryId(c.name), {
      name: c.name,
      enabled: true,
      order: i,
      image: c.image?.src || '',
      source: 'pablocafe.net',
      sourceCategoryId: c.id
    });
  }

  progress('Reading all Pablo menu items…');
  const products = await allProducts();
  progress(`Found ${products.length} Pablo menu items.`);

  const modifierCache = new Map();
  let written = 0;
  for (const product of products) {
    const mods = [];
    for (const attr of productAttributes(product)) {
      const id = modifierId(product.id, attr.name);
      if (!modifierCache.has(id)) {
        await setDocById('modifiers', id, {
          name: attr.name,
          type: 'single',
          required: false,
          options: attr.options.map(name => ({ name: String(name), price: 0 })),
          source: 'pablocafe.net',
          sourceProductId: product.id
        });
        modifierCache.set(id, true);
      }
      mods.push(id);
    }

    const category = productCategory(product);
    await setDocById('menu_items', itemId(product.id, product.name), {
      name: stripHtml(product.name),
      nameAr: '',
      desc: stripHtml(product.short_description || product.description || ''),
      price: productPrice(product),
      category: categoryId(category),
      image: imageOf(product),
      order: written,
      available: product.is_purchasable !== false,
      popular: false,
      isNew: false,
      bestSeller: false,
      featured: false,
      tags: (product.tags || []).map(t => t.name).filter(Boolean),
      modifierIds: mods,
      source: 'pablocafe.net',
      sourceProductId: product.id,
      sourceUrl: product.permalink || 'https://pablocafe.net/shop/'
    });
    written++;
    if (written % 10 === 0 || written === products.length) {
      progress(`Imported ${written}/${products.length} menu items…`);
    }
  }

  await setDocById('offers', 'pablo-obour-20-off', {
    title: 'Pablo Obour — 20% Off',
    desc: 'Visit Pablo Obour and get 20% off.',
    image: '', enabled: true, code: '', discountType: 'percentage',
    discountValue: 20, start: '', end: '', source: 'pablocafe.net'
  });

  const occasions = [
    ['romantic-dinner', 'Romantic Dinner', 'Live an unforgettable moment'],
    ['birthday-party', 'Birthday Party', 'Make your Birthday unique'],
    ['occasions', 'Occasions', 'We got you covered for all occasions']
  ];
  for (const [id, title, desc] of occasions) {
    await setDocById('occasions', `pablo-${id}`, {
      title, desc, image: '', source: 'pablocafe.net'
    });
  }

  progress(`Done — ${sourceCategories.length} categories, ${written} menu items, ${modifierCache.size} modifier groups, 1 offer and ${occasions.length} occasions imported.`);
  return {
    categories: sourceCategories.length,
    items: written,
    modifiers: modifierCache.size,
    offers: 1,
    occasions: occasions.length
  };
}

window.importPabloMenu = async function () {
  const btn = document.getElementById('pabloImportBtn');
  const status = document.getElementById('pabloImportStatus');
  if (btn) btn.disabled = true;
  if (status) status.textContent = 'Starting import…';
  try {
    const result = await importPabloMenu({
      progress: msg => { if (status) status.textContent = msg; }
    });
    if (status) status.textContent = `✓ Imported ${result.items} items, ${result.categories} categories, ${result.modifiers} modifier groups, ${result.offers} offer and ${result.occasions} occasions.`;
    window.__toast?.('Pablo menu import completed');
  } catch (err) {
    console.error('[Pablo importer]', err);
    if (status) status.textContent = `Import failed: ${err.message}`;
    window.__toast?.('Pablo menu import failed');
  } finally {
    if (btn) btn.disabled = false;
  }
};
