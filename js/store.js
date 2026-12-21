// Local-first data store. Everything lives in IndexedDB on the device
// (with a localStorage fallback) and is mirrored in memory for sync reads.
import { useEffect, useState, uid, today, addDays, itemNut, addNut, APP_NAME } from './lib.js';

const DEFAULTS = () => ({
  settings: { units: 'imperial', theme: 'auto', meals: ['Breakfast', 'Lunch', 'Dinner', 'Snacks'], onboarded: false, installHintDismissed: false },
  profile: { sex: 'male', age: null, heightCm: null, activity: 1.375, rateKg: 0, goalWeightKg: null },
  goals: { kcal: 2000, protein: 150, carbs: 200, fat: 65, water: 2500 },
  weights: [],   // [{ date, kg }] sorted by date
  foods: [],     // custom foods
  meals: [],     // saved meals [{ id, name, items: [{food, si, qty}] }]
  recents: [],   // [{ food, si, qty, ts }]
  favorites: [], // [food]
  days: {},      // { 'YYYY-MM-DD': { entries: [{id, meal, food, si, qty, ts}], water: ml } }
});

export const db = DEFAULTS();
const TOP_KEYS = ['settings', 'profile', 'goals', 'weights', 'foods', 'meals', 'recents', 'favorites'];

// ---------- persistence ----------
let idb = null;
const LS = 'fuel:';
function openIDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('fuel-db', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
  });
}
const tx = mode => idb.transaction('kv', mode).objectStore('kv');
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

async function readAll() {
  const out = {};
  if (idb) {
    const store = tx('readonly');
    const [keys, vals] = await Promise.all([req(store.getAllKeys()), req(store.getAll())]);
    keys.forEach((k, i) => { out[k] = vals[i]; });
  } else {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(LS)) { try { out[k.slice(LS.length)] = JSON.parse(localStorage.getItem(k)); } catch { /* skip */ } }
    }
  }
  return out;
}
function write(key, val) {
  try {
    if (idb) { if (val === undefined) tx('readwrite').delete(key); else tx('readwrite').put(val, key); }
    else if (val === undefined) localStorage.removeItem(LS + key);
    else localStorage.setItem(LS + key, JSON.stringify(val));
  } catch (e) { console.error('persist failed', key, e); }
}
async function clearAll() {
  if (idb) await req(tx('readwrite').clear());
  else Object.keys(localStorage).filter(k => k.startsWith(LS)).forEach(k => localStorage.removeItem(k));
}

function hydrate(all) {
  const d = DEFAULTS();
  for (const k of TOP_KEYS) {
    const v = all[k];
    if (v == null) db[k] = d[k];
    else db[k] = Array.isArray(d[k]) ? v : { ...d[k], ...v };
  }
  db.days = {};
  for (const k in all) if (k.startsWith('day:')) db.days[k.slice(4)] = all[k];
}

export async function loadDB() {
  try { idb = await openIDB(); } catch { idb = null; }
  hydrate(await readAll());
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

function persist(...keys) {
  for (const k of keys) {
    if (k.startsWith('day:')) {
      const day = db.days[k.slice(4)];
      write(k, day && (day.entries.length || day.water) ? day : undefined);
    } else write(k, db[k]);
  }
  emit();
}

// ---------- reactivity ----------
const subs = new Set();
function emit() { subs.forEach(fn => fn()); }
/** Re-render the calling component whenever stored data changes. */
export function useDB() {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump(n => n + 1);
    subs.add(fn);
    return () => subs.delete(fn);
  }, []);
  return db;
}

// ---------- days & entries ----------
export const getDay = date => db.days[date] || { entries: [], water: 0 };
function day(date) { return db.days[date] || (db.days[date] = { entries: [], water: 0 }); }

export function dayTotals(date) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const e of getDay(date).entries) addNut(t, itemNut(e));
  return t;
}
export function addEntry(date, meal, item) {
  const e = { id: uid(), meal, food: item.food, si: item.si, qty: item.qty, ts: Date.now() };
  day(date).entries.push(e);
  touchRecent(item, false);
  persist('day:' + date, 'recents');
  return e;
}
export function addEntries(date, meal, items) {
  for (const it of items) day(date).entries.push({ id: uid(), meal, food: it.food, si: it.si, qty: it.qty, ts: Date.now() });
  persist('day:' + date);
}
export function updateEntry(date, id, patch) {
  const e = getDay(date).entries.find(x => x.id === id);
  if (e) { Object.assign(e, patch); persist('day:' + date); }
}
export function removeEntry(date, id) {
  const d = db.days[date];
  if (!d) return null;
  const i = d.entries.findIndex(x => x.id === id);
  if (i < 0) return null;
  const [e] = d.entries.splice(i, 1);
  persist('day:' + date);
  return e;
}
export function restoreEntry(date, e) { day(date).entries.push(e); persist('day:' + date); }
export function setWater(date, ml) { day(date).water = Math.max(0, Math.round(ml)); persist('day:' + date); }
export function copyMeal(fromDate, toDate, meal) {
  const src = getDay(fromDate).entries.filter(e => e.meal === meal);
  if (src.length) addEntries(toDate, meal, src);
  return src.length;
}

