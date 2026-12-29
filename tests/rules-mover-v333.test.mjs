// v333: intercambiar cambia la visibilidad y cada pase queda en el Registro sin mostrar partidos privados.
// FIRESTORE_EMULATOR_HOST=127.0.0.1:8181 node --test tests/rules-mover-v333.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { phoneGuardId, phoneGuardDoc } from '../js/phone-guard.js';
import { canSeeLog } from '../js/log.js';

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
    projectId: 'demo-mover-v333',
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
    for (const col of ['matches', 'players', 'confirmations', 'phoneGuards', 'playerContacts', 'log']) {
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


const CASES = [
  ['compartido y Solo yo', SHARED, SOLO, A],
  ['Solo yo y compartido', SOLO, SHARED, A],
  ['dos grupos distintos', SUBSET, { solo: false, viewers: [A, D], adders: [A, D], createdByUid: A }, A],
  ['dos partidos compartidos', SHARED, SHARED, B],
];

function canSee(acc, uid) { return acc.viewers.includes('*') || acc.viewers.includes(uid); }
async function logsOf(uid) {
  const s = await fs.getDocs(fs.query(fs.collection(userDb(uid), 'log'), fs.where('editors', 'array-contains', uid)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => canSeeLog(e, uid));
}
async function setup(from, to, uid, opts = {}) {
  await seed({ from, to, count: 2, ...opts });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    if (opts.swap) await fs.updateDoc(fs.doc(db, 'matches', 'B'), { date: '2099-11-05', time: '19:00', court: '', playerCount: 1 });
    else await fs.updateDoc(fs.doc(db, 'matches', 'B'), { court: '' });
    await fs.updateDoc(fs.doc(db, 'matches', 'A'), { court: '7' });
    // Dos titulares para intercambiar.
    await fs.updateDoc(fs.doc(db, 'players', 'p1'), { waiting: false, waitOrder: null, rosterAt: 1 });
    if (opts.swap) {
      const p = (await fs.getDoc(fs.doc(db, 'players', 'p1'))).data();
      await fs.deleteDoc(fs.doc(db, 'phoneGuards', phoneGuardId('A', keyOf(1))));
      await fs.updateDoc(fs.doc(db, 'players', 'p1'), { matchId: 'B', matchDate: '2099-11-05', viewers: [...to.viewers], adders: [...to.adders], shareToken: KB });
      await fs.updateDoc(fs.doc(db, 'confirmations', tokenOf(1)), { matchId: 'B', viewers: [...to.viewers] });
      await fs.updateDoc(fs.doc(db, 'playerContacts', 'p1'), { viewers: [...to.viewers] });
      await fs.setDoc(fs.doc(db, 'phoneGuards', phoneGuardId('B', keyOf(1))), phoneGuardDoc('p1', { ...p, matchId: 'B' }, keyOf(1), 1));
    }
  });
  const store = await makeStore(uid);
  store.setLogStaff([A, B, C, D].map((id) => ({ uid: id, role: 'organizer', active: true })));
  return store;
}

async function checkPrivacyAndReads(from, to, uid) {
  const all = (await dump()).log;
  for (const other of [A, B, C, D]) {
    if (other === uid) continue;
    for (const id of ['p0', 'p1']) {
      const p = (await dump()).players[id];
      const acc = p.matchId === 'A' ? from : to;
      if (canSee(acc, other)) {
        await fs.getDoc(fs.doc(userDb(other), 'players', id));
        await fs.getDoc(fs.doc(userDb(other), 'playerContacts', id));
      } else {
        await assertFails(fs.getDoc(fs.doc(userDb(other), 'players', id)));
        await assertFails(fs.getDoc(fs.doc(userDb(other), 'playerContacts', id)));
      }
    }
    const visible = (await logsOf(other)).filter((e) => canSeeLog(e, other));
    for (const [id, entry] of Object.entries(all)) {
      if (entry.editors.includes(other)) await fs.getDoc(fs.doc(userDb(other), 'log', id));
      else await assertFails(fs.getDoc(fs.doc(userDb(other), 'log', id)));
    }
    for (const e of visible) {
      const raw = JSON.stringify(e);
      if (!canSee(from, other)) {
        assert.equal(e.matchId, 'B');
        assert.ok(!raw.includes('C7'), raw);
      }
      if (!canSee(to, other)) {
        assert.equal(e.matchId, 'A');
      }
      if (!(canSee(from, other) && canSee(to, other))) assert.ok(!e.detail.includes('pasó'), raw);
    }
  }
}

