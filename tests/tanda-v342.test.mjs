// v342: nombres cortos de los invitados que cargó el organizador en el Autoservicio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bookMeta, guestEntry, guestLabels, guestNickFor, guestSources, organizerBookMeta, playerBookMeta, guestPickList, guestPickAvailable, foldGuestName } from '../js/self-guests.js';
import { givenName, rosterSeenBy } from '../js/roster.js';
import { createDemoStore, FirebaseStore } from '../js/store.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');
const ORG = 'orgPabloUidFicticio01';
const RID = 'FichaFicticiaV3420001';
const mem = () => { const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; return m; };
const labels = (entries) => Object.fromEntries(entries.map((e) => [e.name, guestLabels(entries).get(foldGuestName(e.name))]));
const host = (mid) => ({ id: mid + '__' + RID, matchId: mid, matchDate: '2099-01-01', name: 'Mario', rosterId: RID });
const guest = (mid, n, name, at, o = {}) => ({ id: mid + '_' + n, matchId: mid, matchDate: '2099-01-01', name, invitedBy: mid + '__' + RID, addedByUid: ORG, signedUpWith: ORG, createdAt: at, ...o });

test('v342: versión', () => {
  assert.match(read('sw.js'), /f7c-v350/);
  assert.match(app, /APP_VERSION = 'f7c-v350'/);
});

test('v342: corto igual que el saludo del anfitrión', () => {
  const l = labels([{ name: 'Juan Gómez', nick: 'Toto Gómez', short: true }, { name: 'Ana María López', short: true }, { name: 'Pedro Ruiz', short: false }]);
  assert.deepEqual(l, { 'Juan Gómez': 'Toto', 'Ana María López': 'Ana', 'Pedro Ruiz': 'Pedro Ruiz' });
  assert.equal(l['Ana María López'], givenName({ name: 'Ana María López' }));
});

test('v342: repetidos llevan inicial y, si hace falta, más', () => {
  assert.deepEqual(labels([{ name: 'Juan Gómez', short: true }, { name: 'Juan Pérez', short: true }]), { 'Juan Gómez': 'Juan G.', 'Juan Pérez': 'Juan P.' });
  assert.deepEqual(labels([{ name: 'Juan Gómez', nick: 'Toto', short: true }, { name: 'Luis Pérez', nick: 'Toto', short: true }]), { 'Juan Gómez': 'Toto G.', 'Luis Pérez': 'Toto P.' });
  assert.deepEqual(labels([{ name: 'Juan Gómez', short: true }, { name: 'Juan García', short: true }]), { 'Juan Gómez': 'Juan Gómez', 'Juan García': 'Juan García' });
  assert.deepEqual(labels([{ name: 'Juan', short: false }, { name: 'Juan Pérez', short: true }]), { 'Juan': 'Juan', 'Juan Pérez': 'Juan P.' });
  for (const set of [
    [{ name: 'Juan', short: true }, { name: 'Juan Pérez', short: true }],
    [{ name: 'Ana', nick: 'Toto', short: true }, { name: 'Bea', nick: 'Toto', short: true }],
    [{ name: 'Juan Gómez', nick: 'Toto', short: true }, { name: 'Luis Gómez', nick: 'Toto', short: true }],
    [{ name: 'Juan Gómez', short: true }, { name: 'Juan G.', short: false }, { name: 'Juan García', short: true }],
  ]) {
    const out = Object.values(labels(set)).map(foldGuestName);
    assert.equal(new Set(out).size, set.length, out.join('|'));
  }
  // La misma persona dos veces no se desambigua.
  assert.equal(guestLabels([{ name: 'Juan Gómez', short: true }, { name: 'juan gomez', short: true }]).get('juan gomez'), 'Juan');
});

test('v342: origen y lo escrito por el jugador manda', () => {
  const meta = bookMeta({ org: { 'Juan Gómez': 'Toto', 'Leo Díaz': '' }, typed: ['Leo Díaz'] });
  assert.deepEqual(guestEntry('Juan Gómez', meta, { selfGuest: true, invitedBy: 'h' }), { name: 'Juan Gómez', nick: 'Toto', short: true });
  assert.equal(guestEntry('Leo Díaz', meta).short, false);
  const none = bookMeta(null);
  assert.equal(guestEntry('Juan Gómez', none).short, false);
  assert.equal(guestEntry('Juan Gómez', none, { selfGuest: true, invitedBy: 'h' }).short, false);
  assert.deepEqual(guestEntry('Juan Gómez', none, { invitedBy: 'h', shortName: 'Toto' }), { name: 'Juan Gómez', nick: 'Toto', short: true });
});

