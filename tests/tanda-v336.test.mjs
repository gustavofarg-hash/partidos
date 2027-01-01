// v336: registro, cupo, prioridad de la espera, botón de invitados y avisos de baja.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spotPatch, countRepairPatch, hasWaiting, nextSelfWaitOrder, selfSignupRows } from '../js/self-signup.js';
import { guestPlacement, laterGuestLabel, dropNoticeFor, dropNoticeText } from '../js/self-guests.js';
import { logText, isSelfLog, selfGuestLogEntry } from '../js/log.js';
import { createDemoStore, FirebaseStore } from '../js/store.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');
const store = read('js/store.js');
const ORG = 'orgAnaUidFicticia01';
const NOW = Date.parse('2099-03-01T12:00:00-03:00');
const M = { id: 'm1', date: '2099-03-02', time: '19:00', capacity: 14, createdByUid: ORG, viewers: ['*'], adders: ['*'], playerCount: 5, playerVisible: true };
const JUAN = { id: 'RosterJuanAbcdef0001', name: 'Juan', holders: [ORG] };

test('v336: versión', () => {
  assert.match(read('sw.js'), /f7c-v354/);
  assert.match(app, /APP_VERSION = 'f7c-v354'/);
});

test('v336: textos del registro', () => {
  const base = { section: 'partidos', matchLabel: 'Lunes · 19:00' };
  assert.equal(logText({ ...base, type: 'se bajó', playerName: 'Leo', hostName: 'Juan', rosterId: JUAN.id, shareToken: '' }), 'Lunes · 19:00 · Leo (invitado de Juan) · Lo bajó Juan · Por Autoservicio');
  assert.equal(logText({ ...base, type: 'se bajó', playerName: 'Juan', detail: 'Anuló su lugar', rosterId: JUAN.id, shareToken: '' }), 'Lunes · 19:00 · Juan · Se bajó · Por Autoservicio');
  assert.equal(logText({ ...base, type: 'baja', playerName: 'Leo', hostName: 'Juan', actorName: 'Ana', detail: 'En la lista de espera' }), 'Lunes · 19:00 · Leo (invitado de Juan) · Lo bajó Ana (organizador) · En la lista de espera');
  assert.equal(logText({ ...base, type: 'se anotó', playerName: 'Juan', detail: 'En la lista de espera', rosterId: JUAN.id }), 'Lunes · 19:00 · Juan · En la lista de espera · Por Autoservicio');
  assert.equal(logText({ ...base, type: 'se anotó', playerName: 'Juan', detail: 'Pendiente de confirmación', shareToken: '' }), 'Lunes · 19:00 · Juan · Pendiente de confirmación · Por Autoservicio');
  // Aceptar o rechazar del organizador (también desde el aviso, que guarda rosterId) no lleva la marca.
  for (const type of ['aceptó', 'rechazó']) {
    assert.equal(isSelfLog({ ...base, type, rosterId: JUAN.id }), false);
    assert.doesNotMatch(logText({ ...base, type, playerName: 'Juan', rosterId: JUAN.id, detail: 'x' }), /Autoservicio/);
  }
  assert.equal(isSelfLog({ ...base, type: 'se anotó', playerName: 'Juan' }), false);
  const e = selfGuestLogEntry(M, [], { guest: { id: 'g1', name: 'Leo', matchId: 'm1' }, hostName: 'Juan', rosterId: JUAN.id, type: 'se bajó', detail: '' });
  assert.equal(e.guestId, 'g1');
  assert.equal(e.actorName, 'Juan');
  assert.equal(e.actorUid, '');
  assert.equal(e.shareToken, '');
  assert.deepEqual(e.editors, [ORG]);
});