// ---------- recents / favorites / custom foods / meals ----------
function touchRecent(item, save = true) {
  if (!item.food.id || item.food.src === 'quick') return;
  db.recents = db.recents.filter(r => r.food.id !== item.food.id);
  db.recents.unshift({ food: item.food, si: item.si, qty: item.qty, ts: Date.now() });
  if (db.recents.length > 100) db.recents.length = 100;
  if (save) persist('recents');
}
export const isFav = food => db.favorites.some(f => f.id === food.id);
export function toggleFav(food) {
  if (isFav(food)) db.favorites = db.favorites.filter(f => f.id !== food.id);
  else db.favorites.unshift(food);
  persist('favorites');
}
export function saveFood(food) {
  const i = db.foods.findIndex(f => f.id === food.id);
  if (i >= 0) db.foods[i] = food; else db.foods.unshift(food);
  // keep copies in recents/favorites in sync with edits
  db.recents.forEach(r => { if (r.food.id === food.id) { r.food = food; r.si = Math.min(r.si, food.servings.length - 1); } });
  db.favorites = db.favorites.map(f => (f.id === food.id ? food : f));
  persist('foods', 'recents', 'favorites');
}
export function deleteFood(id) {
  db.foods = db.foods.filter(f => f.id !== id);
  db.recents = db.recents.filter(r => r.food.id !== id);
  db.favorites = db.favorites.filter(f => f.id !== id);
  persist('foods', 'recents', 'favorites');
}
export function saveMeal(meal) {
  const i = db.meals.findIndex(m => m.id === meal.id);
  if (i >= 0) db.meals[i] = meal; else db.meals.unshift(meal);
  persist('meals');
}
export function deleteMeal(id) { db.meals = db.meals.filter(m => m.id !== id); persist('meals'); }

// ---------- weight ----------
export function logWeight(date, kg) {
  db.weights = db.weights.filter(w => w.date !== date);
  db.weights.push({ date, kg });
  db.weights.sort((a, b) => (a.date < b.date ? -1 : 1));
  persist('weights');
}
export function removeWeight(date) { db.weights = db.weights.filter(w => w.date !== date); persist('weights'); }
export const latestWeight = () => db.weights[db.weights.length - 1] || null;

// ---------- settings ----------
export function setSettings(patch) { Object.assign(db.settings, patch); persist('settings'); }
export function setGoals(patch) { Object.assign(db.goals, patch); persist('goals'); }
export function setProfile(patch) { Object.assign(db.profile, patch); persist('profile'); }

// ---------- stats ----------
/** Consecutive days with at least one entry, ending today (or yesterday if today is empty). */
export function streak() {
  let d = today(), n = 0;
  if (!getDay(d).entries.length) d = addDays(d, -1);
  while (getDay(d).entries.length) { n++; d = addDays(d, -1); }
  return n;
}

/**
 * Work out what the user actually burns per day from their own logs:
 *   burn = average calories eaten − (weight change × 7700 kcal per kg) / days
 * Uses the last `windowDays` complete days (today is skipped — it isn't finished yet). Days under
 * 800 kcal are treated as partly logged and ignored. Weight change is the least-squares slope of the
 * weigh-ins, so one odd reading doesn't swing the result.
 */
export const BURN_NEEDS = { days: 10, weighIns: 4, span: 10 };
export function estimateBurn(windowDays = 28) {
  const end = addDays(today(), -1), start = addDays(end, -(windowDays - 1));
  const eaten = [];
  for (let d = start; d <= end; d = addDays(d, 1)) { const k = dayTotals(d).kcal; if (k >= 800) eaten.push(k); }
  const ws = db.weights.filter(w => w.date >= start);
  const x = ws.map(w => Math.round((new Date(w.date + 'T12:00') - new Date(start + 'T12:00')) / 864e5));
  const span = ws.length ? x[x.length - 1] - x[0] : 0;
  const out = { logged: eaten.length, weighIns: ws.length, span, windowDays,
    ready: eaten.length >= BURN_NEEDS.days && ws.length >= BURN_NEEDS.weighIns && span >= BURN_NEEDS.span };
  if (!out.ready) return out;
  const n = ws.length, mx = x.reduce((a, b) => a + b, 0) / n, my = ws.reduce((a, w) => a + w.kg, 0) / n;
  let sxy = 0, sxx = 0;
  ws.forEach((w, i) => { sxy += (x[i] - mx) * (w.kg - my); sxx += (x[i] - mx) ** 2; });
  const slope = sxx ? sxy / sxx : 0; // kg per day
  out.avgIntake = eaten.reduce((a, b) => a + b, 0) / eaten.length;
  out.kgPerWeek = slope * 7;
  out.tdee = Math.min(6000, Math.max(1000, out.avgIntake - slope * 7700));
  return out;
}

// ---------- backup ----------
export function exportData() {
  const data = {};
  for (const k of TOP_KEYS) data[k] = db[k];
  data.days = db.days;
  return { app: APP_NAME, format: 1, exportedAt: new Date().toISOString(), data };
}
export async function importData(obj) {
  const data = obj && obj.data;
  if (!data || typeof data !== 'object' || !data.settings || typeof data.days !== 'object') throw new Error('Not a valid backup file');
  await clearAll();
  const all = {};
  for (const k of TOP_KEYS) if (data[k] != null) all[k] = data[k];
  for (const d in data.days) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Array.isArray(data.days[d].entries)) all['day:' + d] = data.days[d];
  hydrate(all);
  for (const k in all) write(k, all[k]);
  emit();
}
export async function resetAll() {
  await clearAll();
  hydrate({});
  emit();
}
export function exportCSV() {
  const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['Date', 'Meal', 'Food', 'Brand', 'Quantity', 'Serving', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)']];
  for (const date of Object.keys(db.days).sort()) {
    for (const e of db.days[date].entries) {
      const n = itemNut(e), s = e.food.servings[e.si] || e.food.servings[0];
      rows.push([date, db.settings.meals[e.meal] || '', e.food.name, e.food.brand || '', e.qty, s.label,
        Math.round(n.kcal || 0), (n.protein || 0).toFixed(1), (n.carbs || 0).toFixed(1), (n.fat || 0).toFixed(1)]);
    }
  }
  return rows.map(r => r.map(esc).join(',')).join('\n');
}
