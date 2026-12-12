// v300f (modo demo): una persona con anotaciones por teléfono (p:) y por ficha (r:, Autoservicio viejo sin phoneKey) es la misma
// para sus deudas: modal de pago («Cancelar primero las deudas más viejas»), deuda anterior de la tarjeta, menú de tres puntos
// y confirmación de un cobro pendiente. Jugadores inventados «Rita M.» y «Juan P.».
// Jugador inventado «Rita M.». Con SHOTS=/ruta/prefijo guarda capturas (sirve contra la versión anterior: NOCHECK=1).
//   python3 -m http.server 18520 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-sobrante-deudas-v300f.mjs http://127.0.0.1:18520/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18520/';
const SHOTS = process.env.SHOTS || '';
const CHECKS = process.env.NOCHECK !== '1';
refuseRealTarget(BASE);
const results = [];
const check = (name, cond, extra = '') => { if (!CHECKS) return; results.push(!!cond); console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); };

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const mkCtx = async (seedDb) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, locale: 'es-AR', timezoneId: 'America/Buenos_Aires' });
  await ctx.addInitScript(() => { globalThis.__F7C_TEST = true; });
  if (seedDb) await ctx.addInitScript((raw) => { if (!localStorage.getItem('f7c-demo-db')) localStorage.setItem('f7c-demo-db', raw); }, seedDb);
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
  return ctx;
};
const errors = [];
let page;
const newPage = async (ctx) => { const pg = await ctx.newPage(); pg.on('pageerror', (e) => errors.push(e.message)); pg.on('dialog', (d) => d.accept()); return pg; };
const login = async (email, password) => {
  await page.goto(BASE);
  if (process.env.LOOSE) page.setDefaultTimeout(4000);
  await page.waitForSelector('#login-form');
  await page.fill('#login-email', email);
  await page.fill('#login-password', password);
  await page.click('#login-form button[type=submit]');
  await page.waitForFunction(() => window.__app?.who);
};
const shot = async (name) => { if (!SHOTS) return; await page.locator('#pay-form [name=pending]').scrollIntoViewIfNeeded().catch(() => {}); await page.screenshot({ path: `${SHOTS}-${name}.png` }); };
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));
const vis = (sel) => page.locator(sel).isVisible();
const norm = (t) => String(t).replace(/\s+/g, ' ').trim();
const set = async (name, v) => { await page.fill(`#pay-form [name=${name}]`, v); await page.locator(`#pay-form [name=${name}]`).dispatchEvent('input'); await page.waitForTimeout(300); };
const pick = async (name, label) => { await page.selectOption(`#pay-form [name=${name}]`, { label }); await page.locator(`#pay-form [name=${name}]`).dispatchEvent('change'); await page.waitForTimeout(300); };
const over = async () => (await vis('#pay-over')) ? norm(await page.locator('#pay-over').innerText()) : '';
const submit = async () => { await page.click('#pay-form button[type=submit]'); await page.waitForTimeout(500); };
const credits = async () => Object.values((await db()).credits || {}).map((c) => [c.organizerName, Number(c.balance ?? c.amount ?? 0)]).filter((c) => c[1] !== 0);
const clearCredits = async () => { await page.evaluate(async () => { const app = window.__app; for (const c of Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).credits || {})) await app.store.adjustCredit({ ...c, delta: -(c.balance ?? c.amount ?? 0) }, app.who); }); await page.waitForTimeout(300); };
const openPay = async (matchId, name, oldest) => {
  await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, matchId);
  await page.waitForSelector('#slots .slot');
  await page.locator('#slots .slot', { hasText: name }).first().locator('.more-btn').click();
  await page.click('#pm-pay');
  await page.waitForSelector('#pay-form');
  if (oldest) await page.check('#pay-oldest');
};
const confirmYes = async () => { await page.waitForSelector('#pay-over-ask'); const t = norm(await page.locator('#pay-over-ask').innerText()); await page.click('#pay-over-yes'); await page.waitForSelector('#pay-form', { state: 'detached' }); await page.waitForTimeout(800); return t; };

