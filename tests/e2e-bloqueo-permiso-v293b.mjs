// v293b: el creador no puede sacarle el permiso de anotar a otro organizador que ya tiene jugadores (modo demo).
//   python3 -m http.server 18492 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-bloqueo-permiso-v293b.mjs http://127.0.0.1:18492/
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
  const accounts = { gustavo: ['gustavo@demo.local', 'demo-gustavo'], martin: ['martin@demo.local', 'demo-martin'] };
  let first = true;
  const as = async (who) => {
    if (!first) await logout();
    first = false;
    await login(...accounts[who]);
  };
  // Dos direcciones: crea uno, el otro anota, el creador intenta sacarle el permiso.
  for (const [creator, other, day] of [['gustavo', 'martin', '2099-12-01'], ['martin', 'gustavo', '2099-12-02']]) {
    await as(creator);
    const mid = await page.evaluate(async (date) => {
      const app = window.__app; const me = app.session.user;
      const { publicAccess } = await import('/js/access.js');
      return app.store.addMatch({ date, time: '21:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    }, day);
    await as(other);
    const otherName = await page.evaluate(async (id) => {
      const app = window.__app; const me = app.session.user;
      const match = app.matches.find((m) => m.id === id) || { id, date: '2099-12-01', capacity: 14 };
      await app.store.addPlayer(match, { name: 'Jugador Ejemplo' }, me.name);
      return me.name;
    }, mid);
    await as(creator);
    await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, mid);
    await page.waitForSelector('#btn-edit-match');
    await page.click('#btn-edit-match');
    await page.waitForSelector('#match-access');
    const otherUid = await page.evaluate((n) => (window.__app.users || []).find((u) => u.name === n)?.uid, otherName);
    check(`[${creator}] el organizador con jugadores tiene su nota`, await page.locator(`[data-lock-note="${otherUid}"]`).count() === 1, otherName);
    check(`[${creator}] la nota dice que ya tiene jugador anotado`, /Ya tiene 1 jugador anotado/.test(await page.locator(`[data-lock-note="${otherUid}"]`).innerText()));
    const add = page.locator(`[data-add="${otherUid}"]`);
    const view = page.locator(`[data-view="${otherUid}"]`);
    check(`[${creator}] arranca tildado`, await add.isChecked() && await view.isChecked());
    // Destildar «Anota»: vuelve a tildarse y avisa con el nombre.
    await add.click();
    check(`[${creator}] «Anota» vuelve a quedar tildado`, await add.isChecked());
    const msg = (await page.locator('#access-lock-msg').innerText()).trim();
    check(`[${creator}] avisa y nombra al organizador`, await page.locator('#access-lock-msg').isVisible() && msg === `No se puede destildar a ${otherName}: ya tiene jugadores anotados en este partido.`, msg);
    await shot(`aviso-destildar-${creator}`);
    await view.click();
    check(`[${creator}] «Ve» también vuelve a tildarse`, await view.isChecked());
    // Solo yo.
    await page.locator('#match-solo').click();
    check(`[${creator}] «Solo yo» vuelve a quedar destildado`, !(await page.locator('#match-solo').isChecked()) && await page.locator('#match-access-fields').isVisible());
    const soloMsg = (await page.locator('#access-lock-msg').innerText()).trim();
    check(`[${creator}] el aviso de Solo yo nombra al organizador`, soloMsg === `No se puede marcar «Solo yo»: ${otherName} ya tiene jugadores anotados en este partido.`, soloMsg);
    await shot(`aviso-solo-${creator}`);
    // Guardar sigue andando y no cambia el permiso.
    await page.click('#match-form button[type=submit]');
    await page.waitForFunction(() => !document.querySelector('#sheet[open]'));
    const saved = await db();
    check(`[${creator}] el partido quedó abierto: ${JSON.stringify(saved.matches[mid].adders)}`, saved.matches[mid].solo !== true && saved.matches[mid].adders.some((a) => a === '*' || a === otherUid));
    // El otro organizador sin jugadores: se puede todo (otra vez, con un partido sin jugadores del otro).
    const free = await page.evaluate(async (date) => {
      const me = window.__app.session.user;
      const { publicAccess } = await import('/js/access.js');
      return window.__app.store.addMatch({ date, time: '22:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    }, day);
    await page.evaluate((id) => { location.hash = `#/partido/${id}`; }, free);
    await page.waitForSelector('#btn-edit-match');
    await page.click('#btn-edit-match');
    await page.waitForSelector('#match-access');
    check(`[${creator}] sin jugadores del otro no hay nota`, await page.locator('[data-lock-note]').count() === 0);
    await page.locator(`[data-add="${otherUid}"]`).click();
    check(`[${creator}] sin jugadores se puede destildar`, !(await page.locator(`[data-add="${otherUid}"]`).isChecked()) && await page.locator('#access-lock-msg').isHidden());
    await page.locator('#match-solo').click();
    check(`[${creator}] sin jugadores se puede marcar Solo yo`, await page.locator('#match-solo').isChecked());
    await page.click('#sheet [data-close]');
  }
} catch (error) {
  console.error(error);
  results.push(false);
}
check('Sin errores de página', errors.length === 0, errors.join(' | '));
await browser.close();
const bad = results.filter((ok) => !ok).length;
console.log(bad ? `\n❌ ${bad} fallaron` : `\n✅ ${results.length} pasaron`);
process.exit(bad ? 1 : 0);
