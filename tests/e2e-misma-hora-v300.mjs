// v300 (modo demo): (1) «Próximos partidos» de la ficha: cancha en cada fila y misma hora trabada;
// (2) «Cancelar primero las deudas más viejas» deja «Transfiere después» por lo que falta y la X no borra el efectivo.
// Jugador inventado «Juan P.». Con SHOTS=/ruta/prefijo guarda capturas (sirve contra la versión anterior: solo captura).
//   python3 -m http.server 18500 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-misma-hora-v300.mjs http://127.0.0.1:18500/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18500/';
const SHOTS = process.env.SHOTS || '';
const CHECKS = process.env.NOCHECK !== '1';
refuseRealTarget(BASE);
const results = [];
const check = (name, cond, extra = '') => { if (!CHECKS) return; results.push(!!cond); console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); };

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, locale: 'es-AR', timezoneId: 'America/Buenos_Aires' });
await ctx.addInitScript(() => { globalThis.__F7C_TEST = true; });
await ctx.route('**/config.js', async (route) => {
  const res = await route.fetch();
  const body = (await res.text()).replace(/export const firebaseConfig = \{[\s\S]*?\n\};/, `export const firebaseConfig = {
  apiKey: "TU_API_KEY", authDomain: "TU_PROYECTO.firebaseapp.com", projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.firebasestorage.app", messagingSenderId: "TU_SENDER_ID", appId: "TU_APP_ID",
};`).replace(/export const FCM_VAPID_KEY = ".*";/, 'export const FCM_VAPID_KEY = "";');
  if (/projectId:\s*["'](?:mis-partidos-prueba|futbol-partidos)["']/.test(body)) throw new Error('config.js sigue apuntando a un proyecto real');
  await route.fulfill({ status: 200, contentType: 'text/javascript', body });
});
await ctx.route(/firestore\.googleapis\.com|firebaseio\.com|identitytoolkit\.googleapis\.com/, (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}-${name}.png` }); };
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));

try {
  await page.goto(BASE);
  if (process.env.LOOSE) page.setDefaultTimeout(3000);
  await page.waitForSelector('#login-form');
  await page.fill('#login-email', 'gustavo@demo.local');
  await page.fill('#login-password', 'demo-gustavo');
  await page.click('#login-form button[type=submit]');
  await page.waitForFunction(() => window.__app?.who);

  // ---------- Item 1: misma hora ----------
  let s1;
  try {
  s1 = await page.evaluate(async () => {
    const app = window.__app; const s = app.store; const me = app.session.user;
    const { publicAccess } = await import('/js/access.js');
    const mk = (time, court) => s.addMatch({ date: '2099-11-20', time, court, capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const a = await mk('20:00', '1'); const b = await mk('20:00', '2'); const c = await mk('21:00', '3');
    const rid = await s.addRoster({ name: 'Juan P.', phone: '11 5555-0188' }, me.name);
    return { a, b, c, rid };
  });
  await page.evaluate((rid) => { location.hash = `#/jugador/${encodeURIComponent(rid)}`; }, s1.rid);
  await page.waitForSelector('#signup-list .signup-row');
  await page.waitForTimeout(300);
  const rows = page.locator('#signup-list .signup-row');
  const rowTexts = await rows.allInnerTexts();
  check('Cada fila muestra su cancha (C1, C2, C3)', ['C1', 'C2', 'C3'].every((c) => rowTexts.some((t) => t.includes(c))), JSON.stringify(rowTexts));
  const box = (id) => page.locator(`#signup-list input[data-signup="${s1.a === id ? s1.a : id}"]`);
  await shot('item1-1-antes');
  await box(s1.a).check();
  await page.waitForTimeout(150);
  check('Tildar el de las 20:00 C1 traba el de las 20:00 C2', await box(s1.b).isDisabled());
  check('El de las 21:00 sigue libre', !(await box(s1.c).isDisabled()));
  await shot('item1-2-tildado');
  const note = await page.locator(`#signup-list li[data-match="${s1.b}"] [data-lock]`).innerText();
  check('Se ve el aviso «A esa hora ya está anotado»', note.trim() === 'A esa hora ya está anotado', note);
  await box(s1.a).uncheck();
  await page.waitForTimeout(150);
  check('Destildar libera el otro', !(await box(s1.b).isDisabled()));
  await box(s1.a).check();
  await page.click('#btn-signup');
  await page.waitForFunction(() => /anotado/i.test(document.querySelector('#toast')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  check('Ya anotado en C1: el de C2 a esa hora queda trabado', await box(s1.b).isDisabled());
  const data1 = await db();
  check('Quedó anotado solo en un partido', Object.values(data1.players).filter((p) => p.name === 'Juan P.').length === 1);
  await shot('item1-3-anotado');

  } catch (error) { if (!process.env.LOOSE) throw error; console.log('item 1 (versión anterior):', error.message.split('\n')[0]); }
  // ---------- Item 2: transfiere después + deudas viejas ----------
  const s2 = await page.evaluate(async () => {
    const app = window.__app; const s = app.store; const me = app.session.user;
    const { publicAccess } = await import('/js/access.js');
    const mk = (date) => s.addMatch({ date, time: '19:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const oldM = await mk('2099-10-10'); const newM = await mk('2099-10-12');
    const po = await s.addPlayer(app.matches.find((m) => m.id === oldM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    await s.setPayment(po, { paid: true, split: true, freePlay: false, cash: 0, transfer: 0, pendingTransfer: 5000, fromCredit: 0, pendingTo: me.name }, me.name);
    const pn = await s.addPlayer(app.matches.find((m) => m.id === newM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    return { oldM, newM, po, pn };
  });
  const openPay = async (matchId) => {
    await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, matchId);
    await page.waitForSelector('#slots .slot');
    await page.locator('#slots .slot', { hasText: 'Rita M.' }).locator('.more-btn').click();
    await page.click('#pm-pay');
    await page.waitForSelector('#pay-form');
  };
  await openPay(s2.newM);
  await page.check('#pay-oldest');
  await page.fill('#pay-form [name=cash]', '3000');
  await page.waitForTimeout(300);
  await shot('item2-1-cobro');
  await page.click('#pay-form button[type=submit]');
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(500);
  let d = await db();
  const old = () => d.players[s2.po];
  check('Cobro 3.000 de 5.000 al viejo: efectivo 3.000', old().cash === 3000, JSON.stringify([old().cash, old().pendingTransfer]));
  check('«Transfiere después» baja a 2.000', old().pendingTransfer === 2000, String(old().pendingTransfer));
  await openPay(s2.oldM);
  await page.waitForTimeout(300);
  await shot('item2-2-viejo');
  const pendingBtn = page.locator('.pay-pending-row .pay-x, [data-annul-pending]');
  check('El viejo muestra «Transfiere después $2.000»', (await page.locator('#pay-form').innerText()).includes('$2.000'));
  await pendingBtn.first().click();
  await page.waitForSelector('#ask-ok');
  await shot('item2-2b-confirmar-x');
  await page.click('#ask-ok');
  await page.waitForTimeout(700);
  d = await db();
  check('La X saca solo «Transfiere después»: el efectivo queda', old().cash === 3000 && !(old().pendingTransfer > 0), JSON.stringify([old().cash, old().pendingTransfer, old().paid]));
  await shot('item2-3-despues-de-x');
  check('Sin errores de JS', errors.length === 0, errors.join(' | '));
} catch (error) {
  console.log('❌ error', error.message);
  results.push(false);
} finally {
  await browser.close();
}
if (CHECKS) {
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length}`);
  if (ok !== results.length) process.exitCode = 1;
}
