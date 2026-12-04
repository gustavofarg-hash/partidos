// v294: la compensación no cuenta lo pendiente de confirmar; nota por organizador y aviso al cargar un pago (modo demo).
//   python3 -m http.server 18492 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-compensacion-pendientes-v294.mjs http://127.0.0.1:18492/
// Los dos organizadores son las cuentas demo; los jugadores son inventados.
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18492/';
refuseRealTarget(BASE);
const SHOTS = process.env.SHOTS || '';
const results = [];
const check = (name, cond, extra = '') => { results.push(!!cond); console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); };

const browser = await chromium.launch();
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
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const login = async (email, pass) => {
  await page.waitForSelector('#login-form');
  await page.fill('#login-email', email);
  await page.fill('#login-password', pass);
  await page.click('#login-form button[type=submit]');
  await page.waitForFunction(() => window.__app?.who);
};
const logout = async () => {
  await page.click('#btn-settings');
  await page.click('#set-logout');
};
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));

try {
  await page.goto(BASE);
  await login('gustavo@demo.local', 'demo-gustavo');
  const setup = await page.evaluate(async () => {
    const app = window.__app; const s = app.store; const me = app.session.user;
    const other = (app.users || []).find((u) => u.uid !== me.uid && u.active !== false && (u.role === 'organizer' || u.role === 'admin'));
    const { publicAccess } = await import('/js/access.js');
    const mid = await s.addMatch({ date: '2026-11-20', time: '19:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const match = app.matches.find((m) => m.id === mid) || { id: mid, date: '2026-11-20', time: '19:00', capacity: 14 };
    const uno = await s.addPlayer(match, { name: 'Jugador Uno' }, me.name);
    const dos = await s.addPlayer(match, { name: 'Jugador Dos' }, me.name);
    await s.setPayment(dos, { paid: true, split: true, freePlay: false, cash: 5000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: me.name }, me.name);
    // Quien entra primero carga que Jugador Uno le pagó 5.000 en efectivo al otro organizador: queda pendiente de confirmar.
    await s.updatePlayer(uno, { awaiting: [{ id: 'pend1', kind: 'cash', amount: 5000, to: other.name, toUid: other.uid, at: Date.now(), byUid: me.uid }] });
    return { mid, uno, dos, me: me.name, other: other.name };
  });
  const when = setup.mid;
  check('La demo tiene dos organizadores', !!setup.other, `${setup.me} / ${setup.other}`);

  // Quien lo cargó: no ve el aviso en la hoja de pago.
  await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, when);
  await page.waitForSelector('.slot:has-text("Jugador Uno") .pay-btn');
  await page.click('.slot:has-text("Jugador Uno") .pay-btn');
  await page.waitForSelector('#pay-awaiting-list');
  check('Quien cargó el pendiente no ve el aviso', await page.locator('#pay-awaiting-warn').count() === 0);
  await page.click('#sheet [data-close]');

  // Con solo el pendiente, el cálculo no corre: falta cargar el pago, y la nota separada.
  await page.waitForSelector('#btn-comp');
  await page.click('#btn-comp');
  await page.waitForSelector('#comp-missing');
  const sheet = (await page.locator('#sheet').innerText()).replace(/\s+/g, ' ');
  check('Frena: Falta indicar cómo pagan y nombra al jugador con su pendiente', sheet.includes('Falta indicar cómo pagan') && /Jugador Uno .*pendiente de confirmar por /.test(sheet), sheet.slice(0, 200));
  check('La nota: Hay $5.000 pendientes de confirmar por el otro organizador (no incluidos)', sheet.includes(`Hay $5.000 pendientes de confirmar por ${setup.other} (no incluidos)`), sheet);
  check('La nota lista al jugador y el partido', await page.locator('[data-comp-awaiting]').count() === 1 && (await page.locator('[data-comp-awaiting]').innerText()).includes('Jugador Uno'));
  check('El texto explica que el pendiente todavía no cuenta', sheet.includes('Un pago pendiente de confirmar todavía no cuenta.'));
  await shot('frena-con-pendiente');
  await page.click('#sheet [data-close]');
  await logout();

  // El otro organizador carga lo suyo: ve el aviso (solo aviso) y puede guardar.
  await login('martin@demo.local', 'demo-martin');
  await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, when);
  await page.waitForSelector('.slot:has-text("Jugador Uno") .pay-btn');
  await page.click('.slot:has-text("Jugador Uno") .pay-btn');
  await page.waitForSelector('#pay-awaiting-warn');
  const warn = (await page.locator('#pay-awaiting-warn').innerText()).trim();
  check('Aviso con el nombre del otro organizador', warn === `⚠️ ${setup.me} ya cargó un pago pendiente de confirmar para este jugador.`, warn);
  await shot('aviso-pendiente-del-otro');
  check('El aviso no bloquea: Guardar sigue activo', await page.locator('#sheet button[type=submit]').isEnabled());
  await page.fill('#sheet input[name=cash]', '5000');
  await page.click('#sheet button[type=submit]');
  await page.waitForFunction(() => {
    const row = Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).players).find((p) => p.name === 'Jugador Uno');
    return row && row.cash === 5000;
  });
  check('Guardó su propio pago aunque había un pendiente del otro', true);
  const stored = await db();
  const uno = Object.values(stored.players).find((p) => p.name === 'Jugador Uno');
  check('El pendiente del otro sigue ahí hasta que se confirme o rechace', Array.isArray(uno.awaiting) && uno.awaiting.length === 1);
  await page.waitForFunction(() => !document.querySelector('#sheet[open]'));

  // El cálculo cuenta lo cobrado una sola vez y deja el pendiente aparte.
  await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, when);
  await page.waitForSelector('#btn-comp');
  await page.click('#btn-comp');
  await page.waitForSelector('#comp-rows');
  const detail = (await page.locator('#comp-detail').innerText()).replace(/\s+/g, ' ');
  check('Cuenta una sola vez lo cobrado: cada uno cobró $5.000', (detail.match(/cobró \$5\.000/g) || []).length === 2, detail);
  check('Nadie le pasa plata a otro (el pendiente no suma)', detail.includes('Nadie le tiene que pasar plata a otro.') && await page.locator('#comp-transfers').count() === 0);
  check('Sigue la nota del pendiente, no incluido', detail.includes(`Hay $5.000 pendientes de confirmar por ${setup.other} (no incluidos)`));
  await shot('calculo-con-nota');
  // Confirma el pendiente: pasa a cobrado y la nota desaparece del cálculo (que cambió).
  await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, when);
  await page.click('.slot:has-text("Jugador Uno") .pay-btn');
  await page.waitForSelector('#pay-awaiting-list [data-sheet-confirm="ok"]');
  await page.click('#pay-awaiting-list [data-sheet-confirm="ok"]');
  await page.waitForFunction(() => {
    const row = Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).players).find((p) => p.name === 'Jugador Uno');
    return row && !row.awaiting;
  });
  check('Al confirmar, el pendiente se va', true);
} catch (error) {
  console.error(error);
  results.push(false);
}
check('Sin errores de página', errors.length === 0, errors.join(' | '));
await browser.close();
const bad = results.filter((ok) => !ok).length;
console.log(bad ? `\n❌ ${bad} fallaron` : `\n✅ ${results.length} pasaron`);
process.exit(bad ? 1 : 0);
