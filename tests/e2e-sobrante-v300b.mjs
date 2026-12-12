// v300b (modo demo): confirmación del sobrante en el modal de pago. Mientras se muestra, se ocultan el texto
// informativo repetido y los botones Cancelar/Guardar de abajo; al Cancelar (o cambiar un campo) vuelven; Sí guarda.
// Jugador inventado «Rita M.». Con SHOTS=/ruta/prefijo guarda capturas (sirve contra la versión anterior: NOCHECK=1).
//   python3 -m http.server 18502 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-sobrante-v300b.mjs http://127.0.0.1:18502/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18502/';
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
const vis = (sel) => page.locator(sel).isVisible();

try {
  await page.goto(BASE);
  if (process.env.LOOSE) page.setDefaultTimeout(4000);
  await page.waitForSelector('#login-form');
  await page.fill('#login-email', 'gustavo@demo.local');
  await page.fill('#login-password', 'demo-gustavo');
  await page.click('#login-form button[type=submit]');
  await page.waitForFunction(() => window.__app?.who);
  const s = await page.evaluate(async () => {
    const app = window.__app; const st = app.store; const me = app.session.user;
    const { publicAccess } = await import('/js/access.js');
    const mk = (date) => st.addMatch({ date, time: '19:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const oldM = await mk('2099-10-10'); const newM = await mk('2099-10-12');
    await st.addPlayer(app.matches.find((m) => m.id === oldM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    const pn = await st.addPlayer(app.matches.find((m) => m.id === newM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    return { oldM, newM, pn };
  });
  const openPay = async () => {
    await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, s.newM);
    await page.waitForSelector('#slots .slot');
    await page.locator('#slots .slot', { hasText: 'Rita M.' }).locator('.more-btn').click();
    await page.click('#pm-pay');
    await page.waitForSelector('#pay-form');
    await page.fill('#pay-form [name=cash]', '9000');
    await page.locator('#pay-form [name=cash]').dispatchEvent('input');
    await page.waitForTimeout(300);
  };
  const dock = '#pay-form > .sheet-actions';
  const submit = async () => { await page.click('#pay-form button[type=submit]'); await page.waitForTimeout(400); };

  // 1) Guardar con sobrante: aparece la confirmación, se ocultan el texto y los botones de abajo.
  await openPay();
  check('Antes de Guardar se ve el texto informativo del sobrante', await vis('#pay-over'));
  await shot('1-antes-de-guardar');
  await submit();
  await page.waitForSelector('#pay-over-ask');
  check('Aparece la confirmación con Cancelar y Sí', (await vis('#pay-over-no')) && (await vis('#pay-over-yes')));
  check('Se oculta el texto informativo repetido', !(await vis('#pay-over')));
  check('Se ocultan los botones Cancelar/Guardar de abajo', !(await vis(dock)));
  await shot('2-confirmacion');

  // 2) Cancelar en la confirmación: vuelve todo.
  await page.click('#pay-over-no');
  await page.waitForTimeout(300);
  check('Cancelar: se oculta la confirmación', (await page.locator('#pay-over-ask').count()) === 0);
  check('Cancelar: vuelve el texto informativo', await vis('#pay-over'));
  check('Cancelar: vuelven los botones de abajo', await vis(dock));
  await shot('3-despues-de-cancelar');

  // 3) Cambiar un campo cierra la confirmación y devuelve todo.
  await submit();
  await page.waitForSelector('#pay-over-ask');
  await page.fill('#pay-form [name=cash]', '9500');
  await page.locator('#pay-form [name=cash]').dispatchEvent('input');
  await page.waitForTimeout(300);
  check('Cambiar un campo: se cierra la confirmación', (await page.locator('#pay-over-ask').count()) === 0);
  check('Cambiar un campo: vuelve el texto informativo', await vis('#pay-over'));
  check('Cambiar un campo: vuelven los botones de abajo', await vis(dock));
  check('Cambiar un campo no guarda nada', !((await db()).players[s.pn].cash > 0));
  await shot('4-cambio-de-campo');

  // 4) Sí guarda.
  await page.fill('#pay-form [name=cash]', '9000');
  await page.locator('#pay-form [name=cash]').dispatchEvent('input');
  await page.waitForTimeout(200);
  await submit();
  await page.waitForSelector('#pay-over-ask');
  await page.click('#pay-over-yes');
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(600);
  const d = await db();
  const paid = Object.values(d.players).filter((p) => p.name === 'Rita M.');
  const total = paid.reduce((sum, p) => sum + (Number(p.cash) || 0) + (Number(p.transfer) || 0), 0);
  check('Sí: guarda los 9.000 (partido actual y deuda vieja)', total === 9000, JSON.stringify(paid.map((p) => [p.cash, p.transfer])));
  await shot('5-guardado');
  check('Sin errores de JS', errors.length === 0, errors.join(' | '));
} catch (error) {
  console.log('❌ error', error.message.split('\n')[0]);
  results.push(false);
} finally {
  await browser.close();
}
if (CHECKS) {
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length}`);
  if (ok !== results.length) process.exitCode = 1;
}
