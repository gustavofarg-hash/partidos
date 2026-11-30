// v265: al tocar + no queda enfocado «Nombre, si lo sabés».
// Extrae bindGuestQty de app.js. Sin emulador ni Firebase.
// node tests/invitados-sin-foco-v265.mjs http://127.0.0.1:18650/
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { refuseRealTarget } from './no-real-firebase.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18650/';
refuseRealTarget(BASE);

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const start = app.indexOf('function bindGuestQty');
const end = app.indexOf('function friendNamesOf');
if (start < 0 || end <= start) throw new Error('No está bindGuestQty');
const bindSrc = app.slice(start, end);
const htmlStart = app.indexOf('function guestQtyHtml');
const htmlEnd = app.indexOf('function bindGuestSuggest');
if (htmlStart < 0 || htmlEnd <= htmlStart) throw new Error('No está guestQtyHtml');
const qtySrc = app.slice(htmlStart, htmlEnd);

const results = [];
const check = (name, cond, extra = '') => {
  results.push(!!cond);
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 412, height: 915 },
  isMobile: true,
  hasTouch: true,
  locale: 'es-AR',
  timezoneId: 'America/Buenos_Aires',
  serviceWorkers: 'block',
});
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));

await page.setContent(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body>
<form id="player-form">
  <div id="qty-host"></div>
  <div id="friend-rows"></div>
  <p class="hint" id="friend-hint"></p>
</form>
<script>
  const $ = (sel) => document.querySelector(sel);
  function resolveFriendNames(arr) {
    return arr.map((_, i) => ({ name: 'Invitado ' + (i + 1) }));
  }
  function bindGuestSuggest() {}
  ${qtySrc}
  ${bindSrc}
  document.getElementById('qty-host').innerHTML = guestQtyHtml(0);
  bindGuestQty({ min: 0, value: 0 });
</script>
</body></html>`, { waitUntil: 'domcontentloaded' });

const active = async () => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { kind: 'none', id: '', className: '', tag: '' };
  return { kind: el.classList.contains('friend-name') ? 'friend-name' : (el.id || el.tagName), id: el.id || '', className: el.className || '', tag: el.tagName };
});

await page.click('#friend-plus');
let now = await active();
const count1 = await page.locator('input.friend-name').count();
check('Después de un + hay un campo de nombre', count1 === 1, String(count1));
check('Después de un + el foco no está en un nombre', now.kind !== 'friend-name', JSON.stringify(now));

await page.click('#friend-plus');
await page.click('#friend-plus');
now = await active();
const count3 = await page.locator('input.friend-name').count();
check('Tres toques en + dejan tres campos', count3 === 3, String(count3));
check('Después de varios + el foco no está en un nombre', now.kind !== 'friend-name', JSON.stringify(now));

await page.fill('input.friend-name', 'Ficticio Uno');
await page.click('#friend-plus');
const values = await page.$$eval('input.friend-name', (els) => els.map((el) => el.value));
now = await active();
check('El nombre ya escrito se conserva al tocar +', values[0] === 'Ficticio Uno' && values.length === 4, JSON.stringify(values));
check('Después de escribir y tocar + el foco no vuelve a un nombre', now.kind !== 'friend-name', JSON.stringify(now));

await page.click('#friend-minus');
now = await active();
const afterMinus = await page.locator('input.friend-name').count();
const kept = await page.$eval('input.friend-name', (el) => el.value);
check('Al tocar − queda un campo menos y se conserva el nombre', afterMinus === 3 && kept === 'Ficticio Uno', `${afterMinus} ${kept}`);
check('Al tocar − el foco no pasa a un nombre', now.kind !== 'friend-name', JSON.stringify(now));
check('Sin errores de página', pageErrors.length === 0, pageErrors.join(' | '));

await ctx.close();
await browser.close();
const ok = results.length && results.every(Boolean);
console.log(`${results.filter(Boolean).length}/${results.length} ${ok ? 'OK' : 'FAIL'}`);
process.exit(ok ? 0 : 1);
