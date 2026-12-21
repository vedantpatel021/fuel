// Shared UI: icons, navigation stack (sheets), toasts, dialogs, small components.
import { html, useState, useEffect, useRef, clamp } from './lib.js';

// ---------- icons ----------
const I = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="m5 12 5 5L20 6"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7.5 8v8M11 8v8M14 8v8M17 8v8"/>',
  diary: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15ZM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 8h6M9 12h4"/>',
  chart: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>',
  scale: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 9.5a5.5 5.5 0 0 1 8 0l-2.2 2.6h-3.6L8 9.5Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  drop: '<path d="M12 3s6 6.3 6 11a6 6 0 0 1-12 0c0-4.7 6-11 6-11Z"/>',
  bolt: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/>',
  dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  flame: '<path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 .8-3.3 2-4.5.2 1.8 1 2.6 1.8 2.8C10.5 9 10.5 6 12 3Z"/>',
  meal: '<path d="M5 3v6a2.5 2.5 0 0 0 5 0V3M7.5 3v18M17 3c-1.8 1.8-3 4.5-3 8h3v10"/>',
  download: '<path d="M12 4v12M7.5 11.5 12 16l4.5-4.5M5 20h14"/>',
  upload: '<path d="M12 16V4M7.5 8.5 12 4l4.5 4.5M5 20h14"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  apple: '<path d="M12 7c-1-1.5-3-2-4.5-1.3C5 6.800 4 9.500 4.500 12.500 5 16 7 20 9.500 20c1 0 1.500-.5 2.500-.5s1.500.5 2.500.5c2.500 0 4.500-4 5-7.500.5-3-.5-5.700-3-6.800C15 5 13 5.500 12 7Zm0 0c0-2 1-3.500 3-4"/>',
  phone: '<rect x="6.5" y="2.500" width="11" height="19" rx="3"/><path d="M10.500 18.500h3"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21l-4-4ZM7 13l2 2M10 10l2 2M13 7l2 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5"/>',
  torch: '<path d="M8 3h8v4l-2 3v10a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V10L8 7V3ZM8 7h8M12 13v2"/>',
  keyboard: '<rect x="2.500" y="6" width="19" height="12" rx="3"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>',
  heart: '<path d="M12 20s-7.500-4.500-7.500-10A4.300 4.300 0 0 1 12 7.500 4.300 4.300 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10Z"/>',
};
export function Icon({ name, size = 22, sw = 1.9, fill }) {
  return html`<svg class="ic" width=${size} height=${size} viewBox="0 0 24 24" fill=${fill || 'none'} stroke="currentColor"
    stroke-width=${sw} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: I[name] || '' }} />`;
}

// ---------- navigation stack ----------
// Screens open as layers above the tab view. Each layer adds a history entry so the
// system back gesture closes it.
let layers = [];
let navListener = () => {};
let seq = 0;
const CLOSE_MS = 260;

function popLayers(n) {
  const live = layers.filter(l => !l.closing);
  const victims = live.slice(-n);
  if (!victims.length) return;
  victims.forEach(l => { l.closing = true; });
  navListener();
  setTimeout(() => {
    layers = layers.filter(l => !victims.includes(l));
    navListener();
  }, CLOSE_MS);
}
// Each close() queues how many layers its history step should remove, so several
// closes issued back-to-back (before the browser reports the first) stay in order.
const queue = [];
window.addEventListener('popstate', () => {
  const job = queue.shift() || { n: 1 };
  popLayers(job.n);
  if (job.then) job.then();
});

export const nav = {
  /** kind: 'page' (slides up, full screen) | 'push' (slides in from right) | 'modal' (bottom card) */
  open(Comp, props = {}, kind = 'page') {
    document.activeElement?.blur?.();
    layers = [...layers, { id: ++seq, Comp, props, kind, closing: false }];
    history.pushState({ layer: seq }, '');
    navListener();
  },
  close(n = 1, then) {
    n = Math.min(n, nav.depth());
    if (n <= 0) { if (then) then(); return; }
    document.activeElement?.blur?.();
    queue.push({ n, then });
    history.go(-n);
  },
  closeAll() { nav.close(nav.depth()); },
  /** Close n layers, then open another once the browser has caught up. */
  replace(Comp, props = {}, kind = 'page', n = 1) {
    nav.close(n, () => nav.open(Comp, props, kind));
  },
  /** Open layers not already scheduled to close. */
  depth: () => layers.filter(l => !l.closing).length - queue.reduce((s, j) => s + j.n, 0),
};

