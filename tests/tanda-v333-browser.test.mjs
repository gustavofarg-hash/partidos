// v333: abre la app real en modo demo en Chromium y usa la hoja «Mover jugadores a otro partido».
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


test('v333 navegador: Mover e Intercambiar muestran la cancha y quedan en Registro, también para otro organizador', { skip }, async () => {
  const { ctx, page, errors } = await openDemo();
  try {
    const s = await page.evaluate(async () => {
      const app = window.__app;
      const st = app.store;
      const me = app.session.user;
      const { publicAccess, buildAccess } = await import('/js/access.js');
      const { capitalize, labelDate } = await import('/js/dates.js');
      const day = (n) => new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
      const creator = { uid: me.uid, name: me.name };
      const open = publicAccess(creator);
      const solo = buildAccess({ solo: true, creator });
      const a = await st.addMatch({ date: day(1), time: '01:11', capacity: 14, court: '1', access: open }, me.name);
      const b = await st.addMatch({ date: day(1), time: '01:11', capacity: 14, court: '2', access: open }, me.name);
      const c = await st.addMatch({ date: day(2), time: '01:12', capacity: 14, court: '3', access: open }, me.name);
      const d = await st.addMatch({ date: day(3), time: '01:13', capacity: 14, access: open }, me.name);
      const match = (id) => ({ id, ...JSON.parse(localStorage.getItem('f7c-demo-db')).matches[id] });
      const p1 = await st.addPlayer(match(a), { name: 'Jugador Intercambio Uno' }, me.name);
      const p2 = await st.addPlayer(match(b), { name: 'Jugador Intercambio Dos' }, me.name);
      const p3 = await st.addPlayer(match(a), { name: 'Jugador Pase Uno' }, me.name);
      const p4 = await st.addPlayer(match(a), { name: 'Jugador Pase Dos' }, me.name);
      const db = JSON.parse(localStorage.getItem('f7c-demo-db'));
      Object.assign(db.matches[b], solo);
      Object.assign(db.matches[c], solo);
      for (const p of Object.values(db.players)) {
        if (p.matchId === b) Object.assign(p, { viewers: [me.uid], adders: [me.uid] });
      }
      db.matches[d].court = '';
      db.log = {};
      localStorage.setItem('f7c-demo-db', JSON.stringify(db));
      const label = (id) => {
        const m = db.matches[id];
        return capitalize(labelDate(m.date)) + ' ' + m.time + (m.court ? ' C' + m.court : '');
      };
      return { a, b, c, d, p1, p2, p3, p4, uid: me.uid, name: me.name, la: label(a), lb: label(b), lc: label(c), ld: label(d) };
    });
    await page.reload();
    await page.waitForFunction(() => window.__app?.who);
    const goMatch = async (id) => {
      await page.evaluate((mid) => { location.hash = '#/partido/' + encodeURIComponent(mid); }, id);
      await page.locator('#btn-move-other').waitFor();
    };

    // Intercambiar en los dos sentidos.
    await goMatch(s.a);
    await page.locator('#btn-swap').click();
    if (await page.locator('[data-swap-with]').count()) await page.locator('[data-swap-with="' + s.b + '"]').click();
    await page.locator('#swap-sheet').waitFor();
    await page.locator('[data-swap-player="' + s.p1 + '"] .swap-name').click();
    await page.locator('[data-swap-player="' + s.p2 + '"] .swap-name').click();
    await page.locator('#swap-go').click();
    await page.waitForFunction((id) => JSON.parse(localStorage.getItem('f7c-demo-db')).players[id].matchId !== undefined
      && Object.values(JSON.parse(localStorage.getItem('f7c-demo-db')).log || {}).length >= 2, s.p1);
    await page.locator('#swap-sheet button[data-close]').first().click();

    let db = await page.evaluate(() => JSON.parse(localStorage.getItem('f7c-demo-db')));
    assert.equal(db.players[s.p1].matchId, s.b);
    assert.deepEqual(db.players[s.p1].viewers, [s.uid]);
    assert.equal(db.players[s.p2].matchId, s.a);
    assert.deepEqual(db.players[s.p2].viewers, ['*']);

    const move = async (player, dest) => {
      await goMatch(s.a);
      await page.locator('#btn-move-other').click();
      await page.locator('#move-sheet').waitFor();
      const origin = await page.locator('#move-sheet .hint').first().textContent();
      assert.ok(origin.startsWith('Desde ' + s.la + ' · '), origin);
      const option = await page.locator('#move-dest option[value="' + dest + '"]').textContent();
      const privateOption = await page.locator('#move-dest option[value="' + s.c + '"]').textContent();
      const emptyOption = await page.locator('#move-dest option[value="' + s.d + '"]').textContent();
      assert.ok(privateOption.startsWith(s.lc + ' · '), privateOption);
      assert.equal((privateOption.match(/C3|Cancha 3/g) || []).length, 1, privateOption);
      assert.ok(emptyOption.startsWith(s.ld + ' · '), emptyOption);
      assert.ok(!/C\d|Cancha/.test(emptyOption), emptyOption);
      await page.locator('[data-move-player="' + player + '"] .swap-name').click();
      await page.selectOption('#move-dest', dest);
      await page.click('#move-go');
      await page.locator('#move-confirm-title').waitFor();
      const target = dest === s.c ? s.lc : s.ld;
      assert.equal(await page.locator('#move-confirm-title').textContent(), '¿Mover 1 jugador del ' + s.la + ' al ' + target + '?');
      await page.click('#move-confirm-yes');
      await page.waitForFunction((t) => document.body.innerText.includes('1 jugador movido al ' + t), target);
      assert.ok(option);
    };
    await move(s.p3, s.c);
    await move(s.p4, s.d);

    await page.evaluate(() => { location.hash = '#/registro/partidos'; });
    await page.locator('#log-list').waitFor();
    const adminRows = await page.locator('#log-list .log-row').allInnerTexts();
    assert.equal(adminRows.length, 4, adminRows.join('\n'));
    const expected = [
      'Jugador Intercambio Uno pasó del ' + s.la + ' al ' + s.lb,
      'Jugador Intercambio Dos pasó del ' + s.lb + ' al ' + s.la,
      'Jugador Pase Uno pasó del ' + s.la + ' al ' + s.lc,
      'Jugador Pase Dos pasó del ' + s.la + ' al ' + s.ld,
    ];
    for (const line of expected) {
      const row = page.locator('#log-list .log-row').filter({ has: page.getByText(line, { exact: true }) });
      assert.equal(await row.count(), 1, line);
      const text = await row.innerText();
      assert.ok(text.includes(s.name), text);
      assert.match(text, /\d{2}\/\d{2}\/\d{4} · \d{2}:\d{2}/);
    }
    assert.deepEqual(errors, []);

    // Otro organizador, no admin, en el mismo dispositivo de demo.
    await page.evaluate(async () => {
      localStorage.removeItem('f7c-demo-auth');
      sessionStorage.clear();
    });
    await page.goto(base + '#/');
    await page.reload();
    if (!(await page.locator('#login-form').count())) {
      // Algunas sesiones se guardan aparte: se cierra con la función de la app.
      await page.evaluate(async () => { await window.__app?.session?.logout?.(); });
      await page.reload();
    }
    if (!(await page.locator('#login-form').count())) {
      await page.waitForSelector('#login-form', { timeout: 3000 });
    }
    await page.fill('#login-email', 'martin@demo.local');
    await page.fill('#login-password', 'demo-martin');
    await page.click('#login-form button[type=submit]');
    await page.waitForFunction(() => window.__app?.who && window.__app.role === 'organizer');
    await page.evaluate(() => { location.hash = '#/registro/partidos'; });
    await page.locator('#log-list').waitFor();
    const otherRows = await page.locator('#log-list .log-row').allInnerTexts();
    const other = otherRows.join('\n');
    assert.equal(otherRows.length, 4, other);
    assert.ok(other.includes('Jugador Intercambio Uno salió del ' + s.la), other);
    assert.ok(other.includes('Jugador Intercambio Dos entró al ' + s.la), other);
    assert.ok(other.includes('Jugador Pase Uno salió del ' + s.la), other);
    assert.ok(other.includes(expected[3]), other);
    assert.ok(!other.includes(s.lb), other);
    assert.ok(!other.includes(s.lc), other);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
