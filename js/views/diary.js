// Diary tab: day summary, meals, water.
import { html, useState, num, ML_OZ, fmt, today, addDays, parseKey, dateKey, dayLabel, fmtDate, itemNut, sumItems, servingText, MACROS, NUTRIENTS, addNut,
  mlToDisplay, waterUnit, waterStep, isIOS, isStandalone } from '../lib.js';
import { db, useDB, getDay, dayTotals, removeEntry, restoreEntry, setWater, copyMeal, setSettings } from '../store.js';
import { nav, Page, Modal, Field, NumInput, Icon, Ring, Meter, SwipeRow, FoodIcon, toast, actionSheet, confirmDialog } from '../ui.js';
import { FoodDetail, MacroSplit } from './food.js';
import { AddFood, MealEditor } from './add.js';

function WeekStrip({ date, setDate }) {
  const d = parseKey(date);
  const start = new Date(d); start.setDate(d.getDate() - d.getDay());
  const t = today();
  const days = [...Array(7)].map((_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return dateKey(x); });
  return html`<div class="week" role="tablist" aria-label="Week">
    ${days.map(k => {
      const has = getDay(k).entries.length > 0;
      return html`<button key=${k} role="tab" aria-selected=${k === date} aria-label=${fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric' })}
          class=${'week-day' + (k === date ? ' on' : '') + (k === t ? ' today' : '')} onClick=${() => setDate(k)}>
        <small>${parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</small>
        <b>${parseKey(k).getDate()}</b>
        <i class=${has ? 'has' : ''}></i>
      </button>`;
    })}
  </div>`;
}

function Summary({ date }) {
  const t = dayTotals(date), g = db.goals;
  const left = g.kcal - t.kcal, over = left < 0;
  return html`<button class="card summary" onClick=${() => nav.open(DayNutrition, { date }, 'page')} aria-label="Daily summary, open nutrition details">
    <div class="summary-top">
      <div class="stat"><b>${fmt(t.kcal)}</b><span>Eaten</span></div>
      <${Ring} value=${t.kcal} max=${g.kcal} size=${156} stroke=${13} color=${over ? 'var(--danger)' : 'var(--ring)'}>
        <b class="ring-num">${fmt(Math.abs(left))}</b>
        <span class="ring-cap">${over ? 'kcal over' : 'kcal left'}</span>
      <//>
      <div class="stat"><b>${fmt(g.kcal)}</b><span>Goal</span></div>
    </div>
    <div class="macros">
      ${MACROS.map(m => html`<div class="macro" key=${m.k}>
        <div class="macro-head"><span><i class="dot" style=${`background:var(--${m.k})`}></i>${m.label}</span></div>
        <${Meter} value=${t[m.k]} max=${g[m.k]} color=${`var(--${m.k})`} />
        <div class="macro-val"><b>${fmt(t[m.k])}</b> / ${fmt(g[m.k])} g</div>
      </div>`)}
    </div>
  </button>`;
}

function MealCard({ date, meal, name }) {
  const entries = getDay(date).entries.filter(e => e.meal === meal);
  const t = sumItems(entries);
  const add = () => nav.open(AddFood, { ctx: { date, meal, depth: nav.depth() } }, 'page');
  const del = e => {
    const removed = removeEntry(date, e.id);
    if (removed) toast('Entry removed', { label: 'Undo', fn: () => restoreEntry(date, removed) });
  };
  const menu = () => actionSheet(name, [
    { label: 'Copy from yesterday', icon: 'copy', fn: () => {
      const n = copyMeal(addDays(date, -1), date, meal);
      toast(n ? `Copied ${n} item${n === 1 ? '' : 's'}` : `Nothing logged for ${name.toLowerCase()} yesterday`);
    } },
    entries.length && { label: 'Save as a meal', icon: 'meal', fn: () => nav.open(MealEditor, { items: entries }, 'page') },
    entries.length && { label: 'Clear this meal', icon: 'trash', danger: true, fn: async () => {
      if (await confirmDialog({ title: `Clear ${name.toLowerCase()}?`, message: `Removes ${entries.length} item${entries.length === 1 ? '' : 's'} from this day.`, confirmLabel: 'Clear', danger: true })) {
        entries.forEach(e => removeEntry(date, e.id));
      }
    } },
  ]);
  return html`<section class="card meal">
    <header class="meal-head">
      <h3>${name}</h3>
      ${entries.length > 0 && html`<span class="meal-kcal">${fmt(t.kcal)} kcal</span>`}
      <button class="icon-btn sm" aria-label=${`${name} options`} onClick=${menu}><${Icon} name="dots" size=${20} /></button>
    </header>
    ${entries.map(e => html`<${SwipeRow} key=${e.id} onDelete=${() => del(e)}>
      <div class="row" role="button" tabindex="0" onClick=${() => nav.open(FoodDetail, { food: e.food, si: e.si, qty: e.qty, entry: { date, id: e.id, meal: e.meal } }, 'page')}>
        <${FoodIcon} food=${e.food} />
        <div class="row-main">
          <div class="row-title">${e.food.name}</div>
          <div class="row-sub">${e.food.src === 'quick' ? 'Quick add' : (e.food.brand ? e.food.brand + ' · ' : '') + servingText(e)}</div>
        </div>
        <div class="row-kcal"><b>${fmt(itemNut(e).kcal)}</b><small>kcal</small></div>
      </div>
    <//>`)}
    <button class="meal-add" onClick=${add}><${Icon} name="plus" size=${18} sw=${2.3} /> Add food</button>
  </section>`;
}

function WaterCard({ date }) {
  const u = db.settings.units, ml = getDay(date).water || 0, goal = db.goals.water, step = waterStep(u);
  const show = v => fmt(mlToDisplay(v, u), 0);
  return html`<section class="card water">
    <span class="water-ic"><${Icon} name="drop" size=${20} /></span>
    <button class="water-main" aria-label="Edit water intake" onClick=${() => nav.open(WaterEdit, { date }, 'modal')}>
      <div class="water-head"><h3>Water</h3><span><b>${show(ml)}</b> / ${show(goal)} ${waterUnit(u)} <${Icon} name="edit" size=${14} /></span></div>
      <${Meter} value=${ml} max=${goal} color="var(--water)" />
    </button>
    <button class="round-btn" aria-label="Remove water" disabled=${ml <= 0} onClick=${() => setWater(date, ml - step)}><${Icon} name="minus" size=${18} sw=${2.3} /></button>
    <button class="round-btn fill" aria-label=${`Add ${show(step)} ${waterUnit(u)} of water`} onClick=${() => setWater(date, ml + step)}><${Icon} name="plus" size=${18} sw=${2.3} /></button>
  </section>`;
}

/** Set an exact water amount for the day, or add a custom amount. */
function WaterEdit({ date }) {
  const u = db.settings.units, unit = waterUnit(u);
  const [v, setV] = useState(String(Math.round(mlToDisplay(getDay(date).water || 0, u))));
  const n = num(v);
  const valid = n >= 0 && n < 100000;
  const steps = u === 'imperial' ? [8, 12, 16, 24] : [250, 330, 500, 750];
  const save = () => { setWater(date, u === 'imperial' ? n * ML_OZ : n); nav.close(); toast('Water updated'); };
  return html`<${Modal} title="Water">
    <div class="form">
      <${Field} label=${'Total for ' + dayLabel(date).toLowerCase()} suffix=${unit}><${NumInput} value=${v} onInput=${setV} autofocus /><//>
      <div>
        <span class="field-label">Add an amount (${unit})</span>
        <div class="chips flat">
          ${steps.map(s => html`<button key=${s} class="chip" onClick=${() => setV(String(Math.round(((Number.isFinite(n) ? n : 0) + s) * 10) / 10))}>+${s}</button>`)}
        </div>
      </div>
    </div>
    <button class="btn btn-primary" style="margin-top:18px" disabled=${!valid} onClick=${save}>Save</button>
    <button class="btn btn-ghost" style="margin-top:6px" onClick=${() => setV('0')}>Reset to 0</button>
  <//>`;
}

function InstallHint() {
  if (db.settings.installHintDismissed || isStandalone() || !isIOS()) return null;
  return html`<div class="card hint">
    <span class="hint-ic"><${Icon} name="share" size=${20} /></span>
    <div><b>Install the app</b><p>Tap the Share button in Safari, then “Add to Home Screen”.</p></div>
    <button class="icon-btn sm" aria-label="Dismiss" onClick=${() => setSettings({ installHintDismissed: true })}><${Icon} name="x" size=${18} /></button>
  </div>`;
}

export function Diary({ date, setDate }) {
  useDB();
  const isToday = date === today();
  return html`<div class="view">
    <header class="top">
      <div class="top-title">
        <h1>${dayLabel(date)}</h1>
        <p>${fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      </div>
      <div class="top-actions">
        ${!isToday && html`<button class="pill-btn" onClick=${() => setDate(today())}>Today</button>`}
        <button class="icon-btn soft" aria-label="Previous day" onClick=${() => setDate(addDays(date, -1))}><${Icon} name="chevL" /></button>
        <button class="icon-btn soft" aria-label="Next day" onClick=${() => setDate(addDays(date, 1))}><${Icon} name="chevR" /></button>
        <span class="icon-btn soft date-pick"><${Icon} name="calendar" size=${20} />
          <input type="date" aria-label="Pick a date" value=${date} onChange=${e => e.target.value && setDate(e.target.value)} /></span>
      </div>
    </header>
    <${WeekStrip} date=${date} setDate=${setDate} />
    <${InstallHint} />
    <${Summary} date=${date} />
    ${db.settings.meals.map((name, i) => html`<${MealCard} key=${i} date=${date} meal=${i} name=${name} />`)}
    <${WaterCard} date=${date} />
  </div>`;
}

// ---------- full nutrition breakdown for a day ----------
export function DayNutrition({ date }) {
  useDB();
  const entries = getDay(date).entries, g = db.goals;
  const t = {};
  entries.forEach(e => addNut(t, itemNut(e)));
  const perMeal = db.settings.meals.map((name, i) => ({ name, kcal: sumItems(entries.filter(e => e.meal === i)).kcal }));
  const goalOf = { kcal: g.kcal, protein: g.protein, carbs: g.carbs, fat: g.fat };
  return html`<${Page} title=${dayLabel(date)}>
    <div class="card pad">
      <div class="kcal-line"><div><span class="kcal-big">${fmt(t.kcal)}</span><span class="kcal-unit">kcal</span></div>
        <span class="muted small">Goal ${fmt(g.kcal)}</span></div>
      <${MacroSplit} n=${t} />
    </div>
    <h4 class="section-title">Nutrients</h4>
    <div class="card"><div class="facts">
      ${NUTRIENTS.map(x => html`<div key=${x.k} class=${'facts-row' + (x.sub ? ' sub' : '')}>
        <span>${x.label}</span>
        <span>${fmt(t[x.k] || 0, x.unit === 'g' && (t[x.k] || 0) < 100 ? 1 : 0)}${goalOf[x.k] ? html` <em>/ ${fmt(goalOf[x.k])}</em>` : ''} ${x.unit}</span>
      </div>`)}
    </div></div>
    <h4 class="section-title">By meal</h4>
    <div class="card"><div class="facts">
      ${perMeal.map(m => html`<div class="facts-row" key=${m.name}><span>${m.name}</span><span>${fmt(m.kcal)} kcal</span></div>`)}
    </div></div>
    <p class="footnote">Fiber, sugars, sodium and other details are only counted for foods that list them.</p>
  <//>`;
}
