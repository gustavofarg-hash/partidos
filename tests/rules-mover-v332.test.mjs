// v332: un organizador que no es admin mueve jugadores y estos toman la visibilidad del destino.
// FIRESTORE_EMULATOR_HOST=127.0.0.1:8181 node --test tests/rules-mover-v332.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { phoneGuardId, phoneGuardDoc } from '../js/phone-guard.js';

const enabled = !!process.env.FIRESTORE_EMULATOR_HOST;
const skip = enabled ? false : 'sin emulador de Firestore';
const A = 'org-ana', B = 'org-beto', C = 'org-caro', D = 'org-dario';
const SOLO = { solo: true, viewers: [A], adders: [A], createdByUid: A };
const SHARED = { solo: false, viewers: ['*'], adders: ['*'], createdByUid: A };
const SUBSET = { solo: false, viewers: [A, B, C], adders: [A, B], createdByUid: A };
const PRIVATE_D = { solo: true, viewers: [D], adders: [D], createdByUid: D };
const KA = 'TokenOrigenInventado1234567890';
const KB = 'TokenDestinoInventado123456789';
const KOWN = 'TokenPropioInventado1234567890';
let env, fs, assertFails;

before(async () => {
  if (!enabled) return;
  const unit = await import('@firebase/rules-unit-testing');
  assertFails = unit.assertFails;
  fs = await import('firebase/firestore');
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  env = await unit.initializeTestEnvironment({
    projectId: 'demo-mover-v332',
    firestore: { host, port: Number(port), rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { if (env) await env.cleanup(); });

const keyOf = (i) => (i + 1).toString(16).padStart(64, '0');
const tokenOf = (i) => 'confirmacionInventada' + String(i).padStart(4, '0');

async function seed({ from = SHARED, to = SOLO, count = 2, destExtra = {}, missingContact = false, contactOwner = A } = {}) {
  await env.clearFirestore();
  const a = { date: '2099-11-05', time: '19:00', capacity: 30, playerCount: count - 1, playerKey: KA, ...structuredClone(from || {}) };
  const b = { date: '2099-11-06', time: '20:00', capacity: 30, playerCount: 0, playerKey: KB, venueName: 'Cancha destino', ...structuredClone(to || {}), ...destExtra };
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (col, id, data) => fs.setDoc(fs.doc(db, col, id), data);
    for (const uid of [A, B, C, D]) await put('users', uid, { role: 'organizer', name: uid, email: uid + '@demo.local', active: true, createdAt: 1 });
    await put('matches', 'A', a);
    await put('matches', 'B', b);
    await put('shareTokens', KOWN, { uid: A, name: A });
    for (let i = 0; i < count; i++) {
      const id = 'p' + i;
      const row = {
        matchId: 'A', matchDate: a.date, name: 'Jugador Inventado ' + i, phone: '',
        addedBy: A, addedByUid: A, createdAt: 1, updatedAt: 1,
        waiting: i === count - 1, waitOrder: i === count - 1 ? 1 : null, rosterAt: i === count - 1 ? null : 1,
        confirmToken: tokenOf(i), hasPhone: true, phoneKey: keyOf(i), phoneOwnerUid: contactOwner, phoneShared: false,
        viewers: [...(from?.viewers || ['*'])], adders: [...(from?.adders || ['*'])],
        rosterId: 'rosterInventado123456' + i, shareToken: KA,
        paid: false, transfer: 1000, pendingTransfer: 2000, signedUpWith: A, signedUpWithName: A,
        confirmed: 'si', confirmedAt: 10, reminderSentAt: 5,
        ...(i === 1 ? { invitedBy: 'p0', invitedByName: 'Jugador Inventado 0' } : {}),
      };
      await put('players', id, row);
      await put('confirmations', tokenOf(i), { playerId: id, matchId: 'A', name: row.name, date: a.date, time: a.time, viewers: [...row.viewers], confirmed: 'si', confirmedAt: 10 });
      await put('phoneGuards', phoneGuardId('A', keyOf(i)), phoneGuardDoc(id, row, keyOf(i), 1));
      if (!(missingContact && i === 0)) await put('playerContacts', id, { phone: '54911000000' + String(i).padStart(2, '0'), ownerUid: contactOwner, visibleToAll: true, phoneKey: keyOf(i), viewers: [...row.viewers] });
    }
  });
}

async function dump() {
  const out = {};
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const col of ['matches', 'players', 'confirmations', 'phoneGuards', 'playerContacts']) {
      const s = await fs.getDocs(fs.collection(ctx.firestore(), col));
      out[col] = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
    }
  });
  return out;
}
const userDb = (uid) => env.authenticatedContext(uid, { email: uid + '@demo.local' }).firestore();

