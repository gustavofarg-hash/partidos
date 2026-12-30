// v342: origen y apodo en el libro de invitados, compatible con v341.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skip = !process.env.FIRESTORE_EMULATOR_HOST ? 'sin emulador de Firestore' : false;
const R = 'FichaPruebaV34200001';
const ORG = 'orgV342aaaaaaaaaaaa';
const OTHER = 'orgV342bbbbbbbbbbbb';
const SHARE = 'tokenV342abcdefghijklmn';
const BID = R + '__' + ORG;
const DAY = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
const MATCH = DAY + '_2100';
const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const OLD = RULES.replaceAll(", 'org', 'typed'", '')
  .replaceAll('          && gbMeta(request.resource.data)\n', '')
  .replace("          && (!('org' in request.resource.data) || (resource != null && request.resource.data.org == resource.data.get('org', {})))\n", '');

async function setup(rules = RULES) {
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const F = await import('firebase/firestore');
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-invitados-v342', firestore: { rules, host, port: Number(port) } });
  await env.clearFirestore();
  const raw = async (fn) => { let o; await env.withSecurityRulesDisabled(async (c) => { o = await fn(c.firestore()); }); return o; };
  const put = (c, id, d) => raw((db) => F.setDoc(F.doc(db, c, id), d));
  const peek = (c, id) => raw(async (db) => { const s = await F.getDoc(F.doc(db, c, id)); return s.exists() ? s.data() : null; });
  for (const u of [ORG, OTHER]) await put('users', u, { role: 'organizer', name: 'Pablo', email: u + '@demo.local', active: true, createdAt: 1 });
  await put('roster', R, { name: 'Mario Prueba', holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
  await put('shareTokens', SHARE, { uid: ORG, name: 'Pablo', createdAt: 1 });
  await put('matches', MATCH, { date: DAY, time: '21:00', venueName: 'Polideportivo Ejemplo', capacity: 22, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true });
  await put('settings', 'signup', { maxMoves: 50, windowMinutes: 30 });
  const org = env.authenticatedContext(ORG, { email: ORG + '@demo.local' }).firestore();
  const other = env.authenticatedContext(OTHER, { email: OTHER + '@demo.local' }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const store = async (db, guest) => {
    const { FirebaseStore } = await import('../js/store.js');
    const s = new FirebaseStore();
    s.fs = F; s.db = db;
    if (guest) { s._guest = true; s._guestRosterId = R; s._linkKey = ''; s._shareToken = SHARE; s.actor = null; }
    else s.actor = { uid: ORG, name: 'Pablo', role: 'organizer' };
    s._appendLogs = async () => {}; s._writeSignupPing = async () => {}; s._emit = () => {};
    s.refreshDue = async () => {}; s.refreshDueAfterExit = async () => {}; s._syncConfirmGroup = async () => {};
    s._playerLinkToken = async () => SHARE;
    const load = () => raw(async (d) => {
      s.state.players = (await F.getDocs(F.collection(d, 'players'))).docs.map((x) => ({ id: x.id, ...x.data() })).filter((x) => !guest || !x.invitedBy);
      s.state.matches = (await F.getDocs(F.collection(d, 'matches'))).docs.map((x) => ({ id: x.id, ...x.data() }));
    });
    s.refresh = load;
    await load();
    Object.assign(s.state, { roster: [{ id: R, name: 'Mario Prueba', holders: [ORG] }], playersReady: true, rosterReady: true, rosterLocks: {} });
    return s;
  };
  return { env, F, put, peek, org, other, anon, store };
}
const mem = () => { const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; return m; };
async function seedOld(put) {
  const base = { matchId: '2026-01-01_2000', matchDate: '2026-01-01', addedByUid: ORG, signedUpWith: ORG, viewers: ['*'], adders: ['*'], createdAt: 100 };
  await put('players', 'oldHost', { ...base, name: 'Mario Prueba', rosterId: R });
  await put('players', 'oldGuest', { ...base, name: 'Juan Gómez', shortName: 'Toto', invitedBy: 'oldHost', createdAt: 101 });
  await put('selfGuestBooks', BID, { rosterId: R, organizerUid: ORG, shareToken: SHARE, names: ['Juan Gómez'], updatedAt: 1 });
}
const join = (s) => s.selfGuestJoin(s.state.matches.find((m) => m.id === MATCH), { id: R, name: 'Mario Prueba' }, ['Juan Gómez', 'Nico Sosa'], { organizer: { uid: ORG, name: 'Pablo', token: SHARE }, typed: ['Nico Sosa'] });

test('v342: reglas de org y typed', { skip }, async () => {
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { env, F, org, other, anon } = await setup();
  const ref = (db) => F.doc(db, 'selfGuestBooks', BID);
  const body = { rosterId: R, organizerUid: ORG, shareToken: SHARE, names: ['Juan Gómez'], updatedAt: 1 };
  const meta = { org: { 'Juan Gómez': 'Toto' } };
  await assertFails(F.setDoc(ref(anon), { ...body, ...meta }));
  await assertSucceeds(F.setDoc(ref(anon), { ...body, typed: ['Juan Gómez'] }));
  await assertSucceeds(F.setDoc(ref(org), { ...body, ...meta, typed: [] }));
  await assertFails(F.setDoc(ref(other), { ...body, ...meta }));
  await assertFails(F.setDoc(ref(org), { ...body, org: ['x'] }));
  await assertFails(F.setDoc(ref(org), { ...body, org: Object.fromEntries(Array.from({ length: 41 }, (_, i) => ['N' + i, ''])) }));
  await assertFails(F.setDoc(ref(org), { ...body, typed: Array.from({ length: 41 }, (_, i) => 'N' + i) }));
  await assertSucceeds(F.setDoc(ref(anon), { ...body, ...meta, names: ['Nico Sosa', 'Juan Gómez'], typed: ['Nico Sosa'] }));
  await assertFails(F.setDoc(ref(anon), { ...body, org: { 'Juan Gómez': 'Otro' } }));
  await assertFails(F.setDoc(ref(anon), { ...body, org: { 'Juan Gómez': 'Toto', 'Juan Pérez': '' } }));
  await assertFails(F.setDoc(ref(anon), { ...body, typed: 'Nico' }));
  await assertFails(F.setDoc(ref(anon), { ...body, ...meta, shareToken: 'otroTokenQueNoExiste123' }));
  // Escrituras con la forma de v341.
  await assertSucceeds(F.setDoc(ref(anon), { ...body, names: ['Leo', 'Juan Gómez'] }));
  await assertSucceeds(F.setDoc(ref(org), { ...body, ...meta }));
  await assertSucceeds(F.setDoc(ref(org), { ...body, shareToken: '' }));
  await assertFails(F.getDocs(F.collection(anon, 'selfGuestBooks')));
  await env.cleanup();
});

test('v342: cliente nuevo con reglas nuevas', { skip }, async () => {
  mem();
  const { env, put, peek, org, anon, store } = await setup();
  await seedOld(put);
  const o = await store(org, false);
  await o.syncGuestBooks();
  assert.deepEqual((await peek('selfGuestBooks', BID)).org, { 'Juan Gómez': 'Toto' });
  const s = await store(anon, true);
  await join(s);
  const b = await peek('selfGuestBooks', BID);
  assert.deepEqual(b.names, ['Juan Gómez', 'Nico Sosa']);
  assert.deepEqual(b.org, { 'Juan Gómez': 'Toto' });
  assert.deepEqual(b.typed, ['Nico Sosa']);
  const seen = await s.loadSelfGuests(R, ORG);
  assert.deepEqual({ org: seen.meta.org, typed: seen.meta.typed }, { org: { 'Juan Gómez': 'Toto' }, typed: ['Nico Sosa'] });
  assert.deepEqual(seen.guests.map((g) => g.name).sort(), ['Juan Gómez', 'Nico Sosa']);
  await env.cleanup();
});

test('v342: cliente nuevo con reglas de v341 guarda como v341', { skip }, async () => {
  assert.ok(!OLD.includes("'org', 'typed'") && !OLD.includes('gbMeta(request'));
  mem();
  const { env, put, peek, org, anon, store } = await setup(OLD);
  await seedOld(put);
  const o = await store(org, false);
  await o.syncGuestBooks();
  assert.equal(o._gbMetaOff, true);
  assert.deepEqual((await peek('selfGuestBooks', BID)).names, ['Juan Gómez']);
  const s = await store(anon, true);
  await join(s);
  const b = await peek('selfGuestBooks', BID);
  assert.deepEqual(b.names, ['Juan Gómez', 'Nico Sosa']);
  assert.equal(b.org, undefined);
  assert.equal(b.typed, undefined);
  await env.cleanup();
});
