// Food detail (log / edit an entry), custom food editor and quick add.
import { html, useState, useMemo, num, fmt, round1, qtyStr, scaleNut, uid, NUTRIENTS, MACROS } from '../lib.js';
import { db, useDB, addEntry, updateEntry, removeEntry, restoreEntry, toggleFav, isFav, saveFood, deleteFood } from '../store.js';
import { nav, Page, Modal, Icon, Field, NumInput, FoodIcon, toast, confirmDialog } from '../ui.js';

const UNIT_RE = /^1 (g|ml|oz|fl oz)$/;

/** Log an item to the diary (or hand it to a picker) and unwind the add flow. */
export function commit(ctx, item, close = true) {
  if (ctx.onPick) ctx.onPick(item);
  else addEntry(ctx.date, ctx.meal, item);
  if (close) nav.close(nav.depth() - ctx.depth);
}

export function MacroSplit({ n }) {
  const parts = MACROS.map(m => ({ ...m, g: n[m.k] || 0, cal: (n[m.k] || 0) * m.kcal }));
  const total = parts.reduce((s, p) => s + p.cal, 0);
  return html`<div class="split">
    <div class="split-bar" role="img" aria-label="Share of calories from protein, carbs and fat">
      ${total > 0 ? parts.map(p => p.cal > 0 && html`<i key=${p.k} style=${`flex:${p.cal};background:var(--${p.k})`}></i>`) : html`<i style="flex:1;background:var(--surface-3)"></i>`}
    </div>
    <div class="split-legend">
      ${parts.map(p => html`<div key=${p.k}>
        <span class="split-val">${fmt(p.g, p.g < 10 ? 1 : 0)}<small>g</small></span>
        <span class="split-name"><i class="dot" style=${`background:var(--${p.k})`}></i>${p.label}</span>
        <span class="split-pct">${total > 0 ? Math.round((p.cal / total) * 100) : 0}%</span>
      </div>`)}
    </div>
  </div>`;
}

export function NutritionFacts({ n }) {
  const rows = NUTRIENTS.filter(x => n[x.k] != null);
  return html`<div class="facts">
    ${rows.map(x => html`<div key=${x.k} class=${'facts-row' + (x.sub ? ' sub' : '')}>
      <span>${x.label}</span>
      <span>${fmt(n[x.k], x.unit === 'g' && n[x.k] < 100 ? 1 : 0)} ${x.unit}</span>
    </div>`)}
  </div>`;
}

