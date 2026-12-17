// v302 (modo demo, datos inventados): «Faltan pagar (que anoté yo)» con «(Inv. de …)» y el invitado debajo de quien lo
// invitó (CDA-53); el monto que propone el Pago con «Dividir el pago entre él y sus invitados» (CDA-55) y la promo en
// «Este mes jugó…» de la ficha (CDA-56). Jugadores inventados «Ramiro T.», «Zoe K.», «Pablo W.».
//   python3 -m http.server 18520 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-tanda-v302.mjs http://127.0.0.1:18520/
import { createRequire } from 'node:module';
import { refuseRealTarget } from './no-real-firebase.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:18520/';
const SHOTS = process.env.SHOTS || '';
refuseRealTarget(BASE);
const results = [];
const check = (name, cond, extra = '') => { results.push(!!cond); console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); };
const NOW = new Date('2026-11-25T20:30:00-03:00');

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
const errors = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const norm = (t) => String(t).replace(/\s+/g, ' ').trim();
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}-${name}.png` }); };

try {
  await page.clock.install({ time: NOW });
  await page.goto(BASE);
  await page.waitForSelector('#login-form');
  await page.fill('#login-email', 'gustavo@demo.local');
  await page.fill('#login-password', 'demo-gustavo');
  await page.click('#login-form button[type=submit]');
  await page.waitForFunction(() => window.__app?.who);
  const s = await page.evaluate(async () => {
    const app = window.__app; const st = app.store; const me = app.session.user;
    const { publicAccess } = await import('/js/access.js');
    const mk = (time, note) => st.addMatch({ date: '2026-11-25', time, note, capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const out = {};
    out.ramiro = await st.addRoster({ name: 'Ramiro T.', phone: '11 5555-0171' }, me.name);
    out.zoe = await st.addRoster({ name: 'Zoe K.', phone: '11 5555-0172' }, me.name);
    out.pablo = await st.addRoster({ name: 'Pablo W.', phone: '11 5555-0173' }, me.name);
    out.a = await mk('18:00', 'Tanda A');
    out.b = await mk('19:00', 'Tanda B');
    const find = (id) => app.matches.find((m) => m.id === id);
    const add = (mid, data) => st.addPlayer(find(mid), { signedUpWith: me.uid, signedUpWithName: me.name, ...data }, me.name);
    out.host = await add(out.a, { name: 'Ramiro T.', rosterId: out.ramiro, phone: '11 5555-0171' });
    out.g1 = await add(out.a, { name: 'Invitado 1 (Ramiro T.)', phone: '', invitedBy: out.host, invitedByName: 'Ramiro T.', guestAuto: true });
    out.g2 = await add(out.a, { name: 'Invitado 2 (Ramiro T.)', phone: '', invitedBy: out.host, invitedByName: 'Ramiro T.', guestAuto: true });
    out.zoeRow = await add(out.a, { name: 'Zoe K.', rosterId: out.zoe, phone: '11 5555-0172' });
    out.pabloRow = await add(out.a, { name: 'Pablo W.', rosterId: out.pablo, phone: '11 5555-0173' });
    out.pg = await add(out.a, { name: 'Invitado 1 (Pablo W.)', phone: '', invitedBy: out.pabloRow, invitedByName: 'Pablo W.', guestAuto: true });
    await st.setPayment(out.pabloRow, { paid: true, amount: 5000, method: 'efectivo' });
    out.hostB = await add(out.b, { name: 'Ramiro T.', rosterId: out.ramiro, phone: '11 5555-0171' });
    return out;
  });
  await page.evaluate(() => { location.hash = '#/ajustes'; });
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/'; });
  const card = '#list-next .match-item:has([data-note="Tanda A"])';
  await page.waitForSelector(`${card} [data-owe-toggle]`);
  await page.click(`${card} [data-owe-toggle]`);
  await page.waitForSelector(`${card} .owe-list li`);
  const rows = await page.locator(`${card} .owe-list li`).evaluateAll((els) => els.map((el) => ({
    name: el.querySelector('.owe-name')?.textContent.replace(/\s+/g, ' ').trim() || '',
    amount: el.querySelector('b')?.textContent.trim() || '',
  })));
  const names = rows.map((row) => row.name);
  check('CDA-53: el invitado lleva «(Inv. de …)»', names.includes('Invitado 1 (Inv. de Ramiro T.)') && names.includes('Invitado 2 (Inv. de Ramiro T.)'), JSON.stringify(names));
  check('CDA-53: los invitados van justo debajo de quien los invitó', JSON.stringify(names.slice(names.indexOf('Ramiro T.'), names.indexOf('Ramiro T.') + 3)) === JSON.stringify(['Ramiro T.', 'Invitado 1 (Inv. de Ramiro T.)', 'Invitado 2 (Inv. de Ramiro T.)']), JSON.stringify(names));
  check('CDA-53: el invitado de alguien que ya pagó queda en su lugar (primero, $5.000)', names[0] === 'Invitado 1 (Inv. de Pablo W.)' && !names.includes('Pablo W.'), JSON.stringify(names));
  check('CDA-53: orden completo', JSON.stringify(names) === JSON.stringify(['Invitado 1 (Inv. de Pablo W.)', 'Zoe K.', 'Ramiro T.', 'Invitado 1 (Inv. de Ramiro T.)', 'Invitado 2 (Inv. de Ramiro T.)']), JSON.stringify(rows));
  check('CDA-53: Ramiro con promo debe $4.500', rows.find((row) => row.name === 'Ramiro T.')?.amount === '$4.500', JSON.stringify(rows));
  const oneLine = await page.locator(`${card} .owe-list .owe-name`).evaluateAll((els) => els.every((el) => getComputedStyle(el).whiteSpace === 'nowrap' && getComputedStyle(el).textOverflow === 'ellipsis'));
  check('CDA-53: un solo renglón, lo largo se corta con «…»', oneLine);
  await shot('1-faltan-pagar');

  // CDA-55: Pago de Ramiro con «Dividir el pago entre él y sus invitados»
  await page.locator(`${card} .owe-list li`, { hasText: 'Ramiro T.' }).first().locator('[data-owe-player]').click();
  await page.waitForSelector('#pay-form');
  const val = (name) => page.locator(`#pay-form [name=${name}]`).inputValue();
  const clear = async (name) => { await page.fill(`#pay-form [name=${name}]`, ''); await page.locator(`#pay-form [name=${name}]`).dispatchEvent('input'); await page.waitForTimeout(150); };
  const blur = () => page.locator('#pay-form h3').click();
  await page.locator('#pay-form [name=transfer]').click();
  check('CDA-55: sin dividir sigue igual (promo del día $9.000)', (await val('transfer')) === '9000', await val('transfer'));
  await clear('transfer'); await blur();
  await page.check('#pay-split-guests');
  await page.waitForSelector('#pay-split-preview:not([hidden])');
  await page.waitForTimeout(300);
  check('CDA-55: «Dividir…» tildado', await page.isChecked('#pay-split-guests'));
  await page.locator('#pay-form [name=transfer]').click();
  check('CDA-55: dividiendo, Transferencia propone $4.500 + $5.000 + $5.000 = $14.500', (await val('transfer')) === '14500', await val('transfer'));
  await shot('2-pago-dividir');
  await clear('transfer'); await blur();
  await page.fill('#pay-form [name=cash]', '5000'); await page.locator('#pay-form [name=cash]').dispatchEvent('input'); await blur();
  await page.locator('#pay-form [name=transfer]').click();
  check('CDA-55: con $5.000 en Efectivo, Transferencia propone lo que falta ($9.500)', (await val('transfer')) === '9500', await val('transfer'));
  await blur();
  await page.fill('#pay-form [name=transfer]', '7000'); await page.locator('#pay-form [name=transfer]').dispatchEvent('input'); await blur();
  await page.locator('#pay-form [name=transfer]').click();
  check('CDA-55: un campo con monto no se pisa', (await val('transfer')) === '7000', await val('transfer'));
  await blur();
  await clear('cash'); await page.fill('#pay-form [name=transfer]', '14500'); await page.locator('#pay-form [name=transfer]').dispatchEvent('input'); await blur();
  await page.locator('#pay-form [name=cash]').click();
  check('CDA-55: si ya está todo, Efectivo queda vacío', (await val('cash')) === '', await val('cash'));
  await page.locator('#pay-form .sheet-actions .btn').first().click();
  await page.waitForSelector('#pay-form', { state: 'detached' });

  // CDA-56: ficha de Ramiro, «Este mes jugó…» con la promo
  await page.evaluate((id) => { location.hash = `#/jugador/${encodeURIComponent(id)}`; }, s.ramiro);
  await page.waitForSelector('#month-played-list');
  const items = await page.locator('#month-played-list .played-item').evaluateAll((els) => els.map((el) => ({
    meta: el.querySelector('.played-meta')?.textContent.replace(/\s+/g, ' ').trim() || '',
    promo: el.querySelector('.promo-badge')?.textContent.trim() || '',
    struck: !!el.querySelector('s, del, .strike'),
  })));
  check('CDA-56: dos partidos, cada uno a $4.500', items.length === 2 && items.every((item) => item.meta.endsWith('$4.500')), JSON.stringify(items));
  check('CDA-56: el cartel de la promo en cada uno, sin precio tachado', items.every((item) => item.promo === 'Promo 2 partidos por $9.000' && !item.struck), JSON.stringify(items));
  const below = await page.locator('#month-played-list .played-item').first().evaluate((el) => {
    const meta = el.querySelector('.played-meta').getBoundingClientRect();
    const badge = el.querySelector('.promo-badge').getBoundingClientRect();
    return badge.top >= meta.bottom - 1;
  });
  check('CDA-56: el cartel va en su propia línea, debajo del precio', below);
  const totals = norm(await page.locator('#month-played-totals').innerText());
  check('CDA-56: los totales también con la promo ($9.000)', /Total general: 2 partidos \$9\.000/.test(totals) && /: 2 partidos \$9\.000/.test(totals.split('Total general')[0]), totals);
  await page.locator('#month-played').scrollIntoViewIfNeeded();
  await shot('3-ficha-promo');
  check('Sin errores de página', errors.length === 0, errors.join(' | '));
} catch (error) {
  console.error(error);
  results.push(false);
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `\n${failed} de ${results.length} fallaron` : `\nTodo bien (${results.length})`);
process.exit(failed ? 1 : 0);