test('v342: migración desde las filas', () => {
  const rows = [host('a'), host('b'), host('c'),
    guest('a', 1, 'Juan Gómez', 10, { shortName: 'Toto' }),
    guest('b', 1, 'Juan Gómez', 20, { selfGuest: true }),
    guest('a', 2, 'Pedro Ruiz', 10, { selfGuest: true }),
    guest('c', 1, 'Pedro Ruiz', 30),
    guest('b', 2, 'Nico Sosa', 20, { selfGuest: true })];
  const src = guestSources(rows, ORG).get(RID);
  const names = ['Juan Gómez', 'Pedro Ruiz', 'Nico Sosa', 'Desconocido Uno'];
  assert.deepEqual(organizerBookMeta(null, names, src, []), { org: { 'Juan Gómez': 'Toto' }, typed: ['Pedro Ruiz', 'Nico Sosa'] });
  // Con lo ya sabido, una fila nueva del Autoservicio no cambia el origen.
  const later = guestSources([host('d'), guest('d', 1, 'Juan Gómez', 40, { selfGuest: true })], ORG, undefined, new Map([[RID, src]])).get(RID);
  assert.equal(later.get('juan gomez').typed, false);
  assert.deepEqual(organizerBookMeta({ typed: ['Juan Gómez'] }, ['Juan Gómez'], later, []), { org: {}, typed: ['Juan Gómez'] });
});

test('v342: apodo con la misma prioridad que ve el organizador', () => {
  const card = rosterSeenBy({ id: 'c1', name: 'Juan Gómez', shortName: 'Otro', holders: ['x'], names: { [ORG]: { name: 'Juan Gómez', shortName: 'Juanchi' } } }, { uid: ORG });
  assert.equal(guestNickFor({ name: 'Juan Gómez', shortName: 'Toto', rosterId: 'c1' }, [card]), 'Juanchi');
  assert.equal(guestNickFor({ name: 'Juan Gómez', shortName: 'Toto' }, []), 'Toto');
  assert.equal(guestNickFor({ name: 'Juan Gómez', rosterId: 'c2' }, [{ id: 'c2', name: 'Juan Gómez', shortName: 'Pipa' }]), 'Pipa');
});

test('v342: el jugador conserva org y suma lo escrito', () => {
  const prev = { org: { 'Juan Gómez': 'Toto' }, typed: ['Leo'] };
  assert.deepEqual(playerBookMeta(prev, ['Juan Gómez', 'Nico', 'Leo'], ['Nico']), { org: prev.org, typed: ['Nico', 'Leo'] });
  assert.deepEqual(playerBookMeta(null, ['Juan Gómez'], []), {});
});

test('v342: búsqueda por corto, apodo y apellido; ocultos por nombre completo', () => {
  const book = ['Juan Gómez', 'Juan Pérez', 'Luis Sosa'];
  const alias = (n) => (n === 'Luis Sosa' ? ['Toto', 'Toto'] : ['Juan']);
  assert.deepEqual(guestPickList({ book, names: ['per'], mode: 'type', alias }), ['Juan Pérez']);
  assert.deepEqual(guestPickList({ book, names: ['to'], mode: 'type', alias }), ['Luis Sosa']);
  assert.deepEqual(guestPickList({ book, names: ['Juan Gómez', ''], index: 1, own: [{ name: 'Luis Sosa' }], alias }), ['Juan Pérez']);
  assert.equal(guestPickAvailable({ book, names: ['Juan Gómez', 'Juan Pérez', 'Luis Sosa'], index: 0 }), false);
});

test('v342: la pantalla usa el corto y guarda el completo', () => {
  assert.match(app, /data-sg-pick="\$\{esc\(n\)\}"[^>]*>\$\{esc\(sgLabel\(n\)\)\}/);
  assert.match(app, /value="\$\{esc\(sgShown\(draft, i\)\)\}"/);
  assert.match(app, /isHost \? hostLabel : sgRowLabel\(p\)/);
  assert.match(app, /p\.id === host\.id \? p\.name : sgRowLabel\(p\)/);
  assert.match(app, /selfGuestJoin\(match, person, draft\.names, \{[^}]*typed, links \}\)/);
  assert.match(app, /if \(d\.picks\?\.\[i\]\) d\.picks\[i\] = false;/);
  assert.match(app, /d\.picks\?\.splice/);
});

test('v342: demo guarda el completo y recuerda el origen', async () => {
  const m = mem();
  const demo = createDemoStore();
  demo.key = 'f7c-v350-demo';
  demo.setActor({ uid: ORG, name: 'Pablo', role: 'organizer' });
  const a = await demo.addMatch({ date: '2099-03-02', time: '19:00', capacity: 14, price: 5000 }, 'Pablo');
  const b = await demo.addMatch({ date: '2099-03-03', time: '19:00', capacity: 14, price: 5000 }, 'Pablo');
  const db = () => JSON.parse(m.get(demo.key));
  const seed = db();
  for (const id of [a, b]) Object.assign(seed.matches[id], { viewers: ['*'], adders: ['*'], playerVisible: true, createdByUid: ORG });
  const h = host(a); const g = guest(a, 1, 'Juan Gómez', 5, { shortName: 'Toto' });
  seed.players[h.id] = h; seed.players[g.id] = g;
  m.set(demo.key, JSON.stringify(seed));
  demo.setActor({ uid: '', name: '', role: 'player' });
  await demo.selfGuestJoin({ id: b, ...db().matches[b] }, { id: RID, name: 'Mario', holders: [ORG] }, ['Juan Gómez', 'Nico Sosa'], { organizer: { uid: ORG, name: 'Pablo', token: 'tokenPabloFicticio123456' }, typed: ['Nico Sosa'] });
  const res = await demo.loadSelfGuests(RID, ORG);
  assert.deepEqual({ org: res.meta.org, typed: res.meta.typed }, { org: { 'Juan Gómez': 'Toto' }, typed: ['Nico Sosa'] });
  assert.ok(Object.values(db().players).some((p) => p.matchId === b && p.name === 'Juan Gómez' && p.selfGuest));
});

