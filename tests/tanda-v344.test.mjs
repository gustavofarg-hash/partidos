// v344: sección Amigos por organizador, simetría, unión/borrado y Autoservicio vinculado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeFriendLists, friendsOf, addFriends, removeFriend,
  removeRosterFromFriends, mergeFriendLists, searchFriendCandidates, buildPublishedFriends,
} from '../js/friends.js';
import { guestBookView, guestLabels, guestPickList, guestPickAvailable, playerBookMeta, foldGuestName } from '../js/self-guests.js';
import { createDemoStore, FirebaseStore } from '../js/store.js';
import { rowsOfPerson } from '../js/roster.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');
const ORG = 'orgPabloUidFicticio01';
const ORG2 = 'orgOtroUidFicticio002';
const DANTE = 'FichaDanteFicticia001';
const NAHUEL = 'FichaNahuelFicticia02';
const BRUNO = 'FichaBrunoFicticia003';
const CIRO = 'FichaCiroFicticia0004';
const LITO = 'FichaLitoFicticia0005';
const ARIEL = 'FichaArielFicticia006';

const mem = () => {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  return m;
};

test('v344: versión y precarga de friends.js', () => {
  assert.match(read('sw.js'), /f7c-v351/);
  assert.match(read('sw.js'), /'js\/friends\.js'/);
  assert.match(app, /APP_VERSION = 'f7c-v351'/);
});

test('v344: ubicación de Amigos y texto eliminado de Próximos partidos', () => {
  const prof = app.slice(app.indexOf('function renderProfile('), app.indexOf('function renderProfile(') + 4500);
  const iPart = prof.indexOf('${partidosSection(person)}');
  const iFri = prof.indexOf('${friendsSection(person)}');
  const iLev = prof.indexOf('<h2>Nivel de juego</h2>');
  assert.ok(iPart > 0 && iFri > iPart && iLev > iFri, 'Amigos va entre Próximos partidos y Nivel de juego');
  assert.ok(!app.includes('Para anotarlo marcá los partidos y al final tocá el botón Anotar'));
  assert.match(app, /Solo vos ves y modificás esta lista\. Cada organizador tiene la suya\./);
  assert.match(app, /¿Quitar a \$\{friend\.name\} de los amigos de \$\{person\.name\}\? También se va a quitar a \$\{pShort\} de los amigos de \$\{fShort\}\./);
});

test('v344: simetría al agregar, quitar, borrar y unir fichas', () => {
  let lists = addFriends({}, DANTE, [NAHUEL, BRUNO, DANTE]);
  assert.deepEqual(friendsOf(lists, DANTE), [BRUNO, NAHUEL]);
  assert.deepEqual(friendsOf(lists, NAHUEL), [DANTE]);
  assert.deepEqual(friendsOf(lists, BRUNO), [DANTE]);

  lists = addFriends(lists, NAHUEL, [LITO]);
  lists = removeFriend(lists, DANTE, NAHUEL);
  assert.deepEqual(friendsOf(lists, DANTE), [BRUNO]);
  assert.deepEqual(friendsOf(lists, NAHUEL), [LITO]);

  lists = removeRosterFromFriends(lists, BRUNO);
  assert.deepEqual(friendsOf(lists, DANTE), []);
  assert.deepEqual(friendsOf(lists, BRUNO), []);

  let m = addFriends({}, DANTE, [BRUNO, CIRO]);
  m = addFriends(m, NAHUEL, [DANTE, CIRO, LITO]);
  const merged = mergeFriendLists(m, DANTE, NAHUEL);
  assert.deepEqual(friendsOf(merged, DANTE), [BRUNO, CIRO, LITO]);
  assert.deepEqual(friendsOf(merged, NAHUEL), []);
  assert.deepEqual(friendsOf(merged, LITO), [DANTE]);
  assert.ok(!friendsOf(merged, DANTE).includes(DANTE));
  assert.deepEqual(normalizeFriendLists({ [DANTE]: [NAHUEL] }), { [DANTE]: [NAHUEL], [NAHUEL]: [DANTE] });
});

