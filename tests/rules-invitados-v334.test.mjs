// v334: invitados desde el Autoservicio (sin sesión). Reglas de firestore.rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROSTER = 'NZpoLFKUUh044kfNGSmR';
const ROSTER2 = 'OtroJugadorFicha0002';
const MATCH = '2026-12-30_2100';
const SHARE = 'abcdefghijklmnopqrstuvwx';
const ORG = 'orgPabloUid12345678';
const HOST = MATCH + '__' + ROSTER;
const HOST2 = MATCH + '__' + ROSTER2;
const skip = !process.env.FIRESTORE_EMULATOR_HOST ? 'sin emulador de Firestore' : false;

async function fs() { return import('firebase/firestore'); }
async function rt() { return import('@firebase/rules-unit-testing'); }

async function setup({ capacity = 22, playerCount = 0 } = {}) {
  const { initializeTestEnvironment } = await rt();
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({
    projectId: 'demo-invitados-v334',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  await env.clearFirestore();
  const { doc, setDoc } = await fs();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', ORG), { role: 'organizer', name: 'Pablo', email: 'pablo@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'roster', ROSTER), { name: 'Juan Prueba', holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'roster', ROSTER2), { name: 'Otro Prueba', holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'matches', MATCH), { date: '2026-12-30', time: '21:00', venueName: 'Polideportivo Ejemplo', capacity, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount, playerVisible: true });
    await setDoc(doc(db, 'shareTokens', SHARE), { uid: ORG, name: 'Pablo', createdAt: 1 });
    await setDoc(doc(db, 'settings', 'signup'), { maxMoves: 50, windowMinutes: 30 });
  });
  return env;
}
const raw = async (env, fn) => { let out; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); }); return out; };
const peek = async (env, col, id) => raw(env, async (db) => { const { doc, getDoc } = await fs(); const s = await getDoc(doc(db, col, id)); return s.exists() ? s.data() : null; });
const put = async (env, col, id, data) => raw(env, async (db) => { const { doc, setDoc } = await fs(); await setDoc(doc(db, col, id), data); });
const patch = async (env, col, id, data) => raw(env, async (db) => { const { doc, updateDoc } = await fs(); await updateDoc(doc(db, col, id), data); });