export function FoodDetail({ food, si = 0, qty = 1, ctx, entry }) {
  useDB();
  const [s, setS] = useState(Math.min(si, food.servings.length - 1));
  const [q, setQ] = useState(qtyStr(qty));
  const [meal, setMeal] = useState(entry ? entry.meal : ctx?.meal ?? 0);
  const serving = food.servings[s];
  const qn = num(q);
  const valid = qn > 0 && qn < 100000;
  const n = useMemo(() => scaleNut(food.n, serving.mult * (valid ? qn : 0)), [food, s, q]);
  const meals = db.settings.meals;
  const quick = food.src === 'quick';
  const custom = food.src === 'custom';

  const changeServing = idx => {
    const next = food.servings[idx];
    if (UNIT_RE.test(next.label) && valid) {
      const amount = (qn * serving.mult) / next.mult;
      setQ(qtyStr(amount >= 10 ? Math.round(amount) : round1(amount)));
    } else if (UNIT_RE.test(serving.label)) setQ('1');
    setS(idx);
  };
  const save = () => {
    if (!valid) return;
    const item = { food, si: s, qty: qn };
    if (entry) {
      updateEntry(entry.date, entry.id, { si: s, qty: qn, meal });
      nav.close();
    } else {
      commit({ ...ctx, meal }, item);
      toast(ctx.onPick ? 'Added' : `Added to ${meals[meal]}`);
    }
  };
  const del = () => {
    const e = removeEntry(entry.date, entry.id);
    nav.close();
    if (e) toast('Entry removed', { label: 'Undo', fn: () => restoreEntry(entry.date, e) });
  };
  const pctGoal = db.goals.kcal > 0 ? Math.round(((n.kcal || 0) / db.goals.kcal) * 100) : 0;
  const fav = isFav(food);

  const right = html`
    ${!quick && food.id && html`<button class=${'icon-btn' + (fav ? ' fav-on' : '')} aria-label="Favorite" aria-pressed=${fav}
      onClick=${() => { toggleFav(food); toast(fav ? 'Removed from favorites' : 'Added to favorites'); }}>
      <${Icon} name="star" fill=${fav ? 'currentColor' : 'none'} /></button>`}
    ${entry && html`<button class="icon-btn danger" aria-label="Delete entry" onClick=${del}><${Icon} name="trash" /></button>`}`;

  const footer = html`<button class="btn btn-primary" disabled=${!valid} onClick=${save}>
    ${entry ? 'Save changes' : ctx?.onPick ? (ctx.pickLabel || 'Add') : `Add to ${meals[meal]}`}</button>`;

  return html`<${Page} title=${entry ? 'Edit entry' : 'Add food'} right=${right} footer=${footer} back=${entry ? 'close' : 'back'}>
    <div class="food-hero">
      <${FoodIcon} food=${food} />
      <div>
        <h3>${food.name}</h3>
        ${food.brand && html`<p>${food.brand}</p>`}
      </div>
    </div>

    ${!quick && html`<div class="card pad">
      <div class="amount-row">
        <${Field} label="Amount"><${NumInput} value=${q} onInput=${setQ} aria-label="Amount" /><//>
        <${Field} label="Serving">
          <select class="input" value=${s} onChange=${e => changeServing(+e.target.value)} aria-label="Serving size">
            ${food.servings.map((sv, i) => html`<option value=${i}>${sv.label.replace(/^1 (g|ml|oz|fl oz)$/, '$1')}</option>`)}
          </select>
        <//>
      </div>
      ${!ctx?.onPick && html`<div class="chips" role="tablist" aria-label="Meal">
        ${meals.map((m, i) => html`<button key=${i} class=${'chip' + (i === meal ? ' on' : '')} onClick=${() => setMeal(i)}>${m}</button>`)}
      </div>`}
    </div>`}
    ${quick && !ctx?.onPick && html`<div class="card pad"><div class="chips">
      ${meals.map((m, i) => html`<button key=${i} class=${'chip' + (i === meal ? ' on' : '')} onClick=${() => setMeal(i)}>${m}</button>`)}
    </div></div>`}

    <div class="card pad">
      <div class="kcal-line">
        <div><span class="kcal-big">${fmt(n.kcal)}</span><span class="kcal-unit">kcal</span></div>
        ${db.goals.kcal > 0 && html`<span class="muted small">${pctGoal}% of daily goal</span>`}
      </div>
      <${MacroSplit} n=${n} />
    </div>

    <h4 class="section-title">Nutrition facts</h4>
    <div class="card"><${NutritionFacts} n=${n} /></div>

    ${custom && html`<button class="btn btn-soft" style="margin-top:14px" onClick=${() => nav.open(FoodEditor, { food }, 'page')}>
      <${Icon} name="edit" size=${18} /> Edit this food</button>`}
    ${food.src === 'off' && html`<p class="footnote">Nutrition data from Open Food Facts. Community-sourced — check it against the label.</p>`}
    ${food.src === 'common' && html`<p class="footnote">Typical values for generic foods (USDA reference data).</p>`}
  <//>`;
}

// ---------- custom food editor ----------
const EXTRA = [['fiber', 'Fiber', 'g'], ['sugar', 'Sugars', 'g'], ['satFat', 'Saturated fat', 'g'], ['sodium', 'Sodium', 'mg']];

