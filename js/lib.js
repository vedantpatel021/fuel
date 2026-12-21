// Shared helpers: Preact re-exports, dates, numbers, units, nutrition math.
export {
  h, html, render, Component, createContext, useState, useReducer, useEffect,
  useLayoutEffect, useRef, useMemo, useCallback, useContext,
} from '../vendor/preact.js';

export const APP_NAME = 'Fuel';
export const APP_VERSION = '1.0.2';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad = n => String(n).padStart(2, '0');

// ---- dates (local time, keyed as YYYY-MM-DD) ----
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
export const today = () => dateKey();
export const diffDays = (a, b) => Math.round((parseKey(a) - parseKey(b)) / 864e5);
export const fmtDate = (k, opts = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  parseKey(k).toLocaleDateString(undefined, opts);
export function dayLabel(k) {
  const d = diffDays(k, today());
  if (d === 0) return 'Today';
  if (d === -1) return 'Yesterday';
  if (d === 1) return 'Tomorrow';
  return fmtDate(k);
}

// ---- numbers ----
export function num(v) {
  if (typeof v === 'number') return v;
  if (v == null) return NaN;
  const s = String(v).replace(',', '.').replace(/[^0-9.\-]/g, '');
  return s === '' ? NaN : parseFloat(s);
}
export const fmt = (v, d = 0) => (Number.isFinite(+v) ? +v : 0).toLocaleString(undefined, { maximumFractionDigits: d });
export const round1 = v => Math.round((v || 0) * 10) / 10;
/** Trim a quantity for display: 1.5, 2, 0.25 */
export const qtyStr = v => String(Math.round((v || 0) * 100) / 100);

// ---- units ----
export const KG_LB = 2.2046226;
export const ML_OZ = 29.5735;
export const kgToDisplay = (kg, units) => (units === 'imperial' ? kg * KG_LB : kg);
export const displayToKg = (v, units) => (units === 'imperial' ? v / KG_LB : v);
export const weightUnit = units => (units === 'imperial' ? 'lb' : 'kg');
export const mlToDisplay = (ml, units) => (units === 'imperial' ? ml / ML_OZ : ml);
export const waterUnit = units => (units === 'imperial' ? 'fl oz' : 'ml');
export const waterStep = units => (units === 'imperial' ? 8 * ML_OZ : 250);

// ---- nutrients ----
export const NUTRIENTS = [
  { k: 'kcal', label: 'Calories', unit: 'kcal' },
  { k: 'protein', label: 'Protein', unit: 'g' },
  { k: 'carbs', label: 'Carbohydrates', unit: 'g' },
  { k: 'fiber', label: 'Fiber', unit: 'g', sub: true },
  { k: 'sugar', label: 'Sugars', unit: 'g', sub: true },
  { k: 'fat', label: 'Fat', unit: 'g' },
  { k: 'satFat', label: 'Saturated fat', unit: 'g', sub: true },
  { k: 'sodium', label: 'Sodium', unit: 'mg' },
  { k: 'chol', label: 'Cholesterol', unit: 'mg' },
  { k: 'potassium', label: 'Potassium', unit: 'mg' },
];
export const MACROS = [
  { k: 'protein', label: 'Protein', short: 'P', kcal: 4 },
  { k: 'carbs', label: 'Carbs', short: 'C', kcal: 4 },
  { k: 'fat', label: 'Fat', short: 'F', kcal: 9 },
];

export function scaleNut(n, m) {
  const out = {};
  for (const k in n) if (n[k] != null) out[k] = n[k] * m;
  return out;
}
export function addNut(a, b) {
  for (const k in b) if (b[k] != null) a[k] = (a[k] || 0) + b[k];
  return a;
}
/** Nutrients for a logged item: { food, si (serving index), qty } */
export function itemNut(it) {
  const s = it.food.servings[it.si] || it.food.servings[0];
  return scaleNut(it.food.n, s.mult * it.qty);
}
export function sumItems(items) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const it of items) addNut(t, itemNut(it));
  return t;
}
export function servingText(it) {
  const s = it.food.servings[it.si] || it.food.servings[0];
  const m = /^1 (g|ml|oz|fl oz)$/.exec(s.label);
  if (m) return `${qtyStr(it.qty)} ${m[1]}`;
  return it.qty === 1 ? s.label : `${qtyStr(it.qty)} × ${s.label}`;
}

// ---- energy targets (Mifflin-St Jeor) ----
export const ACTIVITY = [
  { k: 1.2, label: 'Sedentary', desc: 'Desk job, little exercise' },
  { k: 1.375, label: 'Lightly active', desc: 'Light exercise 1–3 days a week' },
  { k: 1.55, label: 'Moderately active', desc: 'Exercise 3–5 days a week' },
  { k: 1.725, label: 'Very active', desc: 'Hard exercise 6–7 days a week' },
  { k: 1.9, label: 'Athlete', desc: 'Physical job or twice-a-day training' },
];
export const GOALS = [
  { k: 'lose', label: 'Lose weight', desc: 'Eat a little under what you burn' },
  { k: 'recomp', label: 'Build muscle & lose fat', desc: 'Near maintenance with high protein, for people who lift' },
  { k: 'maintain', label: 'Maintain', desc: 'Stay around your current weight' },
  { k: 'gain', label: 'Gain weight', desc: 'Build with a small surplus' },
];
export const goalOf = p => p.goal || (p.rateKg < 0 ? 'lose' : p.rateKg > 0 ? 'gain' : 'maintain');

/**
 * Daily calorie + macro targets from a known daily burn.
 * p: { sex, weightKg, goal, rateKg } — rateKg is kg per week (negative to lose); 1 kg of body fat ~ 7700 kcal.
 * 'recomp' (build muscle while losing fat) = about 10% under maintenance with the highest protein setting.
 */
export function targetsFromBurn(tdee, p) {
  const goal = goalOf(p);
  const delta = goal === 'recomp' ? -tdee * 0.1 : goal === 'maintain' ? 0 : ((p.rateKg || 0) * 7700) / 7;
  const floor = p.sex === 'female' ? 1200 : 1500;
  const kcal = Math.max(floor, Math.round((tdee + delta) / 10) * 10);
  const perKg = { recomp: 2.1, lose: 2.0, gain: 1.8, maintain: 1.6 }[goal];
  let protein = Math.round((perKg * p.weightKg) / 5) * 5;
  protein = Math.min(protein, Math.round((kcal * 0.4) / 4));
  const fat = Math.round((kcal * 0.27) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, tdee: Math.round(tdee) };
}
/** Formula estimate of daily burn (Mifflin-St Jeor x activity). */
export function formulaBurn(p) {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'female' ? -161 : 5);
  return bmr * (p.activity || 1.375);
}
export const computeTargets = p => targetsFromBurn(formulaBurn(p), p);

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