function hostRow(rosterId = ROSTER, extra = {}) {
  const now = Date.now();
  return {
    matchId: MATCH, matchDate: '2026-12-30', name: rosterId === ROSTER ? 'Juan Prueba' : 'Otro Prueba', rosterId,
    selfSignup: true, waiting: false, waitOrder: null, tentative: true, tentativeAt: now, rosterAt: now,
    addedByUid: ORG, addedBy: 'Pablo', signedUpWith: ORG, signedUpWithName: 'Pablo', shareToken: SHARE,
    createdAt: now, updatedAt: now, phone: '', hasPhone: false, phoneKey: '', phoneOwnerUid: '', phoneShared: false,
    confirmToken: 'confirmTokenValue1234', viewers: ['*'], adders: ['*'], ...extra,
  };
}
function guestRow(slot, i, { rosterId = ROSTER, hostId = MATCH + '__' + rosterId, wait = false, at, extra = {} }) {
  const now = Date.now();
  return {
    matchId: MATCH, matchDate: '2026-12-30', name: 'Invitado' + slot, selfSignup: true, selfGuest: true, guestSlot: slot,
    hostRosterId: rosterId, invitedBy: hostId, invitedByName: rosterId === ROSTER ? 'Juan Prueba' : 'Otro Prueba',
    waiting: wait, waitOrder: wait ? i + 1 : null, tentative: !wait, tentativeAt: wait ? null : now, rosterAt: wait ? null : now,
    addedByUid: ORG, addedBy: 'Pablo', signedUpWith: ORG, signedUpWithName: 'Pablo', shareToken: SHARE,
    createdAt: now, updatedAt: now, phone: '', hasPhone: false, phoneKey: '', phoneOwnerUid: '', phoneShared: false,
    confirmToken: 'confirmTokenGuest1234', viewers: ['*'], adders: ['*'], sgAt: at, sgI: i, ...extra,
  };
}
async function charge(anon, rosterId = ROSTER, lastId = MATCH + '__' + rosterId) {
  const { doc, runTransaction, serverTimestamp, getDoc } = await fs();
  const ref = doc(anon, 'signupRates', rosterId);
  await runTransaction(anon, async (tx) => {
    const snap = await tx.get(ref);
    const prev = snap.exists() ? snap.data() : null;
    tx.set(ref, { windowStart: prev ? prev.windowStart : serverTimestamp(), count: prev ? prev.count + 1 : 1, lastId });
  });
  return (await getDoc(ref)).data();
}
function group(over) {
  return { matchId: MATCH, rosterId: ROSTER, hostId: HOST, ids: [], op: 'add', chg: [], delta: 0, wait: false, brake: false, answered: false, shareToken: SHARE, organizerUid: ORG, ...over };
}
// Alta de invitados. slots: números de lugar.
async function add(env, anon, slots, o = {}) {
  const { doc, writeBatch, increment, serverTimestamp } = await fs();
  const rosterId = o.rosterId || ROSTER;
  const gid = MATCH + '__' + rosterId;
  const hostId = o.hostId || gid;
  const rate = o.rate || await charge(anon, o.rateRoster || rosterId, hostId);
  const prev = await peek(env, 'selfGuestGroups', gid);
  const old = prev?.ids || [];
  const chg = slots.map((s) => gid + '__g' + s);
  const wait = o.wait === true;
  const delta = chg.length + (o.withHost ? 1 : 0);
  const at = serverTimestamp();
  const b = writeBatch(anon);
  if (o.withHost) b.set(doc(anon, 'players', hostId), hostRow(rosterId, wait ? { waiting: true, tentative: false, waitOrder: 1, tentativeAt: null, rosterAt: null } : {}));
  slots.forEach((s, i) => {
    if (o.skipRow === i) return;
    b.set(doc(anon, 'players', chg[i]), guestRow(s, i, { rosterId, hostId, wait, at, extra: o.guest || {} }));
  });
  b.set(doc(anon, 'selfGuestGroups', gid), group({ rosterId, hostId, ids: [...old, ...chg], op: 'add', chg, delta, wait, answered: prev?.answered === true, at, rateAt: rate.windowStart, rateN: rate.count, ...(o.group || {}) }));
  const inc = o.count === undefined ? delta : o.count;
  if (inc !== null) b.update(doc(anon, 'matches', MATCH), { playerCount: increment(inc), updatedAt: Date.now(), lastSelfAction: o.tag || 'sg:' + gid });
  b.set(doc(anon, 'selfGuestLeads', gid), { at, pid: chg[0] });
  if (o.extra) o.extra(b, doc);
  return b.commit();
}
async function remove(env, anon, ids, o = {}) {
  const { doc, writeBatch, increment, serverTimestamp } = await fs();
  const gid = HOST;
  const prev = await peek(env, 'selfGuestGroups', gid);
  const rate = o.rate || await charge(anon, ROSTER, prev.hostId);
  const left = prev.ids.filter((id) => !ids.includes(id));
  const leave = o.leave === true;
  const delta = -ids.length - (leave ? 1 : 0);
  const b = writeBatch(anon);
  for (const id of o.rows || ids) b.delete(doc(anon, 'players', id));
  if (leave) { b.delete(doc(anon, 'players', prev.hostId)); b.set(doc(anon, 'selfGuestExits', gid), { at: serverTimestamp() }); }
  const brake = prev.brake || (prev.answered && prev.ids.length > 0 && left.length === 0);
  b.set(doc(anon, 'selfGuestGroups', gid), group({ ...prev, ids: left, op: leave ? 'leave' : 'drop', chg: ids, delta, wait: false, brake, at: serverTimestamp(), rateAt: rate.windowStart, rateN: rate.count, ...(o.group || {}) }));
  const inc = o.count === undefined ? delta : o.count;
  if (inc !== null) b.update(doc(anon, 'matches', MATCH), { playerCount: increment(inc), updatedAt: Date.now(), lastSelfAction: 'sg:' + gid });
  return b.commit();
}
async function answer(env) {
  const g = await peek(env, 'selfGuestGroups', HOST);
  await patch(env, 'players', g.hostId, { tentative: null, tentativeAt: null });
  for (const id of g.ids) await patch(env, 'players', id, { tentative: null, tentativeAt: null });
  const org = env.authenticatedContext(ORG, { email: 'pablo@demo.local' }).firestore();
  const { doc, setDoc } = await fs();
  await setDoc(doc(org, 'selfGuestGroups', HOST), { ...g, op: 'sync', chg: [], delta: 0, answered: true, at: Date.now() });
}
const G = (n) => HOST + '__g' + n;

