// v333: visibilidad al intercambiar y Registro de los pases y los intercambios. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import { canSeeLog, logText, moveLogEntries } from '../js/log.js';

const A = 'org-ana', B = 'org-beto', C = 'org-caro';
const SOLO = { solo: true, viewers: [A], adders: [A], createdByUid: A };
const SHARED = { solo: false, viewers: ['*'], adders: ['*'], createdByUid: A };
const AB = { solo: false, viewers: [A, B], adders: [A, B], createdByUid: A };
const AC = { solo: false, viewers: [A, C], adders: [A, C], createdByUid: A };

test('v333: versión', () => {
  const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  assert.ok(read('sw.js').includes("const VERSION = 'f7c-v348'"));
  assert.ok(read('js/app.js').includes("const APP_VERSION = 'f7c-v348'"));
});

async function fixture({ from = SHARED, to = SOLO, same = false, courts = ['1', '2'] } = {}) {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
  const store = new LocalStore();
  await store.init();
  store.setActor({ uid: A, name: 'Organizadora Ana', role: 'organizer', active: true });
  store.setLogStaff([A, B, C].map((uid) => ({ uid, role: 'organizer', active: true })));
  const db = () => JSON.parse(localStorage.getItem('f7c-demo-db') || '{}');
  const edit = (fn) => { const d = db(); fn(d); localStorage.setItem('f7c-demo-db', JSON.stringify(d)); };
  const find = (id) => ({ id, ...db().matches[id] });
  const a = await store.addMatch({ date: '2099-11-05', time: '19:00', capacity: 10 }, 'Organizadora Ana');
  const b = await store.addMatch({ date: same ? '2099-11-05' : '2099-11-07', time: same ? '19:00' : '21:00', capacity: 10 }, 'Organizadora Ana');
  // Se crean los jugadores antes de restringir los partidos.
  edit((d) => { for (const id of [a, b]) Object.assign(d.matches[id], SHARED); });
  const p = await store.addPlayer(find(a), { name: 'Jugador Primero', phone: '5491100000001', phoneShared: true }, 'Organizadora Ana');
  const q = await store.addPlayer(find(b), { name: 'Jugador Segundo' }, 'Organizadora Ana');
  edit((d) => {
    Object.assign(d.matches[a], from, { court: courts[0], playerKey: 'TokenOrigenInventado1234567890' });
    Object.assign(d.matches[b], to, { court: courts[1], playerKey: 'TokenDestinoInventado123456789' });
    Object.assign(d.players[p], { viewers: [...from.viewers], adders: [...from.adders], rosterId: 'rosterInventado123456', shareToken: 'TokenOrigenInventado1234567890', paid: true, transfer: 3000 });
    Object.assign(d.players[q], { viewers: [...to.viewers], adders: [...to.adders], rosterId: 'rosterInventado654321', shareToken: 'TokenDestinoInventado123456789' });
    d.contacts.players[p] = { ...(d.contacts.players[p] || {}), viewers: [...from.viewers] };
    d.log = {};
  });
  const logs = () => Object.values(db().log || {});
  const seen = (uid) => logs().filter((e) => canSeeLog(e, uid, Object.entries(db().matches).map(([id, m]) => ({ id, ...m }))));
  return { store, db, edit, a, b, p, q, logs, seen };
}

const cases = [
  ['compartido y Solo yo', SHARED, SOLO],
  ['Solo yo y compartido', SOLO, SHARED],
  ['dos grupos distintos', AB, AC],
];
for (const [name, from, to] of cases) {
  test('v333 intercambiar en los dos sentidos: ' + name, async () => {
    const f = await fixture({ from, to, same: true });
    const n = await f.store.movePlayersBetweenMatches([{ id: f.p, to: f.b }, { id: f.q, to: f.a }], 'Organizadora Ana');
    assert.equal(n, 2);
    const d = f.db();
    assert.equal(d.players[f.p].matchId, f.b);
    assert.deepEqual(d.players[f.p].viewers, to.viewers);
    assert.deepEqual(d.players[f.p].adders, to.adders);
    assert.equal(d.players[f.p].shareToken, 'TokenDestinoInventado123456789');
    assert.equal(d.players[f.p].transfer, 3000);
    assert.deepEqual(d.contacts.players[f.p].viewers, to.viewers);
    assert.deepEqual(d.confirmations[d.players[f.p].confirmToken].viewers, to.viewers);

    assert.equal(d.players[f.q].matchId, f.a);
    assert.deepEqual(d.players[f.q].viewers, from.viewers);
    assert.deepEqual(d.players[f.q].adders, from.adders);
    assert.equal(d.players[f.q].shareToken, 'TokenOrigenInventado1234567890');
    assert.deepEqual(d.confirmations[d.players[f.q].confirmToken].viewers, from.viewers);

    assert.deepEqual(f.seen(A).map(logText).sort(), [
      'Jugador Primero pasó del Jueves 05/11 19:00 C1 al Jueves 05/11 19:00 C2',
      'Jugador Segundo pasó del Jueves 05/11 19:00 C2 al Jueves 05/11 19:00 C1',
    ]);
    for (const uid of [B, C]) {
      const viewA = from.viewers.includes('*') || from.viewers.includes(uid);
      const viewB = to.viewers.includes('*') || to.viewers.includes(uid);
      const rows = f.seen(uid);
      assert.equal(rows.length, (viewA ? 2 : 0) + (viewB ? 2 : 0));
      for (const row of rows) {
        const raw = JSON.stringify(row);
        if (!viewA) assert.equal(row.matchId, f.b);
        if (!viewB) assert.equal(row.matchId, f.a);
        if (!viewA) assert.ok(!raw.includes('C1'), raw);
        if (!viewB) assert.ok(!raw.includes('C2'), raw);
      }
    }
  });
}

