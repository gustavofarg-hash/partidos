// v299 (modo demo): agregar un pago no toca los que ya estaban, de ningún organizador; confirmar/rechazar un
// pendiente toca solo ese. Cuentas demo Gustavo (admin) y Martín. Jugador «Nahuel Ficticio», inventado.
//   python3 -m http.server 18499 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-pagos-v299.mjs http://127.0.0.1:18499/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18499/';
refuseRealTarget(BASE);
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
    const mid = await s.addMatch({ date: '2099-11-20', time: '19:00', capacity: 14, price: 10000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const match = app.matches.find((m) => m.id === mid);
    const pid = await s.addPlayer(match, { name: 'Nahuel Ficticio', signedUpWith: other.uid, signedUpWithName: other.name }, me.name);
    await s.setPayment(pid, { paid: true, split: true, freePlay: false, cash: 4000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: me.name }, me.name);
    await s.updatePlayer(pid, { awaiting: [{ id: 'previo1', kind: 'transfer', amount: 700, to: me.name, toUid: me.uid, at: Date.now(), byUid: other.uid }] });
    return { mid, pid, me: me.name, meUid: me.uid, other: other.name, otherUid: other.uid };
  });
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));
  let data = await db();
  check('Arranca con Efectivo $4.000 de Gustavo y un pendiente previo', data.players[setup.pid].cash === 4000 && data.players[setup.pid].cashTo === 'Gustavo' && data.players[setup.pid].awaiting.length === 1);
  const logBefore = Object.keys(data.log || {}).length;
  await logout();
  await login('martin@demo.local', 'demo-martin');

  const pay = async (fill) => {
    await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, setup.mid);
    await page.waitForSelector('#slots .slot');
    await page.locator('#slots .slot', { hasText: 'Nahuel Ficticio' }).locator('.more-btn').click();
    await page.click('#pm-pay');
    await page.waitForSelector('#pay-form');
    await fill();
    await page.click('#pay-form button[type=submit]');
    await page.waitForSelector('#pay-form', { state: 'detached' });
    await page.waitForTimeout(400);
  };

  // 1) Martín suma Transferencia $1.000 cobrada por Martín.
  await pay(async () => {
    check('El formulario arranca con el efectivo de Gustavo', (await page.inputValue('#pay-form [name=cash]')) === '4.000' || (await page.inputValue('#pay-form [name=cash]')) === '4000');
    await page.fill('#pay-form [name=transfer]', '1000');
    await page.selectOption('#pay-form [name=transferTo]', { label: 'Martín' });
  });
  data = await db();
  let p = data.players[setup.pid];
  check('El efectivo de Gustavo queda igual', p.cash === 4000 && p.cashTo === 'Gustavo', JSON.stringify([p.cash, p.cashTo]));
  check('La transferencia nueva queda a nombre de Martín', p.transfer === 1000 && p.transferTo === 'Martín', JSON.stringify([p.transfer, p.transferTo]));
  check('No se creó ningún pendiente nuevo: sigue solo el previo', (p.awaiting || []).length === 1 && p.awaiting[0].id === 'previo1');
  let logs = Object.values(data.log || {}).slice(logBefore);
  check('El Registro no borra ni vuelve a anotar el efectivo', !logs.some((l) => l.type === 'pago borrado' || l.type === 'pago pendiente'), JSON.stringify(logs.map((l) => l.type)));
  check('Solo se registra la transferencia nueva', logs.filter((l) => l.type === 'pago').length === 1 && logs.find((l) => l.type === 'pago').amount === 1000 && logs.every((l) => l.type === 'pago'), JSON.stringify(logs.map((l) => [l.type, l.amount, l.method])));

  // 2) Guardar de nuevo sin cambiar nada: no escribe nada nuevo en el Registro.
  const logCount = Object.keys(data.log || {}).length;
  await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, setup.mid);
  await page.waitForSelector('#slots .slot');
  await page.locator('#slots .slot', { hasText: 'Nahuel Ficticio' }).locator('.more-btn').click();
  await page.click('#pm-pay');
  await page.waitForSelector('#pay-form');
  await page.click('#pay-form button[type=submit]');
  await page.waitForTimeout(600);
  data = await db();
  check('Guardar sin cambios no agrega nada al Registro ni cambia los pagos', Object.keys(data.log || {}).length === logCount && data.players[setup.pid].cash === 4000 && data.players[setup.pid].transfer === 1000 && data.players[setup.pid].awaiting.length === 1);
  await page.evaluate(() => { document.querySelector('#pay-form') && document.querySelector('[data-close]')?.click(); });

  // 3) Gustavo confirma el pendiente previo (como el botón del push): se suma a su nombre y no pisa a Martín ni al efectivo.
  await logout();
  await login('gustavo@demo.local', 'demo-gustavo');
  await page.evaluate(({ pid }) => { location.hash = `#/confirmar-pago/${pid}/previo1/ok`; }, { pid: setup.pid });
  await page.waitForFunction(({ pid }) => !(window.__app.players.find((x) => x.id === pid)?.awaiting || []).length, { pid: setup.pid });
  data = await db();
  p = data.players[setup.pid];
  const byWho = Object.fromEntries((p.transferParts || []).map((x) => [x.to, x.amount]));
  check('Confirmar suma $700 a Gustavo y la transferencia de Martín sigue a su nombre', p.transfer === 1700 && byWho.Martín === 1000 && byWho.Gustavo === 700, JSON.stringify([p.transfer, p.transferParts]));
  check('Confirmar no toca el efectivo', p.cash === 4000 && p.cashTo === 'Gustavo');

  // 4) Otro jugador con Efectivo $4.000 de Gustavo: Martín agrega una transferencia cobrada por Gustavo.
  const second = await page.evaluate(async (s) => {
    const app = window.__app;
    const match = app.matches.find((m) => m.id === s.mid);
    const pid = await app.store.addPlayer(match, { name: 'Nahuel Segundo', signedUpWith: s.otherUid, signedUpWithName: s.other }, app.session.user.name);
    await app.store.setPayment(pid, { paid: true, split: true, freePlay: false, cash: 4000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: s.me }, s.me);
    return pid;
  }, setup);
  const logMark = Object.keys((await db()).log || {}).length;
  await logout();
  await login('martin@demo.local', 'demo-martin');
  await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, setup.mid);
  await page.waitForSelector('#slots .slot');
  await page.locator('#slots .slot', { hasText: 'Nahuel Segundo' }).locator('.more-btn').click();
  await page.click('#pm-pay');
  await page.waitForSelector('#pay-form');
  await page.fill('#pay-form [name=transfer]', '500');
  await page.selectOption('#pay-form [name=transferTo]', { label: 'Gustavo' });
  await page.click('#pay-form button[type=submit]');
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(400);
  data = await db();
  const q = data.players[second];
  check('El efectivo de Gustavo queda igual (no se borra ni se pide de nuevo)', q.cash === 4000 && q.cashTo === 'Gustavo', JSON.stringify([q.cash, q.cashTo]));
  check('Solo la transferencia nueva queda pendiente de Gustavo', (q.awaiting || []).length === 1 && q.awaiting[0].kind === 'transfer' && q.awaiting[0].amount === 500 && q.awaiting[0].toUid === setup.meUid, JSON.stringify(q.awaiting));
  const newLogs = Object.values(data.log || {}).slice(logMark);
  check('El Registro: solo el pendiente nuevo, sin borrados', newLogs.length === 1 && newLogs[0].type === 'pago pendiente' && newLogs[0].amount === 500, JSON.stringify(newLogs.map((l) => [l.type, l.amount, l.method])));

  // 5) Gustavo rechaza ese pendiente: el pago no cambia.
  await logout();
  await login('gustavo@demo.local', 'demo-gustavo');
  await page.evaluate(({ pid, id }) => { location.hash = `#/confirmar-pago/${pid}/${id}/no`; }, { pid: second, id: q.awaiting[0].id });
  await page.waitForFunction(({ pid }) => !(window.__app.players.find((x) => x.id === pid)?.awaiting || []).length, { pid: second });
  data = await db();
  check('Rechazar solo saca ese pendiente; el efectivo queda', data.players[second].cash === 4000 && data.players[second].cashTo === 'Gustavo' && !data.players[second].transfer);
  check('Sin errores de página', errors.length === 0, errors.join(' | '));
} catch (error) {
  check('El recorrido terminó', false, error?.stack || String(error));
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} ok`);
process.exit(failed ? 1 : 0);