export function FoodEditor({ food, preset, ctx, closeN = 2 }) {
  const c = food?.custom || {};
  const [f, setF] = useState(() => ({
    name: food?.name || preset?.name || '', brand: food?.brand || preset?.brand || '',
    serving: c.serving || '1 serving', grams: c.grams ? String(c.grams) : '',
    barcode: food?.barcode || preset?.barcode || '',
    ...Object.fromEntries(['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'satFat', 'sodium'].map(k => [k, food?.n?.[k] != null ? String(round1(food.n[k])) : ''])),
  }));
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const macroKcal = (num(f.protein) || 0) * 4 + (num(f.carbs) || 0) * 4 + (num(f.fat) || 0) * 9;
  const kcal = f.kcal !== '' ? num(f.kcal) : macroKcal;
  const valid = f.name.trim() && Number.isFinite(kcal) && kcal >= 0 && (f.kcal !== '' || macroKcal > 0);

  const save = () => {
    const n = { kcal, protein: num(f.protein) || 0, carbs: num(f.carbs) || 0, fat: num(f.fat) || 0 };
    for (const [k] of EXTRA) { const v = num(f[k]); if (Number.isFinite(v)) n[k] = v; }
    const grams = num(f.grams);
    const label = (f.serving.trim() || '1 serving') + (grams > 0 ? ` (${qtyStr(grams)} g)` : '');
    const servings = [{ label, mult: 1 }];
    if (grams > 0) servings.push({ label: '100 g', mult: 100 / grams }, { label: '1 g', mult: 1 / grams }, { label: '1 oz', mult: 28.3495 / grams });
    const out = {
      id: food?.id || 'u:' + uid(), src: 'custom', name: f.name.trim(), brand: f.brand.trim(),
      barcode: f.barcode.replace(/\D/g, '') || undefined, n, servings,
      custom: { serving: f.serving.trim() || '1 serving', grams: grams > 0 ? grams : null },
    };
    saveFood(out);
    toast(food ? 'Food updated' : 'Food saved to My Foods');
    if (ctx) nav.replace(FoodDetail, { food: out, ctx }, 'page');
    else nav.close(food ? closeN : 1); // editing from a detail view closes that stale view too
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: 'Delete this food?', message: 'Entries you already logged keep their numbers.', confirmLabel: 'Delete', danger: true }))) return;
    deleteFood(food.id);
    nav.close(closeN);
    toast('Food deleted');
  };

  const footer = html`<button class="btn btn-primary" disabled=${!valid} onClick=${save}>${food ? 'Save changes' : 'Save food'}</button>`;
  return html`<${Page} title=${food ? 'Edit food' : 'Create food'} footer=${footer}
      right=${food && html`<button class="icon-btn danger" aria-label="Delete food" onClick=${remove}><${Icon} name="trash" /></button>`}>
    <div class="card pad form">
      <${Field} label="Name"><input class="input" value=${f.name} onInput=${e => set('name')(e.target.value)} placeholder="e.g. Mom's lasagna" autocapitalize="sentences" /><//>
      <${Field} label="Brand (optional)"><input class="input" value=${f.brand} onInput=${e => set('brand')(e.target.value)} placeholder="Brand" /><//>
      <div class="grid2">
        <${Field} label="Serving size"><input class="input" value=${f.serving} onInput=${e => set('serving')(e.target.value)} placeholder="1 slice" /><//>
        <${Field} label="Weight (optional)" suffix="g"><${NumInput} value=${f.grams} onInput=${set('grams')} placeholder="—" /><//>
      </div>
    </div>
    <h4 class="section-title">Per serving</h4>
    <div class="card pad form">
      <${Field} label="Calories" suffix="kcal" hint=${f.kcal === '' && macroKcal > 0 ? `Leave blank to use ${fmt(macroKcal)} kcal from macros` : null}>
        <${NumInput} value=${f.kcal} onInput=${set('kcal')} placeholder=${macroKcal > 0 ? fmt(macroKcal) : '0'} /><//>
      <div class="grid3">
        <${Field} label="Protein" suffix="g"><${NumInput} value=${f.protein} onInput=${set('protein')} /><//>
        <${Field} label="Carbs" suffix="g"><${NumInput} value=${f.carbs} onInput=${set('carbs')} /><//>
        <${Field} label="Fat" suffix="g"><${NumInput} value=${f.fat} onInput=${set('fat')} /><//>
      </div>
    </div>
    <h4 class="section-title">More (optional)</h4>
    <div class="card pad form">
      <div class="grid2">
        ${EXTRA.map(([k, label, unit]) => html`<${Field} key=${k} label=${label} suffix=${unit}><${NumInput} value=${f[k]} onInput=${set(k)} placeholder="—" /><//>`)}
      </div>
      <${Field} label="Barcode" hint="Lets the scanner find this food next time">
        <input class="input" inputmode="numeric" value=${f.barcode} onInput=${e => set('barcode')(e.target.value)} placeholder="Optional" /><//>
    </div>
  <//>`;
}

// ---------- quick add ----------
export function QuickAdd({ ctx }) {
  const [f, setF] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const macroKcal = (num(f.protein) || 0) * 4 + (num(f.carbs) || 0) * 4 + (num(f.fat) || 0) * 9;
  const kcal = f.kcal !== '' ? num(f.kcal) : macroKcal;
  const valid = Number.isFinite(kcal) && kcal > 0;
  const save = () => {
    const food = {
      src: 'quick', name: f.name.trim() || 'Quick add', brand: '',
      n: { kcal, protein: num(f.protein) || 0, carbs: num(f.carbs) || 0, fat: num(f.fat) || 0 },
      servings: [{ label: '1 serving', mult: 1 }],
    };
    commit(ctx, { food, si: 0, qty: 1 });
    toast(ctx.onPick ? 'Added' : `Added to ${db.settings.meals[ctx.meal]}`);
  };
  return html`<${Modal} title="Quick add">
    <div class="form">
      <${Field} label="Calories" suffix="kcal"><${NumInput} value=${f.kcal} onInput=${set('kcal')} placeholder=${macroKcal > 0 ? fmt(macroKcal) : '0'} autofocus /><//>
      <div class="grid3">
        <${Field} label="Protein" suffix="g"><${NumInput} value=${f.protein} onInput=${set('protein')} /><//>
        <${Field} label="Carbs" suffix="g"><${NumInput} value=${f.carbs} onInput=${set('carbs')} /><//>
        <${Field} label="Fat" suffix="g"><${NumInput} value=${f.fat} onInput=${set('fat')} /><//>
      </div>
      <${Field} label="Label (optional)"><input class="input" value=${f.name} onInput=${e => set('name')(e.target.value)} placeholder="e.g. Dinner at Sam's" /><//>
    </div>
    <button class="btn btn-primary" style="margin-top:16px" disabled=${!valid} onClick=${save}>Add</button>
  <//>`;
}