export function NavHost() {
  const [, bump] = useState(0);
  useEffect(() => { navListener = () => bump(n => n + 1); return () => { navListener = () => {}; }; }, []);
  return html`<div class="layers">
    ${layers.map(l => html`
      <div key=${l.id} class=${`layer layer-${l.kind}${l.closing ? ' closing' : ''}`}>
        ${l.kind === 'modal' && html`<div class="backdrop" onClick=${() => nav.close()}></div>`}
        <${l.Comp} ...${l.props} />
      </div>`)}
  </div>`;
}

// ---------- page & modal shells ----------
export function Page({ title, left, right, footer, children, onBack, back = 'close', flush }) {
  const icon = back === 'back' ? 'chevL' : 'x';
  return html`<div class="page" role="dialog" aria-label=${title}>
    <header class="page-head">
      <div class="page-head-side">
        ${left !== undefined ? left : html`<button class="icon-btn" aria-label="Close" onClick=${onBack || (() => nav.close())}><${Icon} name=${icon} /></button>`}
      </div>
      <h2 class="page-title">${title}</h2>
      <div class="page-head-side right">${right}</div>
    </header>
    <div class=${'page-body' + (flush ? ' flush' : '')}>${children}</div>
    ${footer && html`<footer class="page-foot">${footer}</footer>`}
  </div>`;
}
export function Modal({ title, children, footer }) {
  return html`<div class="modal-card" role="dialog" aria-label=${title}>
    <div class="grabber"></div>
    ${title && html`<h2 class="modal-title">${title}</h2>`}
    <div class="modal-body">${children}</div>
    ${footer && html`<div class="modal-foot">${footer}</div>`}
  </div>`;
}

// ---------- toast ----------
let toastFn = () => {};
export const toast = (msg, action) => toastFn(msg, action);
export function ToastHost() {
  const [t, setT] = useState(null);
  const timer = useRef();
  useEffect(() => {
    toastFn = (msg, action) => {
      clearTimeout(timer.current);
      setT({ msg, action, id: Date.now() });
      timer.current = setTimeout(() => setT(null), action ? 4500 : 2200);
    };
  }, []);
  if (!t) return null;
  return html`<div class="toast" key=${t.id} role="status">
    <span>${t.msg}</span>
    ${t.action && html`<button onClick=${() => { t.action.fn(); setT(null); }}>${t.action.label}</button>`}
  </div>`;
}

// ---------- dialogs ----------
function ConfirmModal({ title, message, confirmLabel = 'Confirm', danger, resolve }) {
  const done = v => { resolve(v); nav.close(); };
  return html`<${Modal} title=${title}>
    ${message && html`<p class="muted center" style="margin:0 0 18px">${message}</p>`}
    <button class=${'btn ' + (danger ? 'btn-danger' : 'btn-primary')} onClick=${() => done(true)}>${confirmLabel}</button>
    <button class="btn btn-ghost" style="margin-top:8px" onClick=${() => done(false)}>Cancel</button>
  <//>`;
}
export const confirmDialog = opts => new Promise(resolve => nav.open(ConfirmModal, { ...opts, resolve }, 'modal'));

function ActionModal({ title, actions }) {
  return html`<${Modal} title=${title}>
    <div class="action-list">
      ${actions.filter(Boolean).map(a => html`
        <button class=${'action-row' + (a.danger ? ' danger' : '')} onClick=${() => { nav.close(); setTimeout(a.fn, a.wait === false ? 0 : CLOSE_MS + 40); }}>
          ${a.icon && html`<span class="action-ic"><${Icon} name=${a.icon} size=${20} /></span>`}
          <span>${a.label}</span>
        </button>`)}
    </div>
    <button class="btn btn-ghost" style="margin-top:8px" onClick=${() => nav.close()}>Cancel</button>
  <//>`;
}
export const actionSheet = (title, actions) => nav.open(ActionModal, { title, actions }, 'modal');

// ---------- small components ----------
export function Segmented({ options, value, onChange, small }) {
  return html`<div class=${'seg' + (small ? ' seg-sm' : '')} role="tablist">
    ${options.map(o => {
      const v = o.value !== undefined ? o.value : o, label = o.label || o;
      return html`<button role="tab" aria-selected=${v === value} class=${v === value ? 'on' : ''} onClick=${() => onChange(v)}>${label}</button>`;
    })}
  </div>`;
}

