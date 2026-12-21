// Progress tab: calorie history, averages, macro split, daily breakdown.
import { html, useState, fmt, today, addDays, parseKey, fmtDate, dayLabel, MACROS } from '../lib.js';
import { db, useDB, getDay, dayTotals, streak } from '../store.js';
import { Segmented, Icon, Empty } from '../ui.js';
import { BarChart } from '../charts.js';
import { MacroSplit } from './food.js';

const RANGES = [{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }];

export function Progress({ goToDate }) {
  useDB();
  const [range, setRange] = useState(7);
  const end = today();
  const days = [...Array(range)].map((_, i) => {
    const k = addDays(end, i - range + 1);
    return { k, t: dayTotals(k), logged: getDay(k).entries.length > 0 };
  });
  const logged = days.filter(d => d.logged);
  const avg = key => (logged.length ? logged.reduce((s, d) => s + d.t[key], 0) / logged.length : 0);
  const avgN = { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat') };
  const g = db.goals;
  const onTarget = logged.filter(d => Math.abs(d.t.kcal - g.kcal) <= g.kcal * 0.1).length;

  const tickEvery = range === 7 ? 1 : range === 30 ? 7 : 30;
  const data = days.map((d, i) => ({
    value: Math.round(d.t.kcal),
    label: fmtDate(d.k),
    sub: d.logged ? `P ${fmt(d.t.protein)} · C ${fmt(d.t.carbs)} · F ${fmt(d.t.fat)}` : 'Nothing logged',
    tick: (range - 1 - i) % tickEvery === 0
      ? (range === 7 ? parseKey(d.k).toLocaleDateString(undefined, { weekday: 'narrow' }) : parseKey(d.k).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }))
      : '',
  }));
  const diff = avgN.kcal - g.kcal;

  return html`<div class="view">
    <header class="top"><div class="top-title"><h1>Progress</h1></div></header>
    <${Segmented} value=${range} onChange=${setRange} options=${RANGES} />

    <div class="tiles">
      <div class="card tile"><span>Avg. calories</span><b>${fmt(avgN.kcal)}</b>
        <small>${logged.length ? `${fmt(Math.abs(diff))} ${diff > 0 ? 'over' : 'under'} goal` : 'No days logged'}</small></div>
      <div class="card tile"><span>Avg. protein</span><b>${fmt(avgN.protein)}<em>g</em></b><small>Goal ${fmt(g.protein)} g</small></div>
      <div class="card tile"><span>Days logged</span><b>${logged.length}<em>/ ${range}</em></b><small>${onTarget} within 10% of goal</small></div>
      <div class="card tile"><span>Streak</span><b>${streak()}<em>day${streak() === 1 ? '' : 's'}</em></b><small>Logged in a row</small></div>
    </div>

    <section class="card pad">
      <div class="card-head"><h3>Calories</h3><span class="muted small">per day · kcal</span></div>
      <${BarChart} data=${data} goal=${g.kcal} unit=" kcal" />
    </section>

    <section class="card pad">
      <div class="card-head"><h3>Average macros</h3><span class="muted small">on logged days</span></div>
      ${logged.length ? html`<${MacroSplit} n=${avgN} />
        <div class="goal-rows">
          ${MACROS.map(m => html`<div key=${m.k}><span><i class="dot" style=${`background:var(--${m.k})`}></i>${m.label}</span>
            <span>${fmt(avgN[m.k])} g avg <em>· goal ${fmt(g[m.k])} g</em></span></div>`)}
        </div>`
      : html`<p class="muted small" style="margin:6px 0 0">Log a few days to see how your macros average out.</p>`}
    </section>

    <h4 class="section-title">Daily breakdown</h4>
    ${logged.length ? html`<div class="card list">
      ${[...logged].reverse().map(d => html`<div class="row" key=${d.k} role="button" tabindex="0" onClick=${() => goToDate(d.k)}>
        <div class="row-main">
          <div class="row-title">${dayLabel(d.k)}</div>
          <div class="row-sub">P ${fmt(d.t.protein)} g · C ${fmt(d.t.carbs)} g · F ${fmt(d.t.fat)} g</div>
        </div>
        <div class="row-kcal"><b>${fmt(d.t.kcal)}</b><small>kcal</small></div>
        <span class="chev"><${Icon} name="chevR" size=${18} /></span>
      </div>`)}
    </div>` : html`<${Empty} icon="chart" title="Nothing to chart yet" text="Your calorie and macro history appears here once you start logging." />`}
  </div>`;
}