try {
  const ctx = await mkCtx(); page = await newPage(ctx);
  await login('gustavo@demo.local', 'demo-gustavo');
  const s = await page.evaluate(async () => {
    const app = window.__app; const st = app.store; const me = app.session.user;
    const other = (app.users || []).find((u) => u.uid !== me.uid && u.active !== false && (u.role === 'organizer' || u.role === 'admin'));
    const { publicAccess } = await import('/js/access.js');
    const { personKey } = await import('/js/roster.js');
    const mk = (date) => st.addMatch({ date, time: '17:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const out = { me: me.name, other: other?.name || '' };
    // Rita M.: una ficha con teléfono; 24/11, 11/12 y 17/12 con teléfono (p:); 28/11 un Autoservicio viejo sin phoneKey (r:)
    const fichaR = await st.addRoster({ name: 'Rita M.', phone: '11 5555-0199' }, me.name);
    out.dates = ['2099-11-24', '2099-11-28', '2099-12-11', '2099-12-17'];
    out.m = []; out.p = []; out.keys = [];
    for (const [i, date] of out.dates.entries()) {
      const mid = await mk(date); out.m.push(mid);
      const base = { name: 'Rita M.', rosterId: fichaR, signedUpWith: me.uid, signedUpWithName: me.name };
      const pid = await st.addPlayer(app.matches.find((x) => x.id === mid), i === 1 ? { ...base, selfSignup: true } : { ...base, phone: '11 5555-0199' }, me.name);
      out.p.push(pid);
      out.keys.push(personKey(app.players.find((x) => x.id === pid), app.players).slice(0, 2));
    }
    // Juan P.: 01/09 sin teléfono (r:), 10/09 con teléfono (p:), para confirmar un cobro pendiente de otro organizador
    const fichaJ = await st.addRoster({ name: 'Juan P.', phone: '11 5555-0123' }, me.name);
    out.jm = [await mk('2099-09-01'), await mk('2099-09-10')]; out.jp = [];
    for (const [i, mid] of out.jm.entries()) {
      const base = { name: 'Juan P.', rosterId: fichaJ, signedUpWith: other.uid, signedUpWithName: other.name };
      out.jp.push(await st.addPlayer(app.matches.find((x) => x.id === mid), i === 0 ? { ...base, selfSignup: true } : { ...base, phone: '11 5555-0123' }, me.name));
    }
    out.fichaR = fichaR;
    return out;
  });
  check('Hay otro organizador demo', !!s.other);
  check('Las anotaciones de Rita M. son p:, r:, p:, p: (24/11, 28/11, 11/12, 17/12)', JSON.stringify(s.keys) === JSON.stringify(['p:', 'r:', 'p:', 'p:']), JSON.stringify(s.keys));
  const goMatch = async (mid) => { await page.evaluate((id) => { location.hash = `#/partido/${encodeURIComponent(id)}`; }, mid); await page.waitForSelector('#slots .slot'); await page.waitForTimeout(400); };
  const prevDebt = async () => norm(await page.locator('#slots .slot', { hasText: 'Rita M.' }).first().locator('[data-prev-debt]').innerText().catch(() => ''));
  const menuDebt = async () => { await page.locator('#slots .slot', { hasText: 'Rita M.' }).first().locator('.more-btn').click(); await page.waitForSelector('#pm-pay'); const t = norm(await page.locator('#menu-debt').innerText().catch(() => '')); return t; };

  // 1) Deuda anterior al pie de la tarjeta, en ambos sentidos
  await goMatch(s.m[3]);
  const t17 = await prevDebt();
  check('Tarjeta del 17/12 (p:): deuda anterior $15.000 con 24/11, 28/11 y 11/12', t17.includes('$15.000') && /24\/11.*28\/11.*11\/12/.test(t17), t17);
  await goMatch(s.m[1]);
  const t28 = await prevDebt();
  check('Tarjeta del 28/11 (r:): deuda anterior $5.000 del 24/11 (p:)', t28.includes('$5.000') && t28.includes('24/11') && !t28.includes('11/12'), t28);
  await goMatch(s.m[2]);
  const t11 = await prevDebt();
  check('Tarjeta del 11/12 (p:): deuda anterior $10.000 con 24/11 y 28/11 (r:)', t11.includes('$10.000') && /24\/11.*28\/11/.test(t11), t11);

  // 2) Menú de tres puntos, en ambos sentidos
  await goMatch(s.m[0]);
  const mm24 = await menuDebt();
  check('Menú de la tarjeta del 24/11 (p:): «Debe en total: $20.000» (las cuatro)', mm24.includes('$20.000'), mm24);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await goMatch(s.m[1]);
  const mm28 = await menuDebt();
  check('Menú de la tarjeta del 28/11 (r:): «Debe en total: $20.000» (las cuatro)', mm28.includes('$20.000'), mm28);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  // 3) Modal de pago: $16.000 con «Cancelar primero las deudas más viejas» desde cada fila
  const resetAll = async () => { await page.evaluate(async (ids) => { const st = window.__app.store; for (const id of ids) await st.setPayment(id, { paid: false, split: true, freePlay: false }, window.__app.session.user.name); }, s.p); await page.waitForTimeout(500); };
  for (const [from, label] of [[0, '24/11 (p:)'], [1, '28/11 (r:)'], [2, '11/12 (p:)'], [3, '17/12 (p:)']]) {
    await openPay(s.m[from], 'Rita M.', true);
    await set('cash', '16000');
    const rows = (await page.locator('#pay-form .pay-split-preview li').allInnerTexts()).map(norm);
    check(`Desde ${label}: la lista tiene los 4 partidos en orden, con $5.000, $5.000, $5.000 y $1.000`, rows.length === 4 && /^24\/11\/2099.*\$5\.000$/.test(rows[0]) && /^28\/11\/2099.*\$5\.000$/.test(rows[1]) && /^11\/12\/2099.*\$5\.000$/.test(rows[2]) && /^17\/12\/2099.*\$1\.000$/.test(rows[3]), JSON.stringify(rows));
    check(`Desde ${label}: no hay fila verde ni avisos de sobrante`, (await page.locator('#pay-form li.pay-credit-row').count()) === 0 && (await over()) === '' && !(await page.locator('#pay-form').innerText()).includes('no entra en estas deudas'));
    if (from <= 1) await shot(`1-desde-${from === 0 ? '24' : '28'}-11`);
    await submit();
    await page.waitForSelector('#pay-form', { state: 'detached' });
    await page.waitForTimeout(700);
    const d = await db();
    const got = s.p.map((id) => (d.players[id].cash || 0) + (d.players[id].transfer || 0));
    check(`Desde ${label}: queda 5.000, 5.000, 5.000 y 1.000, sin saldo a favor`, JSON.stringify(got) === JSON.stringify([5000, 5000, 5000, 1000]) && (await credits()).length === 0, JSON.stringify(got) + JSON.stringify(await credits()));
    await resetAll();
  }

  // 4) Saldo a favor guardado con el teléfono: se ve y se usa desde la fila r:, y el sobrante se suma al mismo
  await page.evaluate(async (ids) => { const app = window.__app; const { personKey } = await import('/js/roster.js'); const p = app.players.find((x) => x.id === ids[0]); await app.store.adjustCredit({ personKey: personKey(p, app.players), organizerUid: app.session.user.uid, organizerName: app.session.user.name, name: 'Rita M.', delta: 1000 }, app.who); }, s.p);
  await page.waitForTimeout(400);
  await openPay(s.m[1], 'Rita M.', false);
  const hint = norm(await page.locator('#pay-form').innerText());
  check('Desde la fila r:, «Descontar del crédito» ve el saldo de $1.000 guardado con el teléfono', hint.includes('Tiene $1.000'), hint.slice(0, 400));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  if (await page.locator('#pay-form').count()) await page.click('#pay-form .sheet-actions .btn:not(.primary)').catch(() => {});
  await page.waitForTimeout(300);
  await openPay(s.m[1], 'Rita M.', true);
  await set('cash', '21000');
  const green = norm(await page.locator('#pay-form li.pay-credit-row').innerText().catch(() => ''));
  check('Con 21.000 desde la fila r:, el sobrante de $1.000 es la fila verde', green === `Saldo a favor con ${s.me} $1.000`, green);
  await submit();
  await confirmYes();
  const cr = await credits();
  check('El sobrante se suma al mismo saldo (una sola cuenta de $2.000), no abre otra con la clave de la ficha', JSON.stringify(cr) === JSON.stringify([[s.me, 2000]]), JSON.stringify(cr));
  await clearCredits();
  await resetAll();

  // 5) Confirmar un cobro pendiente (olderDebts): Juan P. se anotó con Martín; Gustavo carga $7.000 en efectivo que cobra Martín;
  //    al confirmar Martín, lo que sobra del 10/09 (p:) cancela la deuda vieja del 01/09 (r:) de la misma persona
  await openPay(s.jm[1], 'Juan P.', false);
  await set('cash', '7000');
  await pick('cashTo', s.other);
  await submit();
  await confirmYes();
  const raw = JSON.stringify(await db());
  await page.close(); await ctx.close();
  const ctx2 = await mkCtx(raw);
  page = await newPage(ctx2);
  await login('martin@demo.local', 'demo-martin');
  await openPay(s.jm[1], 'Juan P.', false);
  await page.click('#pay-awaiting-list [data-sheet-confirm=ok]');
  await page.waitForTimeout(900);
  const d5 = await db();
  check('Martín confirma: el 10/09 queda con $5.000 y los $2.000 sobrantes cancelan la deuda vieja del 01/09 (r:)', (d5.players[s.jp[1]].cash || 0) === 5000 && (d5.players[s.jp[0]].cash || 0) === 2000, JSON.stringify([d5.players[s.jp[1]].cash, d5.players[s.jp[0]].cash]));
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
