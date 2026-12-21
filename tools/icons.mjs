// Renders the PNG app icons from icons/icon.svg using an installed Chrome/Edge.
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
const svg = await readFile(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['apple-touch-icon', 180, 0], ['icon-maskable-512', 512, 0.1]]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - pad * 2));
  await page.setContent(`<body style="margin:0;background:#6a4ce2;display:grid;place-items:center;width:${size}px;height:${size}px;overflow:hidden">
    <div style="width:${pad ? size : inner}px;height:${pad ? size : inner}px;position:relative">${svg.replace('<svg ', `<svg width="${pad ? size : inner}" height="${pad ? size : inner}" `)}</div></body>`);
  await page.screenshot({ path: new URL(`../icons/${name}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), clip: { x: 0, y: 0, width: size, height: size } });
  console.log('wrote', name);
}
await browser.close();
