// v332: al mover un jugador toma la visibilidad del partido destino. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore, FirebaseStore } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}
const A = 'org-ana';
const B = 'org-beto';
const C = 'org-caro';
const SOLO = { solo: true, viewers: [A], adders: [A], createdByUid: A };
const SHARED = { solo: false, viewers: ['*'], adders: ['*'], createdByUid: A };
const SUBSET = { solo: false, viewers: [A, B, C], adders: [A, B], createdByUid: A };
const KA = 'TokenOrigenInventado1234567890';
const KB = 'TokenDestinoInventado123456789';

test('v332: versión', () => {
  assert.ok(/const VERSION = 'f7c-v345'/.test(read('sw.js')));
  assert.ok(/const APP_VERSION = 'f7c-v345'/.test(read('js/app.js')));
});

async function localFixture() {
  memoryStorage();
  const store = new LocalStore();
  await store.init();
  const db = () => JSON.parse(localStorage.getItem('f7c-demo-db') || '{}');
  const edit = (fn) => { const d = db(); fn(d); localStorage.setItem('f7c-demo-db', JSON.stringify(d)); };
  const find = (id) => ({ id, ...db().matches[id] });
  const a = await store.addMatch({ date: '2099-11-05', time: '19:00', capacity: 10 }, 'Org');
  const b = await store.addMatch({ date: '2099-11-07', time: '21:00', capacity: 10 }, 'Org');
  return { store, db, edit, find, a, b };
}

const cases = [
  ['Solo yo -> compartido', SOLO, SHARED, ['*'], ['*']],
  ['compartido -> Solo yo', SHARED, SOLO, [A], [A]],
  ['compartido -> grupo restringido', SHARED, SUBSET, [A, B, C], [A, B]],
  ['grupo restringido -> Solo yo', SUBSET, SOLO, [A], [A]],
  ['Solo yo -> partido viejo sin viewers', SOLO, null, ['*'], ['*']],
];

for (const [name, from, to, viewers, adders] of cases) {
  test('v332 modo demo: ' + name, async () => {
    const { store, db, edit, find, a, b } = await localFixture();
    const host = await store.addPlayer(find(a), { name: 'Anfitrion Prueba', phone: '5491100000001', phoneShared: true }, 'Org');
    const guest = await store.addPlayer(find(a), { name: 'Invitado Prueba', invitedBy: host, invitedByName: 'Anfitrion Prueba' }, 'Org');
    const guest2 = await store.addPlayer(find(a), { name: 'Invitado Segundo', invitedBy: host, invitedByName: 'Anfitrion Prueba' }, 'Org');
    edit((d) => {
      for (const [id, acc, key] of [[a, from, KA], [b, to, KB]]) {
        delete d.matches[id].viewers; delete d.matches[id].adders;
        if (acc) Object.assign(d.matches[id], acc);
        d.matches[id].playerKey = key;
      }
      for (const id of [host, guest, guest2]) Object.assign(d.players[id], { viewers: [...from.viewers], adders: [...from.adders] });
      Object.assign(d.players[host], {
        rosterId: 'rosterInventado123456', shareToken: KA,
        paid: false, cash: 0, transfer: 1000, pendingTransfer: 4000, transferTo: 'Org Ana',
        addedBy: 'Org Ana', addedByUid: A, signedUpWith: A, signedUpWithName: 'Org Ana',
        confirmed: 'si', confirmedAt: 123, reminderSentAt: 100,
      });
      d.contacts.players[host] = { ...(d.contacts.players[host] || {}), viewers: [...from.viewers] };
    });
    const before = structuredClone(db().players[host]);
    // Primero se mueve solo un invitado: queda en el destino con el vínculo guardado.
    await store.movePlayersToOtherMatch(a, b, [guest], 'Org');
    let d = db();
    assert.equal(d.players[guest].matchId, b);
    assert.deepEqual(d.players[guest].viewers, viewers);
    assert.equal(d.players[guest].invitedBy, host);
    assert.equal(d.players[host].matchId, a);
    assert.deepEqual(d.players[host].viewers, from.viewers);

    await store.movePlayersToOtherMatch(a, b, [host], 'Org');
    d = db();
    const after = d.players[host];
    assert.equal(after.matchId, b);
    assert.deepEqual(after.viewers, viewers);
    assert.deepEqual(after.adders, adders);
    assert.equal(after.shareToken, KB);
    assert.deepEqual(d.contacts.players[host].viewers, viewers);
    assert.deepEqual(d.confirmations[after.confirmToken].viewers, viewers);
    assert.equal(d.confirmations[after.confirmToken].confirmed, 'si');
    for (const k of Object.keys(before)) {
      if (['matchId', 'matchDate', 'updatedAt', 'updatedBy', 'viewers', 'adders', 'shareToken'].includes(k)) continue;
      assert.deepEqual(after[k], before[k], 'campo ' + k);
    }
    // El invitado que quedó en el origen conserva el acceso del origen.
    assert.equal(d.players[guest2].matchId, a);
    assert.deepEqual(d.players[guest2].viewers, from.viewers);
    assert.equal(d.players[guest2].invitedBy, host);
  });
}