test('v334: anfitrión con 10 invitados de una vez y baja de todos', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add(env, anon, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { withHost: true }));
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 11);
  await answer(env);
  await assertSucceeds(remove(env, anon, (await peek(env, 'selfGuestGroups', HOST)).ids, { leave: true }));
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 0);
  assert.equal((await peek(env, 'selfGuestGroups', HOST)).brake, true);
  await env.cleanup();
});

test('v334: sumar después, 10 acumulados y no pasar el límite', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await put(env, 'players', HOST, hostRow(ROSTER, { tentative: false }));
  await patch(env, 'matches', MATCH, { playerCount: 1 });
  await assertSucceeds(add(env, anon, [1, 2, 3, 4]));
  await assertSucceeds(add(env, anon, [5, 6, 7]));
  await assertSucceeds(add(env, anon, [8, 9, 10]));
  assert.equal((await peek(env, 'selfGuestGroups', HOST)).ids.length, 10);
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 11);
  await assertFails(add(env, anon, [11]));
  await env.cleanup();
});

test('v334: el límite es el menor entre Ajustes y el equipo menos uno', { skip }, async () => {
  const env = await setup({ capacity: 10 });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(add(env, anon, [1, 2, 3, 4, 5], { withHost: true }));
  await put(env, 'settings', 'signup', { maxMoves: 50, windowMinutes: 30, guestLimit: 2 });
  await assertFails(add(env, anon, [1, 2, 3], { withHost: true }));
  await assertSucceeds(add(env, anon, [1, 2], { withHost: true }));
  await env.cleanup();
});

test('v334: con el anfitrión pendiente no se suman invitados', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add(env, anon, [1], { withHost: true }));
  await assertFails(add(env, anon, [2]));
  await env.cleanup();
});

test('v334: filas, grupo y playerCount no pueden separarse', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const { doc, setDoc, deleteDoc, serverTimestamp } = await fs();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(add(env, anon, [1, 2], { withHost: true, count: null }));
  await assertFails(add(env, anon, [1, 2], { withHost: true, count: 2 }));
  await assertFails(add(env, anon, [1, 2], { withHost: true, count: 1, tag: HOST }));
  await assertFails(add(env, anon, [1, 2], { withHost: true, skipRow: 1 }));
  await assertFails(add(env, anon, [1, 2], { withHost: true, skipRow: 0 }));
  await assertFails(add(env, anon, [1, 2], { withHost: true, group: { ids: [], delta: 3 } }));
  await assertSucceeds(add(env, anon, [1, 2], { withHost: true }));
  await answer(env);
  await assertFails(add(env, anon, [3], { count: null }));
  await assertFails(setDoc(doc(anon, 'players', G(3)), guestRow(3, 0, { at: serverTimestamp() })));
  await assertFails(deleteDoc(doc(anon, 'players', G(1))));
  await assertFails(remove(env, anon, [G(1)], { count: null }));
  await assertFails(remove(env, anon, [G(1)], { rows: [] }));
  await assertFails(remove(env, anon, [G(1), G(2)], { leave: true, rows: [G(1)] }));
  await charge(anon, ROSTER, HOST);
  await assertFails(deleteDoc(doc(anon, 'players', HOST)));
  await env.cleanup();
});

