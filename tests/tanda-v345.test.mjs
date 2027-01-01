// v345: sugerencias de invitados siempre alfabéticas, hoja «Agregar amigos» con pie fijo
// y lugar liberado por la baja automática ofrecido a la lista de espera. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import * as autoDrop from '../js/auto-drop.js';
const { freedSpotsAfterAutoDrop } = autoDrop;

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');

function installMemoryLocalStorage() {
  const map = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
  return () => { globalThis.localStorage = prev; };
}

test('v345: versión', () => {
  assert.match(read('sw.js'), /f7c-v354/);
  assert.match(app, /APP_VERSION = 'f7c-v354'/);
});

test('v345: las sugerencias de invitados del Autoservicio van siempre alfabéticas', () => {
  const fn = app.slice(app.indexOf('function sgSuggestHtml('), app.indexOf('function sgLabelHtml('));
  assert.match(fn, /\n  list\.sort\(\(a, b\) => foldGuestName\(sgLabel\(a\)\)\.localeCompare\(foldGuestName\(sgLabel\(b\)\), 'es'\)\);/);
  assert.ok(!fn.includes('hasFriends'), 'ya no depende de que el anfitrión tenga amigos');
});

test('v345: la hoja «Agregar amigos» deja «Agregar (N)» y «Cancelar» siempre visibles', () => {
  const css = read('styles.css');
  const block = css.slice(css.indexOf('/* v345: hoja «Agregar amigos»'));
  assert.ok(block.length > 10);
  assert.match(block, /\.sheet-body:has\(> \.friends-foot\) \{\s*display: flex; flex-direction: column; overflow: hidden;/);
  assert.match(block, /> \.friends-results \{\s*flex: 1 1 auto; min-height: 0; max-height: none; overflow-y: auto;/);
  assert.match(block, /> \.friends-foot \{/);
  const sheet = app.slice(app.indexOf('function openAddFriendsSheet('), app.indexOf('function bindFriends('));
  assert.ok(sheet.indexOf('friends-searchbox') < sheet.indexOf('friends-results'));
  assert.ok(sheet.indexOf('friends-results') < sheet.indexOf('friends-foot'));
});

test('v345: freedSpotsAfterAutoDrop solo cuenta titulares y un partido una vez', () => {
  const freed = freedSpotsAfterAutoDrop([
    { player: { id: 'a', matchId: 'm20', waiting: false }, match: { id: 'm20', time: '20:00' } },
    { player: { id: 'b', matchId: 'm21', waiting: true }, match: { id: 'm21', time: '21:00' } },
    { player: { id: 'c', matchId: 'm22', noPlay: true }, match: { id: 'm22', time: '22:00' } },
    { player: { id: 'd', matchId: 'm18', waiting: false }, match: { id: 'm18', time: '18:00' } },
    { player: { id: 'e', matchId: 'm20', waiting: false }, match: { id: 'm20', time: '20:00' } },
  ]);
  assert.deepEqual(freed.map((f) => f.matchId), ['m18', 'm20']);
});

const DAY = '2027-01-08';
function scenario(extra = {}) {
  const store = new LocalStore();
  store.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
  const db = store._load();
  db.matches = {
    m19: { date: DAY, time: '19:00', capacity: 2, viewers: ['*'], adders: ['*'] },
    m20: { date: DAY, time: '20:00', capacity: 2, viewers: ['*'], adders: ['*'] },
    m21: { date: DAY, time: '21:00', capacity: 2, viewers: ['*'], adders: ['*'] },
  };
  const base = (matchId, o) => ({ matchId, matchDate: DAY, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', waiting: false, ...o });
  db.players = {
    // 19:00: un titular y Ulises en espera con el check para bajarse del 20:00.
    t19: base('m19', { name: 'Tomás Rivas', rosterId: 'r_t' }),
    ulises19: base('m19', { name: 'Ulises Molina', rosterId: 'r_i', waiting: true, waitOrder: 1, autoDropPlayerIds: ['ulises20'] }),
    // 20:00: Ulises titular y otro; dos en espera.
    ulises20: base('m20', { name: 'Ulises Molina', rosterId: 'r_i' }),
    t20: base('m20', { name: 'Bruno Salas', rosterId: 'r_b' }),
    w20a: base('m20', { name: 'Ciro Paredes', rosterId: 'r_c', waiting: true, waitOrder: 1 }),
    w20b: base('m20', { name: 'Lito Ferreyra', rosterId: 'r_l', waiting: true, waitOrder: 2 }),
    ...extra,
  };
  store._save(db);
  return store;
}

test('v345: subir a Ulises en 19:00 lo baja del 20:00 y avisa que el 20:00 quedó con lugar libre', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = scenario();
    const res = await store.promoteFromWaiting('ulises19');
    assert.deepEqual(res.dropped, ['ulises20']);
    const db = store._load();
    assert.equal(db.players.ulises20, undefined);
    assert.equal(db.players.ulises19.waiting, false);
    assert.deepEqual((res.freed || []).map((f) => f.matchId), ['m20'], 'el 20:00 liberó un lugar de titular');
    const dropLog = Object.values(db.log || {}).find((l) => l.type === 'baja' && l.matchId === 'm20');
    assert.match(dropLog.detail, /Baja automática al subir a 19:00/);
  } finally {
    restore();
  }
});

test('v345: si la baja automática lo saca de la espera (no titular) no se libera lugar', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = scenario();
    const db = store._load();
    db.players.ulises20.waiting = true;
    db.players.ulises20.waitOrder = 3;
    store._save(db);
    const res = await store.promoteFromWaiting('ulises19');
    assert.deepEqual(res.dropped, ['ulises20']);
    assert.deepEqual(res.freed || [], []);
  } finally {
    restore();
  }
});

test('v345: cadena: el que sube en 20:00 también se baja solo de otro partido como titular', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = scenario();
    const db = store._load();
    db.players.w20a.autoDropPlayerIds = ['ciro21'];
    db.players.ciro21 = { matchId: 'm21', matchDate: DAY, name: 'Ciro Paredes', rosterId: 'r_c', addedByUid: 'org_a', waiting: false };
    db.players.w21 = { matchId: 'm21', matchDate: DAY, name: 'Nico Duarte', rosterId: 'r_n', addedByUid: 'org_a', waiting: true, waitOrder: 1 };
    store._save(db);
    const first = await store.promoteFromWaiting('ulises19');
    assert.deepEqual((first.freed || []).map((f) => f.matchId), ['m20']);
    const second = await store.promoteFromWaiting('w20a');
    assert.deepEqual(second.dropped, ['ciro21']);
    assert.deepEqual((second.freed || []).map((f) => f.matchId), ['m21']);
  } finally {
    restore();
  }
});

