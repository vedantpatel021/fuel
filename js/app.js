// App shell: boot, tab bar, global add button.
import { html, render, useState, useEffect, useRef, today } from './lib.js';
import { db, loadDB, useDB } from './store.js';
import { nav, NavHost, ToastHost, Icon, actionSheet } from './ui.js';
import { Diary } from './views/diary.js';
import { Progress } from './views/progress.js';
import { Weight, LogWeight } from './views/weight.js';
import { More, applyTheme } from './views/more.js';
import { Setup } from './views/onboarding.js';
import { AddFood } from './views/add.js';
import { QuickAdd } from './views/food.js';
import { Scanner } from './views/scanner.js';

const TABS = [
  { k: 'diary', label: 'Diary', icon: 'diary' },
  { k: 'progress', label: 'Progress', icon: 'chart' },
  null,
  { k: 'weight', label: 'Weight', icon: 'scale' },
  { k: 'more', label: 'More', icon: 'user' },
];

/** Pick the meal that matches the time of day. */
function mealForNow() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  const i = h < 10.5 ? 0 : h < 15 ? 1 : h < 21 ? 2 : 3;
  return Math.min(i, db.settings.meals.length - 1);
}

function App() {
  useDB();
  const [tab, setTab] = useState('diary');
  const [date, setDate] = useState(today());
  const screen = useRef();
  const lastSeen = useRef(today());

  // If the app is reopened on a new day while showing "today", move to the new today.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const now = today();
      if (now !== lastSeen.current) {
        setDate(d => (d === lastSeen.current ? now : d));
        lastSeen.current = now;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useEffect(() => { if (screen.current) screen.current.scrollTop = 0; }, [tab]);

  if (!db.settings.onboarded) return html`<${Setup} /><${ToastHost} />`;

  const ctx = () => ({ date, meal: mealForNow(), depth: nav.depth() });
  const add = () => actionSheet('Add', [
    { label: 'Search foods', icon: 'search', fn: () => nav.open(AddFood, { ctx: ctx() }, 'page') },
    { label: 'Scan a barcode', icon: 'scan', fn: () => nav.open(Scanner, { ctx: ctx() }, 'page') },
    { label: 'Quick add calories', icon: 'bolt', fn: () => nav.open(QuickAdd, { ctx: ctx() }, 'modal') },
    { label: 'Log weight', icon: 'scale', fn: () => nav.open(LogWeight, {}, 'modal') },
  ]);
  const goToDate = d => { setDate(d); setTab('diary'); };

  return html`<div class="app">
    <main class="screen" ref=${screen}>
      ${tab === 'diary' && html`<${Diary} date=${date} setDate=${setDate} />`}
      ${tab === 'progress' && html`<${Progress} goToDate=${goToDate} />`}
      ${tab === 'weight' && html`<${Weight} />`}
      ${tab === 'more' && html`<${More} />`}
    </main>
    <nav class="tabbar" aria-label="Main">
      ${TABS.map(t => t
        ? html`<button key=${t.k} class=${'tab' + (tab === t.k ? ' on' : '')} aria-current=${tab === t.k ? 'page' : null} onClick=${() => setTab(t.k)}>
            <${Icon} name=${t.icon} size=${24} sw=${tab === t.k ? 2.2 : 1.9} /><span>${t.label}</span></button>`
        : html`<button key="add" class="fab" aria-label="Add" onClick=${add}><${Icon} name="plus" size=${26} sw=${2.6} /></button>`)}
    </nav>
    <${NavHost} />
    <${ToastHost} />
  </div>`;
}

// Keep bottom sheets above the on-screen keyboard.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const sync = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
  };
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
}
// Leftover history entries from a previous session's sheets shouldn't trap the back gesture.
if (history.state?.layer) history.replaceState(null, '');

(async () => {
  await loadDB();
  applyTheme();
  render(html`<${App} />`, document.getElementById('root'));
})();

if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
  const hadController = !!navigator.serviceWorker?.controller;
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  let reloaded = false;
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    // A new version took over: reload once so every file comes from the same release.
    if (hadController && !reloaded && !nav.depth()) { reloaded = true; location.reload(); }
  });
}