function fake(docs, { old = false } = {}) {
  const s = new FirebaseStore();
  s.db = {};
  s.actor = { uid: ORG, name: 'Pablo', role: 'organizer' };
  const count = { tx: 0, scans: 0, writes: 0 };
  const players = () => Object.entries(docs).filter(([k]) => k.startsWith('players/')).map(([k, v]) => ({ id: k.slice(8), ...v }));
  s.state = { ...s.state, players: players().filter((p) => !p.old), roster: [{ id: RID, name: 'Mario', holders: [ORG] }], playersReady: true, rosterReady: true, rosterLocks: {} };
  const q = {};
  s.fs = {
    doc: (_d, c, id) => c + '/' + id, collection: () => q, query: () => q, where: () => q, orderBy: () => q, limit: () => q, startAfter: () => q,
    getDocs: async () => { count.scans++; return { docs: players().map(({ id, ...d }) => ({ id, data: () => d })) }; },
    runTransaction: async (_d, fn) => {
      count.tx++;
      return fn({ get: async (r) => ({ exists: () => !!docs[r], data: () => docs[r] }), set: (r, v) => {
        if (old && ('org' in v || 'typed' in v)) throw Object.assign(new Error('no'), { code: 'permission-denied' });
        count.writes++; docs[r] = v;
      } });
    },
  };
  return { s, count };
}
const seedDocs = () => {
  const d = {};
  for (const p of [{ ...host('a'), old: 1 }, guest('a', 1, 'Juan Gómez', 10, { rosterId: 'card1', old: 1 }), host('b'), guest('b', 1, 'Juan Gómez', 20, { selfGuest: true })]) { const { id, ...r } = p; d['players/' + id] = r; }
  d['selfGuestBooks/' + RID + '__' + ORG] = { rosterId: RID, organizerUid: ORG, shareToken: 't', names: ['Juan Gómez'], updatedAt: 1 };
  return d;
};

test('v342: el organizador migra una vez y actualiza el apodo sin volver a recorrer', async () => {
  const m = mem();
  m.set('f7c-gb-old-' + ORG, 'true');
  m.set('f7c-gb-seen-' + ORG, JSON.stringify({ [RID]: ['juan gomez'] }));
  const docs = seedDocs();
  const { s, count } = fake(docs);
  s.state.roster.push({ id: 'card1', name: 'Juan Gómez', shortName: 'Toto' });
  const book = () => docs['selfGuestBooks/' + RID + '__' + ORG];
  await s.syncGuestBooks();
  assert.deepEqual(book().org, { 'Juan Gómez': 'Toto' });
  assert.equal(count.scans, 1);
  await s.syncGuestBooks();
  assert.equal(count.tx, 1);
  s.state.roster = [s.state.roster[0], { id: 'card1', name: 'Juan Gómez', shortName: 'Pipa' }];
  await s.syncGuestBooks();
  assert.deepEqual(book().org, { 'Juan Gómez': 'Pipa' });
  assert.equal(count.scans, 1);
  // Una app v341 borra el origen; el organizador lo repone.
  const { org, ...plain } = book();
  docs['selfGuestBooks/' + RID + '__' + ORG] = plain;
  s.state.players = [...s.state.players, host('c'), guest('c', 1, 'Juan Gómez', 30, { selfGuest: true })];
  await s.syncGuestBooks();
  assert.deepEqual(book().org, { 'Juan Gómez': 'Pipa' });
  assert.equal(count.scans, 1);
});

test('v342: con reglas viejas el organizador sigue como v341', async () => {
  const m = mem();
  const docs = seedDocs();
  delete docs['selfGuestBooks/' + RID + '__' + ORG];
  const { s, count } = fake(docs, { old: true });
  await s.syncGuestBooks();
  assert.deepEqual(docs['selfGuestBooks/' + RID + '__' + ORG].names, ['Juan Gómez']);
  assert.equal(docs['selfGuestBooks/' + RID + '__' + ORG].org, undefined);
  assert.equal(m.get('f7c-gb3-old-' + ORG), undefined);
  const tx = count.tx;
  await s.syncGuestBooks();
  assert.equal(count.tx, tx);
  assert.equal(count.scans, 1);
});