test('v334: no se tocan invitados de otro anfitrión', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add(env, anon, [1], { withHost: true }));
  await assertSucceeds(add(env, anon, [1], { rosterId: ROSTER2, withHost: true }));
  await answer(env);
  await assertFails(remove(env, anon, [HOST2 + '__g1']));
  await assertFails(remove(env, anon, [G(1)], { rows: [G(1), HOST2 + '__g1'] }));
  await assertFails(add(env, anon, [2], { guest: { invitedBy: HOST2 } }));
  await assertFails(add(env, anon, [2], { guest: { addedByUid: 'otroOrganizador0001', signedUpWith: 'otroOrganizador0001' }, group: { organizerUid: 'otroOrganizador0001' } }));
  await assertFails(add(env, anon, [2], { guest: { viewers: [ORG] } }));
  await env.cleanup();
});

test('v334: invitados cargados por el organizador cuentan, se leen y se bajan', { skip }, async () => {
  const env = await setup({ capacity: 10, playerCount: 4 });
  const { assertSucceeds, assertFails } = await rt();
  const { doc, getDoc, setDoc, updateDoc } = await fs();
  const anon = env.unauthenticatedContext().firestore();
  const org = env.authenticatedContext(ORG, { email: 'pablo@demo.local' }).firestore();
  await put(env, 'players', 'hostManual1', hostRow(ROSTER, { tentative: false }));
  for (const n of [1, 2, 3]) {
    await put(env, 'players', 'manual' + n, { matchId: MATCH, matchDate: '2026-12-30', name: 'Manual' + n, invitedBy: 'hostManual1', invitedByName: 'Juan Prueba', waiting: false, addedByUid: ORG, addedBy: 'Pablo', createdAt: 1, updatedAt: 1, viewers: [ORG], adders: [ORG] });
  }
  await assertFails(getDoc(doc(anon, 'players', 'manual1')));
  for (const n of [1, 2, 3]) await assertSucceeds(updateDoc(doc(org, 'players', 'manual' + n), { hostRosterId: ROSTER }));
  await assertSucceeds(setDoc(doc(org, 'selfGuestGroups', HOST), group({ hostId: 'hostManual1', ids: ['manual1', 'manual2', 'manual3'], op: 'sync', at: 1 })));
  await assertSucceeds(getDoc(doc(anon, 'players', 'manual1')));
  await put(env, 'players', 'ajeno1', { matchId: MATCH, matchDate: '2026-12-30', name: 'Ajeno', invitedBy: 'hostManual1', hostRosterId: ROSTER, viewers: [ORG], adders: [ORG], createdAt: 1, updatedAt: 1 });
  await assertFails(getDoc(doc(anon, 'players', 'ajeno1')));
  const vis = { viewers: ['*'], adders: ['*'] };
  await assertFails(add(env, anon, [1, 2], { hostId: 'hostManual1', guest: vis }));
  await assertSucceeds(add(env, anon, [1], { hostId: 'hostManual1', guest: vis }));
  await assertSucceeds(remove(env, anon, ['manual1']));
  await assertSucceeds(remove(env, anon, (await peek(env, 'selfGuestGroups', HOST)).ids, { leave: true }));
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 0);
  await env.cleanup();
});

test('v334: freno tras bajar a todos y reutilizarlo no se puede saltear', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const { doc, writeBatch, increment } = await fs();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add(env, anon, [1, 2], { withHost: true }));
  await answer(env);
  await assertSucceeds(remove(env, anon, [G(1)]));
  assert.equal((await peek(env, 'selfGuestGroups', HOST)).brake, false);
  await assertFails(remove(env, anon, [G(2)], { group: { brake: false } }));
  await assertSucceeds(remove(env, anon, [G(2)]));
  assert.equal((await peek(env, 'selfGuestGroups', HOST)).brake, true);
  await assertFails(add(env, anon, [1]));
  await assertFails(add(env, anon, [1], { group: { brake: true } }));
  await assertFails(add(env, anon, [1], { group: { answered: false } }));
  // El anfitrión se baja solo y vuelve a anotarse: sigue el freno.
  await charge(anon, ROSTER, HOST);
  let b = writeBatch(anon);
  b.delete(doc(anon, 'players', HOST));
  b.update(doc(anon, 'matches', MATCH), { playerCount: increment(-1), updatedAt: Date.now(), lastSelfAction: HOST });
  await assertSucceeds(b.commit());
  await assertFails(add(env, anon, [1], { withHost: true }));
  await charge(anon, ROSTER, HOST);
  b = writeBatch(anon);
  b.set(doc(anon, 'players', HOST), hostRow());
  b.update(doc(anon, 'matches', MATCH), { playerCount: increment(1), updatedAt: Date.now(), lastSelfAction: HOST });
  await assertSucceeds(b.commit());
  await env.cleanup();
});

