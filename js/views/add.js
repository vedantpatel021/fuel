// Add-food flow: search (local + online), recents, favorites, my foods, saved meals.
import { html, useState, useEffect, useRef, fmt, itemNut, sumItems, servingText, uid } from '../lib.js';
import { db, useDB, addEntries, saveMeal, deleteMeal } from '../store.js';
import { searchLocal, searchOnline } from '../api.js';
import { nav, Page, Icon, Segmented, FoodIcon, Empty, toast, confirmDialog, Field } from '../ui.js';
import { FoodDetail, FoodEditor, QuickAdd, commit } from './food.js';
import { Scanner } from './scanner.js';

function FoodRow({ item, ctx, onOpen }) {
  const { food } = item;
  const n = itemNut(item);
  const quickAdd = e => {
    e.stopPropagation();
    commit(ctx, item, false);
    toast(ctx.onPick ? `Added ${food.name}` : `Added to ${db.settings.meals[ctx.meal]}`);
  };
  return html`<div class="row" role="button" tabindex="0" onClick=${onOpen || (() => nav.open(FoodDetail, { ...item, ctx }, 'push'))}>
    <${FoodIcon} food=${food} />
    <div class="row-main">
      <div class="row-title">${food.name}</div>
      <div class="row-sub">${food.brand ? food.brand + ' · ' : ''}${servingText(item)}</div>
    </div>
    <div class="row-kcal"><b>${fmt(n.kcal)}</b><small>kcal</small></div>
    <button class="add-btn" aria-label=${`Add ${food.name}`} onClick=${quickAdd}><${Icon} name="plus" size=${18} sw=${2.4} /></button>
  </div>`;
}
const asItem = food => ({ food, si: 0, qty: 1 });

