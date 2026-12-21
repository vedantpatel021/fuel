// Small hand-rolled SVG charts (column chart + line chart) with touch scrubbing.
import { html, useState, useRef, useLayoutEffect, clamp, fmt } from './lib.js';

function useWidth() {
  const ref = useRef();
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Round axis bounds/ticks to clean numbers. */
export function niceScale(lo, hi, count = 4) {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const min = Math.floor(lo / step) * step, max = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = min; v <= max + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { min, max, ticks, step };
}

const PAD = { t: 14, r: 40, b: 24, l: 4 };

function Tooltip({ x, width, children }) {
  const left = clamp(x, 70, Math.max(70, width - 70));
  return html`<div class="chart-tip" style=${`left:${left}px`}>${children}</div>`;
}

function scrubHandlers(pick, setSel) {
  const at = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSel(pick(e.clientX - rect.left));
  };
  return {
    onPointerDown: at,
    onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) at(e); },
    onPointerLeave: e => { if (e.pointerType === 'mouse') setSel(null); },
  };
}

/**
 * Column chart for one series.
 * data: [{ label, tick, value, sub }] — `tick` is the (optional) x-axis label, `label`/`sub` feed the tooltip.
 */
export function BarChart({ data, goal, goalLabel = 'Goal', height = 190, unit = '' }) {
  const [ref, width] = useWidth();
  const [sel, setSel] = useState(null);
  const n = data.length;
  const pw = Math.max(10, width - PAD.l - PAD.r), ph = height - PAD.t - PAD.b;
  const top = Math.max(goal || 0, ...data.map(d => d.value), 1);
  const sc = niceScale(0, top * 1.05, 3);
  const y = v => PAD.t + ph - (v / sc.max) * ph;
  const band = pw / n;
  const bw = clamp(band - (band > 8 ? 4 : 1), 1.5, 24);
  const rad = Math.min(4, bw / 2);
  const cx = i => PAD.l + band * (i + 0.5);
  const handlers = scrubHandlers(px => clamp(Math.floor((px - PAD.l) / band), 0, n - 1), setSel);
  const s = sel != null ? data[sel] : null;

  return html`<div class="chart" ref=${ref} style=${`height:${height}px`}>
    ${width > 0 && html`<svg width=${width} height=${height} role="img" aria-label="Column chart" ...${handlers}>
      ${sc.ticks.map(t => html`<g key=${t}>
        <line x1=${PAD.l} x2=${PAD.l + pw} y1=${y(t)} y2=${y(t)} class=${t === 0 ? 'axis' : 'grid'} />
        <text x=${width - PAD.r + 6} y=${y(t) + 4} class="tick">${fmt(t)}</text>
      </g>`)}
      ${data.map((d, i) => {
        if (!(d.value > 0)) return null;
        const x0 = cx(i) - bw / 2, y0 = y(d.value), y1 = y(0), hh = Math.max(y1 - y0, 1), r = Math.min(rad, hh);
        return html`<path key=${i} class=${'bar' + (sel != null && sel !== i ? ' dim' : '')}
          d=${`M${x0},${y1} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${y1} Z`} />`;
      })}
      ${goal > 0 && html`<g>
        <line x1=${PAD.l} x2=${PAD.l + pw} y1=${y(goal)} y2=${y(goal)} class="ref" />
        <text x=${PAD.l + 2} y=${y(goal) - 6} class="ref-label">${goalLabel} ${fmt(goal)}</text>
      </g>`}
      ${data.map((d, i) => d.tick && html`<text key=${'t' + i} x=${cx(i)} y=${height - 6} class="tick mid">${d.tick}</text>`)}
    </svg>`}
    ${s && html`<${Tooltip} x=${cx(sel)} width=${width}>
      <b>${fmt(s.value)}${unit}</b><span>${s.label}</span>${s.sub && html`<span>${s.sub}</span>`}
    <//>`}
  </div>`;
}

/**
 * Line chart: `points` are raw measurements, `trend` is the smoothed line (same x domain).
 * points/trend: [{ x (number), y, label }]
 */
export function LineChart({ points, trend, goal, goalLabel = 'Goal', xTicks = [], height = 220, yFmt = v => fmt(v, 1), unit = '' }) {
  const [ref, width] = useWidth();
  const [sel, setSel] = useState(null);
  const pw = Math.max(10, width - PAD.l - PAD.r - 8), ph = height - PAD.t - PAD.b;
  const ys = [...points.map(p => p.y), ...(trend || []).map(p => p.y)];
  if (goal != null) ys.push(goal);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const span = Math.max(hi - lo, 1);
  const sc = niceScale(lo - span * 0.12, hi + span * 0.12, 4);
  const xs = points.map(p => p.x);
  const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1);
  const X = v => PAD.l + 8 + ((v - x0) / (x1 - x0)) * pw;
  const Y = v => PAD.t + ph - ((v - sc.min) / (sc.max - sc.min)) * ph;
  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const pick = px => {
    let best = 0, bd = Infinity;
    points.forEach((p, i) => { const d = Math.abs(X(p.x) - px); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const handlers = scrubHandlers(pick, setSel);
  const s = sel != null ? points[sel] : null;
  const line = trend && trend.length > 1 ? trend : points;
  const last = line[line.length - 1];
  const r = points.length > 45 ? 2 : points.length > 16 ? 2.75 : 4;

  return html`<div class="chart" ref=${ref} style=${`height:${height}px`}>
    ${width > 0 && html`<svg width=${width} height=${height} role="img" aria-label="Line chart" ...${handlers}>
      ${sc.ticks.map(t => html`<g key=${t}>
        <line x1=${PAD.l} x2=${width - PAD.r} y1=${Y(t)} y2=${Y(t)} class="grid" />
        <text x=${width - PAD.r + 6} y=${Y(t) + 4} class="tick">${yFmt(t)}</text>
      </g>`)}
      ${goal != null && html`<g>
        <line x1=${PAD.l} x2=${width - PAD.r} y1=${Y(goal)} y2=${Y(goal)} class="ref" />
        <text x=${PAD.l + 2} y=${Y(goal) - 6} class="ref-label">${goalLabel} ${yFmt(goal)}</text>
      </g>`}
      ${line.length > 1 && html`<path d=${`${path(line)} L${X(last.x)},${PAD.t + ph} L${X(line[0].x)},${PAD.t + ph} Z`} class="area" />`}
      ${trend && points.map((p, i) => html`<circle key=${i} cx=${X(p.x)} cy=${Y(p.y)} r=${r} class="dot-raw" />`)}
      ${line.length > 1 && html`<path d=${path(line)} class="line" />`}
      ${!trend && points.length <= 16 && points.map((p, i) => html`<circle key=${i} cx=${X(p.x)} cy=${Y(p.y)} r="4" class="dot-end" />`)}
      ${last && html`<circle cx=${X(last.x)} cy=${Y(last.y)} r="5" class="dot-end" />`}
      ${s && html`<g>
        <line x1=${X(s.x)} x2=${X(s.x)} y1=${PAD.t} y2=${PAD.t + ph} class="cross" />
        <circle cx=${X(s.x)} cy=${Y(s.y)} r="5.5" class="dot-sel" />
      </g>`}
      ${xTicks.map((t, i) => html`<text key=${'x' + i} x=${clamp(X(t.x), 18, width - PAD.r - 14)} y=${height - 6} class="tick mid">${t.label}</text>`)}
    </svg>`}
    ${s && html`<${Tooltip} x=${X(s.x)} width=${width}>
      <b>${yFmt(s.y)}${unit}</b><span>${s.label}</span>${s.sub && html`<span>${s.sub}</span>`}
    <//>`}
  </div>`;
}
