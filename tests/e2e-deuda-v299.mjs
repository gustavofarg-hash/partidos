// v299b (modo demo): al pie de la TARJETA del jugador en la lista del partido, la deuda de días anteriores
// que le debe al organizador que mira; tocar una línea abre ese partido. El menú ⋮ queda como antes. Cuentas demo Gustavo (admin) y Martín. Jugador «Debe Ficticio», inventado.
//   python3 -m http.server 18499 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-deuda-v299.mjs http://127.0.0.1:18499/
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
    const mk = (date, time) => s.addMatch({ date, time, capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const ids = { viejo: await mk('2026-11-20', '19:00'), ayer: await mk('2026-11-25', '21:00'), temprano: await mk('2026-12-20', '10:00'), hoy: await mk('2026-12-20', '21:00'), nuevo: await mk('2026-12-22', '21:00') };
    const add = async (matchId, org, name = 'Debe Ficticio', phone = '11 5555-0188') => {
      const match = app.matches.find((m) => m.id === matchId);
      return s.addPlayer(match, { name, phone, signedUpWith: org.uid, signedUpWithName: org.name }, me.name);
    };
    const gus = { uid: me.uid, name: me.name };
    const rows = {
      viejo: await add(ids.viejo, gus), ayer: await add(ids.ayer, other), temprano: await add(ids.temprano, gus),
      hoy: await add(ids.hoy, gus), nuevo: await add(ids.nuevo, other),
      limpio: await add(ids.hoy, gus, 'Sin Deuda Ficticia', '11 5555-0177'),
    };
    await s.setPayment(rows.limpio, { paid: true, split: true, freePlay: false, cash: 5000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: me.name }, me.name);
    return { ids, rows, me: me.name, other: other.name };
  });
  const openList = async () => {
    await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, setup.ids.hoy);
    await page.waitForSelector('#slots .slot');
  };
  const card = (name) => page.locator('#slots .slot', { hasText: name });
  const debtOf = async (name) => {
    const block = card(name).locator('.card-prev-debt');
    return (await block.count()) ? (await block.innerText()).replace(/\n+/g, ' | ') : '';
  };

  // Gustavo (admin): solo lo anterior que le debe a él (20/11); ni el de Martín, ni el del mismo día, ni el de hoy, ni el futuro.
  await openList();
  let block = await debtOf('Debe Ficticio');
  check('Gustavo ve en la tarjeta «Debe en total: $5.000» y solo la fila del 20/11', block.includes('Debe en total: $5.000') && block.includes('20/11/2026') && !block.includes('25/11/2026') && !block.includes('20/12/2026') && !block.includes('22/12/2026'), block);
  check('El bloque queda al pie de la tarjeta (después del nombre y los pagos)', await page.evaluate(() => {
    const c = [...document.querySelectorAll('#slots .slot')].find((el) => el.textContent.includes('Debe Ficticio'));
    const d = c?.querySelector('.card-prev-debt'); const who = c?.querySelector('.who');
    return !!d && !!who && !!(who.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) && c.lastElementChild === d;
  }));
  // v299c: el bloque de deuda arranca alineado con el nombre y las etiquetas, no debajo del círculo del número.
  const align = await page.evaluate(() => {
    const c = [...document.querySelectorAll('#slots .slot')].find((el) => el.textContent.includes('Debe Ficticio'));
    const l = (sel) => Math.round(c.querySelector(sel).getBoundingClientRect().left * 10) / 10;
    return { name: l('.name'), sub: l('.sub'), debt: l('.card-prev-debt .debt-total'), row: l('.card-prev-debt .debt-jump'), num: l('.n') };
  });
  check('El bloque de deuda está alineado con el nombre y las etiquetas', align.debt === align.name && align.row === align.name && align.sub === align.name && align.num < align.name, JSON.stringify(align));
  check('Va en rojo, como el del perfil', await page.evaluate(() => { const [r, g, b] = getComputedStyle(document.querySelector('#slots .card-prev-debt .debt-total')).color.match(/\d+/g).map(Number); return r > 150 && g < 100 && b < 100; }));
  check('Sin deuda anterior no se muestra nada', (await card('Sin Deuda Ficticia').locator('.card-prev-debt').count()) === 0);

  // El menú ⋮ ya no lleva el bloque nuevo (queda el «Debe en total» de siempre arriba).
  await card('Debe Ficticio').locator('.more-btn').click();
  await page.waitForSelector('#menu-panel');
  check('El menú ⋮ no tiene el bloque nuevo', (await page.locator('#menu-prev-debt').count()) === 0);
  await page.evaluate(() => document.querySelector('#sheet [data-close]')?.click());
  await page.waitForTimeout(300);

  // Tocar una línea abre ESE partido (no el pago).
  await openList();
  await card('Debe Ficticio').locator('.card-prev-debt .debt-jump').click();
  await page.waitForFunction((id) => location.hash === `#/partido/${encodeURIComponent(id)}`, setup.ids.viejo);
  check('Tocar la línea abre el partido de esa deuda', (await page.evaluate(() => location.hash)).includes(encodeURIComponent(setup.ids.viejo)));
  check('No se abrió el pago', (await page.locator('#pay-form').count()) === 0);

  // Martín (organizador no admin): solo lo que le debe a él (25/11).
  await logout();
  await login('martin@demo.local', 'demo-martin');
  await openList();
  block = await debtOf('Debe Ficticio');
  check('Martín (no admin) ve en la tarjeta solo lo que le debe a él: 25/11, $5.000', block.includes('Debe en total: $5.000') && block.includes('25/11/2026') && !block.includes('20/11/2026'), block);
  check('Sin errores de página', errors.length === 0, errors.join(' | '));
} catch (error) {
  check('El recorrido terminó', false, error?.stack || String(error));
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} ok`);
process.exit(failed ? 1 : 0);
