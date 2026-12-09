// v298 (modo demo): nombre del organizador en su color, «Ver partidos jugados», Ajustes › Autoservicio,
// el aviso de pago resuelto desde #/confirmar-pago/... y el nivel propio en una ficha de otro organizador.
//   python3 -m http.server 18498 --bind 127.0.0.1   (en la raíz) y después:
//   node tests/e2e-tanda-v298.mjs http://127.0.0.1:18498/
// Organizadores: las cuentas demo. Jugadores y teléfonos inventados.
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
    const { publicAccess } = await import('/js/access.js');
    const mid = await s.addMatch({ date: '2099-11-20', time: '19:00', capacity: 14, price: 5000, access: publicAccess({ uid: me.uid, name: me.name }) }, me.name);
    const match = app.matches.find((m) => m.id === mid) || { id: mid, date: '2099-11-20', time: '19:00', capacity: 14 };
    const facu = await s.addPlayer(match, { name: 'Facundo Ficcion', phone: '11 5555-0123' }, me.name);
    await s.setPayment(facu, { paid: true, split: true, freePlay: false, cash: 4500, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: me.name }, me.name);
    const tito = await s.addPlayer(match, { name: 'Tito Ficticio' }, me.name);
    const lolo = await s.addPlayer(match, { name: 'Lolo Ficticio' }, me.name);
    // El otro organizador anotó que Tito y Lolo le pagaron a Gustavo: quedan para confirmar.
    await s.updatePlayer(tito, { awaiting: [{ id: 'pagoTito', kind: 'cash', amount: 5000, to: me.name, toUid: me.uid, at: Date.now(), byUid: other.uid }] });
    await s.updatePlayer(lolo, { awaiting: [{ id: 'pagoLolo', kind: 'transfer', amount: 5000, to: me.name, toUid: me.uid, at: Date.now(), byUid: other.uid }] });
    location.hash = `#/partido/${encodeURIComponent(mid)}`;
    return { mid, facu, tito, lolo, me: me.name, meUid: me.uid, other: other.name, otherUid: other.uid };
  });

  // 2: «Agregó:» y el renglón de pago neutros; solo el nombre en color.
  await page.waitForSelector('#slots .slot');
  const facuRow = page.locator('#slots .slot', { hasText: 'Facundo Ficcion' });
  const added = await facuRow.locator('.tag.org-tag').first().evaluate((el) => ({ text: el.textContent.trim(), name: el.querySelector('.org-name')?.textContent, cls: el.querySelector('.org-name')?.className || '' }));
  check('«Agregó:» neutro y el nombre en su color', added.text === `Agregó: ${setup.me}` && added.name === setup.me && /org-c-/.test(added.cls), JSON.stringify(added));
  const payLine = await facuRow.locator('.pay-line.pay-by').evaluate((el) => ({ text: el.textContent.trim(), cls: el.className, name: el.querySelector('.org-name')?.textContent, ncls: el.querySelector('.org-name')?.className || '' }));
  check('Renglón «Efectivo $4.500 a …»: el renglón sin color, el nombre con color', payLine.text === `Efectivo $4.500 a ${setup.me}` && payLine.cls === 'pay-line pay-by' && payLine.name === setup.me && /org-c-/.test(payLine.ncls), JSON.stringify(payLine));
  const labelColor = await facuRow.locator('.tag.org-tag').first().evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el.querySelector('.org-name')).color]);
  check('La etiqueta y el nombre tienen colores distintos', labelColor[0] !== labelColor[1], labelColor.join(' / '));

  // 7: el botón del menú.
  await facuRow.locator('.more-btn').click();
  await page.waitForSelector('#pm-stats');
  check('Menú del jugador: «Ver partidos jugados»', (await page.locator('#pm-stats').innerText()) === 'Ver partidos jugados');
  await page.click('#pm-stats');
  await page.waitForSelector('#stats-title');
  check('La pantalla sigue con su título', (await page.locator('#stats-title').innerText()) === 'Movimientos por jugador');

  // 8: Confirmar/Rechazar del aviso abren la app y hacen lo mismo que ✅/❌.
  await page.evaluate(({ tito }) => { location.hash = `#/confirmar-pago/${tito}/pagoTito/no`; }, setup);
  await page.waitForFunction((id) => !(window.__app.players.find((p) => p.id === id)?.awaiting || []).length, setup.tito);
  check('El hash se limpia', (await page.evaluate(() => location.hash)) === '#/');
  let data = await db();
  check('Rechazar: el pendiente se va y no queda pago', !data.players[setup.tito].awaiting && data.players[setup.tito].paid !== true);
  check('Rechazar: queda «pago rechazado» en el Registro', Object.values(data.log || {}).some((e) => e.type === 'pago rechazado' && e.amount === 5000));
  await page.evaluate(({ lolo }) => { location.hash = `#/confirmar-pago/${lolo}/pagoLolo/ok`; }, setup);
  await page.waitForFunction((id) => window.__app.players.find((p) => p.id === id)?.paid === true, setup.lolo);
  data = await db();
  check('Confirmar: pago cargado como en ✅ (transferencia a quien confirma)', data.players[setup.lolo].paid === true && Number(data.players[setup.lolo].transfer) === 5000 && !data.players[setup.lolo].awaiting, JSON.stringify({ t: data.players[setup.lolo].transfer, to: data.players[setup.lolo].transferTo }));
  check('Sin pagos para confirmar, el cartel se va', await page.locator('#confirm-banner').count() === 0);

  // 6 y 5: Ajustes › Autoservicio (admin).
  await page.click('#btn-settings');
  await page.waitForSelector('#set-autoservicio');
  const section = await page.evaluate(() => {
    const box = document.querySelector('#set-autoservicio');
    return {
      title: box.querySelector('.set-title')?.textContent,
      limit: !!box.querySelector('#signup-limit-form'),
      limitOutside: document.querySelectorAll('#signup-limit-form').length,
      boxes: [...box.querySelectorAll('[data-self-pay]')].map((el) => `${el.dataset.selfPay}:${el.checked}`),
    };
  });
  check('Sección «Autoservicio» con el límite y los estados', section.title === 'Autoservicio' && section.limit && section.limitOutside === 1, JSON.stringify(section));
  check('Por defecto: Pagado prendido, el resto apagado', section.boxes.join(',') === 'paid:true,process:false,partial:false,pending:false,promo:false', section.boxes.join(','));
  await page.click('#self-pay-pending input');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('f7c-demo-db')).settings?.selfpay?.pending === true);
  data = await db();
  check('Tocar un estado lo guarda', JSON.stringify(data.settings.selfpay) === JSON.stringify({ paid: true, process: false, partial: false, pending: true, promo: false }));
  await page.click('#sheet [data-close]').catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});

  // 4: nivel propio de Martín en la ficha de Gustavo.
  const rosterId = await page.evaluate(async (pid) => {
    const app = window.__app;
    const row = app.players.find((p) => p.id === pid);
    let id = row.rosterId;
    if (!id) { id = await app.store.addRoster({ name: 'Facundo Ficcion' }, app.who); await app.store.updatePlayer(pid, { rosterId: id }); }
    await app.store.patchRoster(id, { level: 6 });
    return id;
  }, setup.facu);
  await logout();
  await login('martin@demo.local', 'demo-martin');
  // Como al tocar al jugador en el partido (openPlayerProfile): la ficha de otro se abre como perfil.
  await page.evaluate((id) => { window.__app.profileViaMatchId = id; location.hash = `#/jugador/${encodeURIComponent(id)}`; }, rosterId);
  await page.waitForSelector('#level-val', { timeout: 8000 }).catch(async () => {
    console.log('VISTA:', (await page.locator('main').innerText().catch(() => '')).slice(0, 300));
    throw new Error('sin #level-val');
  });
  const before = await page.evaluate(() => ({ value: document.querySelector('#level-val').value, disabled: document.querySelector('#level-val').disabled, hint: !!document.querySelector('#level-own-hint') }));
  check('Ficha de otro: ve el nivel del titular y puede cargar el suyo', before.value === '6,0' && before.disabled === false && before.hint, JSON.stringify(before));
  await page.fill('#level-val', '8,5');
  await page.locator('#level-val').dispatchEvent('change');
  await page.waitForFunction((id) => JSON.parse(localStorage.getItem('f7c-demo-db')).roster[id]?.names && Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).roster[id].names).some((e) => e.level === 8.5), rosterId);
  data = await db();
  check('Se guarda en names.{uid}.level; el de la ficha no cambia', data.roster[rosterId].level === 6);
  await page.waitForFunction(() => document.querySelector('#level-val')?.value === '8,5');
  check('Ve solo el suyo', (await page.inputValue('#level-val')) === '8,5');
  await page.fill('#level-val', '');
  await page.locator('#level-val').dispatchEvent('change');
  await page.waitForFunction((id) => !JSON.parse(localStorage.getItem('f7c-demo-db')).roster[id]?.names, rosterId);
  await page.waitForFunction(() => document.querySelector('#level-val')?.value === '6,0');
  check('Vaciarlo vuelve al del titular', (await page.inputValue('#level-val')) === '6,0');

  check('Sin errores de página', errors.length === 0, errors.join(' | '));
} catch (error) {
  check('El recorrido terminó', false, error?.stack || String(error));
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} ok`);
process.exit(failed ? 1 : 0);
