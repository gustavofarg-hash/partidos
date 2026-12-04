// v292b: «Tenés N pagos para confirmar» arriba, en todas las pestañas, en modo demo (sin Firebase).
//   python3 -m http.server 18492 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-confirmar-arriba-v292b.mjs http://127.0.0.1:18492/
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
    const mid = await s.addMatch({ date: '2099-12-01', time: '21:00', capacity: 14, price: 5000 }, me.name);
    const match = app.matches.find((m) => m.id === mid) || { id: mid, date: '2099-12-01', capacity: 14 };
    const ids = [];
    for (const name of ['Jugador Uno', 'Jugador Dos', 'Jugador Tres', 'Jugador Cuatro']) {
      ids.push(await s.addPlayer(match, { name }, me.name));
    }
    const kinds = ['cash', 'transfer', 'cash', 'cash'];
    for (let i = 0; i < ids.length; i += 1) {
      await s.updatePlayer(ids[i], { awaiting: [{ id: `pend${i}`, kind: kinds[i], amount: 5000 + i * 1000, to: other.name, toUid: other.uid, at: Date.now() + i, byUid: me.uid }] });
    }
    return { mid, ids, meUid: me.uid, otherName: other.name };
  });
  check('Quien cargó no ve el aviso (no es suyo para confirmar)', await page.locator('#confirm-top').isHidden());

  // Quien cargó: ve su ❌ de cancelar y no ✅❌ del receptor.
  await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, setup.mid);
  await page.waitForSelector('.slot:has-text("Jugador Uno") .pay-btn');
  await page.click('.slot:has-text("Jugador Uno") .pay-btn');
  await page.waitForSelector('#pay-awaiting-list');
  check('Quien cargó ve la ❌ de cancelar', await page.locator('#pay-awaiting-list [data-cancel-awaiting]').count() === 1);
  check('Quien cargó no ve ✅❌ del receptor', await page.locator('#pay-awaiting-list [data-sheet-confirm]').count() === 0);
  await page.click('#sheet [data-close]');
  await logout();

  await login('martin@demo.local', 'demo-martin');
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForSelector('#confirm-banner');
  const banner = await page.locator('#confirm-banner').innerText();
  check('El aviso dice cuántos pagos hay', banner.includes('Tenés 4 pagos para confirmar'), banner);
  check('Colapsado: flecha ▾ y sin lista', banner.includes('▾') && await page.locator('#confirm-list').count() === 0);
  check('Ya no es un link a Registro', await page.locator('a#confirm-banner').count() === 0 && await page.locator('button#confirm-banner').count() === 1);
  await shot('colapsado-proximos');
  for (const hash of ['#/jugadores', '#/historial', '#/estadisticas', '#/registro', '#/registro/pagos']) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForFunction((h) => location.hash === h, hash);
    check(`El aviso se ve en ${hash}`, await page.locator('#confirm-banner').isVisible());
  }
  check('Registro > Pagos ya no tiene la sección de confirmar', await page.locator('#view #confirm-queue, #view #confirm-many, #view #confirm-list, #view [data-confirm-ok]').count() === 0);
  await page.evaluate(() => { location.hash = '#/estadisticas'; });
  await page.click('#confirm-banner');
  await page.waitForSelector('#confirm-list');
  check('Al tocar se despliega con flecha ▴', (await page.locator('#confirm-banner').innerText()).includes('▴') && await page.locator('#confirm-list li').count() === 4);
  check('Arriba de la primera fila: tildar todos y Confirmar seleccionados', await page.locator('#confirm-all').isVisible() && (await page.locator('#confirm-many').innerText()).includes('Confirmar seleccionados'));
  const orderOk = await page.evaluate(() => {
    const all = document.querySelector('#confirm-all').getBoundingClientRect();
    const many = document.querySelector('#confirm-many').getBoundingClientRect();
    const row = document.querySelector('#confirm-list li').getBoundingClientRect();
    return all.right <= many.left + 1 && Math.abs(all.top - many.top) < 40 && many.bottom <= row.top + 1;
  });
  check('Tildar todos queda a la izquierda de Confirmar seleccionados, sobre la lista', orderOk);
  const rowText = await page.locator('#confirm-list li').first().innerText();
  check('La fila trae jugador, partido, forma y monto', /Jugador Uno · .*· Efectivo \$5\.000/.test(rowText), rowText.replace(/\s+/g, ' '));
  check('La fila tiene ✅ y ❌ a la derecha, sin Confirmar/Rechazar', await page.locator('#confirm-list li').first().locator('[data-confirm-ok], [data-confirm-no]').count() === 2 && !/Confirmar\b|Rechazar/.test(rowText));
  check('Confirmar seleccionados arranca apagado', await page.locator('#confirm-many').isDisabled());
  await page.check('#confirm-all');
  check('Tildar todos tilda cada fila', await page.locator('[data-confirm-pick]:checked').count() === 4);
  await page.uncheck('#confirm-all');
  check('Destildar todos las saca', await page.locator('[data-confirm-pick]:checked').count() === 0);
  await page.locator('#confirm-list li', { hasText: 'Jugador Dos' }).locator('[data-confirm-pick]').check();
  check('Una fila tildada: el tildar todos queda a medias', await page.locator('#confirm-all').evaluate((el) => el.indeterminate === true && el.checked === false));
  await shot('expandido-caja');
  // La lista sigue abierta al cambiar de pestaña.
  await page.evaluate(() => { location.hash = '#/historial'; });
  await page.waitForTimeout(300);
  check('Desplegado se mantiene al cambiar de pestaña, con lo tildado', await page.locator('#confirm-list li').count() === 4 && await page.locator('[data-confirm-pick]:checked').count() === 1);
  await page.evaluate(() => { location.hash = '#/estadisticas'; });

  // Tocar la fila (fuera de los botones y del tilde) abre la hoja de pago.
  await page.locator('#confirm-list li', { hasText: 'Jugador Cuatro' }).locator('.confirm-text').click();
  await page.waitForSelector('#sheet[open]');
  const sheetText = await page.locator('#sheet').innerText();
  check('Tocar la fila abre la hoja de pago de ese jugador', sheetText.includes('Jugador Cuatro') && sheetText.includes('Pendiente de confirmar'), sheetText.replace(/\s+/g, ' ').slice(0, 120));
  check('Hoja: el receptor ve ✅❌ y no la ❌ de cancelar', await page.locator('#pay-awaiting-list [data-sheet-confirm]').count() === 2 && await page.locator('#pay-awaiting-list [data-cancel-awaiting]').count() === 0);
  await page.waitForTimeout(500);
  await shot('hoja-pago-receptor');
  await page.locator('#pay-awaiting-list [data-sheet-confirm="ok"]').click();
  await page.waitForFunction(() => {
    const row = Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).players).find((p) => p.name === 'Jugador Cuatro');
    return row && !row.awaiting && row.cash > 0;
  });
  check('✅ en la hoja aplica el cobro y saca el pendiente', true);
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelector('#sheet [data-close]')?.click(); });
  await page.waitForFunction(() => !document.querySelector('#sheet[open]'));
  check('Quedan 3 en el aviso', (await page.locator('#confirm-banner').innerText()).includes('Tenés 3 pagos'));

  // Confirmar seleccionados (Jugador Dos), ✅ (Uno), ❌ (Tres)
  await page.locator('#confirm-many').click();
  await page.waitForFunction(() => {
    const row = Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).players).find((p) => p.name === 'Jugador Dos');
    return row && !row.awaiting && row.transfer > 0;
  });
  check('Confirmar seleccionados aplica solo los tildados', (await page.locator('#confirm-banner').innerText()).includes('Tenés 2 pagos'));
  await page.locator('#confirm-list li', { hasText: 'Jugador Uno' }).locator('[data-confirm-ok]').click();
  await page.waitForFunction(() => {
    const row = Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).players).find((p) => p.name === 'Jugador Uno');
    return row && !row.awaiting && row.cash === 5000;
  });
  check('✅ de la fila confirma', (await page.locator('#confirm-banner').innerText()).includes('Tenés 1 pago para confirmar'));
  await page.locator('#confirm-list li', { hasText: 'Jugador Tres' }).locator('[data-confirm-no]').click();
  await page.waitForFunction(() => {
    const row = Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).players).find((p) => p.name === 'Jugador Tres');
    return row && !row.awaiting && !row.cash;
  });
  check('❌ de la fila rechaza sin cobrar', true);
  check('Sin pendientes el aviso desaparece de todas las pestañas', await page.locator('#confirm-top').isHidden());
  await page.evaluate(() => { location.hash = '#/registro/pagos'; });
  await page.waitForSelector('#log-list');
  check('Rechazar queda anotado en Registro > Pagos', (await page.locator('#log-list').innerText()).includes('pago rechazado'));
  check('Sin errores de página', errors.length === 0, errors.join(' | '));
} catch (error) {
  console.error(error);
  check('El flujo no se cortó', false, String(error?.message || error));
}
await browser.close();
const bad = results.filter((ok) => !ok).length;
console.log(`\n${results.length - bad}/${results.length} bien`);
process.exit(bad ? 1 : 0);