for (const [name, from, to, uid] of CASES) {
  test('v333 reglas: intercambiar, ' + name, { skip }, async () => {
    const store = await setup(from, to, uid, { swap: true });
    await store.movePlayersBetweenMatches([{ id: 'p0', to: 'B' }, { id: 'p1', to: 'A' }], uid);
    const d = await dump();
    for (const [i, dest, acc, key] of [[0, 'B', to, KB], [1, 'A', from, KA]]) {
      const p = d.players['p' + i];
      assert.equal(p.matchId, dest);
      assert.deepEqual(p.viewers, acc.viewers);
      assert.deepEqual(p.adders, acc.adders);
      assert.equal(p.shareToken, key);
      assert.equal(p.pendingTransfer, 2000);
      assert.deepEqual(d.confirmations[tokenOf(i)].viewers, acc.viewers);
      assert.deepEqual(d.playerContacts['p' + i].viewers, acc.viewers);
      assert.equal(d.phoneGuards[phoneGuardId(dest, keyOf(i))].playerId, 'p' + i);
    }
    const own = await logsOf(uid);
    assert.equal(own.length, 2, 'quien ve los dos partidos recibe una línea por jugador');
    for (const e of own) {
      assert.ok(e.detail.startsWith('pasó del '));
      assert.equal(e.actorUid, uid);
      assert.equal(e.actorName, uid);
    }
    if (uid === A && !canSee(from, C) && !canSee(to, C)) assert.equal((await logsOf(C)).length, 0);
    await checkPrivacyAndReads(from, to, uid);
  });

  test('v333 reglas: mover y registrar según quién ve cada partido, ' + name, { skip }, async () => {
    const store = await setup(from, to, uid);
    await store.movePlayersToOtherMatch('A', 'B', ['p0', 'p1'], uid);
    const all = Object.values((await dump()).log);
    const own = await logsOf(uid);
    assert.equal(own.length, 2);
    assert.ok(own.every((e) => e.detail === 'pasó del Jueves 05/11 19:00 C7 al Viernes 06/11 20:00' && e.actorUid === uid));
    for (const other of [A, B, C, D].filter((x) => x !== uid)) {
      const rows = await logsOf(other);
      const expected = canSee(from, other) || canSee(to, other) ? 2 : 0;
      assert.equal(rows.length, expected, 'líneas para ' + other);
      for (const e of rows) {
        if (canSee(from, other) && canSee(to, other)) assert.ok(e.detail.startsWith('pasó del '));
        else if (canSee(from, other)) assert.equal(e.detail, 'salió del Jueves 05/11 19:00 C7');
        else assert.equal(e.detail, 'entró al Viernes 06/11 20:00');
      }
    }
    assert.ok(all.length >= 2);
    await checkPrivacyAndReads(from, to, uid);
  });
}

test('v333 reglas: intercambio con ficha de teléfono faltante se registra una sola vez', { skip }, async () => {
  const store = await setup(SHARED, SOLO, A, { swap: true, missingContact: true });
  await store.movePlayersBetweenMatches([{ id: 'p0', to: 'B' }, { id: 'p1', to: 'A' }], A);
  const d = await dump();
  assert.deepEqual(d.players.p0.viewers, [A]);
  assert.deepEqual(d.playerContacts.p1.viewers, ['*']);
  assert.equal((await logsOf(A)).length, 2);
  assert.equal((await logsOf(B)).length, 2);
});

test('v333 reglas: un movimiento o intercambio rechazado no deja registro', { skip }, async () => {
  let store = await setup(SHARED, SOLO, A);
  // B puede ver el origen compartido pero no anotar en el destino Solo yo.
  const other = await makeStore(B);
  other.setLogStaff([A, B, C, D].map((id) => ({ uid: id, role: 'organizer', active: true })));
  await assert.rejects(() => other.movePlayersToOtherMatch('A', 'B', ['p0'], B));
  assert.deepEqual((await dump()).log, {});

  store = await setup(SHARED, SOLO, A, { swap: true });
  await assert.rejects(() => store.movePlayersBetweenMatches([{ id: 'p0', to: 'A' }], A));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fs.updateDoc(fs.doc(ctx.firestore(), 'matches', 'B'), { cancelled: true });
  });
  await assert.rejects(() => store.movePlayersBetweenMatches([{ id: 'p0', to: 'B' }, { id: 'p1', to: 'A' }], A));
  assert.deepEqual((await dump()).log, {});
});
