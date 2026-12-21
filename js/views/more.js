// More tab: goals, preferences, library, backup, install help.
import { html, useState, useRef, num, fmt, MACROS, kgToDisplay, displayToKg, weightUnit, mlToDisplay, waterUnit, ML_OZ, round1, sumItems,
  APP_NAME, APP_VERSION, isStandalone, today } from '../lib.js';
import { db, useDB, setGoals, setProfile, setSettings, exportData, importData, exportCSV, resetAll } from '../store.js';
import { nav, Page, Icon, Segmented, Field, NumInput, FoodIcon, Empty, toast, confirmDialog, saveFile } from '../ui.js';
import { FoodEditor, MacroSplit } from './food.js';
import { MealEditor } from './add.js';
import { Setup } from './onboarding.js';

function Row({ icon, label, value, onClick, danger }) {
  return html`<button class=${'row nav-row' + (danger ? ' danger' : '')} onClick=${onClick}>
    ${icon && html`<span class="row-ic"><${Icon} name=${icon} size=${19} /></span>`}
    <span class="row-main"><span class="row-title">${label}</span></span>
    ${value && html`<span class="row-value">${value}</span>`}
    ${!danger && html`<span class="chev"><${Icon} name="chevR" size=${18} /></span>`}
  </button>`;
}

export function applyTheme() {
  const t = db.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('fuel-theme', t); } catch { /* private mode */ }
}

export function More() {
  useDB();
  const fileRef = useRef();
  const g = db.goals, s = db.settings;
  const stamp = today();

  const doImport = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      if (!obj?.data?.days) throw new Error('bad');
      const n = Object.keys(obj.data.days).length;
      if (!(await confirmDialog({ title: 'Restore this backup?', message: `It contains ${n} day${n === 1 ? '' : 's'} of entries and will replace everything currently on this device.`, confirmLabel: 'Replace my data', danger: true }))) return;
      await importData(obj);
      applyTheme();
      toast('Backup restored');
    } catch { toast('That file isn’t a Fuel backup'); }
  };
  const share = async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: APP_NAME, text: 'Free macro tracker — open in Safari and add it to your Home Screen.', url });
      else { await navigator.clipboard.writeText(url); toast('Link copied'); }
    } catch { /* cancelled */ }
  };
  const erase = async () => {
    if (!(await confirmDialog({ title: 'Erase everything?', message: 'Deletes all entries, foods, weigh-ins and settings from this device. This can’t be undone.', confirmLabel: 'Erase all data', danger: true }))) return;
    await resetAll();
    applyTheme();
  };

  return html`<div class="view">
    <header class="top"><div class="top-title"><h1>More</h1></div></header>

    <button class="card goal-card" onClick=${() => nav.open(GoalsEditor, {}, 'page')}>
      <div class="card-head"><h3>Daily targets</h3><span class="link">Edit</span></div>
      <div class="goal-kcal">${fmt(g.kcal)}<em>kcal</em></div>
      <div class="goal-macros">${MACROS.map(m => html`<span key=${m.k}><i class="dot" style=${`background:var(--${m.k})`}></i>${m.label} <b>${fmt(g[m.k])} g</b></span>`)}</div>
    </button>

    <h4 class="section-title">Preferences</h4>
    <div class="card pad prefs">
      <div class="pref"><span>Units</span><${Segmented} small value=${s.units} onChange=${v => setSettings({ units: v })} options=${[{ value: 'imperial', label: 'lb · oz' }, { value: 'metric', label: 'kg · ml' }]} /></div>
      <div class="pref"><span>Appearance</span><${Segmented} small value=${s.theme} onChange=${v => { setSettings({ theme: v }); applyTheme(); }} options=${[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
    </div>
    <div class="card list" style="margin-top:12px">
      <${Row} icon="diary" label="Meal names" value=${`${s.meals.length} meals`} onClick=${() => nav.open(MealNames, {}, 'page')} />
    </div>

    <h4 class="section-title">Library</h4>
    <div class="card list">
      <${Row} icon="edit" label="My foods" value=${db.foods.length || ''} onClick=${() => nav.open(MyFoods, {}, 'page')} />
      <${Row} icon="meal" label="Saved meals" value=${db.meals.length || ''} onClick=${() => nav.open(SavedMeals, {}, 'page')} />
    </div>

    <h4 class="section-title">Your data</h4>
    <div class="card list">
      <${Row} icon="download" label="Back up to a file" onClick=${() => saveFile(`fuel-backup-${stamp}.json`, JSON.stringify(exportData()), 'application/json')} />
      <${Row} icon="upload" label="Restore from a backup" onClick=${() => fileRef.current.click()} />
      <${Row} icon="chart" label="Export diary as spreadsheet (CSV)" onClick=${() => saveFile(`fuel-diary-${stamp}.csv`, exportCSV(), 'text/csv')} />
    </div>
    <input ref=${fileRef} type="file" accept=".json,application/json" hidden onChange=${doImport} />
    <p class="footnote">Everything is stored only on this device. Back up now and then — especially before switching phones.</p>

    <h4 class="section-title">App</h4>
    <div class="card list">
      ${!isStandalone() && html`<${Row} icon="phone" label="Install on your phone" onClick=${() => nav.open(InstallGuide, {}, 'page')} />`}
      <${Row} icon="share" label="Share with a friend" onClick=${share} />
      <${Row} icon="info" label="About" value=${'v' + APP_VERSION} onClick=${() => nav.open(About, {}, 'page')} />
    </div>
    <div class="card list" style="margin-top:12px">
      <${Row} icon="trash" label="Erase all data" danger onClick=${erase} />
    </div>
  </div>`;
}