test('v345: la app pregunta por el lugar liberado después del aviso por WhatsApp, en todos los caminos de subida', () => {
  assert.match(app, /async function offerPromotionsAfterAutoDrop\(res, asked = new Set\(\)\)/);
  const fn = app.slice(app.indexOf('async function offerPromotionsAfterAutoDrop('), app.indexOf('async function offerPromotionWhatsApp('));
  assert.match(fn, /asked\.has\(matchId\)/);
  assert.match(fn, /firstEligibleWaiting\(/);
  assert.match(fn, /¿Subir a \$\{top\.name\}, el primero de la lista de espera\?/);
  assert.ok(fn.indexOf('promoteFromWaiting(top.id)') < fn.indexOf('offerPromotionWhatsApp(top, m)'));
  assert.ok(fn.indexOf('offerPromotionWhatsApp(top, m)') < fn.indexOf('offerPromotionsAfterAutoDrop(next, asked)'));
  const calls = [...app.matchAll(/(?<!const (?:res|next) = )await app\.store\.promoteFromWaiting\(/g)].length;
  assert.equal(calls, 0, 'todas las subidas guardan el resultado');
  const offers = [...app.matchAll(/await offerPromotionsAfterAutoDrop\(/g)].length;
  assert.equal(offers, 5, 'cuatro caminos de subida + la cadena');
  for (const m of app.matchAll(/const (res|next) = await app\.store\.promoteFromWaiting\(/g)) {
    const after = app.slice(m.index, m.index + 900);
    const wa = after.indexOf('offerPromotionWhatsApp(');
    const offer = after.indexOf('offerPromotionsAfterAutoDrop(');
    assert.ok(wa > 0 && offer > wa, 'primero el WhatsApp del que subió, después la pregunta');
  }
});
