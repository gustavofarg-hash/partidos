// v344: reglas de rosterFriends, friends/taken en selfGuestBooks y rosterId en invitados vinculados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skip = !process.env.FIRESTORE_EMULATOR_HOST ? 'sin emulador de Firestore' : false;
const DANTE = 'FichaDanteV344000001';
const NAHUEL = 'FichaNahuelV34400002';
const AJENO = 'FichaAjenoV344000003';
const ORG = 'orgV344aaaaaaaaaaaa';
const OTHER = 'orgV344bbbbbbbbbbbb';
const SHARE = 'tokenV344abcdefghijklmn';
const BID = DANTE + '__' + ORG;
const DAY = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
const MATCH = DAY + '_2000';
const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

async function setup() {
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const F = await import('firebase/firestore');
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-amigos-v344', firestore: { rules: RULES, host, port: Number(port) } });
  await env.clearFirestore();
  const raw = async (fn) => { let o; await env.withSecurityRulesDisabled(async (c) => { o = await fn(c.firestore()); }); return o; };
  const put = (c, id, d) => raw((db) => F.setDoc(F.doc(db, c, id), d));
  const peek = (c, id) => raw(async (db) => { const s = await F.getDoc(F.doc(db, c, id)); return s.exists() ? s.data() : null; });
  for (const u of [ORG, OTHER]) await put('users', u, { role: 'organizer', name: 'Pablo', email: u + '@demo.local', active: true, createdAt: 1 });
  for (const [id, name] of [[DANTE, 'Dante Ferreyra'], [NAHUEL, 'Nahuel Acosta'], [AJENO, 'Otro Jugador']]) {
    await put('roster', id, { name, holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
  }
  await put('shareTokens', SHARE, { uid: ORG, name: 'Pablo', createdAt: 1 });
  await put('matches', MATCH, { date: DAY, time: '20:00', venueName: 'Polideportivo Ejemplo', capacity: 14, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true });
  await put('settings', 'signup', { maxMoves: 50, windowMinutes: 30 });
  const org = env.authenticatedContext(ORG, { email: ORG + '@demo.local' }).firestore();
  const other = env.authenticatedContext(OTHER, { email: OTHER + '@demo.local' }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  return { env, F, put, peek, org, other, anon };
}

test('v344: rosterFriends solo legible y editable por su organizador', { skip }, async () => {
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { env, F, org, other, anon } = await setup();
  const docOrg = { ownerUid: ORG, lists: { [DANTE]: [NAHUEL], [NAHUEL]: [DANTE] }, updatedAt: 1 };
  await assertSucceeds(F.setDoc(F.doc(org, 'rosterFriends', ORG), docOrg));
  await assertSucceeds(F.getDoc(F.doc(org, 'rosterFriends', ORG)));
  await assertFails(F.getDoc(F.doc(other, 'rosterFriends', ORG)));
  await assertFails(F.setDoc(F.doc(other, 'rosterFriends', ORG), docOrg));
  await assertFails(F.getDoc(F.doc(anon, 'rosterFriends', ORG)));
  await assertFails(F.setDoc(F.doc(anon, 'rosterFriends', ORG), docOrg));
  await assertFails(F.setDoc(F.doc(org, 'rosterFriends', ORG), { ...docOrg, extra: 1 }));
  await assertFails(F.setDoc(F.doc(org, 'rosterFriends', OTHER), { ownerUid: OTHER, lists: {}, updatedAt: 1 }));
  await env.cleanup();
});

test('v344: selfGuestBooks friends/taken y compatibilidad v343', { skip }, async () => {
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { env, F, org, other, anon } = await setup();
  const ref = (db) => F.doc(db, 'selfGuestBooks', BID);
  const base = { rosterId: DANTE, organizerUid: ORG, shareToken: SHARE, names: ['Elio'], updatedAt: 1 };
  const pub = { friends: { [NAHUEL]: { n: 'Nahuel Acosta', k: 'Nahuel' } }, taken: { [MATCH]: [NAHUEL] } };

  await assertFails(F.setDoc(ref(anon), { ...base, ...pub }));
  await assertSucceeds(F.setDoc(ref(org), { ...base, ...pub }));
  await assertFails(F.setDoc(ref(other), { ...base, ...pub }));
  await assertSucceeds(F.getDoc(ref(anon)));
  await assertSucceeds(F.setDoc(ref(anon), { ...base, ...pub, names: ['Pepe', 'Elio'], typed: ['Pepe'] }));
  await assertFails(F.setDoc(ref(anon), { ...base, ...pub, friends: { [AJENO]: { n: 'Otro Jugador' } } }));
  await assertFails(F.setDoc(ref(anon), { ...base, ...pub, taken: {} }));
  await assertSucceeds(F.setDoc(ref(anon), { ...base, names: ['Leo', 'Elio'] }));
  await env.cleanup();
});

test('v344: invitado vinculado solo puede usar un rosterId de friends', { skip }, async () => {
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { env, F, put, peek, anon } = await setup();
  await put('selfGuestBooks', BID, {
    rosterId: DANTE, organizerUid: ORG, shareToken: SHARE, names: [], updatedAt: 1,
    friends: { [NAHUEL]: { n: 'Nahuel Acosta', k: 'Nahuel' } },
  });
  const { FirebaseStore } = await import('../js/store.js');
  const s = new FirebaseStore();
  s.fs = F; s.db = anon;
  s._guest = true; s._guestRosterId = DANTE; s._linkKey = ''; s._shareToken = SHARE; s.actor = null;
  s._appendLogs = async () => {}; s._writeSignupPing = async () => {}; s._emit = () => {};
  s.refreshDue = async () => {}; s.refreshDueAfterExit = async () => {}; s._syncConfirmGroup = async () => {};
  s._playerLinkToken = async () => SHARE;
  s.state.players = [];
  s.state.matches = [{ id: MATCH, ...(await peek('matches', MATCH)) }];

  await assertSucceeds(s.selfGuestJoin(
    s.state.matches[0], { id: DANTE, name: 'Dante Ferreyra' }, ['Nahuel Acosta'],
    { organizer: { uid: ORG, name: 'Pablo', token: SHARE }, typed: [], links: [NAHUEL] },
  ));
  const row = await peek('players', MATCH + '__' + DANTE + '__g1');
  assert.equal(row.rosterId, NAHUEL);
  assert.equal(row.phone, '');

  const batch = F.writeBatch(anon);
  const gid = MATCH + '__' + DANTE;
  const at = F.serverTimestamp();
  batch.set(F.doc(anon, 'players', gid + '__g2'), {
    ...row, guestSlot: 2, sgI: 0, sgAt: at, rosterId: AJENO, name: 'Otro Jugador',
  });
  await assertFails(batch.commit());
  await env.cleanup();
});