test('v344: búsqueda de candidatos por nombre, apodo o teléfono sin acentos', () => {
  const roster = [
    { id: DANTE, name: 'Dante Ferreyra', shortName: 'Dante', phone: '5491155550101' },
    { id: ARIEL, name: 'Ariel Montes', shortName: 'Ari', phone: '5491155550105' },
    { id: BRUNO, name: 'Bruno Arce', shortName: 'Bru', phone: '5491155550103' },
    { id: CIRO, name: 'Ciro Paz', shortName: 'Cirito', phone: '5491155550104' },
    { id: NAHUEL, name: 'Nahuel Gómez', shortName: 'Nahu', phone: '5491155550102' },
  ];
  const byAr = searchFriendCandidates(roster, 'ar', { excludeId: DANTE, existingIds: [BRUNO] });
  assert.deepEqual(byAr.map((x) => [x.person.id, x.isFriend]), [[ARIEL, false], [BRUNO, true]]);
  assert.ok(!byAr.some((x) => x.person.id === DANTE));
  assert.deepEqual(searchFriendCandidates(roster, 'gomez', { excludeId: DANTE }).map((x) => x.person.id), [NAHUEL]);
  assert.deepEqual(searchFriendCandidates(roster, 'cirito', { excludeId: DANTE }).map((x) => x.person.id), [CIRO]);
  assert.deepEqual(searchFriendCandidates(roster, '5555-0102', { excludeId: DANTE }).map((x) => x.person.id), [NAHUEL]);
});

test('v344: publicación mínima sin teléfonos, sin suspendidos y con anotados en el partido', () => {
  const roster = [
    { id: DANTE, name: 'Dante Ferreyra', phone: '5491155550101', holders: [ORG] },
    { id: BRUNO, name: 'Bruno Arce', shortName: 'Bruno', phone: '5491155550103', holders: [ORG] },
    { id: CIRO, name: 'Ciro Paz', phone: '5491155550104', holders: [ORG] },
    { id: LITO, name: 'Lito Franco', phone: '5491155550108', holders: [ORG] },
    { id: NAHUEL, name: 'Nahuel Acosta', phone: '5491155550102', holders: [ORG] },
  ];
  const matches = [{ id: '2099-03-01_2000', date: '2099-03-01', time: '20:00', playerVisible: true }];
  const players = [{ id: 'p1', matchId: '2099-03-01_2000', matchDate: '2099-03-01', name: 'Ciro Paz', rosterId: CIRO }];
  const suspensions = [{ id: LITO + '_' + ORG, rosterId: LITO, ownerUid: ORG, suspended: true }];

  const pub = buildPublishedFriends(DANTE, [BRUNO, CIRO, LITO, NAHUEL], { roster, players, matches, suspensions, organizerUid: ORG, today: '2099-02-01' });
  assert.deepEqual(Object.keys(pub.friends).sort(), [BRUNO, CIRO, NAHUEL]);
  assert.equal(pub.friends[LITO], undefined);
  assert.equal(JSON.stringify(pub).includes('5555'), false);
  assert.deepEqual(pub.taken, { '2099-03-01_2000': [CIRO] });
});

test('v344: Autoservicio mezcla amigos e invitados en orden alfabético, sin duplicados ni ya anotados', () => {
  const doc = {
    names: ['Tomás Ruiz', 'Juan Gómez', 'Juan Pérez', 'Nahuel Acosta', 'Elio Sosa'],
    org: { 'Tomás Ruiz': '', 'Juan Gómez': '', 'Juan Pérez': '', 'Nahuel Acosta': '', 'Elio Sosa': '' },
    friends: { [BRUNO]: { n: 'Bruno Arce', k: 'Bruno' }, [CIRO]: { n: 'Ciro Paz' }, [NAHUEL]: { n: 'Nahuel Acosta' } },
    taken: { m1: [CIRO] },
  };
  const view = guestBookView(doc.names, doc);
  const labels = guestLabels(view.entries);
  const own = [...view.takenNamesFor('m1')];
  const list = guestPickList({ book: view.book, names: [''], index: 0, own, mode: 'all', keyOf: view.keyOf });
  list.sort((a, b) => foldGuestName(labels.get(view.keyOf(a))).localeCompare(foldGuestName(labels.get(view.keyOf(b))), 'es'));
  assert.deepEqual(list.map((n) => labels.get(view.keyOf(n))), ['Bruno', 'Elio', 'Juan G.', 'Juan P.', 'Nahuel', 'Tomás']);
  assert.equal(view.rosterIdOf('Nahuel Acosta'), NAHUEL);
  assert.equal(view.rosterIdOf('Bruno Arce'), BRUNO);
  assert.equal(view.rosterIdOf('Tomás Ruiz'), '');
  assert.equal(guestPickAvailable({ book: view.book, names: [''], index: 0, own, keyOf: view.keyOf }), true);
  const kept = playerBookMeta(doc, doc.names, ['Fede']);
  assert.deepEqual(kept.friends, doc.friends);
  assert.deepEqual(kept.taken, doc.taken);
});