test('v332 modo demo: destino oculto para jugadores borra el token del enlace', async () => {
  const { store, db, edit, find, a, b } = await localFixture();
  const p = await store.addPlayer(find(a), { name: 'Jugador Uno' }, 'Org');
  edit((d) => {
    Object.assign(d.players[p], { rosterId: 'rosterInventado123456', shareToken: KA });
    Object.assign(d.matches[b], { playerVisible: false, playerKey: '' });
  });
  await store.movePlayersToOtherMatch(a, b, [p], 'Org');
  assert.equal(db().players[p].shareToken, '');
});

function fakeFirebase(seed) {
  const data = new Map(Object.entries(structuredClone(seed)));
  const store = new FirebaseStore();
  const ref = (_db, col, id) => ({ path: col + '/' + id, id });
  const snap = (r) => ({ exists: () => data.has(r.path), id: r.id, data: () => structuredClone(data.get(r.path)) });
  store.db = {};
  store.actor = { uid: A, name: 'Org Ana', role: 'organizer' };
  store.fs = {
    doc: ref,
    updateDoc: async (r, patch) => {
      if (!data.has(r.path)) throw Object.assign(new Error('no está'), { code: 'not-found' });
      data.set(r.path, { ...data.get(r.path), ...structuredClone(patch) });
    },
    runTransaction: async (_db, fn) => {
      const writes = [];
      const out = await fn({
        get: async (r) => snap(r),
        update: (r, patch) => writes.push(['update', r.path, structuredClone(patch)]),
        set: (r, body) => writes.push(['set', r.path, structuredClone(body)]),
        delete: (r) => writes.push(['delete', r.path]),
      });
      for (const [op, path] of writes) if (op === 'update' && !data.has(path)) throw Object.assign(new Error('no está'), { code: 'not-found' });
      for (const [op, path, body] of writes) {
        if (op === 'delete') data.delete(path);
        else if (op === 'set') data.set(path, body);
        else data.set(path, { ...data.get(path), ...body });
      }
      return out;
    },
  };
  store._emit = () => {};
  store._syncPlayerContacts = () => {};
  return { store, data };
}