function GoalsEditor() {
  useDB();
  const u = db.settings.units, g = db.goals;
  const [f, setF] = useState({
    kcal: String(g.kcal), protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat),
    water: String(Math.round(mlToDisplay(g.water, u))),
    goalWeight: db.profile.goalWeightKg ? String(round1(kgToDisplay(db.profile.goalWeightKg, u))) : '',
  });
  const set = k => v => setF(p => ({ ...p, [k]: v }));
  const n = { protein: num(f.protein) || 0, carbs: num(f.carbs) || 0, fat: num(f.fat) || 0 };
  const macroKcal = n.protein * 4 + n.carbs * 4 + n.fat * 9;
  const kcal = num(f.kcal);
  const valid = kcal >= 500 && kcal <= 10000;
  const off = Math.round(macroKcal - kcal);
  const save = () => {
    const water = num(f.water), gw = num(f.goalWeight);
    setGoals({ kcal: Math.round(kcal), protein: Math.round(n.protein), carbs: Math.round(n.carbs), fat: Math.round(n.fat),
      water: water > 0 ? Math.round(u === 'imperial' ? water * ML_OZ : water) : g.water });
    setProfile({ goalWeightKg: gw > 0 ? displayToKg(gw, u) : null });
    toast('Targets saved');
    nav.close();
  };
  return html`<${Page} title="Daily targets" footer=${html`<button class="btn btn-primary" disabled=${!valid} onClick=${save}>Save</button>`}>
    <div class="card pad form">
      <${Field} label="Calories" suffix="kcal"><${NumInput} value=${f.kcal} onInput=${set('kcal')} /><//>
      <div class="grid3">
        ${MACROS.map(m => html`<${Field} key=${m.k} label=${html`<i class="dot" style=${`background:var(--${m.k})`}></i>${m.label}`} suffix="g"><${NumInput} value=${f[m.k]} onInput=${set(m.k)} /><//>`)}
      </div>
      <${MacroSplit} n=${n} />
      ${valid && Math.abs(off) > 25 && html`<div class="note">
        <span>Macros add up to ${fmt(macroKcal)} kcal — ${fmt(Math.abs(off))} ${off > 0 ? 'over' : 'under'} your calorie target.</span>
        <button class="link" onClick=${() => set('kcal')(String(Math.round(macroKcal)))}>Use ${fmt(macroKcal)}</button>
      </div>`}
    </div>
    <div class="card pad form" style="margin-top:12px">
      <div class="grid2">
        <${Field} label="Water" suffix=${waterUnit(u)}><${NumInput} value=${f.water} onInput=${set('water')} /><//>
        <${Field} label="Goal weight" suffix=${weightUnit(u)}><${NumInput} value=${f.goalWeight} onInput=${set('goalWeight')} placeholder="—" /><//>
      </div>
    </div>
    <button class="btn btn-soft" style="margin-top:14px" onClick=${() => nav.replace(SetupLayer, {}, 'page')}><${Icon} name="target" size=${18} /> Calculate targets for me</button>
  <//>`;
}
function SetupLayer() { return html`<${Setup} recalc onDone=${() => { nav.close(); toast('Targets updated'); }} />`; }

