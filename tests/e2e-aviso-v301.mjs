// v301 (modo demo): una persona con anotaciones por teléfono (p:) y por ficha (r:, Autoservicio viejo sin phoneKey) es la misma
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
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));
const vis = (sel) => page.locator(sel).isVisible();
const norm = (t) => String(t).replace(/\s+/g, ' ').trim();


try {
  const ctx = await mkCtx(); page = await newPage(ctx);
  await login('gustavo@demo.local', 'demo-gustavo');
  const s = await page.evaluate(async () => {
    const app = window.__app; const st = app.store; const me = app.session.user;
    const { publicAccess } = await import('/js/access.js');
    const mid = await st.addMatch({ date: '2099-12-20', time: '19:00', capacity: 1, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const match = app.matches.find((x) => x.id === mid);
    const base = { signedUpWith: me.uid, signedUpWithName: me.name, selfSignup: true, addedByUid: me.uid };
    await st.addPlayer(match, { signedUpWith: me.uid, signedUpWithName: me.name, name: 'Martín R.' }, me.name); // ocupa el único lugar
    const wait = await st.addPlayer(match, { ...base, name: 'Rita M.' }, me.name);
    const mid2 = await st.addMatch({ date: '2099-12-21', time: '20:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const pend = await st.addPlayer(app.matches.find((x) => x.id === mid2), { ...base, name: 'Juan P.' }, me.name);
    return { mid, wait, pend, uid: me.uid };
  });
  // el store de demo no deja crear filas del Autoservicio: se marcan en la base de demo y se recarga
  const mark = async (patches) => {
    await page.evaluate((list) => {
      const raw = JSON.parse(localStorage.getItem('f7c-demo-db'));
      for (const [id, extra] of list) raw.players[id] = { ...raw.players[id], ...extra };
      localStorage.setItem('f7c-demo-db', JSON.stringify(raw));
    }, patches);
    await page.reload(); await page.waitForFunction(() => window.__app?.who); await page.waitForTimeout(600);
  };
  await mark([[s.wait, { selfSignup: true, addedByUid: s.uid }], [s.pend, { selfSignup: true, tentative: true, waiting: false, addedByUid: s.uid }]]);
  s.row = await page.evaluate((id) => window.__app.players.find((p) => p.id === id), s.wait);
  check('La fila de espera quedó en espera del Autoservicio', s.row?.waiting === true && s.row?.selfSignup === true, JSON.stringify({ w: s.row?.waiting, s: s.row?.selfSignup }));
  const goHome = async () => { await page.evaluate(() => { location.hash = '#/ajustes'; }); await page.waitForTimeout(200); await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(500); };
  await goHome();
  const waitRow = page.locator('#pending-signups .pending-wait-row', { hasText: 'Rita M.' });
  check('«Rita M. se anotó en la lista de espera» aparece en Jugadores a confirmar', (await waitRow.count()) === 1 && norm(await waitRow.innerText()).includes('se anotó en la lista de espera'), norm(await waitRow.first().innerText().catch(() => '')));
  check('Conserva el partido (día y hora)', /20\/12|diciembre|dom/i.test(norm(await waitRow.innerText())) && norm(await waitRow.innerText()).includes('19:00'), norm(await waitRow.innerText()));
  check('No tiene ✅ ni ❌, sí un ❎', (await waitRow.locator('[data-accept], [data-reject]').count()) === 0 && (await waitRow.locator('[data-dismiss-wait]').innerText()).includes('❎'));
  check('La pendiente de confirmar (Juan P.) sigue con ✅❌', (await page.locator('#pending-signups .pending-row:not(.pending-wait-row)', { hasText: 'Juan P.' }).locator('[data-accept]').count()) === 1);
  check('No quedó el aviso viejo en la página del partido', await (async () => { await page.evaluate((id) => { location.hash = `#/partido/${encodeURIComponent(id)}`; }, s.mid); await page.waitForSelector('#slots .slot, #slots'); await page.waitForTimeout(400); return (await page.locator('#self-wait-notice').count()) === 0; })());
  await goHome();
  const btn = page.locator('#pending-signups .pending-wait-row [data-dismiss-wait]').first();
  const color = (el) => el.evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopColor, c.backgroundColor]; });
  const light = await color(btn);
  check('El ❎ es verde fijo en claro (no azul del tema)', light[0] === 'rgb(15, 122, 61)', light.join(' | '));
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  const dark = await color(btn);
  check('El ❎ es verde fijo en oscuro', dark[0] === 'rgb(74, 222, 128)', dark.join(' | '));
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  const gap = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).columnGap);
  check('Separación ✅❌ de Jugadores a confirmar: 10px', (await gap('#pending-signups .pending-row:not(.pending-wait-row) .pending-actions')) === '10px', await gap('#pending-signups .pending-row:not(.pending-wait-row) .pending-actions'));
  await page.screenshot({ path: `${SHOTS || '/tmp/shots/v301'}-aviso.png` }).catch(() => {});
  await btn.click();
  await page.waitForTimeout(300);
  check('Al tocar ❎ el aviso desaparece y la otra fila queda', (await page.locator('#pending-signups .pending-wait-row').count()) === 0 && (await page.locator('#pending-signups .pending-row').count()) === 1);
  await goHome();
  check('Al volver a Inicio no reaparece', (await page.locator('#pending-signups .pending-wait-row').count()) === 0);
  await page.reload(); await page.waitForFunction(() => window.__app?.who); await page.waitForTimeout(600);
  check('Tampoco después de recargar la app', (await page.locator('#pending-signups .pending-wait-row').count()) === 0);
  check('Se guardó solo en este dispositivo (localStorage), sin tocar la base', await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('f7c-wait-dismissed:'))));
  // una persona nueva en espera sí avisa
  const fab = await page.evaluate(async (mid) => {
    const app = window.__app; const me = app.session.user; const match = app.matches.find((x) => x.id === mid);
    return app.store.addPlayer(match, { signedUpWith: me.uid, signedUpWithName: me.name, name: 'Fabián X.' }, me.name);
  }, s.mid);
  await mark([[fab, { selfSignup: true, addedByUid: s.uid }]]);
  await goHome();
  check('Otra espera nueva vuelve a avisar', (await page.locator('#pending-signups .pending-wait-row', { hasText: 'Fabián X.' }).count()) === 1);
  // Separación en la hoja de pagos y la fila de confirmar: reglas CSS
  const css = await page.evaluate(async () => (await (await fetch('/styles.css')).text()));
  check('CSS: .confirm-row .slot-actions gap 6px', /\.confirm-row \.slot-actions \{[^}]*gap: 6px/.test(css));
  check('CSS: hold-line .pending-actions gap 8px y pay-pending-row gap 12px', /#slots \.hold-line \.pending-actions \{[^}]*gap: 8px/.test(css) && /li\.pay-pending-row \{[^}]*gap: 12px/.test(css));
  check('Sin errores de JS', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('❌ Error:', e.message); results.push(false); }
await browser.close();
const bad = results.filter((r) => !r).length;
console.log(bad ? `${results.length - bad}/${results.length} — fallaron ${bad}` : `${results.length}/${results.length}`);
process.exit(bad ? 1 : 0);
