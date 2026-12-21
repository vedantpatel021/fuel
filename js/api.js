// Food lookups. Barcodes and online search use Open Food Facts (free, no key,
// CORS-enabled). Everyday generic foods come from the bundled database.
import { COMMON_FOODS } from './foods-db.js';
import { db } from './store.js';

const OFF = 'https://world.openfoodfacts.org';
const OFF_SEARCH = 'https://search.openfoodfacts.org/search';
const FIELDS = 'code,product_name,product_name_en,brands,serving_size,serving_quantity,serving_quantity_unit,quantity,nutriments,image_front_small_url';

const pick = (o, ...keys) => { for (const k of keys) { const v = parseFloat(o[k]); if (Number.isFinite(v)) return v; } return null; };

function nutrientsFrom(nm, sfx) {
  let kcal = pick(nm, 'energy-kcal' + sfx);
  if (kcal == null) { const kj = pick(nm, 'energy-kj' + sfx, 'energy' + sfx); if (kj != null) kcal = kj / 4.184; }
  const g2mg = v => (v == null ? null : v * 1000);
  let sodium = g2mg(pick(nm, 'sodium' + sfx));
  if (sodium == null) { const salt = pick(nm, 'salt' + sfx); if (salt != null) sodium = salt * 400; }
  const n = {
    kcal, protein: pick(nm, 'proteins' + sfx), carbs: pick(nm, 'carbohydrates' + sfx), fat: pick(nm, 'fat' + sfx),
    fiber: pick(nm, 'fiber' + sfx), sugar: pick(nm, 'sugars' + sfx), satFat: pick(nm, 'saturated-fat' + sfx),
    sodium, chol: g2mg(pick(nm, 'cholesterol' + sfx)), potassium: g2mg(pick(nm, 'potassium' + sfx)),
  };
  for (const k in n) if (n[k] == null) delete n[k];
  return n;
}

const cleanBrand = b => {
  const first = Array.isArray(b) ? b[0] : String(b || '').split(',')[0];
  return (first || '').replace(/^[a-z]{2}:/, '').trim();
};
const titleCase = s => (s === s.toUpperCase() || s === s.toLowerCase()
  ? s.toLowerCase().replace(/(^|[\s\-(/])([a-z])/g, (m, a, c) => a + c.toUpperCase()) : s);

/** Convert an Open Food Facts product into the app's food shape. Returns null if unusable. */
export function offToFood(p) {
  const name = (p.product_name || p.product_name_en || '').trim();
  const nm = p.nutriments || {};
  if (!name) return null;
  const brand = cleanBrand(p.brands);
  const base = { id: 'off:' + p.code, src: 'off', name: titleCase(name), brand: brand ? titleCase(brand) : '', barcode: p.code, img: p.image_front_small_url || '' };
  const per100 = nutrientsFrom(nm, '_100g');
  const sq = parseFloat(p.serving_quantity);
  const unit = p.serving_quantity_unit === 'ml' || /\d\s*ml\b/i.test(p.serving_size || '') ? 'ml' : 'g';
  if (per100.kcal != null) {
    const servings = [];
    if (sq > 0) {
      const raw = (p.serving_size || '').trim();
      const label = /[a-z]{3,}/i.test(raw.replace(/\b(ml|oz|fl)\b/gi, '')) && raw.length <= 34 ? raw : `1 serving (${Math.round(sq * 10) / 10} ${unit})`;
      servings.push({ label, mult: sq / 100 });
    }
    servings.push({ label: `100 ${unit}`, mult: 1 }, { label: `1 ${unit}`, mult: 0.01 });
    servings.push(unit === 'ml' ? { label: '1 fl oz', mult: 0.295735 } : { label: '1 oz', mult: 0.283495 });
    return { ...base, n: per100, servings };
  }
  const perServ = nutrientsFrom(nm, '_serving');
  if (perServ.kcal != null) return { ...base, n: perServ, servings: [{ label: p.serving_size || '1 serving', mult: 1 }] };
  return null;
}

async function getJSON(url, signal, timeout = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  signal?.addEventListener('abort', () => ctl.abort());
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

/**
 * Look up a barcode. Resolves { food } when found with nutrition,
 * { partial: {name, brand, barcode} } when the product exists without nutrition data,
 * or {} when unknown. Throws on network failure.
 */
export async function lookupBarcode(code) {
  code = String(code).replace(/\D/g, '');
  const variants = new Set([code, code.replace(/^0+/, ''), code.padStart(13, '0')]);
  const same = f => f.barcode && (variants.has(String(f.barcode)) || variants.has(String(f.barcode).replace(/^0+/, '')));
  const known = db.foods.find(same) || db.favorites.find(same) || db.recents.map(r => r.food).find(same);
  if (known) return { food: known };
  const j = await getJSON(`${OFF}/api/v2/product/${encodeURIComponent(code)}?fields=${FIELDS}`);
  if (j && j.status === 1 && j.product) {
    const food = offToFood({ ...j.product, code: j.product.code || code });
    if (food) return { food };
    const name = (j.product.product_name || j.product.product_name_en || '').trim();
    return { partial: { name, brand: cleanBrand(j.product.brands), barcode: code } };
  }
  return {};
}

const searchCache = new Map();
/** Online product search. Returns foods (possibly empty). Throws on network failure. */
export async function searchOnline(q, signal) {
  const key = q.trim().toLowerCase();
  if (searchCache.has(key)) return searchCache.get(key);
  let products;
  try {
    const j = await getJSON(`${OFF_SEARCH}?q=${encodeURIComponent(key)}&page_size=30&fields=${FIELDS}`, signal);
    products = j.hits || [];
  } catch (e) {
    if (signal?.aborted) throw e;
    const j = await getJSON(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(key)}&search_simple=1&action=process&json=1&page_size=30&fields=${FIELDS}`, signal, 20000);
    products = j.products || [];
  }
  const seen = new Set();
  const foods = [];
  for (const p of products) {
    const f = offToFood(p);
    if (!f) continue;
    const sig = (f.name + '|' + f.brand).toLowerCase();
    if (seen.has(sig)) continue;
    seen.add(sig);
    foods.push(f);
  }
  searchCache.set(key, foods);
  return foods;
}

// ---------- local search ----------
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
function score(food, tokens) {
  const name = norm(food.name), hay = name + ' ' + norm(food.brand || '');
  let s = 0;
  for (const t of tokens) {
    const i = hay.indexOf(t);
    if (i < 0) return -1;
    s += (i === 0 ? 30 : hay[i - 1] === ' ' ? 18 : 6);
    if (name.split(' ')[0] === t) s += 12;
  }
  return s - Math.min(20, name.length / 4);
}
/** Search foods already on the device: custom foods, favorites, recents and the bundled database. */
export function searchLocal(q, limit = 40) {
  const tokens = norm(q).split(' ').filter(Boolean);
  if (!tokens.length) return [];
  const pools = [[db.foods, 40], [db.favorites, 30], [db.recents.map(r => r.food), 25], [COMMON_FOODS, 0]];
  const best = new Map();
  for (const [pool, bonus] of pools) {
    for (const f of pool) {
      const s = score(f, tokens);
      if (s < 0) continue;
      const prev = best.get(f.id);
      if (!prev || prev.s < s + bonus) best.set(f.id, { f, s: s + bonus });
    }
  }
  return [...best.values()].sort((a, b) => b.s - a.s).slice(0, limit).map(x => x.f);
}
