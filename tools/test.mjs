// End-to-end smoke test: drives the app in a phone-sized browser and saves screenshots to tools/shots/.
// Usage: npm run serve (in another terminal), then: node tools/test.mjs
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const URL0 = process.env.URL || 'http://localhost:5173/';
const dir = new URL('./shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
  colorScheme: process.env.SCHEME || 'light', serviceWorkers: 'block',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const shot = async name => { await page.waitForTimeout(550); await page.screenshot({ path: `${dir}${name}.png` }); };
const tap = async (sel, opts) => { await page.locator(sel).first().click(opts); await page.waitForTimeout(120); };
const step = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { errors.push(`${name}: ${e.message.split('\n')[0]}`); console.log('FAIL', name, e.message.split('\n')[0]); } };

await page.goto(URL0);
await page.waitForSelector('.welcome');
await shot('01-welcome');

await step('onboarding', async () => {
  await tap('text=Get started');
  await page.locator('input[inputmode=decimal]').nth(0).fill('27');
  await page.locator('input[inputmode=decimal]').nth(1).fill('5');
  await page.locator('input[inputmode=decimal]').nth(2).fill('10');
  await page.locator('input[inputmode=decimal]').nth(3).fill('182');
  await shot('02-about-you');
  await tap('text=Continue');
  await tap('text=Moderately active');
  await shot('03-activity');
  await tap('text=Continue');
  await tap('text=Lose weight');
  await page.locator('.setup input[inputmode=decimal]').last().fill('170');
  await shot('04-goal');
  await tap('text=Continue');
  await shot('05-targets');
  await tap('text=Start tracking');
  await page.waitForSelector('.tabbar');
});

// Seed three weeks of history through the app's own store.
await step('seed history', async () => {
  await page.evaluate(async () => {
    const store = await import('./js/store.js');
    const lib = await import('./js/lib.js');
    const { COMMON_FOODS } = await import('./js/foods-db.js');
    const f = name => COMMON_FOODS.find(x => x.name === name);
    const plan = [[0, 'Oats, rolled, dry', 1.5], [0, 'Banana', 1], [0, 'Whey protein powder', 1], [1, 'Chicken breast, cooked', 1.5], [1, 'White rice, cooked', 1.5],
      [1, 'Broccoli, cooked', 1], [2, 'Salmon, cooked', 1], [2, 'Sweet potato, baked', 2], [2, 'Olive oil', 1], [3, 'Greek yogurt, nonfat, plain', 1], [3, 'Almonds', 1]];
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let d = 24; d >= 0; d--) {
      const date = lib.addDays(lib.today(), -d);
      if (d && rnd() < 0.12) continue;
      for (const [meal, name, qty] of plan) {
        if (d === 0 && meal >= 2) continue;
        if (rnd() < 0.15) continue;
        store.addEntry(date, meal, { food: f(name), si: 0, qty: Math.round(qty * (0.7 + rnd() * 0.7) * 4) / 4 || 1 });
      }
      if (d % 2 === 0 || rnd() < 0.4) store.logWeight(date, 82.6 - (24 - d) * 0.06 + (rnd() - 0.5) * 0.9);
      store.setWater(date, Math.round(rnd() * 8) * 250);
    }
  });
});
await shot('06-diary');
await page.locator('.screen').evaluate(el => { el.scrollTop = 520; });
await shot('07-diary-scrolled');
await page.locator('.screen').evaluate(el => { el.scrollTop = 0; });

await step('add via search', async () => {
  await tap('.meal-add');
  await page.waitForSelector('.search input');
  await shot('08-add-recent');
  await page.locator('.search input').fill('chicken');
  await page.waitForSelector('.add-body .row');
  await shot('09-search-local');
  await page.waitForSelector('.add-body .card.list >> nth=1', { timeout: 25000 });
  await shot('10-search-online');
  await tap('.add-body .row .add-btn');
  await tap('.add-body .row >> nth=1');
  await page.waitForSelector('.food-hero');
  await shot('11-food-detail');
  await page.locator('select.input').selectOption({ index: 1 });
  await page.locator('.amount-row input').fill('2');
  await tap('.page-foot .btn-primary >> nth=-1');
  await page.waitForTimeout(500);
  if (await page.locator('.layer').count()) throw new Error('layers still open after add');
});

await step('barcode lookup (Open Food Facts)', async () => {
  const r = await page.evaluate(async () => {
    const api = await import('./js/api.js');
    const res = await api.lookupBarcode('016000275287');
    return res.food ? { name: res.food.name, brand: res.food.brand, kcal: res.food.n.kcal, servings: res.food.servings.map(s => s.label) } : res;
  });
  console.log('     ', JSON.stringify(r));
  if (!r.name) throw new Error('no food returned');
});