/** Circular progress ring. `value` and `max` in the same unit. */
export function Ring({ value, max, size = 150, stroke = 12, color = 'var(--ring)', track = 'var(--ring-track)', children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = max > 0 ? clamp(value / max, 0, 1) : 0;
  return html`<div class="ring" style=${`width:${size}px;height:${size}px`}>
    <svg width=${size} height=${size} viewBox=${`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke=${track} stroke-width=${stroke} />
      <circle class="ring-fg" cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke=${color} stroke-width=${stroke}
        stroke-linecap="round" stroke-dasharray=${c} stroke-dashoffset=${c * (1 - p)} transform=${`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    <div class="ring-center">${children}</div>
  </div>`;
}

/** Thin meter: fill in the series hue, track in a lighter step of the same hue. */
export function Meter({ value, max, color, over }) {
  const p = max > 0 ? clamp(value / max, 0, 1) : 0;
  return html`<div class="meter" style=${`--c:${over ? 'var(--danger)' : color}`}><i style=${`width:${p * 100}%`}></i></div>`;
}

export function Field({ label, suffix, hint, children }) {
  return html`<label class="field">
    <span class="field-label">${label}</span>
    <span class="field-control">${children}${suffix && html`<span class="field-suffix">${suffix}</span>`}</span>
    ${hint && html`<span class="field-hint">${hint}</span>`}
  </label>`;
}
export function NumInput({ value, onInput, placeholder = '0', autofocus, ...rest }) {
  const ref = useRef();
  useEffect(() => { if (autofocus) setTimeout(() => ref.current?.focus(), 380); }, []);
  return html`<input ref=${ref} class="input" type="text" inputmode="decimal" autocomplete="off" placeholder=${placeholder}
    value=${value ?? ''} onInput=${e => onInput(e.target.value)} onFocus=${e => e.target.select()} ...${rest} />`;
}

/** Row that reveals a delete button when swiped left. */
export function SwipeRow({ onDelete, children }) {
  const ref = useRef();
  const st = useRef({ x: 0, open: false });
  const W = 84;
  const set = (x, anim) => {
    const el = ref.current; if (!el) return;
    el.style.transition = anim ? 'transform .24s cubic-bezier(.3,.7,.2,1)' : 'none';
    el.style.transform = `translateX(${x}px)`;
    st.current.x = x;
  };
  const onStart = e => {
    const t = e.touches[0];
    Object.assign(st.current, { sx: t.clientX, sy: t.clientY, base: st.current.open ? -W : 0, drag: null });
  };
  const onMove = e => {
    const s = st.current, t = e.touches[0], dx = t.clientX - s.sx, dy = t.clientY - s.sy;
    if (s.drag === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.drag = Math.abs(dx) > Math.abs(dy) * 1.2;
    }
    if (!s.drag) return;
    let x = clamp(s.base + dx, -W - 60, 0);
    if (x < -W) x = -W + (x + W) * 0.35;
    set(x, false);
  };
  const onEnd = () => {
    const s = st.current;
    if (!s.drag) return;
    s.open = s.x < -W / 2;
    set(s.open ? -W : 0, true);
    s.moved = true;
    setTimeout(() => { s.moved = false; }, 60);
  };
  const guard = e => {
    if (st.current.moved) { e.stopPropagation(); e.preventDefault(); return; }
    if (st.current.open) { e.stopPropagation(); e.preventDefault(); st.current.open = false; set(0, true); }
  };
  return html`<div class="swipe">
    <button class="swipe-del" aria-label="Delete" onClick=${onDelete}><${Icon} name="trash" size=${20} /></button>
    <div class="swipe-body" ref=${ref} onTouchStart=${onStart} onTouchMove=${onMove} onTouchEnd=${onEnd} onClickCapture=${guard}>${children}</div>
  </div>`;
}

/** Small square tile shown at the start of a food row. */
export function FoodIcon({ food }) {
  if (food.emoji) return html`<span class="food-ic">${food.emoji}</span>`;
  if (food.img) return html`<span class="food-ic"><img src=${food.img} alt="" loading="lazy" onError=${e => { e.target.style.display = 'none'; }} /></span>`;
  if (food.src === 'quick') return html`<span class="food-ic tint"><${Icon} name="bolt" size=${18} /></span>`;
  return html`<span class="food-ic tint">${(food.name || '?').trim().charAt(0).toUpperCase()}</span>`;
}

export function Empty({ icon, title, text, children }) {
  return html`<div class="empty">
    ${icon && html`<div class="empty-ic"><${Icon} name=${icon} size=${26} /></div>`}
    <div class="empty-title">${title}</div>
    ${text && html`<div class="empty-text">${text}</div>`}
    ${children}
  </div>`;
}

/** Save a file: uses the share sheet on phones when possible, otherwise downloads. */
export async function saveFile(name, text, type) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ files: [file], title: name });
      return;
    }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