test('v336: spotPatch mueve cupo y espera', () => {
  const main = { matchId: 'm1' };
  const wait = { matchId: 'm1', waiting: true, waitOrder: 3 };
  const m = { playerCount: 13, waitCount: 1, waitTail: 3 };
  assert.deepEqual(spotPatch(m, [[wait, main]]), { playerCount: 14, waitCount: 0 });
  assert.deepEqual(spotPatch(m, [[main, { ...wait, waitOrder: 4 }]]), { playerCount: 12, waitCount: 2, waitTail: 4 });
  assert.deepEqual(spotPatch(m, [[main, { ...main, noPlay: true }]]), { playerCount: 12 });
  assert.deepEqual(spotPatch(m, [[{ ...main, noPlay: true }, main]]), { playerCount: 14 });
  assert.deepEqual(spotPatch(m, [[wait, null]]), { waitCount: 0 });
  assert.deepEqual(spotPatch(m, [[null, { ...main, tentative: true }]]), { playerCount: 14 });
  assert.deepEqual(spotPatch({ playerCount: 2 }, [[main, { ...wait, waitOrder: 2 }]], 1), { playerCount: 1, waitCount: 2, waitTail: 2 });
});

test('v336: se corrigen contadores viejos', () => {
  const players = [{ matchId: 'm1' }, { matchId: 'm1', tentative: true }, { matchId: 'm1', waiting: true, waitOrder: 2 }, { matchId: 'm1', noPlay: true }];
  assert.deepEqual(countRepairPatch({ id: 'm1', playerCount: 4 }, players), { playerCount: 2, waitCount: 1, waitTail: 2 });
  assert.equal(countRepairPatch({ id: 'm1', playerCount: 2, waitCount: 1, waitTail: 2 }, players), null);
  assert.equal(countRepairPatch({ id: 'm2', playerCount: 0 }, players), null);
  assert.match(app, /scheduleCountHeal\(\);/);
});

test('v336: prioridad de la lista de espera', () => {
  assert.equal(hasWaiting(M, []), false);
  assert.equal(hasWaiting({ ...M, waitCount: 1 }, []), true);
  assert.equal(hasWaiting(M, [{ matchId: 'm1', waiting: true }]), true);
  assert.equal(nextSelfWaitOrder({ ...M, waitTail: 7 }, []), 8);
  const row = (m) => selfSignupRows({ person: JUAN, matches: [m], players: [], now: NOW })[0];
  assert.equal(row(M).action, 'join');
  assert.equal(row({ ...M, waitCount: 1 }).action, 'wait');
  const host = { id: 'h', matchId: 'm1' };
  assert.equal(guestPlacement({ host, hostIsNew: false, match: { ...M, waitCount: 1 } }), 'waiting');
  assert.equal(guestPlacement({ host: null, hostIsNew: true, match: { ...M, waitCount: 1 } }), 'waiting');
  // Grupo que no entra sin nadie esperando: sigue pendiente.
  assert.equal(guestPlacement({ host, hostIsNew: false, match: { ...M, playerCount: 13 } }), 'pending');
});

test('v336: botón de invitados posteriores', () => {
  assert.equal(laterGuestLabel(1), 'Agregar 1 invitado');
  assert.equal(laterGuestLabel(3, true), 'Agregar 3 invitados');
  assert.doesNotMatch(app, /guestPlacement/);
});

test('v336: avisos de baja', () => {
  const host = { id: 'h', matchId: 'm1', name: 'Juan' };
  const leo = { id: 'g1', matchId: 'm1', name: 'Leo', invitedBy: 'h', invitedByName: 'Juan' };
  const nico = { id: 'g2', matchId: 'm1', name: 'Nico', invitedBy: 'h', invitedByName: 'Juan' };
  const make = (rows) => dropNoticeFor({ rows, host, match: M, organizerUid: ORG, rosterId: JUAN.id });
  assert.equal(dropNoticeText(make([leo])), 'Leo (invitado de Juan) se bajó');
  assert.equal(dropNoticeText(make([host])), 'Juan se bajó');
  assert.equal(dropNoticeText(make([host, leo, nico])), 'Juan se bajó con sus invitados Leo y Nico');
  assert.equal(make([host, leo, nico]).spots, 3);
  assert.equal(make([{ ...host, waiting: true }]), null);
  assert.equal(make([{ ...host, tentative: true }]).pending, true);
  assert.equal(make([host, { ...leo, tentative: true }]).pending, false);
  assert.match(app, /Primero en espera: /);
  assert.match(app, /Subir a /);
  assert.match(app, /await promoteToMatch\(m, p, false\)/);
});

