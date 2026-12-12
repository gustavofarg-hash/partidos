// v300d (modo demo): con «Cancelar primero las deudas más viejas», el sobrante queda como saldo a favor, con la confirmación del sobrante. Mientras se muestra, se ocultan el texto
// informativo repetido y los botones Cancelar/Guardar de abajo; al Cancelar (o cambiar un campo) vuelven; Sí guarda.
// Jugador inventado «Rita M.». Con SHOTS=/ruta/prefijo guarda capturas (sirve contra la versión anterior: NOCHECK=1).
//   python3 -m http.server 18506 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-sobrante-deudas-v300d.mjs http://127.0.0.1:18506/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18506/';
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
    const other = (app.users || []).find((u) => u.uid !== me.uid && u.active !== false && (u.role === 'organizer' || u.role === 'admin'));
    const { publicAccess } = await import('/js/access.js');
    const mk = (date) => st.addMatch({ date, time: '17:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const oldM = await mk('2099-10-10'); const newM = await mk('2099-10-12');
    const po = await st.addPlayer(app.matches.find((m) => m.id === oldM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    const pn = await st.addPlayer(app.matches.find((m) => m.id === newM), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    return { oldM, newM, po, pn, me: me.name, other: other?.name || '' };
  });
  const openPay = async () => {
    await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, s.newM);
    await page.waitForSelector('#slots .slot');
    await page.locator('#slots .slot', { hasText: 'Rita M.' }).locator('.more-btn').click();
    await page.click('#pm-pay');
    await page.waitForSelector('#pay-form');
    await page.check('#pay-oldest');
  };
  const set = async (name, v) => { await page.fill(`#pay-form [name=${name}]`, v); await page.locator(`#pay-form [name=${name}]`).dispatchEvent('input'); await page.waitForTimeout(300); };
  const over = async () => (await page.locator('#pay-over').isVisible()) ? (await page.locator('#pay-over').innerText()).trim() : '';
  const vis = (sel) => page.locator(sel).isVisible();
  const dock = '#pay-form > .sheet-actions';
  const credits = async () => Object.values((await db()).credits || {}).map((c) => [c.organizerName, c.balance ?? c.amount ?? c.credit]);
  const submit = async () => { await page.click('#pay-form button[type=submit]'); await page.waitForTimeout(500); };

  // 1) pago <= suma: sin aviso, guarda directo
  await openPay();
  await set('cash', '6000');
  check('Pago 6.000 <= suma 10.000: sin aviso abajo', (await over()) === '', await over());
  await submit();
  check('Pago 6.000: guarda directo, sin confirmación', (await page.locator('#pay-over-ask').count()) === 0);
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(500);
  let d = await db();
  check('Pago 6.000: $5.000 al viejo y $1.000 al actual, sin crédito', d.players[s.po].cash === 5000 && d.players[s.pn].cash === 1000 && Object.keys(d.credits || {}).length === 0, JSON.stringify([d.players[s.po].cash, d.players[s.pn].cash, d.credits]));
  await shot('1-guardado-6000');

  // reset: volver a dejar deudas (quitar pagos) para el caso con sobrante
  await page.evaluate(async (ids) => { const st = window.__app.store; for (const id of ids) await st.setPayment(id, { paid: false, split: true, freePlay: false }, window.__app.session.user.name); }, [s.po, s.pn]);
  await page.waitForTimeout(500);

  // 2) pago > suma: aviso, confirmación, Cancelar
  await openPay();
  await set('cash', '12000');
  check('Pago 12.000: abajo no hay aviso «Paga … de más» ni arriba «Sobra … no entra» (v300e)', (await over()) === '' && !(await page.locator('#pay-form .pay-split-preview').innerText()).includes('Sobra'), await over());
  const lastLi = (await page.locator('#pay-form .pay-split-preview li').last().innerText()).replace(/\s+/g, ' ');
  check('Pago 12.000: última fila verde «Saldo a favor con … $2.000» debajo del último partido (v300e)', (await page.locator('#pay-form .pay-split-preview li.pay-credit-row').count()) === 1 && lastLi === `Saldo a favor con ${s.me} $2.000`, lastLi);
  await shot('2-aviso-12000');
  await submit();
  if (process.env.LOOSE && !(await page.locator('#pay-over-ask').count())) {
    await shot('3-guardar-sin-confirmacion');
    await page.waitForTimeout(800);
    await page.evaluate(async (ids) => { const st = window.__app.store; for (const id of ids) await st.setPayment(id, { paid: false, split: true, freePlay: false }, window.__app.session.user.name); }, [s.po, s.pn]);
    await page.waitForTimeout(400);
    await openPay();
    await set('cash', '12000');
  }
  await page.waitForSelector('#pay-over-ask');
  const askText = (await page.locator('#pay-over-ask').innerText()).replace(/\s+/g, ' ');
  check('Guardar abre la confirmación del sobrante', askText.includes('Paga $2.000 de más. ¿Guardar y $2.000 quedan como saldo a favor con'), askText);
  check('Se ocultan los botones de abajo y no aparece el texto repetido', !(await vis('#pay-over')) && !(await vis(dock)));
  await shot('3-confirmacion');
  await page.click('#pay-over-no'); await page.waitForTimeout(300);
  check('Cancelar cierra la confirmación y vuelven los botones (sin texto repetido abajo)', (await page.locator('#pay-over-ask').count()) === 0 && !(await vis('#pay-over')) && (await vis(dock)));
  d = await db();
  check('Cancelar no guarda nada', !(d.players[s.po].cash > 0) && !(d.players[s.pn].cash > 0) && Object.keys(d.credits || {}).length === 0);
  await shot('4-despues-de-cancelar');

  // cambiar un campo cierra la confirmación
  await submit();
  await page.waitForSelector('#pay-over-ask');
  await set('cash', '12500');
  check('Cambiar un campo cierra la confirmación y vuelve todo', (await page.locator('#pay-over-ask').count()) === 0 && (await vis(dock)));
  await set('cash', '12000');

  // 3) Sí guarda pagos y crédito
  await submit();
  await page.waitForSelector('#pay-over-ask');
  await page.click('#pay-over-yes');
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(800);
  d = await db();
  check('Sí: $5.000 en cada partido', d.players[s.po].cash === 5000 && d.players[s.pn].cash === 5000, JSON.stringify([d.players[s.po].cash, d.players[s.pn].cash]));
  const cr = Object.values(d.credits || {});
  check('Sí: $2.000 de saldo a favor para el jugador', cr.length === 1 && Number(cr[0].balance ?? cr[0].amount) === 2000 && cr[0].organizerName === s.me, JSON.stringify(cr));
  await shot('5-guardado-con-credito');

  // 4) sobrante dividido: efectivo y transferencia con cobradores distintos
  await page.evaluate(async (ids) => { const st = window.__app.store; for (const id of ids) await st.setPayment(id, { paid: false, split: true, freePlay: false }, window.__app.session.user.name); }, [s.po, s.pn]);
  await page.evaluate(async () => { const app = window.__app; for (const c of Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).credits || {})) await app.store.adjustCredit({ ...c, delta: -(c.balance ?? c.amount ?? 0) }, app.who); });
  await page.waitForTimeout(500);
  if (s.other) {
    await openPay();
    await set('cash', '11000');
    await set('transfer', '2000');
    await page.selectOption('#pay-form [name=transferTo]', { label: s.other });
    await page.locator('#pay-form [name=transferTo]').dispatchEvent('change');
    await page.waitForTimeout(300);
    const t = await over();
    const greenRow = (await page.locator('#pay-form .pay-split-preview li.pay-credit-row').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join('|');
    check('Sobrante dividido (cobra otro organizador): una sola fila verde con quien anotó al jugador, $3.000 (v300e)', greenRow === `Saldo a favor con ${s.me} $3.000` && t === '', greenRow + ' / ' + t);
    await shot('6-sobrante-dividido');
    await submit();
    await page.waitForSelector('#pay-over-ask');
    await page.click('#pay-over-yes');
    await page.waitForSelector('#pay-form', { state: 'detached' });
    await page.waitForTimeout(800);
    d = await db();
    const list = Object.values(d.credits || {}).map((c) => [c.organizerName, Number(c.balance ?? c.amount)]).sort();
    check('Sobrante dividido: todo el saldo a favor queda con quien anotó al jugador, no con quien cobró (v300e)', JSON.stringify(list) === JSON.stringify([[s.me, 3000]]), JSON.stringify(list));
    check('Sobrante dividido: pagos de las deudas guardados', (d.players[s.po].cash || 0) + (d.players[s.po].transfer || 0) === 5000 && (d.players[s.pn].cash || 0) + (d.players[s.pn].transfer || 0) === 5000, JSON.stringify([d.players[s.po].cash, d.players[s.po].transfer, d.players[s.pn].cash, d.players[s.pn].transfer]));
  } else check('Hay otro organizador demo', false);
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
