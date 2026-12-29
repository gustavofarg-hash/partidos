// v336: cupo, prioridad de la espera, registro de invitados y avisos de baja.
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

async function setup({ capacity = 22, playerCount = 0, extra = {} } = {}) {
  const { initializeTestEnvironment } = await rt();
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({
    projectId: 'demo-v336',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  await env.clearFirestore();
  const { doc, setDoc } = await fs();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', ORG), { role: 'organizer', name: 'Pablo', email: 'pablo@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'roster', ROSTER), { name: 'Juan Prueba', holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'roster', ROSTER2), { name: 'Otro Prueba', holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'matches', MATCH), { date: '2026-12-30', time: '21:00', venueName: 'Polideportivo Ejemplo', capacity, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount, playerVisible: true, ...extra });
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
const G = (n) => HOST + '__g' + n;
const matchOf = (env) => peek(env, 'matches', MATCH);

async function single(anon, rosterId, { wait = false, order = 1, mp, tag = 'n6:' } = {}) {
  const { doc, writeBatch, increment } = await fs();
  const id = MATCH + '__' + rosterId;
  await charge(anon, rosterId, id);
  const b = writeBatch(anon);
  b.set(doc(anon, 'players', id), hostRow(rosterId, wait ? { waiting: true, tentative: false, waitOrder: order, tentativeAt: null, rosterAt: null } : {}));
  const fix = mp ? mp(increment) : (wait ? { waitCount: increment(1), waitTail: order } : { playerCount: increment(1) });
  b.update(doc(anon, 'matches', MATCH), { ...fix, updatedAt: Date.now(), lastSelfAction: tag + id });
  return b.commit();
}
async function dropSingle(anon, rosterId, mp, tag = 'n6:') {
  const { doc, writeBatch, increment } = await fs();
  const id = MATCH + '__' + rosterId;
  await charge(anon, rosterId, id);
  const b = writeBatch(anon);
  b.delete(doc(anon, 'players', id));
  b.update(doc(anon, 'matches', MATCH), { ...mp(increment), updatedAt: Date.now(), lastSelfAction: tag + id });
  return b.commit();
}
function logLine(guestId, over = {}) {
  return {
    at: Date.now(), actorUid: ORG, actorName: 'Pablo', section: 'partidos', type: 'se anotó', matchId: MATCH,
    matchDate: '2026-12-30', matchTime: '21:00', matchLabel: 'Partido', editors: [ORG],
    playerName: 'Invitado' + guestId.split('__g')[1], hostName: 'Juan Prueba', detail: 'Pendiente de confirmación',
    amount: 0, method: '', rosterId: ROSTER, shareToken: SHARE, guestId, ...over,
  };
}
const dropLine = (guestId, over = {}) => logLine(guestId, { type: 'se bajó', actorUid: '', actorName: 'Juan Prueba', shareToken: '', detail: '', ...over });

async function add6(env, anon, slots, o = {}) {
  const { doc, writeBatch, increment, serverTimestamp } = await fs();
  const rate = await charge(anon);
  const prev = await peek(env, 'selfGuestGroups', HOST);
  const old = prev?.ids || [];
  const chg = slots.map(G);
  const wait = o.wait === true;
  const people = chg.length + (o.withHost ? 1 : 0);
  const delta = o.delta ?? (wait ? 0 : people);
  const at = serverTimestamp();
  let order = o.order || 1;
  const b = writeBatch(anon);
  if (o.withHost) b.set(doc(anon, 'players', HOST), hostRow(ROSTER, wait ? { waiting: true, tentative: false, waitOrder: order++, tentativeAt: null, rosterAt: null } : {}));
  slots.forEach((s, i) => {
    b.set(doc(anon, 'players', chg[i]), guestRow(s, i, { wait, at, extra: wait ? { waitOrder: order + i } : {} }));
    if (o.logs) b.set(doc(anon, 'log', 'l' + s + Date.now()), logLine(chg[i], o.logOver || {}));
  });
  b.set(doc(anon, 'selfGuestGroups', HOST), group({ ids: [...old, ...chg], op: 'add', chg, delta, wait, answered: prev?.answered === true, at, rateAt: rate.windowStart, rateN: rate.count }));
  b.set(doc(anon, 'selfGuestLeads', HOST), { at, pid: chg[0] });
  const fix = o.mp ? o.mp(increment) : (wait ? { waitCount: increment(people), waitTail: order + chg.length - 1 } : { playerCount: increment(delta) });
  b.update(doc(anon, 'matches', MATCH), { ...fix, updatedAt: Date.now() + 1, lastSelfAction: (o.tag || 's6:') + HOST });
  return b.commit();
}
async function remove6(env, anon, ids, o = {}) {
  const { doc, writeBatch, increment, serverTimestamp } = await fs();
  const prev = await peek(env, 'selfGuestGroups', HOST);
  const rate = await charge(anon, ROSTER, prev.hostId);
  const left = prev.ids.filter((id) => !ids.includes(id));
  const leave = o.leave === true;
  const delta = o.delta ?? (-ids.length - (leave ? 1 : 0));
  const at = serverTimestamp();
  const b = writeBatch(anon);
  for (const id of ids) {
    b.delete(doc(anon, 'players', id));
    if (o.logs) b.set(doc(anon, 'log', 'd' + id.slice(-3) + Date.now()), dropLine(id, o.logOver || {}));
  }
  if (leave) { b.delete(doc(anon, 'players', prev.hostId)); b.set(doc(anon, 'selfGuestExits', HOST), { at }); }
  const brake = prev.brake || (prev.answered && prev.ids.length > 0 && left.length === 0);
  b.set(doc(anon, 'selfGuestGroups', HOST), group({ ...prev, ids: left, op: leave ? 'leave' : 'drop', chg: ids, delta, wait: false, brake, at, rateAt: rate.windowStart, rateN: rate.count }));
  const fix = o.mp ? o.mp(increment) : (delta ? { playerCount: increment(delta) } : {});
  b.update(doc(anon, 'matches', MATCH), { ...fix, updatedAt: Date.now() + 2, lastSelfAction: 's6:' + HOST });
  return b.commit();
}
async function confirmHost(env) {
  await put(env, 'players', HOST, hostRow(ROSTER, { tentative: null, tentativeAt: null }));
}
function notice(over = {}) {
  return { organizerUid: ORG, matchId: MATCH, date: '2026-12-30', rosterId: ROSTER, name: 'Juan Prueba', kind: 'guest', guests: ['Leo'], pending: false, spots: 1, createdAt: Date.now(), ...over };
}

test('v336: alta en espera no suma cupo y la baja de espera solo resta espera', { skip }, async () => {
  const env = await setup({ capacity: 14, playerCount: 14 });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(single(anon, ROSTER, { wait: true, mp: (inc) => ({ playerCount: inc(1), waitCount: inc(1), waitTail: 1 }) }));
  await assertSucceeds(single(anon, ROSTER, { wait: true }));
  let m = await matchOf(env);
  assert.equal(m.playerCount, 14);
  assert.equal(m.waitCount, 1);
  assert.equal(m.waitTail, 1);
  await assertFails(dropSingle(anon, ROSTER, (inc) => ({ playerCount: inc(-1) })));
  await assertSucceeds(dropSingle(anon, ROSTER, (inc) => ({ waitCount: inc(-1) })));
  m = await matchOf(env);
  assert.equal(m.playerCount, 14);
  assert.equal(m.waitCount, 0);
  await env.cleanup();
});

test('v336: con gente esperando el alta nueva va al final de la espera aunque haya lugar', { skip }, async () => {
  const env = await setup({ capacity: 14, playerCount: 10, extra: { waitCount: 2, waitTail: 5 } });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(single(anon, ROSTER));
  await assertFails(single(anon, ROSTER, { wait: true, order: 3 }));
  await assertSucceeds(single(anon, ROSTER, { wait: true, order: 6 }));
  const m = await matchOf(env);
  assert.equal(m.playerCount, 10);
  assert.equal(m.waitCount, 3);
  assert.equal(m.waitTail, 6);
  await env.cleanup();
});

test('v336: el último lugar no se vende dos veces', { skip }, async () => {
  const env = await setup({ capacity: 14, playerCount: 13 });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(single(anon, ROSTER));
  await assertFails(single(anon, ROSTER2));
  assert.equal((await matchOf(env)).playerCount, 14);
  await assertSucceeds(dropSingle(anon, ROSTER, (inc) => ({ playerCount: inc(-1) })));
  assert.equal((await matchOf(env)).playerCount, 13);
  await env.cleanup();
});

test('v336: clientes v333-v335 siguen funcionando', { skip }, async () => {
  const env = await setup({ capacity: 14, playerCount: 5, extra: { waitCount: 1, waitTail: 1 } });
  const { assertSucceeds } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(single(anon, ROSTER2, { tag: '' }));
  await assertSucceeds(dropSingle(anon, ROSTER2, (inc) => ({ playerCount: inc(-1) }), ''));
  await assertSucceeds(single(anon, ROSTER2, { wait: true, tag: '', mp: (inc) => ({ playerCount: inc(1) }) }));
  await assertSucceeds(add6(env, anon, [1], { withHost: true, tag: 'sg:' }));
  await env.cleanup();
});

test('v336: grupos con espera y registro de cada invitado', { skip }, async () => {
  const env = await setup({ capacity: 22, playerCount: 0 });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(add6(env, anon, [1], { withHost: true, logs: true, logOver: { playerName: 'Otra Persona' } }));
  await assertFails(add6(env, anon, [1], { withHost: true, logs: true, logOver: { hostName: 'Otro Prueba' } }));
  await assertSucceeds(add6(env, anon, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { withHost: true, logs: true }));
  assert.equal((await matchOf(env)).playerCount, 11);
  await assertFails(remove6(env, anon, [G(1)], { logs: true, logOver: { actorName: 'Otro Prueba' } }));
  await assertSucceeds(remove6(env, anon, [G(1)], { logs: true }));
  await assertSucceeds(remove6(env, anon, (await peek(env, 'selfGuestGroups', HOST)).ids, { leave: true, logs: true }));
  assert.equal((await matchOf(env)).playerCount, 0);
  await env.cleanup();
});

test('v336: invitados posteriores con espera van a la espera sin tocar el cupo', { skip }, async () => {
  const env = await setup({ capacity: 14, playerCount: 8, extra: { waitCount: 1, waitTail: 4 } });
  const { assertSucceeds, assertFails } = await rt();
  const anon = env.unauthenticatedContext().firestore();
  await confirmHost(env);
  await assertFails(add6(env, anon, [1, 2]));
  await assertSucceeds(add6(env, anon, [1, 2], { wait: true, order: 5, logs: true }));
  let m = await matchOf(env);
  assert.equal(m.playerCount, 8);
  assert.equal(m.waitCount, 3);
  assert.equal(m.waitTail, 6);
  await assertSucceeds(remove6(env, anon, [G(1)], { delta: 0, mp: (inc) => ({ waitCount: inc(-1) }), logs: true }));
  await assertSucceeds(remove6(env, anon, [G(2)], { leave: true, delta: -1, mp: (inc) => ({ playerCount: inc(-1), waitCount: inc(-1) }), logs: true }));
  m = await matchOf(env);
  assert.equal(m.playerCount, 7);
  assert.equal(m.waitCount, 1);
  await env.cleanup();
});

test('v336: una línea de invitado no se escribe fuera del lote del grupo', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const { doc, setDoc } = await fs();
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(add6(env, anon, [1], { withHost: true }));
  await assertFails(setDoc(doc(anon, 'log', 'suelta'), logLine(G(1))));
  await assertFails(setDoc(doc(anon, 'log', 'suelta2'), dropLine(G(1))));
  await env.cleanup();
});