test('v334: cancelar pendientes sin respuesta no frena; un movimiento no se usa dos veces', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await put(env, 'players', HOST, hostRow(ROSTER, { tentative: false }));
  await patch(env, 'matches', MATCH, { playerCount: 1 });
  const rate = await charge(anon, ROSTER, HOST);
  await assertSucceeds(add(env, anon, [1], { rate }));
  await assertFails(add(env, anon, [2], { rate }));
  await assertFails(remove(env, anon, [G(1)], { rate }));
  const other = await charge(anon, ROSTER, 'otraCosa');
  await assertFails(remove(env, anon, [G(1)], { rate: other }));
  await assertSucceeds(remove(env, anon, [G(1)]));
  assert.equal((await peek(env, 'selfGuestGroups', HOST)).brake, false);
  await assertSucceeds(add(env, anon, [1]));
  await env.cleanup();
});

test('v334: carrera por el último lugar y lista de espera', { skip }, async () => {
  const env = await setup({ capacity: 10, playerCount: 8 });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add(env, anon, [1], { withHost: true }));
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 10);
  await assertFails(add(env, anon, [1], { rosterId: ROSTER2, withHost: true }));
  await assertSucceeds(add(env, anon, [1], { rosterId: ROSTER2, withHost: true, wait: true }));
  await answer(env);
  await assertFails(add(env, anon, [2]));
  await assertSucceeds(add(env, anon, [2], { wait: true }));
  await assertFails(add(env, anon, [2], { rosterId: ROSTER2 }));
  await assertSucceeds(add(env, anon, [2], { rosterId: ROSTER2, wait: true }));
  await env.cleanup();
});

test('v334: sin sesión no se listan filas, grupos ni nombres ajenos', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const { doc, getDoc, getDocs, collection, query, where, setDoc } = await fs();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add(env, anon, [1], { withHost: true }));
  await assertSucceeds(getDoc(doc(anon, 'players', G(1))));
  await assertFails(getDocs(collection(anon, 'players')));
  await assertFails(getDocs(query(collection(anon, 'players'), where('hostRosterId', '==', ROSTER))));
  await assertFails(getDocs(query(collection(anon, 'players'), where('selfGuest', '==', true))));
  await assertFails(getDocs(collection(anon, 'selfGuestGroups')));
  await assertFails(getDocs(collection(anon, 'selfGuestBooks')));
  const book = { rosterId: ROSTER, organizerUid: ORG, shareToken: SHARE, names: ['Leo'], updatedAt: 1 };
  await assertSucceeds(setDoc(doc(anon, 'selfGuestBooks', ROSTER + '__' + ORG), book));
  await assertFails(setDoc(doc(anon, 'selfGuestBooks', ROSTER + '__otro'), { ...book, organizerUid: 'otro' }));
  await assertSucceeds(getDoc(doc(anon, 'selfGuestBooks', ROSTER + '__' + ORG)));
  await put(env, 'rosterLocks', ROSTER, { key: 'claveNuevaDelLink0001', updatedAt: 1 });
  await assertFails(getDoc(doc(anon, 'selfGuestBooks', ROSTER + '__' + ORG)));
  await assertFails(getDoc(doc(anon, 'selfGuestGroups', HOST)));
  await patch(env, 'players', G(1), { viewers: [ORG] });
  await assertFails(getDoc(doc(anon, 'players', G(1))));
  await env.cleanup();
});