test('v344: demo guarda amigos simétricos, vincula invitado y refleja deuda en la ficha del amigo', async () => {
  const m = mem();
  const demo = createDemoStore();
  demo.key = 'f7c-v351-demo';
  demo.setActor({ uid: ORG, name: 'Pablo', role: 'organizer' });
  const mid = await demo.addMatch({ date: '2099-03-02', time: '20:00', capacity: 14, price: 5000 }, 'Pablo');
  const db = () => JSON.parse(m.get(demo.key));
  const seed = db();
  Object.assign(seed.matches[mid], { viewers: ['*'], adders: ['*'], playerVisible: true, createdByUid: ORG });
  seed.roster[DANTE] = { name: 'Dante Ferreyra', holders: [ORG], createdByUid: ORG };
  seed.roster[NAHUEL] = { name: 'Nahuel Acosta', shortName: 'Nahuel', holders: [ORG], createdByUid: ORG };
  seed.roster[BRUNO] = { name: 'Bruno Arce', holders: [ORG], createdByUid: ORG };
  m.set(demo.key, JSON.stringify(seed));

  await demo.addFriends(DANTE, [NAHUEL, BRUNO]);
  assert.deepEqual(friendsOf(db().rosterFriends[ORG].lists, DANTE), [BRUNO, NAHUEL]);
  assert.deepEqual(friendsOf(db().rosterFriends[ORG].lists, NAHUEL), [DANTE]);

  demo.setActor({ uid: ORG2, name: 'Otro', role: 'organizer' });
  assert.deepEqual(friendsOf(db().rosterFriends[ORG2]?.lists, DANTE), []);

  demo.setActor({ uid: '', name: '', role: 'player' });
  const loaded = await demo.loadSelfGuests(DANTE, ORG);
  assert.deepEqual(Object.keys(loaded.meta.friends).sort(), [BRUNO, NAHUEL]);
  await demo.selfGuestJoin(
    { id: mid, ...db().matches[mid] },
    { id: DANTE, name: 'Dante Ferreyra', holders: [ORG] },
    ['Nahuel Acosta', 'Pepe'],
    { organizer: { uid: ORG, name: 'Pablo', token: 'tokenPabloFicticio123456' }, typed: ['Pepe'], links: [NAHUEL, ''] },
  );
  const players = Object.entries(db().players).map(([id, p]) => ({ id, ...p }));
  assert.equal(players.find((p) => p.name === 'Nahuel Acosta').rosterId, NAHUEL);
  assert.equal(players.find((p) => p.name === 'Pepe').rosterId, undefined);
  assert.equal(rowsOfPerson(players, { id: NAHUEL, name: 'Nahuel Acosta' }).length, 1);

  demo.setActor({ uid: ORG, name: 'Pablo', role: 'organizer' });
  await demo.deleteRoster(BRUNO);
  assert.deepEqual(friendsOf(db().rosterFriends[ORG].lists, DANTE), [NAHUEL]);
});

test('v344: FirebaseStore publica amigos en selfGuestBooks sin invitados previos', async () => {
  mem();
  const s = new FirebaseStore();
  s.db = {};
  s.actor = { uid: ORG, name: 'Pablo', role: 'organizer' };
  const docs = {};
  s.state = {
    ...s.state, players: [],
    matches: [{ id: '2099-03-01_2000', date: '2099-03-01', time: '20:00', playerVisible: true }],
    roster: [{ id: DANTE, name: 'Dante Ferreyra', holders: [ORG] }, { id: NAHUEL, name: 'Nahuel Acosta', shortName: 'Nahuel', holders: [ORG] }],
    rosterFriends: { [DANTE]: [NAHUEL], [NAHUEL]: [DANTE] }, suspensions: [],
    playersReady: true, rosterReady: true, rosterLocks: {},
  };
  const q = {};
  s.fs = {
    doc: (_d, c, id) => c + '/' + id, collection: () => q, query: () => q, where: () => q, orderBy: () => q, limit: () => q, startAfter: () => q,
    getDocs: async () => ({ docs: [] }),
    runTransaction: async (_d, fn) => fn({ get: async (r) => ({ exists: () => !!docs[r], data: () => docs[r] }), set: (r, v) => { docs[r] = v; } }),
  };
  await s.syncGuestBooks();
  assert.deepEqual(docs['selfGuestBooks/' + DANTE + '__' + ORG].friends, { [NAHUEL]: { n: 'Nahuel Acosta', k: 'Nahuel' } });
  assert.deepEqual(docs['selfGuestBooks/' + NAHUEL + '__' + ORG].friends, { [DANTE]: { n: 'Dante Ferreyra' } });
});