function MealNames() {
  const [names, setNames] = useState([...db.settings.meals]);
  const save = () => {
    setSettings({ meals: names.map((n, i) => n.trim() || db.settings.meals[i]) });
    nav.close();
  };
  return html`<${Page} title="Meal names" footer=${html`<button class="btn btn-primary" onClick=${save}>Save</button>`}>
    <div class="card pad form">
      ${names.map((n, i) => html`<${Field} key=${i} label=${`Meal ${i + 1}`}>
        <input class="input" value=${n} maxlength="24" onInput=${e => setNames(p => p.map((x, j) => (j === i ? e.target.value : x)))} /><//>`)}
    </div>
    <p class="footnote">Rename the four diary sections to fit your day — for example “Pre-workout” or “Late snack”.</p>
  <//>`;
}

function MyFoods() {
  useDB();
  return html`<${Page} title="My foods" right=${html`<button class="icon-btn" aria-label="Create food" onClick=${() => nav.open(FoodEditor, {}, 'page')}><${Icon} name="plus" /></button>`}>
    ${db.foods.length ? html`<div class="card list">${db.foods.map(f => html`<div class="row" key=${f.id} role="button" tabindex="0" onClick=${() => nav.open(FoodEditor, { food: f, closeN: 1 }, 'page')}>
      <${FoodIcon} food=${f} />
      <div class="row-main"><div class="row-title">${f.name}</div><div class="row-sub">${f.brand ? f.brand + ' · ' : ''}${f.servings[0].label}</div></div>
      <div class="row-kcal"><b>${fmt(f.n.kcal)}</b><small>kcal</small></div>
    </div>`)}</div>`
    : html`<${Empty} icon="edit" title="No custom foods yet" text="Create foods for home recipes or anything the database is missing.">
        <button class="btn btn-soft" onClick=${() => nav.open(FoodEditor, {}, 'page')}>Create a food</button><//>`}
  <//>`;
}

function SavedMeals() {
  useDB();
  return html`<${Page} title="Saved meals" right=${html`<button class="icon-btn" aria-label="New meal" onClick=${() => nav.open(MealEditor, {}, 'page')}><${Icon} name="plus" /></button>`}>
    ${db.meals.length ? html`<div class="card list">${db.meals.map(m => html`<div class="row" key=${m.id} role="button" tabindex="0" onClick=${() => nav.open(MealEditor, { meal: m }, 'page')}>
      <span class="food-ic tint"><${Icon} name="meal" size=${18} /></span>
      <div class="row-main"><div class="row-title">${m.name}</div><div class="row-sub">${m.items.length} item${m.items.length === 1 ? '' : 's'}</div></div>
      <div class="row-kcal"><b>${fmt(sumItems(m.items).kcal)}</b><small>kcal</small></div>
    </div>`)}</div>`
    : html`<${Empty} icon="meal" title="No saved meals yet" text="Group foods you often eat together and log them in one tap.">
        <button class="btn btn-soft" onClick=${() => nav.open(MealEditor, {}, 'page')}>Create a meal</button><//>`}
  <//>`;
}

function InstallGuide() {
  return html`<${Page} title="Install on your phone">
    <h4 class="section-title" style="margin-top:4px">iPhone & iPad</h4>
    <div class="card pad steps-list">
      <div><b>1</b><span>Open this page in <strong>Safari</strong>.</span></div>
      <div><b>2</b><span>Tap the <strong>Share</strong> button <${Icon} name="share" size=${17} />.</span></div>
      <div><b>3</b><span>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</span></div>
      <div><b>4</b><span>Open ${APP_NAME} from your Home Screen. It runs full screen and works offline.</span></div>
    </div>
    <h4 class="section-title">Android</h4>
    <div class="card pad steps-list">
      <div><b>1</b><span>Open this page in <strong>Chrome</strong>.</span></div>
      <div><b>2</b><span>Tap the <strong>⋮</strong> menu, then <strong>Add to Home screen</strong> or <strong>Install app</strong>.</span></div>
    </div>
    <p class="footnote">Set the app up from the Home Screen icon, not the Safari tab — the two keep separate data on iPhone.</p>
  <//>`;
}

function About() {
  return html`<${Page} title="About">
    <div class="about">
      <img src="icons/icon.svg" width="72" height="72" alt="" />
      <h3>${APP_NAME}</h3><p>Version ${APP_VERSION}</p>
    </div>
    <div class="card pad prose">
      <p><b>Private by design.</b> There are no accounts and no servers. Your diary, foods and weight stay on this device unless you export a backup.</p>
      <p><b>Food data.</b> Barcode and packaged-food lookups use <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, a free community database available under the Open Database License. Everyday foods use typical USDA reference values.</p>
      <p><b>Not medical advice.</b> Calorie targets are estimates (Mifflin-St Jeor equation). Talk to a professional before making big changes to your diet.</p>
    </div>
  <//>`;
}