test('v334: nombre vacío, teléfono o invitado ya confirmado se niegan', { skip }, async () => {
  const env = await setup();
  const { assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(add(env, anon, [1], { withHost: true, guest: { name: '' } }));
  await assertFails(add(env, anon, [1], { withHost: true, guest: { phone: '1100000000' } }));
  await assertFails(add(env, anon, [1], { withHost: true, guest: { tentative: false } }));
  await env.cleanup();
});

test('v334: Ajustes acepta guestLimit solo del admin y en rango', { skip }, async () => {
  const env = await setup();
  const { assertFails, assertSucceeds } = await rt();
  const { doc, setDoc } = await fs();
  await put(env, 'users', 'adminDemoUid000001', { role: 'admin', name: 'Admin Demo', email: 'admin@demo.local', active: true, createdAt: 1 });
  const admin = env.authenticatedContext('adminDemoUid000001', { email: 'admin@demo.local' }).firestore();
  const org = env.authenticatedContext(ORG, { email: 'pablo@demo.local' }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(admin, 'settings', 'signup'), { maxMoves: 5, windowMinutes: 30, guestLimit: 10 }));
  await assertFails(setDoc(doc(admin, 'settings', 'signup'), { maxMoves: 5, windowMinutes: 30, guestLimit: 21 }));
  await assertFails(setDoc(doc(org, 'settings', 'signup'), { maxMoves: 5, windowMinutes: 30, guestLimit: 3 }));
  await assertFails(setDoc(doc(anon, 'settings', 'signup'), { maxMoves: 5, windowMinutes: 30, guestLimit: 3 }));
  await env.cleanup();
});

async function storeFor(env, db, { guest = false, linkKey = '' } = {}) {
  const { FirebaseStore } = await import('../js/store.js');
  const F = await fs();
  const s = new FirebaseStore();
  s.fs = F; s.db = db;
  if (guest) { s._guest = true; s._guestRosterId = ROSTER; s._linkKey = linkKey; s._shareToken = SHARE; s.actor = null; }
  else s.actor = { uid: ORG, name: 'Pablo', role: 'organizer' };
  s._appendLogs = async () => {}; s._writeSignupPing = async () => {}; s._emit = () => {};
  s.refreshDue = async () => {}; s.refreshDueAfterExit = async () => {}; s._syncConfirmGroup = async () => {};
  s._playerLinkToken = async () => SHARE;
  const load = async () => raw(env, async (d) => {
    const pl = await F.getDocs(F.collection(d, 'players'));
    const mt = await F.getDocs(F.collection(d, 'matches'));
    s.state.players = pl.docs.map((x) => ({ id: x.id, ...x.data() })).filter((x) => !guest || !x.invitedBy);
    s.state.matches = mt.docs.map((x) => ({ id: x.id, ...x.data() }));
  });
  s.refresh = load;
  await load();
  return s;
}
const orgDb = (env) => env.authenticatedContext(ORG, { email: 'pablo@demo.local' }).firestore();

test('v334: rechazar el grupo devuelve crédito y pago en la misma transacción y una sola vez', { skip }, async () => {
  const env = await setup();
  const anon = env.unauthenticatedContext().firestore();
  await add(env, anon, [1], { withHost: true });
  await patch(env, 'players', HOST, { paid: true, cash: 200, fromCredit: 1000, autoCredit: true, creditTo: 'Pablo', cashTo: 'Pablo' });
  await patch(env, 'players', G(1), { paid: true, fromCredit: 500, autoCredit: true, creditTo: 'Pablo' });
  const a = await storeFor(env, orgDb(env));
  const b = await storeFor(env, orgDb(env));
  const who = (k) => ({ personKey: k, organizerUid: ORG, organizerName: 'Pablo', name: 'Juan Prueba' });
  const plan = { [HOST]: { auto: who('r:' + ROSTER), paid: who('r:' + ROSTER) }, [G(1)]: { auto: who('g:leo'), paid: who('r:' + ROSTER) } };
  const host = a.state.players.find((p) => p.id === HOST);
  const out = await Promise.allSettled([a.answerGuestGroup('reject', [HOST, G(1)], host, plan), b.answerGuestGroup('reject', [HOST, G(1)], host, plan)]);
  assert.equal(out.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal((await peek(env, 'credits', ORG + '__r:' + ROSTER)).amount, 1200);
  assert.equal((await peek(env, 'credits', ORG + '__g:leo')).amount, 500);
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 0);
  assert.equal(await peek(env, 'players', HOST), null);
  await env.cleanup();
});

