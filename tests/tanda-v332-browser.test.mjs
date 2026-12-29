// v332: abre la app real en modo demo en Chromium y usa la hoja «Mover jugadores a otro partido».
// Solo nombres inventados. No toca Firebase.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, access, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { refuseRealTarget } from './no-real-firebase.mjs';

const ROOT = process.env.V332_ROOT || fileURLToPath(new URL('..', import.meta.url));
let playwright = null;
try { playwright = await import('playwright'); } catch { playwright = null; }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let server, browser, base;

async function exists(p) { try { await access(p); return true; } catch { return false; } }

before(async () => {
  if (!playwright) return;
  server = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (p.endsWith('/')) p += 'index.html';
      let file = path.resolve(ROOT, '.' + p);
      if (!file.startsWith(path.resolve(ROOT) + path.sep)) { res.writeHead(403); res.end(); return; }
      if (!(await exists(file))) { res.writeHead(404); res.end(); return; }
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(await readFile(file));
    } catch { res.writeHead(500); res.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/';
  refuseRealTarget(base);
  try {
    browser = await playwright.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  } catch (error) {
    const candidates = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
    for (const executablePath of candidates) {
      if (await exists(executablePath)) { browser = await playwright.chromium.launch({ executablePath }); break; }
    }
    if (!browser) throw error;
  }
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openDemo() {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, locale: 'es-AR', timezoneId: 'America/Buenos_Aires', serviceWorkers: 'block' });
  await ctx.addInitScript(() => { globalThis.__F7C_TEST = true; });
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin) { await route.abort(); return; }
    if (url.pathname.endsWith('/config.js')) {
      const res = await route.fetch();
      const body = (await res.text()).replace(/export const firebaseConfig = \{[\s\S]*?\n\};/, 'export const firebaseConfig = { apiKey: "TU_API_KEY", authDomain: "TU_PROYECTO.firebaseapp.com", projectId: "TU_PROYECTO", storageBucket: "TU_PROYECTO.firebasestorage.app", messagingSenderId: "TU_SENDER_ID", appId: "TU_APP_ID" };').replace(/export const FCM_VAPID_KEY = ".*";/, 'export const FCM_VAPID_KEY = "";');
      if (/projectId:\s*["'](?:mis-partidos-prueba|futbol-partidos)["']/.test(body)) throw new Error('config.js sigue apuntando a un proyecto real');
      await route.fulfill({ status: 200, contentType: 'text/javascript', body });
      return;
    }
    await route.continue();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  await page.fill('#login-email', 'gustavo@demo.local');
  await page.fill('#login-password', 'demo-gustavo');
  await page.click('#login-form button[type=submit]');
  await page.waitForFunction(() => window.__app?.who);
  return { ctx, page, errors };
}

const skip = playwright ? false : 'Playwright no está instalado';

test('v332 navegador: seleccionar todos, invitados, destinos, cupo y confirmación', { skip }, async () => {
  const { ctx, page, errors } = await openDemo();
  try {
    const s = await page.evaluate(async () => {
      const app = window.__app;
      const st = app.store;
      const me = app.session.user;
      const { publicAccess, buildAccess } = await import('/js/access.js');
      const day = (n) => new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
      const creator = { uid: me.uid, name: me.name };
      const origin = await st.addMatch({ date: day(1), time: '01:11', capacity: 14 }, me.name);
      const small = await st.addMatch({ date: day(2), time: '01:12', capacity: 1, access: publicAccess(creator) }, me.name);
      const big = await st.addMatch({ date: day(3), time: '01:13', capacity: 14, access: buildAccess({ solo: true, creator }) }, me.name);
      const patchMatches = JSON.parse(localStorage.getItem('f7c-demo-db'));
      Object.assign(patchMatches.matches[origin], publicAccess(creator));
      Object.assign(patchMatches.matches[big], buildAccess({ solo: true, creator }));
      localStorage.setItem('f7c-demo-db', JSON.stringify(patchMatches));
      const match = (id) => ({ id, ...JSON.parse(localStorage.getItem('f7c-demo-db')).matches[id] });
      const host = await st.addPlayer(match(origin), { name: 'Anfitrion Uno' }, me.name);
      const g1 = await st.addPlayer(match(origin), { name: 'Invitado Uno', invitedBy: host, invitedByName: 'Anfitrion Uno' }, me.name);
      const g2 = await st.addPlayer(match(origin), { name: 'Invitado Dos', invitedBy: host, invitedByName: 'Anfitrion Uno' }, me.name);
      const other = await st.addPlayer(match(origin), { name: 'Titular Otro' }, me.name);
      const wait = await st.addPlayer(match(origin), { name: 'Espera Uno' }, me.name);
      const db = JSON.parse(localStorage.getItem('f7c-demo-db'));
      Object.assign(db.players[wait], { waiting: true, waitOrder: 1, rosterAt: null });
      db.matches[origin].playerCount = 4;
      localStorage.setItem('f7c-demo-db', JSON.stringify(db));
      return { origin, small, big, host, g1, g2, other, wait, uid: me.uid };
    });
    await page.reload();
    await page.waitForFunction(() => window.__app?.who);
    await page.evaluate((id) => { location.hash = '#/partido/' + encodeURIComponent(id); }, s.origin);
    await page.locator('#btn-move-other').click();
    await page.locator('#move-sheet').waitFor();

    const state = () => page.evaluate(() => ({
      checked: [...document.querySelectorAll('[data-move-check]')].filter((c) => c.checked).map((c) => c.dataset.moveCheck).sort(),
      all: document.querySelector('#move-all').checked,
      mixed: document.querySelector('#move-all').indeterminate,
      count: document.querySelector('#move-count').textContent,
      disabled: document.querySelector('#move-go').disabled,
      dest: document.querySelector('#move-dest').value,
      error: document.querySelector('#move-err').textContent,
    }));
    const sorted = (...ids) => [...ids].sort();
    const everyone = sorted(s.host, s.g1, s.g2, s.other, s.wait);
    const pick = (id) => page.locator('[data-move-player="' + id + '"] .swap-name').click();

    let st = await state();
    assert.deepEqual(st.checked, []);
    assert.equal(st.all, false);
    assert.equal(st.mixed, false);
    assert.equal(st.count, '0 jugadores seleccionados');
    assert.equal(st.disabled, true);
    assert.equal(await page.locator('#move-list-wait [data-move-player="' + s.wait + '"]').count(), 1);

    await page.check('#move-all');
    st = await state();
    assert.deepEqual(st.checked, everyone);
    assert.equal(st.all, true);
    assert.equal(st.mixed, false);
    assert.equal(st.count, '5 jugadores seleccionados');
    assert.equal(st.disabled, false);

    // Destino con un solo lugar: muestra el error y no abre la confirmación.
    await page.selectOption('#move-dest', s.small);
    await page.click('#move-go');
    st = await state();
    assert.match(st.error, /lugares suficientes/);
    assert.equal(await page.locator('#move-confirm-title').count(), 0);
    assert.deepEqual(st.checked, everyone);

    await page.uncheck('#move-all');
    st = await state();
    assert.deepEqual(st.checked, []);
    assert.equal(st.all, false);
    assert.equal(st.mixed, false);
    assert.equal(st.count, '0 jugadores seleccionados');
    assert.equal(st.disabled, true);

    // El anfitrión marca a sus invitados; un invitado se puede desmarcar solo.
    await pick(s.host);
    st = await state();
    assert.deepEqual(st.checked, sorted(s.host, s.g1, s.g2));
    assert.equal(st.all, false);
    assert.equal(st.mixed, true);
    assert.equal(st.count, '3 jugadores seleccionados');

    await pick(s.g2);
    st = await state();
    assert.deepEqual(st.checked, sorted(s.host, s.g1));
    assert.equal(st.mixed, true);
    assert.equal(st.count, '2 jugadores seleccionados');

    // Desde el estado intermedio, el casillero general marca a todos.
    await page.click('#move-all');
    st = await state();
    assert.deepEqual(st.checked, everyone);
    assert.equal(st.all, true);
    assert.equal(st.mixed, false);
    await pick(s.wait);
    st = await state();
    assert.equal(st.all, false);
    assert.equal(st.mixed, true);
    await page.click('#move-all');
    await page.click('#move-all');
    assert.deepEqual((await state()).checked, []);
    await pick(s.host);
    await pick(s.g2);
    await pick(s.wait);

    await page.evaluate(() => {
      window.__moves = [];
      const store = window.__app.store;
      const original = store.movePlayersToOtherMatch.bind(store);
      store.movePlayersToOtherMatch = (...args) => { window.__moves.push(args.slice(0, 3)); return original(...args); };
    });

    await page.selectOption('#move-dest', '');
    await page.click('#move-go');
    assert.match((await state()).error, /Elegí el partido destino/);

    await page.selectOption('#move-dest', s.big);
    await page.click('#move-go');
    await page.locator('#move-confirm-title').waitFor();
    assert.match(await page.locator('#move-confirm-title').textContent(), /¿Mover 3 jugadores del .+ al .+?/);
    await page.click('#move-confirm-no');
    await page.locator('#move-sheet').waitFor();
    st = await state();
    const wanted = sorted(s.host, s.g1, s.wait);
    assert.deepEqual(st.checked, wanted);
    assert.equal(st.dest, s.big);
    assert.equal(st.mixed, true);
    assert.equal(st.count, '3 jugadores seleccionados');
    assert.deepEqual(await page.evaluate(() => window.__moves), []);

    await page.click('#move-go');
    await page.click('#move-confirm-yes');
    await page.waitForFunction(() => window.__moves.length === 1 && !document.querySelector('#move-sheet'));
    const calls = await page.evaluate(() => window.__moves);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], s.origin);
    assert.equal(calls[0][1], s.big);
    assert.deepEqual([...calls[0][2]].sort(), wanted);

    const db = await page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));
    for (const id of wanted) {
      assert.equal(db.players[id].matchId, s.big);
      assert.deepEqual(db.players[id].viewers, [s.uid]);
    }
    assert.equal(db.players[s.wait].waiting, false);
    for (const id of [s.g2, s.other]) {
      assert.equal(db.players[id].matchId, s.origin);
      assert.deepEqual(db.players[id].viewers, ['*']);
    }
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test('v332 navegador: la X de Autoservicio cierra el aviso de espera y deja los pendientes', { skip }, async () => {
  const { ctx, page, errors } = await openDemo();
  try {
    const s = await page.evaluate(async () => {
      const app = window.__app; const st = app.store; const me = app.session.user;
      const { publicAccess } = await import('/js/access.js');
      const day = (n) => new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
      const access = publicAccess({ uid: me.uid, name: me.name });
      const a = await st.addMatch({ date: day(1), time: '02:11', capacity: 14, access }, me.name);
      const b = await st.addMatch({ date: day(2), time: '02:12', capacity: 14, access }, me.name);
      const match = (id) => ({ id, ...JSON.parse(localStorage.getItem('f7c-demo-db')).matches[id] });
      const wait = await st.addPlayer(match(a), { name: 'Rita Inventada' }, me.name);
      const pend = await st.addPlayer(match(b), { name: 'Juan Inventado' }, me.name);
      const db = JSON.parse(localStorage.getItem('f7c-demo-db'));
      const base = { signedUpWith: me.uid, signedUpWithName: me.name, selfSignup: true, addedByUid: me.uid };
      Object.assign(db.players[wait], base, { waiting: true, waitOrder: 1 });
      Object.assign(db.players[pend], base, { tentative: true, waiting: false });
      localStorage.setItem('f7c-demo-db', JSON.stringify(db));
      return { wait, pend };
    });
    await page.reload();
    await page.waitForFunction(() => window.__app?.who);
    await page.evaluate(() => { location.hash = '#/'; });
    const card = page.locator('#jugadores-a-confirmar');
    await card.waitFor();
    assert.equal((await card.locator('h2').textContent()).trim(), 'Autoservicio');
    const close = card.locator('[data-dismiss-waits]');
    assert.equal((await close.textContent()).trim(), '×');
    const cb = await card.boundingBox();
    const xb = await close.boundingBox();
    assert.ok(xb.x + xb.width / 2 > cb.x + cb.width / 2, 'la X está a la derecha');
    assert.ok(xb.y < cb.y + 40, 'la X está arriba');

    await close.click();
    await page.waitForFunction(() => !document.querySelector('#jugadores-a-confirmar [data-dismiss-waits]'));
    assert.equal(await card.locator('[data-player="' + s.wait + '"]').count(), 0);
    assert.equal(await card.locator('[data-player="' + s.pend + '"]').count(), 1);
    const still = await page.evaluate((id) => JSON.parse(localStorage.getItem('f7c-demo-db')).players[id], s.wait);
    assert.equal(still.waiting, true, 'cerrar el aviso no borra al jugador');

    await page.reload();
    await page.waitForFunction(() => window.__app?.who);
    await card.waitFor();
    assert.equal(await card.locator('[data-player="' + s.wait + '"]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