await step('barcode decoder (bundled WASM, as used on iPhone)', async () => {
  const r = await page.evaluate(async () => {
    // Draw a real EAN-13 barcode and run it through the same decoder the scanner uses.
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
    const R = L.map(s => s.replace(/./g, c => (c === '0' ? '1' : '0')));
    const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    const code = '0016000275287';
    let bits = '101';
    for (let i = 1; i <= 6; i++) bits += (P[+code[0]][i - 1] === 'L' ? L : G)[+code[i]];
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += R[+code[i]];
    bits += '101';
    const c = document.createElement('canvas'); c.width = 95 * 4 + 80; c.height = 200;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    [...bits].forEach((b, i) => { if (b === '1') g.fillRect(40 + i * 4, 20, 4, 160); });
    const saved = window.BarcodeDetector; delete window.BarcodeDetector; // force the WASM path
    try { window.BarcodeDetector = undefined; } catch {}
    const { getDetector } = await import('./js/views/scanner.js');
    const det = await getDetector();
    const out = await det.detect(c);
    if (saved) window.BarcodeDetector = saved;
    return { engine: det.constructor === saved ? 'native' : 'wasm', found: out.map(o => o.format + ':' + o.rawValue) };
  });
  console.log('     ', JSON.stringify(r));
  if (!r.found.some(x => x.includes('016000275287'))) throw new Error('barcode not decoded: ' + JSON.stringify(r));
});

await step('scanner opens camera', async () => {
  await tap('.fab');
  await tap('text=Scan a barcode');
  await page.waitForSelector('.scan-line', { timeout: 15000 });
  await shot('28-scanner');
  await tap('text=Type the number instead');
  await page.locator('.scan-manual input').fill('0000000000017');
  await tap('.scan-manual .btn');
  await page.waitForSelector('.scan-msg', { timeout: 20000 });
  await shot('29-scanner-notfound');
  await tap('.scan-head .icon-btn');
  await page.waitForTimeout(500);
  if (await page.locator('.layer').count()) throw new Error('scanner did not close');
});

await step('quick add + weight via + button', async () => {
  await tap('.fab');
  await shot('12-add-menu');
  await tap('text=Quick add calories');
  await page.waitForSelector('.modal-card input');
  await page.locator('.modal-card input').nth(0).fill('250');
  await page.locator('.modal-card input').nth(1).fill('12');
  await shot('13-quick-add');
  await tap('.modal-card .btn-primary');
  await page.waitForTimeout(500);
});

await step('entry edit', async () => {
  await tap('.meal .row');
  await page.waitForSelector('.food-hero');
  await shot('14-edit-entry');
  await tap('.page-head .icon-btn >> nth=0');
  await page.waitForTimeout(450);
  await tap('.summary');
  await shot('15-day-nutrition');
  await tap('.page-head .icon-btn >> nth=0');
  await page.waitForTimeout(450);
});

await step('tabs', async () => {
  await tap('.tab >> text=Progress');
  await shot('16-progress');
  await page.locator('.chart svg').first().tap({ position: { x: 200, y: 90 } });
  await shot('17-progress-tooltip');
  await tap('.seg button >> text=30 days');
  await page.locator('.screen').evaluate(el => { el.scrollTop = 380; });
  await shot('18-progress-30');
  await tap('.tab >> text=Weight');
  await shot('19-weight');
  await page.locator('.chart svg').first().tap({ position: { x: 150, y: 100 } });
  await shot('20-weight-tooltip');
  await tap('.pill-btn.solid');
  await shot('21-log-weight');
  await tap('.backdrop', { position: { x: 20, y: 20 } });
  await page.waitForTimeout(450);
  await tap('.tab >> text=More');
  await shot('22-more');
  await tap('.goal-card');
  await shot('23-goals');
  await tap('.page-head .icon-btn >> nth=0');
  await page.waitForTimeout(450);
  await tap('.pref .seg button >> text=Dark');
  await shot('24-more-dark');
  await tap('.tab >> text=Diary');
  await shot('25-diary-dark');
  await tap('.tab >> text=Weight');
  await shot('26-weight-dark');
  await tap('.tab >> text=Progress');
  await shot('27-progress-dark');
});

await step('persistence across reload', async () => {
  const before = await page.evaluate(async () => { const s = await import('./js/store.js'); const l = await import('./js/lib.js'); return s.getDay(l.today()).entries.length; });
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('.tabbar');
  const after = await page.evaluate(async () => { const s = await import('./js/store.js'); const l = await import('./js/lib.js'); return s.getDay(l.today()).entries.length; });
  console.log('      entries today before/after reload:', before, after);
  if (!before || before !== after) throw new Error(`entries ${before} -> ${after}`);
});

await browser.close();
console.log(errors.length ? '\nPROBLEMS:\n' + errors.join('\n') : '\nAll steps passed with no console errors.');
process.exit(errors.length ? 1 : 0);