test('v334: dos respuestas simultáneas al mismo grupo: queda una sola', { skip }, async () => {
  const env = await setup();
  const anon = env.unauthenticatedContext().firestore();
  await add(env, anon, [1], { withHost: true });
  const a = await storeFor(env, orgDb(env));
  const b = await storeFor(env, orgDb(env));
  const host = a.state.players.find((p) => p.id === HOST);
  const out = await Promise.allSettled([a.answerGuestGroup('accept', [HOST, G(1)], host), b.answerGuestGroup('wait', [HOST, G(1)], host)]);
  assert.equal(out.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(out.find((r) => r.status === 'rejected').reason.code, 'group-changed');
  await env.cleanup();
});

test('v334: ids vencidos en el grupo no traban la baja del anfitrión ni arman el freno', { skip }, async () => {
  const env = await setup();
  const { doc, deleteDoc, writeBatch, serverTimestamp } = await fs();
  const { assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await add(env, anon, [1, 2], { withHost: true });
  await answer(env);
  // Un invitado vivo no se puede sacar como vencido.
  const g0 = await peek(env, 'selfGuestGroups', HOST);
  const at = serverTimestamp();
  const bt = writeBatch(anon);
  bt.set(doc(anon, 'selfGuestGroups', HOST), { ...g0, ids: [G(2)], op: 'prune', chg: [G(1)], delta: 0, wait: false, at });
  bt.set(doc(anon, 'selfGuestPrunes', HOST), { at });
  await assertFails(bt.commit());
  await raw(env, (db) => deleteDoc(doc(db, 'players', G(1))));
  await put(env, 'matches', 'otroPartido', { date: '2026-12-31', time: '21:00', venueName: 'Polideportivo Ejemplo', capacity: 10, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount: 1, playerVisible: true });
  await patch(env, 'players', G(2), { matchId: 'otroPartido', matchDate: '2026-12-31' });
  await patch(env, 'matches', MATCH, { playerCount: 1 });
  const s = await storeFor(env, anon, { guest: true });
  await s.selfCancel(HOST, Date.parse('2026-12-01T12:00:00Z'));
  assert.equal(await peek(env, 'players', HOST), null);
  assert.ok(await peek(env, 'players', G(2)));
  const g = await peek(env, 'selfGuestGroups', HOST);
  assert.deepEqual(g.ids, []);
  assert.equal(g.brake, false);
  assert.equal((await peek(env, 'matches', MATCH)).playerCount, 0);
  await env.cleanup();
});

test('v334: mover anfitrión e invitados actualiza los grupos de los dos partidos', { skip }, async () => {
  const env = await setup();
  const anon = env.unauthenticatedContext().firestore();
  const TO = '2026-12-31_2100';
  await put(env, 'matches', TO, { date: '2026-12-31', time: '21:00', venueName: 'Polideportivo Ejemplo', capacity: 14, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true, playerKey: SHARE });
  await add(env, anon, [1, 2], { withHost: true });
  await answer(env);
  const o = await storeFor(env, orgDb(env));
  await o.movePlayersToOtherMatch(MATCH, TO, [HOST, G(1)], 'Pablo');
  const from = await peek(env, 'selfGuestGroups', HOST);
  const dest = await peek(env, 'selfGuestGroups', TO + '__' + ROSTER);
  assert.deepEqual(from.ids, []);
  assert.equal(from.brake, false);
  assert.deepEqual(dest.ids, [G(1)]);
  assert.equal(dest.brake, false);
  assert.equal(dest.answered, true);
  const s = await storeFor(env, anon, { guest: true });
  const seen = await s.loadSelfGuests(ROSTER);
  assert.deepEqual(seen.guests.map((x) => x.id + '@' + x.matchId), [G(1) + '@' + TO]);
  await s.selfGuestDrop(G(1), { now: Date.parse('2026-12-01T12:00:00Z') });
  assert.equal(await peek(env, 'players', G(1)), null);
  assert.equal((await peek(env, 'matches', TO)).playerCount, 1);
  await env.cleanup();
});

test('v334: al resetear el link, el viejo no lee ni cambia el grupo y el nuevo sí', { skip }, async () => {
  const env = await setup();
  const { doc, getDoc, setDoc } = await fs();
  const { assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  await add(env, anon, [1], { withHost: true });
  await answer(env);
  await patch(env, 'matches', MATCH, { date: day });
  for (const id of [HOST, G(1)]) await patch(env, 'players', id, { matchDate: day });
  const key = 'claveNuevaInventada0001';
  await setDoc(doc(orgDb(env), 'rosterLocks', ROSTER), { key, at: Date.now(), by: ORG, byName: 'Pablo' });
  const o = await storeFor(env, orgDb(env));
  o.state.rosterLocks = { [ROSTER]: key };
  await o._sgRekeyLink(ROSTER, key);
  await patch(env, 'players', HOST, { linkKey: key });
  await assertFails(getDoc(doc(anon, 'selfGuestGroups', HOST)));
  await assertFails(getDoc(doc(anon, 'players', G(1))));
  await assertFails(remove(env, anon, [G(1)]));
  const s = await storeFor(env, anon, { guest: true, linkKey: key });
  const seen = await s.loadSelfGuests(ROSTER);
  assert.deepEqual(seen.guests.map((x) => x.id), [G(1)]);
  await s.selfGuestJoin({ id: MATCH, ...(await peek(env, 'matches', MATCH)) }, { id: ROSTER, name: 'Juan Prueba' }, ['Nico'], { organizer: { uid: ORG, name: 'Pablo', token: SHARE } });
  const again = await s.loadSelfGuests(ROSTER, ORG);
  assert.deepEqual(again.guests.map((x) => x.name).sort(), ['Invitado1', 'Nico']);
  await s.selfGuestDrop(G(1));
  assert.equal(await peek(env, 'players', G(1)), null);
  await env.cleanup();
});

test('v334: un organizador no admin borra invitados y anfitrión de un grupo sin tarjeta de confirmación', { skip }, async () => {
  const env = await setup();
  const anon = env.unauthenticatedContext().firestore();
  await add(env, anon, [1, 2], { withHost: true });
  await answer(env);
  const o = await storeFor(env, orgDb(env));
  await o.deletePlayer(G(1));
  await o.refresh();
  await o.syncGuestGroups([MATCH]);
  assert.deepEqual((await peek(env, 'selfGuestGroups', HOST)).ids, [G(2)]);
  await o.deletePlayer(HOST);
  await o.refresh();
  await o.syncGuestGroups([MATCH]);
  const g = await peek(env, 'selfGuestGroups', HOST);
  assert.deepEqual(g.ids, []);
  assert.equal(g.brake, false);
  await env.cleanup();
});

test('v334: en un «Solo yo» los invitados tienen la misma visibilidad que el anfitrión', { skip }, async () => {
  const env = await setup();
  const { doc, getDoc } = await fs();
  const { assertFails } = await rt();
  await patch(env, 'matches', MATCH, { viewers: [ORG], adders: [ORG], playerKey: SHARE });
  await put(env, 'users', 'otroOrgFicticio0001', { role: 'organizer', name: 'Bruno', email: 'bruno@demo.local', active: true, createdAt: 1 });
  const anon = env.unauthenticatedContext().firestore();
  await put(env, 'players', HOST, hostRow(ROSTER, { tentative: false, viewers: [ORG], adders: [ORG] }));
  await patch(env, 'matches', MATCH, { playerCount: 1 });
  const s = await storeFor(env, anon, { guest: true });
  await s.selfGuestJoin(s.state.matches[0], { id: ROSTER, name: 'Juan Prueba' }, ['Leo'], { organizer: { uid: ORG, name: 'Pablo', token: SHARE } });
  const row = await peek(env, 'players', G(1));
  assert.deepEqual(row.viewers, [ORG]);
  assert.deepEqual(row.adders, [ORG]);
  await assertFails(getDoc(doc(env.authenticatedContext('otroOrgFicticio0001', { email: 'bruno@demo.local' }).firestore(), 'players', G(1))));
  await env.cleanup();
});