test('v336: avisos de baja solo para su organizador', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const { doc, setDoc, getDoc, deleteDoc, collection, query, where, getDocs } = await fs();
  const anon = env.unauthenticatedContext().firestore();
  const OTHER = 'otroOrgUid123456789';
  await put(env, 'users', OTHER, { role: 'organizer', name: 'Otro', email: 'otro@demo.local', active: true, createdAt: 1 });
  await assertFails(setDoc(doc(anon, 'dropNotices', 'n0'), notice()));
  await charge(anon);
  await assertFails(setDoc(doc(anon, 'dropNotices', 'n1'), notice({ organizerUid: OTHER })));
  await assertFails(setDoc(doc(anon, 'dropNotices', 'n1'), notice({ name: 'Inventado' })));
  await assertFails(setDoc(doc(anon, 'dropNotices', 'n1'), notice({ date: '2027-01-01' })));
  await assertSucceeds(setDoc(doc(anon, 'dropNotices', 'n1'), notice()));
  await assertFails(getDoc(doc(anon, 'dropNotices', 'n1')));
  const org = env.authenticatedContext(ORG, { email: 'pablo@demo.local' }).firestore();
  const other = env.authenticatedContext(OTHER, { email: 'otro@demo.local' }).firestore();
  await assertFails(getDoc(doc(other, 'dropNotices', 'n1')));
  await assertFails(deleteDoc(doc(other, 'dropNotices', 'n1')));
  await assertSucceeds(getDocs(query(collection(org, 'dropNotices'), where('organizerUid', '==', ORG))));
  await assertSucceeds(deleteDoc(doc(org, 'dropNotices', 'n1')));
  await patch(env, 'matches', MATCH, { viewers: [OTHER], createdByUid: OTHER, adders: [OTHER] });
  await assertFails(setDoc(doc(anon, 'dropNotices', 'n2'), notice()));
  await env.cleanup();
});

test('v336: Autoservicio con sesión deja rosterId en el registro', { skip }, async () => {
  const env = await setup();
  const { assertSucceeds, assertFails } = await rt();
  const { doc, setDoc } = await fs();
  const org = env.authenticatedContext(ORG, { email: 'pablo@demo.local' }).firestore();
  const { guestId: _g, shareToken: _s, ...line } = logLine(G(1), { hostName: '', playerName: 'Juan Prueba' });
  await assertSucceeds(setDoc(doc(org, 'log', 's1'), line));
  await assertFails(setDoc(doc(org, 'log', 's2'), { ...line, type: 'aceptó' }));
  await env.cleanup();
});