export function AddFood({ ctx: ctx0 }) {
  useDB();
  const [ctx] = useState(() => ({ ...ctx0, depth: ctx0.depth ?? nav.depth() - 1 }));
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('recent');
  const [online, setOnline] = useState({ state: 'idle', foods: [] });
  const inputRef = useRef();
  const query = q.trim();

  useEffect(() => {
    if (query.length < 2) { setOnline({ state: 'idle', foods: [] }); return; }
    const ctl = new AbortController();
    setOnline(o => ({ state: 'loading', foods: [] }));
    const t = setTimeout(async () => {
      try {
        const foods = await searchOnline(query, ctl.signal);
        if (!ctl.signal.aborted) setOnline({ state: 'done', foods });
      } catch {
        if (!ctl.signal.aborted) setOnline({ state: 'error', foods: [] });
      }
    }, 450);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query]);

  const meals = db.settings.meals;
  const title = ctx.onPick ? 'Add food' : `Add to ${meals[ctx.meal]}`;
  const local = query ? searchLocal(query) : [];
  const localIds = new Set(local.map(f => f.id));
  const recentById = new Map(db.recents.map(r => [r.food.id, r]));
  const toItem = f => recentById.get(f.id) || asItem(f);

  const tools = html`<div class="tools">
    <button class="tool" onClick=${() => nav.open(Scanner, { ctx }, 'page')}><span class="tool-ic"><${Icon} name="scan" /></span>Scan</button>
    <button class="tool" onClick=${() => nav.open(QuickAdd, { ctx }, 'modal')}><span class="tool-ic"><${Icon} name="bolt" /></span>Quick add</button>
    <button class="tool" onClick=${() => nav.open(FoodEditor, { ctx }, 'page')}><span class="tool-ic"><${Icon} name="edit" /></span>Create</button>
  </div>`;

  let body;
  if (query) {
    body = html`
      ${local.length > 0 && html`<div class="card list">${local.map(f => html`<${FoodRow} key=${f.id} item=${toItem(f)} ctx=${ctx} />`)}</div>`}
      <h4 class="section-title with-status">Brands & packaged foods
        ${online.state === 'loading' && html`<span class="spinner" aria-label="Searching"></span>`}</h4>
      ${online.state === 'done' && online.foods.filter(f => !localIds.has(f.id)).length > 0 &&
        html`<div class="card list">${online.foods.filter(f => !localIds.has(f.id)).map(f => html`<${FoodRow} key=${f.id} item=${asItem(f)} ctx=${ctx} />`)}</div>`}
      ${online.state === 'loading' && html`<div class="card list">${[0, 1, 2].map(i => html`<div class="row skeleton" key=${i}><span class="food-ic"></span><div class="row-main"><div class="sk-line w60"></div><div class="sk-line w35"></div></div></div>`)}</div>`}
      ${online.state === 'error' && html`<p class="footnote">Couldn't reach the online food database. Check your connection — foods saved on this device still work.</p>`}
      ${online.state === 'idle' && query.length < 2 && html`<p class="footnote">Keep typing to search packaged foods.</p>`}
      ${online.state === 'done' && !online.foods.length && !local.length && html`<${Empty} icon="search" title="No matches" text=${`Nothing found for “${query}”. You can add it yourself.`}>
        <button class="btn btn-soft" onClick=${() => nav.open(FoodEditor, { ctx, preset: { name: query } }, 'page')}>Create “${query}”</button><//>`}
      ${online.state === 'done' && !online.foods.length && local.length > 0 && html`<p class="footnote">No packaged foods matched.</p>`}`;
  } else if (tab === 'recent') {
    body = html`${tools}
      ${db.recents.length ? html`<h4 class="section-title">Recent</h4>
        <div class="card list">${db.recents.slice(0, 40).map(r => html`<${FoodRow} key=${r.food.id} item=${r} ctx=${ctx} />`)}</div>`
      : html`<${Empty} icon="search" title="Find your first food" text="Search above, scan a barcode, or use Quick add for a rough entry. Foods you log show up here for one-tap adding." />`}`;
  } else if (tab === 'favorites') {
    body = db.favorites.length
      ? html`<div class="card list">${db.favorites.map(f => html`<${FoodRow} key=${f.id} item=${toItem(f)} ctx=${ctx} />`)}</div>`
      : html`<${Empty} icon="star" title="No favorites yet" text="Tap the star on any food to keep it here." />`;
  } else if (tab === 'mine') {
    body = html`<button class="btn btn-soft" style="margin-bottom:14px" onClick=${() => nav.open(FoodEditor, { ctx }, 'page')}><${Icon} name="plus" size=${18} /> Create food</button>
      ${db.foods.length ? html`<div class="card list">${db.foods.map(f => html`<${FoodRow} key=${f.id} item=${toItem(f)} ctx=${ctx} />`)}</div>`
      : html`<${Empty} icon="edit" title="No custom foods" text="Create foods for home recipes or anything the database is missing." />`}`;
  } else {
    body = html`<button class="btn btn-soft" style="margin-bottom:14px" onClick=${() => nav.open(MealEditor, {}, 'page')}><${Icon} name="plus" size=${18} /> New meal</button>
      ${db.meals.length ? html`<div class="card list">${db.meals.map(m => html`<${MealRow} key=${m.id} meal=${m} ctx=${ctx} />`)}</div>`
      : html`<${Empty} icon="meal" title="No saved meals" text="Save foods you often eat together, then log them all in one tap." />`}`;
  }

  return html`<${Page} title=${title}>
    <div class="search-wrap">
      <div class="search">
        <${Icon} name="search" size=${19} />
        <input ref=${inputRef} type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck=${false}
          placeholder="Search foods" value=${q} onInput=${e => setQ(e.target.value)} aria-label="Search foods" />
        ${q && html`<button class="clear" aria-label="Clear search" onClick=${() => { setQ(''); inputRef.current?.focus(); }}><${Icon} name="x" size=${15} sw=${2.6} /></button>`}
      </div>
      <button class="scan-btn" aria-label="Scan barcode" onClick=${() => nav.open(Scanner, { ctx }, 'page')}><${Icon} name="scan" /></button>
    </div>
    ${!query && html`<${Segmented} small value=${tab} onChange=${setTab}
      options=${[{ value: 'recent', label: 'Recent' }, { value: 'favorites', label: 'Favorites' }, { value: 'mine', label: 'My foods' }, ...(ctx.onPick ? [] : [{ value: 'meals', label: 'Meals' }])]} />`}
    <div class="add-body">${body}</div>
  <//>`;
}

// ---------- saved meals ----------
function MealRow({ meal, ctx }) {
  const t = sumItems(meal.items);
  const addAll = e => {
    e.stopPropagation();
    addEntries(ctx.date, ctx.meal, meal.items);
    toast(`Added ${meal.items.length} items to ${db.settings.meals[ctx.meal]}`);
  };
  return html`<div class="row" role="button" tabindex="0" onClick=${() => nav.open(MealDetail, { id: meal.id, ctx }, 'push')}>
    <span class="food-ic tint"><${Icon} name="meal" size=${18} /></span>
    <div class="row-main">
      <div class="row-title">${meal.name}</div>
      <div class="row-sub">${meal.items.length} item${meal.items.length === 1 ? '' : 's'} · P ${fmt(t.protein)} · C ${fmt(t.carbs)} · F ${fmt(t.fat)}</div>
    </div>
    <div class="row-kcal"><b>${fmt(t.kcal)}</b><small>kcal</small></div>
    ${ctx && html`<button class="add-btn" aria-label=${`Add ${meal.name}`} onClick=${addAll}><${Icon} name="plus" size=${18} sw=${2.4} /></button>`}
  </div>`;
}

export function MealDetail({ id, ctx }) {
  useDB();
  const meal = db.meals.find(m => m.id === id);
  if (!meal) return html`<${Page} title="Meal" back="back"><${Empty} title="This meal was deleted" /><//>`;
  const t = sumItems(meal.items);
  const add = () => {
    addEntries(ctx.date, ctx.meal, meal.items);
    toast(`Added to ${db.settings.meals[ctx.meal]}`);
    nav.close(nav.depth() - ctx.depth);
  };
  return html`<${Page} title=${meal.name} back="back"
      right=${html`<button class="icon-btn" aria-label="Edit meal" onClick=${() => nav.open(MealEditor, { meal }, 'page')}><${Icon} name="edit" /></button>`}
      footer=${ctx && html`<button class="btn btn-primary" onClick=${add}>Add all to ${db.settings.meals[ctx.meal]}</button>`}>
    <div class="card pad">
      <div class="kcal-line"><div><span class="kcal-big">${fmt(t.kcal)}</span><span class="kcal-unit">kcal</span></div>
        <span class="muted small">P ${fmt(t.protein)} g · C ${fmt(t.carbs)} g · F ${fmt(t.fat)} g</span></div>
    </div>
    <h4 class="section-title">Items</h4>
    <div class="card list">${meal.items.map((it, i) => html`<div class="row static" key=${i}>
      <${FoodIcon} food=${it.food} />
      <div class="row-main"><div class="row-title">${it.food.name}</div><div class="row-sub">${servingText(it)}</div></div>
      <div class="row-kcal"><b>${fmt(itemNut(it).kcal)}</b><small>kcal</small></div>
    </div>`)}</div>
  <//>`;
}

export function MealEditor({ meal, items: initial }) {
  const [name, setName] = useState(meal?.name || '');
  const [items, setItems] = useState(() => (meal?.items || initial || []).map(({ food, si, qty }) => ({ food, si, qty })));
  const t = sumItems(items);
  const valid = name.trim() && items.length > 0;
  const pick = () => nav.open(AddFood, { ctx: { onPick: it => setItems(p => [...p, it]), pickLabel: 'Add to meal', depth: nav.depth() } }, 'page');
  const editItem = i => nav.open(FoodDetail, {
    ...items[i],
    ctx: { onPick: it => setItems(p => p.map((x, j) => (j === i ? it : x))), pickLabel: 'Update', depth: nav.depth() },
  }, 'push');
  const save = () => {
    saveMeal({ id: meal?.id || 'm:' + uid(), name: name.trim(), items });
    toast(meal ? 'Meal updated' : 'Meal saved');
    nav.close();
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: 'Delete this meal?', confirmLabel: 'Delete', danger: true }))) return;
    deleteMeal(meal.id);
    nav.close();
    toast('Meal deleted');
  };
  return html`<${Page} title=${meal ? 'Edit meal' : 'New meal'}
      right=${meal && html`<button class="icon-btn danger" aria-label="Delete meal" onClick=${remove}><${Icon} name="trash" /></button>`}
      footer=${html`<button class="btn btn-primary" disabled=${!valid} onClick=${save}>Save meal</button>`}>
    <div class="card pad form">
      <${Field} label="Meal name"><input class="input" value=${name} onInput=${e => setName(e.target.value)} placeholder="e.g. Usual breakfast" /><//>
    </div>
    <h4 class="section-title">Items${items.length ? ` · ${fmt(t.kcal)} kcal` : ''}</h4>
    ${items.length > 0 && html`<div class="card list">${items.map((it, i) => html`<div class="row" key=${i} role="button" tabindex="0" onClick=${() => editItem(i)}>
      <${FoodIcon} food=${it.food} />
      <div class="row-main"><div class="row-title">${it.food.name}</div><div class="row-sub">${servingText(it)} · ${fmt(itemNut(it).kcal)} kcal</div></div>
      <button class="icon-btn sm" aria-label="Remove item" onClick=${e => { e.stopPropagation(); setItems(p => p.filter((_, j) => j !== i)); }}><${Icon} name="x" size=${18} /></button>
    </div>`)}</div>`}
    <button class="btn btn-soft" style="margin-top:12px" onClick=${pick}><${Icon} name="plus" size=${18} /> Add food</button>
  <//>`;
}