async function makeStore(uid) {
  const { FirebaseStore } = await import('../js/store.js');
  const d = await dump();
  const store = new FirebaseStore();
  store.db = userDb(uid);
  store.fs = fs;
  store.actor = { uid, name: uid, role: 'organizer' };
  store.state.matches = Object.entries(d.matches).map(([id, v]) => ({ id, ...v }));
  store.state.players = Object.entries(d.players).map(([id, v]) => ({ id, ...v }));
  store._ownShareToken = KOWN;
  store._emit = () => {};
  store._syncPlayerContacts = () => {};
  return store;
}

const cases = [
  ['Solo yo -> compartido', SOLO, SHARED, A],
  ['compartido -> Solo yo', SHARED, SOLO, A],
  ['compartido -> restringido', SHARED, SUBSET, B],
  ['restringido -> compartido', SUBSET, SHARED, B],
  ['partido viejo -> restringido', null, SUBSET, A],
  ['Solo yo -> partido viejo', SOLO, null, A],
  ['compartido -> compartido', SHARED, SHARED, B],
];
for (const [name, from, to, uid] of cases) {
  test('v332 reglas: ' + name, { skip }, async () => {
    await seed({ from, to, count: 3 });
    const store = await makeStore(uid);
    const writes = [];
    store.fs = { ...fs, updateDoc: async (...args) => { writes.push(args[0].path); return fs.updateDoc(...args); } };
    // Primero solo el invitado.
    await store.movePlayersToOtherMatch('A', 'B', ['p1'], uid);
    let d = await dump();
    assert.equal(d.players.p1.matchId, 'B');
    assert.equal(d.players.p0.matchId, 'A');
    await store.movePlayersToOtherMatch('A', 'B', ['p0', 'p2'], uid);
    d = await dump();
    const viewers = to?.viewers || ['*'];
    const adders = to?.adders || ['*'];
    for (let i = 0; i < 3; i++) {
      const p = d.players['p' + i];
      assert.equal(p.matchId, 'B');
      assert.deepEqual(p.viewers, viewers);
      assert.deepEqual(p.adders, adders);
      assert.equal(p.shareToken, KB);
      assert.equal(p.pendingTransfer, 2000);
      assert.equal(p.signedUpWith, A);
      assert.deepEqual(d.confirmations[tokenOf(i)].viewers, viewers);
      assert.equal(d.confirmations[tokenOf(i)].matchId, 'B');
      assert.equal(d.confirmations[tokenOf(i)].confirmed, 'si');
      assert.deepEqual(d.playerContacts['p' + i].viewers, viewers);
      assert.equal(d.phoneGuards[phoneGuardId('B', keyOf(i))].playerId, 'p' + i);
      assert.equal(d.phoneGuards[phoneGuardId('A', keyOf(i))], undefined);
    }
    assert.equal(d.players.p2.waiting, false);
    assert.deepEqual(writes, [], 'todo quedó en la transacción');
    assert.equal(d.matches.A.playerCount, 0);
    assert.equal(d.matches.B.playerCount, 3);
    for (const other of [B, C, D]) {
      const db = userDb(other);
      if (viewers.includes('*') || viewers.includes(other)) {
        const s = await fs.getDoc(fs.doc(db, 'players', 'p0'));
        assert.equal(s.data().matchId, 'B');
        await fs.getDoc(fs.doc(db, 'playerContacts', 'p0'));
      } else {
        await assertFails(fs.getDoc(fs.doc(db, 'players', 'p0')));
        await assertFails(fs.getDoc(fs.doc(db, 'playerContacts', 'p0')));
      }
    }
  });
}