test('v333 mover de compartido a Solo yo: registro completo y parcial, autor y momento', async () => {
  const f = await fixture({ from: SHARED, to: SOLO });
  const before = Date.now();
  await f.store.movePlayersToOtherMatch(f.a, f.b, [f.p], 'Organizadora Ana');
  const after = Date.now();
  assert.deepEqual(f.seen(A).map(logText), ['Jugador Primero pasó del Jueves 05/11 19:00 C1 al Sábado 07/11 21:00 C2']);
  assert.deepEqual(f.seen(B).map(logText), ['Jugador Primero salió del Jueves 05/11 19:00 C1']);
  assert.deepEqual(f.seen(C).map(logText), ['Jugador Primero salió del Jueves 05/11 19:00 C1']);
  for (const e of f.logs()) {
    assert.equal(e.section, 'partidos');
    assert.equal(e.actorUid, A);
    assert.equal(e.actorName, 'Organizadora Ana');
    assert.ok(e.at >= before && e.at <= after);
  }
  const partial = JSON.stringify(f.seen(B));
  for (const secret of [f.b, '2099-11-07', '07/11', '21:00', 'C2', 'pasó']) assert.ok(!partial.includes(secret), secret);
});

test('v333 mover de Solo yo a compartido sin cancha', async () => {
  const f = await fixture({ from: SOLO, to: SHARED, courts: ['3', ''] });
  await f.store.movePlayersToOtherMatch(f.a, f.b, [f.p], 'Organizadora Ana');
  assert.deepEqual(f.seen(A).map(logText), ['Jugador Primero pasó del Jueves 05/11 19:00 C3 al Sábado 07/11 21:00']);
  assert.deepEqual(f.seen(B).map(logText), ['Jugador Primero entró al Sábado 07/11 21:00']);
  const partial = JSON.stringify(f.seen(B));
  for (const secret of [f.a, '2099-11-05', '05/11', '19:00', 'C3', 'pasó']) assert.ok(!partial.includes(secret), secret);
});

test('v333: repetidos salteados y movimientos fallidos no se registran', async () => {
  const f = await fixture({ from: SHARED, to: SHARED });
  // El segundo partido ya tiene a Jugador Segundo; se anota una copia con el mismo nombre en el primero.
  f.edit((d) => { d.players.copia = { ...d.players[f.q], matchId: f.a, confirmToken: '' }; });
  let r = await f.store.movePlayersToOtherMatch(f.a, f.b, ['copia'], 'Organizadora Ana');
  assert.equal(r.moved.length, 0);
  assert.equal(f.logs().length, 0);

  r = await f.store.movePlayersToOtherMatch(f.a, f.b, ['copia', f.p], 'Organizadora Ana');
  assert.equal(r.moved.length, 1);
  assert.deepEqual(f.logs().map((e) => e.playerName), ['Jugador Primero']);

  f.edit((d) => { d.log = {}; d.matches[f.a].capacity = 1; });
  await assert.rejects(() => f.store.movePlayersToOtherMatch(f.b, f.a, [f.p, f.q], 'Organizadora Ana'));
  await assert.rejects(() => f.store.movePlayersBetweenMatches([{ id: f.p, to: f.a }], 'Organizadora Ana'));
  assert.equal(f.logs().length, 0);
});

test('v333: dos partidos con los mismos organizadores guardan una sola línea por jugador', () => {
  const from = { id: 'origen', date: '2026-12-28', time: '19:00', court: '', ...SHARED };
  const to = { id: 'destino', date: '2027-01-03', time: '21:00', court: 'Cancha 2', ...SHARED };
  const rows = moveLogEntries({ uid: A, name: 'Organizadora Ana' }, { id: 'p', player: { name: 'Juan Inventado' }, from, to }, { now: 1000, staff: [A, B] });
  assert.equal(rows.length, 1);
  assert.deepEqual([...rows[0].editors].sort(), [A, B]);
  assert.equal(logText(rows[0]), 'Juan Inventado pasó del Lunes 28/12 19:00 al Domingo 03/01 21:00 C2');
});