test('v336: los caminos del cupo pasan por spotPatch', () => {
  const fb = store.slice(store.indexOf('export class FirebaseStore'));
  for (const fn of ['async updatePlayer(', 'async deletePlayer(', 'async suspendRemoveWithCredit(', 'async answerGuestGroup(']) {
    const i = fb.indexOf(fn);
    assert.ok(i >= 0, fn);
    const body = fb.slice(i, fb.indexOf('\n  async ', i + 10));
    assert.match(body, /spotPatch\(/, fn);
  }
});

test('v336: updatePlayer cambia el contador en la misma transacción', async () => {
  const s = new FirebaseStore();
  const docs = { 'players/p1': { matchId: 'm1', name: 'Pedro', waiting: true, waitOrder: 1 }, 'matches/m1': { ...M, playerCount: 13, waitCount: 1, waitTail: 1 } };
  const writes = [];
  s.db = {};
  s.actor = { uid: ORG, name: 'Ana', role: 'admin' };
  s.state = { ...s.state, players: [{ id: 'p1', ...docs['players/p1'] }], matches: [{ ...docs['matches/m1'] }], roster: [] };
  s.fs = {
    doc: (_db, c, id) => c + '/' + id,
    deleteField: () => null,
    updateDoc: async () => { throw new Error('fuera de la transacción'); },
    writeBatch: () => { throw new Error('lote'); },
    runTransaction: async (_db, fn) => fn({
      get: async (ref) => ({ exists: () => !!docs[ref], data: () => docs[ref] }),
      update: (ref, p) => writes.push([ref, p]),
      set: () => {}, delete: () => {},
    }),
  };
  await s.updatePlayer('p1', { waiting: false, waitOrder: null });
  assert.equal(writes[0][0], 'players/p1');
  assert.equal(writes[1][0], 'matches/m1');
  assert.equal(writes[1][1].playerCount, 14);
  assert.equal(writes[1][1].waitCount, 0);
});

test('v336: demo registra una línea por persona y avisa la baja', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const demo = createDemoStore();
  demo.key = 'f7c-v354-demo';
  demo.setActor({ uid: ORG, name: 'Ana', role: 'organizer' });
  const id = await demo.addMatch({ date: '2099-03-02', time: '19:00', capacity: 14, price: 5000 }, 'Ana');
  const db = () => JSON.parse(mem.get(demo.key));
  const seed = db();
  Object.assign(seed.matches[id], { viewers: ['*'], adders: ['*'], playerVisible: true, createdByUid: ORG });
  mem.set(demo.key, JSON.stringify(seed));
  const match = { id, ...db().matches[id] };
  const organizer = { uid: ORG, name: 'Ana', token: 'tokenAnaFicticio1234567890' };
  demo.setActor({ uid: '', name: '', role: 'player' });
  await demo.selfGuestJoin(match, JUAN, ['Leo'], { organizer });
  let logs = Object.values(db().log).filter((l) => l.type === 'se anotó');
  assert.deepEqual(logs.map((l) => l.playerName).sort(), ['Juan', 'Leo']);
  const raw = db();
  for (const p of Object.values(raw.players)) { p.tentative = null; p.tentativeAt = null; }
  mem.set(demo.key, JSON.stringify(raw));
  await demo.selfGuestJoin(match, JUAN, ['Nico'], { organizer });
  logs = Object.values(db().log).filter((l) => l.type === 'se anotó');
  assert.deepEqual(logs.map((l) => l.playerName).sort(), ['Juan', 'Leo', 'Nico']);
  assert.equal(db().matches[id].playerCount, 3);
  const hostId = Object.entries(db().players).find(([, p]) => !p.invitedBy)[0];
  await demo.selfGuestDrop(hostId);
  const drops = Object.values(db().log).filter((l) => l.type === 'se bajó').map(logText);
  assert.equal(drops.length, 3);
  assert.ok(drops.some((d) => d.endsWith('Juan · Se bajó · Por Autoservicio')));
  assert.ok(drops.some((d) => d.endsWith('Leo (invitado de Juan) · Lo bajó Juan · Por Autoservicio')));
  const [nid, n] = Object.entries(db().dropNotices)[0];
  assert.equal(n.organizerUid, ORG);
  assert.equal(n.guests.length, 2);
  await demo.dismissDropNotice(nid);
  assert.equal(Object.keys(db().dropNotices).length, 0);
  assert.equal(db().matches[id].playerCount, 0);
});