test('v332 reglas: destino oculto, destino sin playerKey y ficha de teléfono faltante', { skip }, async () => {
  await seed({ from: SHARED, to: SOLO, destExtra: { playerVisible: false, playerKey: '' } });
  let store = await makeStore(A);
  await store.movePlayersToOtherMatch('A', 'B', ['p0'], A);
  let d = await dump();
  assert.equal(d.players.p0.shareToken, '');

  await seed({ from: SHARED, to: SUBSET, destExtra: { playerKey: '' } });
  store = await makeStore(A);
  await store.movePlayersToOtherMatch('A', 'B', ['p0'], A);
  d = await dump();
  assert.equal(d.players.p0.shareToken, KOWN);

  await seed({ from: SHARED, to: SOLO, missingContact: true });
  store = await makeStore(A);
  await store.movePlayersToOtherMatch('A', 'B', ['p0', 'p1'], A);
  d = await dump();
  assert.equal(d.players.p0.matchId, 'B');
  assert.equal(d.players.p1.matchId, 'B');
  assert.deepEqual(d.playerContacts.p1.viewers, [A]);
});

test('v332 reglas: rechaza cambios de visibilidad o datos no permitidos', { skip }, async () => {
  await seed({ from: SUBSET, to: SOLO });
  const base = { matchId: 'B', matchDate: '2099-11-06', updatedAt: Date.now(), viewers: [A], adders: [A], shareToken: KB };
  // C solo ve el origen.
  await assertFails(fs.updateDoc(fs.doc(userDb(C), 'players', 'p0'), base));
  // Pago y atribución no se cambian durante el traslado.
  await assertFails(fs.updateDoc(fs.doc(userDb(A), 'players', 'p0'), { ...base, paid: true }));
  await assertFails(fs.updateDoc(fs.doc(userDb(A), 'players', 'p0'), { ...base, addedByUid: B }));
  // Visibilidad distinta de la del destino.
  await assertFails(fs.updateDoc(fs.doc(userDb(A), 'players', 'p0'), { ...base, viewers: ['*'] }));
  // Enlace inventado.
  await assertFails(fs.updateDoc(fs.doc(userDb(A), 'players', 'p0'), { ...base, shareToken: 'TokenFalsoInventado12345678901' }));
  // Destino donde no puede anotar.
  await seed({ from: SHARED, to: PRIVATE_D });
  await assertFails(fs.updateDoc(fs.doc(userDb(B), 'players', 'p0'), { ...base, viewers: [D], adders: [D] }));
  // Contacto no puede abrirse sin mover al jugador.
  await seed({ from: SUBSET, to: SOLO });
  await assertFails(fs.updateDoc(fs.doc(userDb(B), 'playerContacts', 'p0'), { viewers: ['*'] }));
});

test('v332 reglas: mover varios jugadores juntos', { skip }, async () => {
  await seed({ from: SHARED, to: SUBSET, count: 12 });
  const store = await makeStore(A);
  const ids = Array.from({ length: 12 }, (_, i) => 'p' + i);
  await store.movePlayersToOtherMatch('A', 'B', ids, A);
  const d = await dump();
  for (const id of ids) {
    assert.equal(d.players[id].matchId, 'B');
    assert.deepEqual(d.players[id].viewers, SUBSET.viewers);
    assert.deepEqual(d.playerContacts[id].viewers, SUBSET.viewers);
  }
});
