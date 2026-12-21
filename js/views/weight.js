// Weight tab: weigh-ins, smoothed trend, goal.
import { html, useState, num, fmt, today, addDays, diffDays, fmtDate, dayLabel, kgToDisplay, displayToKg, weightUnit, round1 } from '../lib.js';
import { db, useDB, logWeight, removeWeight } from '../store.js';
import { nav, Modal, Segmented, Icon, Field, NumInput, SwipeRow, Empty, toast } from '../ui.js';
import { LineChart } from '../charts.js';

const RANGES = [{ value: 30, label: '1M' }, { value: 90, label: '3M' }, { value: 180, label: '6M' }, { value: 365, label: '1Y' }, { value: 0, label: 'All' }];

/** Exponentially smoothed trend so day-to-day water swings don't hide the direction. */
function withTrend(weights) {
  let t = null;
  return weights.map(w => { t = t == null ? w.kg : t + 0.25 * (w.kg - t); return { ...w, trend: t }; });
}

export function LogWeight({ date: d0, kg }) {
  const u = db.settings.units;
  const [date, setDate] = useState(d0 || today());
  const existing = kg ?? db.weights.find(w => w.date === date)?.kg ?? db.weights[db.weights.length - 1]?.kg;
  const [v, setV] = useState(existing ? String(round1(kgToDisplay(existing, u))) : '');
  const n = num(v);
  const valid = n > 0 && n < 1500;
  const save = () => { logWeight(date, displayToKg(n, u)); nav.close(); toast('Weight saved'); };
  return html`<${Modal} title="Log weight">
    <div class="form">
      <${Field} label="Weight" suffix=${weightUnit(u)}><${NumInput} value=${v} onInput=${setV} autofocus /><//>
      <${Field} label="Date"><input class="input" type="date" value=${date} max=${today()} onChange=${e => e.target.value && setDate(e.target.value)} /><//>
    </div>
    <button class="btn btn-primary" style="margin-top:16px" disabled=${!valid} onClick=${save}>Save</button>
  <//>`;
}

export function Weight() {
  useDB();
  const [range, setRange] = useState(90);
  const u = db.settings.units, unit = weightUnit(u);
  const show = kg => kgToDisplay(kg, u);
  const all = withTrend(db.weights);
  const from = range ? addDays(today(), -range) : '0000';
  const inRange = all.filter(w => w.date >= from);
  const latest = all[all.length - 1];
  const goalKg = db.profile.goalWeightKg;
  const open = (date, kg) => nav.open(LogWeight, { date, kg }, 'modal');

  if (!latest) {
    return html`<div class="view">
      <header class="top"><div class="top-title"><h1>Weight</h1></div></header>
      <${Empty} icon="scale" title="Track your weight" text="Log a weigh-in whenever you step on the scale. A trend line smooths out the daily ups and downs.">
        <button class="btn btn-primary" style="width:auto;padding:0 28px" onClick=${() => open()}>Log first weigh-in</button><//>
    </div>`;
  }

  const first = inRange[0] || latest;
  const change = show(latest.kg) - show(first.kg);
  const toGo = goalKg ? show(latest.kg) - show(goalKg) : null;
  const base = inRange.length ? inRange[0].date : latest.date;
  const pts = inRange.map(w => ({ x: diffDays(w.date, base), y: show(w.kg), label: fmtDate(w.date, { month: 'short', day: 'numeric', year: 'numeric' }), sub: `Trend ${fmt(show(w.trend), 1)} ${unit}` }));
  const trend = inRange.map(w => ({ x: diffDays(w.date, base), y: show(w.trend) }));
  const useTrend = inRange.length >= 4;
  const tk = w => ({ x: diffDays(w.date, base), label: fmtDate(w.date, { month: 'short', day: 'numeric' }) });
  const xTicks = inRange.length > 2 ? [tk(inRange[0]), tk(inRange[inRange.length - 1])] : inRange.map(tk);
  const perWeek = inRange.length >= 2 ? ((show(latest.trend) - show(first.trend)) / Math.max(1, diffDays(latest.date, first.date))) * 7 : null;

  return html`<div class="view">
    <header class="top">
      <div class="top-title"><h1>Weight</h1></div>
      <div class="top-actions"><button class="pill-btn solid" onClick=${() => open()}><${Icon} name="plus" size=${16} sw=${2.5} /> Log</button></div>
    </header>

    <section class="card pad">
      <div class="hero-row">
        <div>
          <span class="muted small">Latest · ${dayLabel(latest.date)}</span>
          <div class="hero-num">${fmt(show(latest.kg), 1)}<em>${unit}</em></div>
        </div>
        <div class="hero-side">
          ${inRange.length > 1 && html`<div><b>${change > 0 ? '+' : change < 0 ? '−' : ''}${fmt(Math.abs(change), 1)} ${unit}</b><span>${range ? 'this period' : 'all time'}</span></div>`}
          ${toGo != null && html`<div><b>${Math.abs(toGo) < 0.05 ? 'At goal' : `${fmt(Math.abs(toGo), 1)} ${unit}`}</b><span>${Math.abs(toGo) < 0.05 ? `${fmt(show(goalKg), 1)} ${unit}` : 'to goal'}</span></div>`}
        </div>
      </div>
      <${Segmented} small value=${range} onChange=${setRange} options=${RANGES} />
      ${inRange.length >= 2
        ? html`<${LineChart} points=${pts} trend=${useTrend ? trend : null} goal=${goalKg ? show(goalKg) : null} xTicks=${xTicks} unit=${' ' + unit} />
          ${useTrend && html`<div class="legend"><span><i class="key-dot"></i>Weigh-in</span><span><i class="key-line"></i>Trend</span>
            ${perWeek != null && html`<span class="legend-end">${perWeek > 0 ? '+' : perWeek < 0 ? '−' : ''}${fmt(Math.abs(perWeek), 1)} ${unit}/week</span>`}</div>`}`
        : html`<p class="muted small center" style="margin:26px 0 12px">${inRange.length ? 'Log one more weigh-in to see your chart.' : 'No weigh-ins in this period.'}</p>`}
    </section>

    <h4 class="section-title">History</h4>
    <div class="card list">
      ${[...all].reverse().slice(0, 120).map((w, i, arr) => {
        const prev = arr[i + 1];
        const d = prev ? show(w.kg) - show(prev.kg) : null;
        return html`<${SwipeRow} key=${w.date} onDelete=${() => { removeWeight(w.date); toast('Weigh-in removed', { label: 'Undo', fn: () => logWeight(w.date, w.kg) }); }}>
          <div class="row" role="button" tabindex="0" onClick=${() => open(w.date, w.kg)}>
            <div class="row-main"><div class="row-title">${fmtDate(w.date, { month: 'long', day: 'numeric' })}</div>
              <div class="row-sub">${Math.abs(diffDays(w.date, today())) <= 1 ? dayLabel(w.date) : fmtDate(w.date, { weekday: 'long', year: 'numeric' })}</div></div>
            <div class="row-kcal"><b>${fmt(show(w.kg), 1)} ${unit}</b>
              <small>${d == null ? 'First entry' : Math.abs(d) < 0.05 ? 'No change' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 1)}`}</small></div>
          </div>
        <//>`;
      })}
    </div>
  </div>`;
}
