// v300b (modo demo): confirmación del sobrante en el modal de pago. Mientras se muestra, se ocultan el texto
// informativo repetido y los botones Cancelar/Guardar de abajo; al Cancelar (o cambiar un campo) vuelven; Sí guarda.
// Jugador inventado «Rita M.». Con SHOTS=/ruta/prefijo guarda capturas (sirve contra la versión anterior: NOCHECK=1).
//   python3 -m http.server 18504 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-deudas-viejas-v300c.mjs http://127.0.0.1:18504/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18504/';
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
const shot = async (name) => { if (!SHOTS) return; await page.locator('#pay-form [name=pending]').scrollIntoViewIfNeeded().catch(() => {}); await page.screenshot({ path: `${SHOTS}-${name}.png` }); };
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
    const mk = (date) => st.addMatch({ date, time: '17:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const oldM = await mk('2099-10-10'); const newM = await mk('2099-10-12');
    const po = await st.addPlayer(app.matches.find((m) => m.id === oldM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    const pn = await st.addPlayer(app.matches.find((m) => m.id === newM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    return { oldM, newM, po, pn };
  });
  await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, s.newM);
  await page.waitForSelector('#slots .slot');
  await page.locator('#slots .slot', { hasText: 'Rita M.' }).locator('.more-btn').click();
  await page.click('#pm-pay');
  await page.waitForSelector('#pay-form');
  const setCash = async (v) => { await page.fill('#pay-form [name=cash]', v); await page.locator('#pay-form [name=cash]').dispatchEvent('input'); await page.waitForTimeout(300); };
  const over = async () => (await page.locator('#pay-over').isVisible()) ? (await page.locator('#pay-over').innerText()).trim() : '';

  await setCash('6000');
  check('Sin tildar, 6.000: abajo aparece «Paga $1.000 de más»', (await over()).startsWith('Paga $1.000 de más'), await over());
  await shot('1-sin-tildar-6000');
  await page.check('#pay-oldest'); await page.waitForTimeout(300);
  check('Tildado, 6.000 (más que el partido actual, menos que la suma): abajo NO aparece «Paga … de más»', (await over()) === '', await over());
  const top = (await page.locator('#pay-oldest-preview').innerText()).replace(/\s+/g, ' ');
  check('Tildado, 6.000: arriba se ve el reparto $5.000 y $1.000', top.includes('$5.000') && top.includes('$1.000'), top);
  await shot('2-tildado-6000');
  await page.uncheck('#pay-oldest'); await page.waitForTimeout(300);
  check('Al destildar vuelve el aviso «Paga $1.000 de más»', (await over()).startsWith('Paga $1.000 de más'), await over());
  await shot('3-destildado-6000');

  await page.check('#pay-oldest'); await page.waitForTimeout(200);
  await setCash('10000');
  check('Tildado, 10.000 (igual a la suma): abajo no hay aviso', (await over()) === '', await over());
  await setCash('12000');
  const t = await over();
  const greenRow = (await page.locator('#pay-form .pay-split-preview li.pay-credit-row').allInnerTexts()).join('|').replace(/\s+/g, ' ');
  check('Tildado, 12.000 (más que la suma de 10.000): abajo no hay aviso y arriba una fila verde «Saldo a favor con … $2.000» (v300e)', t === '' && /^Saldo a favor con \S+ \$2\.000$/.test(greenRow), t + ' / ' + greenRow);
  await shot('4-tildado-12000');
  await page.click('#pay-form button[type=submit]');
  await page.waitForSelector('#pay-over-ask');
  check('v300d: Guardar con sobrante pide la confirmación del sobrante', (await page.locator('#pay-over-ask').count()) === 1);
  await page.click('#pay-over-yes');
  await page.waitForTimeout(1200);
  const d = await db();
  check('Se guardan $5.000 en cada partido', d.players[s.po].cash === 5000 && d.players[s.pn].cash === 5000, JSON.stringify([d.players[s.po].cash, d.players[s.pn].cash]));
  check('v300d: el sobrante queda como saldo a favor', JSON.stringify(d.credits || {}).includes('2000'), JSON.stringify(d.credits || {}));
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