test('v332 Firebase simulado: memoria, grupos star/mine, confirmaciones y teléfonos al instante', async () => {
  const token = 'confirmacionInventada123';
  const ma = { date: '2099-11-05', time: '19:00', capacity: 10, playerCount: 2, playerKey: KA, ...SOLO };
  const mb = { date: '2099-11-06', time: '20:00', capacity: 10, playerCount: 0, playerKey: KB, ...SHARED };
  const p1 = { matchId: 'A', matchDate: ma.date, name: 'Jugador Uno', rosterId: 'rosterInventado123456', shareToken: KA, confirmToken: token, hasPhone: true, viewers: [A], adders: [A], paid: true, transfer: 5000, signedUpWith: A };
  const p2 = { matchId: 'A', matchDate: ma.date, name: 'Jugador Dos', viewers: [A], adders: [A], hasPhone: true };
  const contact = { phone: '5491100000001', ownerUid: A, visibleToAll: true, phoneKey: 'a'.repeat(64), viewers: [A] };
  const card = { playerId: 'p1', matchId: 'A', name: 'Jugador Uno', date: ma.date, time: ma.time, viewers: [A], confirmed: 'si' };
  const { store, data } = fakeFirebase({
    'matches/A': ma, 'matches/B': mb, 'players/p1': p1, 'players/p2': p2,
    ['confirmations/' + token]: card, 'playerContacts/p1': contact,
  });
  const r1 = { id: 'p1', ...structuredClone(p1) };
  const r2 = { id: 'p2', ...structuredClone(p2) };
  store._buckets = {
    players: { narrow: [r1, r2], broad: [], roster: [{ ...r1 }, { ...r2 }] },
    matches: { upcoming: [{ id: 'A', ...ma }, { id: 'B', ...mb }] },
    confirmations: { narrow: [{ id: token, ...card }], roster: [{ id: token, ...card }] },
  };
  store._rosterParts = {
    players: {
      'page:0': { ids: ['A'], star: [], mine: [{ ...r1 }, { ...r2 }] },
      'page:1': { ids: ['B'], star: [], mine: [] },
    },
    confirmations: {
      'c:page:0': { ids: ['A'], star: [], mine: [{ id: token, ...card }] },
      'c:page:1': { ids: ['B'], star: [], mine: [] },
    },
  };
  store._contactBuckets = { playerOwner: [{ id: 'p1', ...contact }], playerShared: [] };
  store.state.playerContacts = { p1: { id: 'p1', ...contact } };
  store._pcIds = new Set(['p1', 'p2']);
  store._rebuild('matches');
  store._rebuild('players');

  // p1 tiene teléfono guardado: todo en la misma transacción.
  await store.movePlayersToOtherMatch('A', 'B', ['p1'], 'Org Ana');
  assert.deepEqual(data.get('players/p1').viewers, ['*']);
  assert.equal(data.get('players/p1').shareToken, KB);
  assert.equal(data.get('players/p1').transfer, 5000);
  assert.deepEqual(data.get('playerContacts/p1').viewers, ['*']);
  assert.deepEqual(data.get('confirmations/' + token).viewers, ['*']);
  assert.equal(data.get('confirmations/' + token).confirmed, 'si');

  assert.equal(store.state.players.filter((p) => p.id === 'p1').length, 1);
  assert.equal(store.state.players.find((p) => p.id === 'p1').matchId, 'B');
  assert.deepEqual(store.state.players.find((p) => p.id === 'p1').viewers, ['*']);
  assert.deepEqual(store._rosterParts.players['page:0'].mine.map((p) => p.id), ['p2']);
  assert.deepEqual(store._rosterParts.players['page:1'].star.map((p) => p.id), ['p1']);
  assert.equal(store._buckets.players.roster.filter((p) => p.id === 'p1').length, 1);
  assert.equal(store._rosterParts.confirmations['c:page:1'].star[0].matchId, 'B');
  assert.deepEqual(store.state.confirmations.find((c) => c.id === token).viewers, ['*']);
  assert.deepEqual(store.state.playerContacts.p1.viewers, ['*']);
  assert.deepEqual(store._contactBuckets.playerOwner[0].viewers, ['*']);
  assert.equal(store._pcIds.has('p1'), false, 'vuelve a escuchar el teléfono con la visibilidad nueva');

  // De vuelta a Solo yo.
  await store.movePlayersToOtherMatch('B', 'A', ['p1'], 'Org Ana');
  assert.deepEqual(store.state.players.find((p) => p.id === 'p1').viewers, [A]);
  assert.deepEqual(store._rosterParts.players['page:1'].star, []);
  assert.deepEqual(store._rosterParts.players['page:0'].mine.map((p) => p.id).sort(), ['p1', 'p2']);
  assert.deepEqual(data.get('playerContacts/p1').viewers, [A]);

  // p2 dice tener teléfono pero no existe su ficha: el movimiento se hace igual.
  await store.movePlayersToOtherMatch('A', 'B', ['p2'], 'Org Ana');
  assert.equal(data.get('players/p2').matchId, 'B');
  assert.deepEqual(data.get('players/p2').viewers, ['*']);
  assert.equal(data.has('playerContacts/p2'), false);
});
