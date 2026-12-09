// v298c (modo demo): el límite por organizador cuenta por «Se anotó con», no por quien carga al jugador.
//   python3 -m http.server 18498 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-limite-v298c.mjs http://127.0.0.1:18498/
// Cuentas demo: Gustavo (admin) y Martín (organizador). Jugadores inventados.
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18498/';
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
    const { buildAccess, EVERYONE } = await import('/js/access.js');
    const access = buildAccess({ solo: false, viewerIds: [EVERYONE], adderIds: [EVERYONE], limits: [{ uid: me.uid, max: 1 }], staff: [{ uid: me.uid, name: me.name }, { uid: other.uid, name: other.name }], creator: { uid: me.uid, name: me.name } });
    const mid = await s.addMatch({ date: '2099-11-21', time: '19:00', capacity: 14, price: 5000, access }, me.name);
    await s.addPlayer(app.matches.find((m) => m.id === mid), { name: 'Primero Ficticio', signedUpWith: me.uid, signedUpWithName: me.name }, me.name);
    return { mid, me: me.name, meUid: me.uid, other: other.name, otherUid: other.uid };
  });
  check('Partido con límite 1 para Gustavo', !!setup.mid && setup.other === 'Martín');
  await logout();
  await login('martin@demo.local', 'demo-martin');
  await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, setup.mid);
  await page.waitForSelector('#btn-add-player');
  check('Martín (no admin): el alta está abierta aunque Gustavo ya llegó a su límite', !(await page.textContent('#btn-add-player')).includes('Llegaste a tu límite'));

  // Con Gustavo: el límite (1) está lleno → se frena y no se anota.
  await page.click('#btn-add-player');
  await page.fill('#player-form [name=name]', 'Segundo Ficticio');
  await page.selectOption('#signed-up-with', { label: 'Gustavo' });
  await page.click('#player-form button[type=submit]');
  await page.waitForFunction(() => (document.querySelector('#toast')?.textContent || '').includes('Gustavo llegó a su límite de 1 jugadores'));
  check('«Se anotó con: Gustavo» con su límite lleno se frena', (await page.locator('#slots .name:text-is("Segundo Ficticio")').count()) === 0);
  // Con él mismo: entra.
  await page.selectOption('#signed-up-with', { label: 'Martín' });
  await page.click('#player-form button[type=submit]');
  await page.waitForSelector('#slots .name:text-is("Segundo Ficticio")');
  const row = page.locator('#slots .slot', { hasText: 'Segundo Ficticio' });
  check('«Se anotó con: Martín» sí entra', (await row.innerText()).includes('Se anotó con: Martín'));
  let data = await db();
  const rec = Object.values(data.players).find((p) => p.name === 'Segundo Ficticio');
  check('Queda cargado por Martín y anotado con Martín', rec.addedByUid === setup.otherUid && rec.signedUpWith === setup.otherUid, JSON.stringify([rec.addedByUid, rec.signedUpWith]));

  // Un jugador que cargó Martín «con Gustavo» (sin límite lleno en otro partido) queda para Gustavo.
  const other = await page.evaluate(async (s) => {
    const app = window.__app;
    const mid = await app.store.addMatch({ date: '2099-11-22', time: '19:00', capacity: 14, price: 5000 }, app.session.user.name);
    const m = app.matches.find((x) => x.id === mid);
    const pid = await app.store.addPlayer(m, { name: 'Tercero Ficticio', signedUpWith: s.meUid, signedUpWithName: s.me }, app.session.user.name);
    return { mid, pid };
  }, setup);
  data = await db();
  const t = data.players[other.pid];
  check('Martín anota «con Gustavo» y queda con Martín como quien lo cargó', t.signedUpWith === setup.meUid && t.addedByUid === setup.otherUid);

  // Editar «Se anotó con» de un jugador de Martín a Gustavo: el límite (1) está lleno → se frena.
  await page.evaluate((mid) => { location.hash = `#/partido/${encodeURIComponent(mid)}`; }, setup.mid);
  await page.waitForSelector('#slots .slot');
  await row.locator('.more-btn').click();
  await page.click('#pm-edit');
  await page.waitForSelector('#signed-up-with');
  await page.selectOption('#signed-up-with', { label: 'Gustavo' });
  await page.click('#player-form button[type=submit]');
  await page.waitForFunction(() => (document.querySelector('#pf-err')?.textContent || '').includes('Gustavo llegó a su límite de 1 jugadores'));
  data = await db();
  check('Pasarlo a Gustavo con su límite lleno se frena', Object.values(data.players).find((p) => p.name === 'Segundo Ficticio').signedUpWith === setup.otherUid);
  // Y a sí mismo vuelve a poder: se guarda.
  await page.selectOption('#signed-up-with', { label: 'Martín' });
  await page.click('#player-form button[type=submit]');
  await page.waitForSelector('#player-form', { state: 'detached' });
  check('Dejarlo con Martín se guarda', Object.values((await db()).players).find((p) => p.name === 'Segundo Ficticio').signedUpWith === setup.otherUid);
  console.log(errors.length ? 'Errores de página: ' + errors.join(' | ') : 'Sin errores de página');
  check('Sin errores de página', errors.length === 0);
} catch (e) {
  console.error(e);
  check('El flujo terminó sin excepción', false);
}
await browser.close();
console.log(results.every(Boolean) ? 'TODO OK' : 'HAY FALLAS');
process.exit(results.every(Boolean) ? 0 : 1);
