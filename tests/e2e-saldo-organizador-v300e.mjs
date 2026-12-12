// v300e (modo demo): el saldo a favor de un sobrante queda SIEMPRE con el organizador que anotó al jugador (Gustavo), sin importar quién cobró
// (efectivo/transferencia a Martín) ni quién carga el cobro. Con «Cancelar primero las deudas más viejas» se ve como fila verde al final de la lista.
// Jugador inventado «Rita M.». Con SHOTS=/ruta/prefijo guarda capturas (sirve contra la versión anterior: NOCHECK=1).
//   python3 -m http.server 18510 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-sobrante-deudas-v300e.mjs http://127.0.0.1:18510/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18510/';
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
  let ctx = await mkCtx();
  page = await newPage(ctx);
  await login('gustavo@demo.local', 'demo-gustavo');
  const s = await page.evaluate(async () => {
    const app = window.__app; const st = app.store; const me = app.session.user;
    const other = (app.users || []).find((u) => u.uid !== me.uid && u.active !== false && (u.role === 'organizer' || u.role === 'admin'));
    const { publicAccess } = await import('/js/access.js');
    const mk = (date) => st.addMatch({ date, time: '17:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const out = { me: me.name, other: other?.name || '' };
    const pl = async (mid, name, extra = {}) => st.addPlayer(app.matches.find((m) => m.id === mid), { name, phone: name === 'Juan P.' ? '11 5555-0123' : '11 5555-0199', signedUpWith: me.uid, signedUpWithName: me.name, ...extra }, me.name);
    out.oldM = await mk('2099-10-10'); out.newM = await mk('2099-10-12');
    out.po = await pl(out.oldM, 'Rita M.'); out.pn = await pl(out.newM, 'Rita M.');
    out.soloM = await mk('2099-11-01'); out.solo = await pl(out.soloM, 'Juan P.');
    out.cM = await mk('2099-10-20'); out.cash = await pl(out.cM, 'Juan P.', { phone: '11 5555-0147' });
    out.gM = await mk('2099-11-05'); out.host = await pl(out.gM, 'Juan P.');
    await st.addPlayer(app.matches.find((m) => m.id === out.gM), { name: 'Invitado 1 (Juan P.)', phone: '', invitedBy: out.host, invitedByName: 'Juan P.', guestAuto: true }, me.name);
    return out;
  });
  check('Hay otro organizador demo', !!s.other);

  // 1) Deudas más viejas: cobra Martín en efectivo; el saldo queda con Gustavo (quien anotó a Rita M.)
  await openPay(s.newM, 'Rita M.', true);
  await set('cash', '12000');
  await pick('cashTo', s.other);
  const lastLi = norm(await page.locator('#pay-form .pay-split-preview li').last().innerText());
  const nLi = await page.locator('#pay-form .pay-split-preview li').count();
  check('Deudas viejas, cobra otro: arriba no dice «Sobra … no entra en estas deudas»', !(await page.locator('#pay-form').innerText()).includes('no entra en estas deudas'));
  check('Deudas viejas, cobra otro: abajo no dice «Paga … de más»', (await over()) === '', await over());
  check('Deudas viejas, cobra otro: dos partidos y una fila verde final «Saldo a favor con Gustavo $2.000»', nLi === 3 && lastLi === `Saldo a favor con ${s.me} $2.000`, `${nLi} / ${lastLi}`);
  const color = await page.locator('#pay-form li.pay-credit-row').evaluate((el) => getComputedStyle(el).color).catch(() => '');
  check('La fila final es verde', /rgb\(15, 122, 61\)/.test(color), color);
  const rowsBefore = norm(await page.locator('#pay-form .pay-split-preview li').first().innerText());
  check('Las filas de partidos siguen igual (con el $ a la derecha)', /\$5\.000$/.test(rowsBefore), rowsBefore);
  await shot('1-fila-verde-cobra-otro');
  await submit();
  await page.waitForSelector('#pay-over-ask');
  const ask1 = norm(await page.locator('#pay-over-ask').innerText());
  check('Guardar pide confirmación con quien anotó al jugador', ask1.includes(`Paga $2.000 de más. ¿Guardar y $2.000 quedan como saldo a favor con ${s.me}`) && !ask1.includes(`con ${s.other}`), ask1);
  check('Con la confirmación se ocultan los botones de abajo', !(await vis('#pay-form > .sheet-actions')));
  await shot('2-confirmacion-cobra-otro');
  await page.click('#pay-over-yes');
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(800);
  let d = await db();
  check('Sí: cada partido queda con $5.000', d.players[s.po].cash === 5000 && d.players[s.pn].cash === 5000, JSON.stringify([d.players[s.po].cash, d.players[s.pn].cash]));
  check('Sí: el saldo a favor de $2.000 queda con Gustavo (no con quien cobró)', JSON.stringify(await credits()) === JSON.stringify([[s.me, 2000]]), JSON.stringify(await credits()));
  await clearCredits();

  // 2) Deudas más viejas: transferencia que recibe Martín
  await page.evaluate(async (ids) => { const st = window.__app.store; for (const id of ids) await st.setPayment(id, { paid: false, split: true, freePlay: false }, window.__app.session.user.name); }, [s.po, s.pn]);
  await page.waitForTimeout(400);
  await openPay(s.newM, 'Rita M.', true);
  await set('transfer', '11000');
  await pick('transferTo', s.other);
  const lastLi2 = norm(await page.locator('#pay-form .pay-split-preview li').last().innerText());
  check('Deudas viejas, transferencia a otro: fila verde «Saldo a favor con Gustavo $1.000»', lastLi2 === `Saldo a favor con ${s.me} $1.000`, lastLi2);
  await submit();
  const ask2 = await confirmYes();
  check('Transferencia a otro: la confirmación nombra a Gustavo', ask2.includes(`con ${s.me}`) && !ask2.includes(`con ${s.other}`), ask2);
  check('Transferencia a otro: crédito $1.000 con Gustavo', JSON.stringify(await credits()) === JSON.stringify([[s.me, 1000]]), JSON.stringify(await credits()));
  await clearCredits();

  // 3) Pago normal (un solo partido): transferencia que recibe Martín (queda para que la confirme), el saldo es con Gustavo
  await openPay(s.soloM, 'Juan P.', false);
  await set('transfer', '7000');
  await pick('transferTo', s.other);
  const o3 = await over();
  check('Pago normal, transferencia a otro: aviso abajo con Gustavo', o3.startsWith(`Paga $2.000 de más: $2.000 quedan como saldo a favor con ${s.me}.`) && !o3.includes(`con ${s.other}.`), o3);
  await shot('3-pago-normal-cobra-otro');
  await submit();
  const ask3 = await confirmYes();
  check('Pago normal, transferencia a otro: confirmación con Gustavo', ask3.includes(`con ${s.me}`) && !ask3.includes(`con ${s.other}`), ask3);
  check('Pago normal, transferencia a otro: todavía sin crédito (Martín debe confirmar)', (await credits()).length === 0, JSON.stringify(await credits()));

  // 3b) Pago normal en efectivo que cobra Martín: queda para que Martín lo confirme; al confirmar, el saldo queda con Gustavo
  await openPay(s.cM, 'Juan P.', false);
  await set('cash', '7000');
  await pick('cashTo', s.other);
  const o3b = await over();
  check('Pago normal, efectivo a otro: aviso con Gustavo', o3b.startsWith(`Paga $2.000 de más: $2.000 quedan como saldo a favor con ${s.me}.`), o3b);
  await submit();
  const ask3b = await confirmYes();
  check('Pago normal, efectivo a otro: confirmación con Gustavo', ask3b.includes(`con ${s.me}`) && !ask3b.includes(`con ${s.other}`), ask3b);
  check('Pago normal, efectivo a otro: todavía sin crédito (Martín debe confirmar)', (await credits()).length === 0, JSON.stringify(await credits()));

  // 4) Invitados (dividir entre el grupo): cobra Martín
  await openPay(s.gM, 'Juan P.', false);
  await page.check('#pay-split-guests');
  await page.waitForTimeout(300);
  await set('cash', '12000');
  await pick('cashTo', s.other);
  const o4 = await over();
  check('Invitados, cobra otro: aviso con Gustavo', o4 === `Paga $2.000 de más: $2.000 quedan como saldo a favor con ${s.me}.`, o4);
  await shot('4-invitados-cobra-otro');
  await submit();
  const toast4 = norm(await page.locator('#toast').innerText().catch(() => ''));
  await page.waitForSelector('#pay-form', { state: 'detached' });
  await page.waitForTimeout(800);
  check('Invitados, cobra otro: el mensaje final nombra a Gustavo', toast4.includes(`con ${s.me}`) && !toast4.includes(`con ${s.other}`), toast4);
  check('Invitados, cobra otro: crédito $2.000 con Gustavo', JSON.stringify(await credits()) === JSON.stringify([[s.me, 2000]]), JSON.stringify(await credits()));
  await clearCredits();

  // 4b) (con Martín, más abajo) confirma el efectivo del punto 3b
  // 5) Martín carga el cobro (él mismo cobra) de un jugador anotado con Gustavo: el saldo igual queda con Gustavo
  const raw = JSON.stringify(await db());
  await page.close(); await ctx.close();
  ctx = await mkCtx(raw);
  page = await newPage(ctx);
  await login('martin@demo.local', 'demo-martin');
  const soloM2 = await page.evaluate(async () => {
    const app = window.__app; const st = app.store; const gus = (app.users || []).find((u) => u.email === 'gustavo@demo.local' || u.name === 'Gustavo');
    const { publicAccess } = await import('/js/access.js');
    const mid = await st.addMatch({ date: '2099-12-01', time: '17:00', capacity: 14, price: 5000, access: publicAccess({ uid: gus.uid, name: gus.name }) }, gus.name);
    const pid = await st.addPlayer(app.matches.find((m) => m.id === mid), { name: 'Rita M.', phone: '11 5555-0199', signedUpWith: gus.uid, signedUpWithName: gus.name, addedByUid: gus.uid, addedBy: gus.name }, gus.name);
    return { mid, pid };
  });
  await page.waitForTimeout(500);
  for (const mid of [s.soloM, s.cM]) {
    await openPay(mid, 'Juan P.', false);
    check('Martín ve el cobro pendiente de confirmar', (await page.locator('#pay-awaiting-list [data-sheet-confirm=ok]').count()) === 1);
    await page.click('#pay-awaiting-list [data-sheet-confirm=ok]');
    await page.waitForTimeout(900);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  check('Martín confirma el efectivo y la transferencia: los dos saldos de $2.000 quedan con Gustavo, ninguno con Martín', JSON.stringify((await credits()).sort()) === JSON.stringify([[s.me, 2000], [s.me, 2000]]), JSON.stringify(await credits()));
  await clearCredits();
  await openPay(soloM2.mid, 'Rita M.', false);
  await set('cash', '7000');
  const o5 = await over();
  check('Carga Martín (cobra Martín) a un jugador de Gustavo: el aviso dice Gustavo', o5 === `Paga $2.000 de más: $2.000 quedan como saldo a favor con ${s.me}.`, o5);
  await submit();
  const ask5 = await confirmYes();
  check('Carga Martín: confirmación con Gustavo', ask5.includes(`con ${s.me}`) && !ask5.includes(`con ${s.other}`), ask5);
  check('Carga Martín: crédito $2.000 con Gustavo, no con Martín', JSON.stringify(await credits()) === JSON.stringify([[s.me, 2000]]), JSON.stringify(await credits()));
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
