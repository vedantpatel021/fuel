// Progress tab: calorie history, averages, macro split, daily breakdown.
import { html, useState, fmt, today, addDays, parseKey, fmtDate, dayLabel, MACROS, GOALS, goalOf, targetsFromBurn, formulaBurn, kgToDisplay, weightUnit } from '../lib.js';
import { db, useDB, getDay, dayTotals, streak, estimateBurn, BURN_NEEDS, latestWeight, setGoals } from '../store.js';
import { Segmented, Icon, Empty, Meter, toast, confirmDialog } from '../ui.js';
import { BarChart } from '../charts.js';
import { MacroSplit } from './food.js';

/** "What you actually burn", worked out from the user's own food and weight logs. */
function BurnCard() {
  const e = estimateBurn(), u = db.settings.units, p = db.profile, lw = latestWeight();
  if (!e.ready) {
    const left = [
      e.logged < BURN_NEEDS.days && `${BURN_NEEDS.days - e.logged} more full day${BURN_NEEDS.days - e.logged === 1 ? '' : 's'} of food`,
      e.weighIns < BURN_NEEDS.weighIns && `${BURN_NEEDS.weighIns - e.weighIns} more weigh-in${BURN_NEEDS.weighIns - e.weighIns === 1 ? '' : 's'}`,
      e.weighIns >= BURN_NEEDS.weighIns && e.span < BURN_NEEDS.span && `weigh-ins spread over ${BURN_NEEDS.span - e.span} more day${BURN_NEEDS.span - e.span === 1 ? '' : 's'}`,
    ].filter(Boolean);
    return html`<section class="card pad">
      <div class="card-head"><h3>Your real calorie burn</h3><span class="muted small">not ready yet</span></div>
      <p class="muted small" style="margin:0 0 12px;line-height:1.45">Once there is enough history, Fuel works out what you actually burn from your own food and weight logs, and checks your targets against it.</p>
      <div class="burn-need">
        <div><b>${Math.min(e.logged, BURN_NEEDS.days)}<em>/ ${BURN_NEEDS.days}</em></b><span>full days logged</span><${Meter} value=${e.logged} max=${BURN_NEEDS.days} color="var(--accent-mark)" /></div>
        <div><b>${Math.min(e.weighIns, BURN_NEEDS.weighIns)}<em>/ ${BURN_NEEDS.weighIns}</em></b><span>weigh-ins</span><${Meter} value=${e.weighIns} max=${BURN_NEEDS.weighIns} color="var(--accent-mark)" /></div>
      </div>
      <p class="muted small" style="margin:12px 0 0">Still needed in the last 4 weeks: ${left.join(', ')}.</p>
    </section>`;
  }
  const g = db.goals;
  const t = targetsFromBurn(e.tdee, { ...p, weightKg: lw.kg });
  const formula = p.age && p.heightCm ? Math.round(formulaBurn({ ...p, weightKg: lw.kg }) / 10) * 10 : null;
  const perWeek = kgToDisplay(e.kgPerWeek, u);
  const trend = Math.abs(perWeek) < 0.05 ? 'held steady' : `${perWeek > 0 ? 'rose' : 'fell'} ${fmt(Math.abs(perWeek), 1)} ${weightUnit(u)} a week`;
  const differs = Math.abs(t.kcal - g.kcal) >= 75;
  const goalName = GOALS.find(x => x.k === goalOf(p)).label.toLowerCase();
  const apply = async () => {
    const ok = await confirmDialog({
      title: 'Update your targets?',
      message: `${fmt(t.kcal)} kcal · protein ${t.protein} g · carbs ${t.carbs} g · fat ${t.fat} g. Based on your goal: ${goalName}.`,
      confirmLabel: 'Update targets',
    });
    if (ok) { setGoals({ kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat }); toast('Targets updated'); }
  };
  return html`<section class="card pad">
    <div class="card-head"><h3>Your real calorie burn</h3><span class="muted small">last ${e.windowDays} days</span></div>
    <div class="kcal-line" style="margin-bottom:8px"><div><span class="kcal-big">${fmt(Math.round(e.tdee / 10) * 10)}</span><span class="kcal-unit">kcal / day</span></div>
      ${formula && html`<span class="muted small">Formula guess ${fmt(formula)}</span>`}</div>
    <p class="muted small" style="margin:0;line-height:1.45">You ate ${fmt(Math.round(e.avgIntake / 10) * 10)} kcal a day on ${e.logged} logged days and your weight ${trend}, across ${e.weighIns} weigh-ins.</p>
    ${differs
      ? html`<div class="note" style="margin-top:14px"><span>For your goal (${goalName}) that points to <b style="color:var(--text)">${fmt(t.kcal)} kcal</b>. Your target is ${fmt(g.kcal)}.</span></div>
          <button class="btn btn-soft" style="margin-top:10px" onClick=${apply}>Update targets to ${fmt(t.kcal)} kcal</button>`
      : html`<div class="note" style="margin-top:14px"><span>Your ${fmt(g.kcal)} kcal target fits your goal (${goalName}).</span></div>`}
  </section>`;
}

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

    <${BurnCard} />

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
