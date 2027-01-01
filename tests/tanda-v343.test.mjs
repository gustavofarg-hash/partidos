// v343: una persona, una sugerencia; las aclaraciones entre paréntesis no son apellidos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../js/self-guests.js';
import { givenName, rosterSeenBy } from '../js/roster.js';
import { FirebaseStore } from '../js/store.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ORG = 'orgPabloUidFicticio01';
const RID = 'FichaFicticiaV3430001';
const CARD = 'FichaDarioFicticia001';
const fold = G.foldGuestName;
const card = (id, name, shortName = '') => rosterSeenBy({ id, name, shortName, holders: [ORG], createdByUid: ORG }, { uid: ORG });
let seq = 0;
const rowsFor = (list) => {
  const out = [];
  list.forEach(([name, o = {}], i) => {
    const mid = 'm' + (++seq);
    const h = mid + '__' + RID;
    out.push({ id: h, matchId: mid, matchDate: '2099-01-01', name: 'Tito', rosterId: RID });
    out.push({ id: h + '_g', matchId: mid, matchDate: '2099-01-01', name, invitedBy: h, addedByUid: ORG, signedUpWith: ORG, createdAt: 100 + i, ...o });
  });
  return out;
};
const SHAPES = {
  prueba: () => card(CARD, 'Dario (Tito)', 'Dario'),
  produccion: () => card(CARD, 'Dario', 'Dario (Tito)'),
};
const reported = () => rowsFor([
  ['Dario (Tito)', { rosterId: null }], ['Dario (Tito)', { rosterId: null }],
  ['Elio (Tito)'], ['Ciro (Tito)'], ['Nilo'], ['Ivo (Tito)'],
  ['Dario', { rosterId: CARD }], ['Dario', { rosterId: CARD, shortName: 'Dario (Tito)' }], ['Dario', { rosterId: CARD, shortName: 'Dario (Tito)' }],
]);
const NAMES = ['Elio (Tito)', 'Dario (Tito)', 'Ciro (Tito)', 'Dario', 'Nilo', 'Ivo (Tito)'];
const v342Book = () => ({ names: [...NAMES], org: Object.fromEntries(NAMES.map((n) => [n, n === 'Dario' ? 'Dario' : ''])) });
const build = (rows, roster, prev = null) => G.organizerBook(prev, G.organizerGuestNames(rows, ORG).get(RID) || [], G.guestSources(rows, ORG).get(RID), roster);
const shown = (b, rows = []) => { const v = G.guestBookView(b.names, b, rows); const l = G.guestLabels(v.entries); return v.book.map((n) => l.get(v.keyOf(n))); };
const labels = (entries) => { const l = G.guestLabels(entries); return entries.map((e) => l.get(fold(e.name))); };

test('v343: versión', () => {
  assert.match(read('sw.js'), /f7c-v354/);
  assert.match(read('js/app.js'), /APP_VERSION = 'f7c-v354'/);
});

for (const [shape, mk] of Object.entries(SHAPES)) {
  test('v343: caso reportado, forma ' + shape, () => {
    const c = mk();
    const b = build(reported(), [c], v342Book());
    assert.deepEqual(b.names, ['Elio (Tito)', c.name, 'Ciro (Tito)', 'Nilo', 'Ivo (Tito)']);
    assert.deepEqual(shown(b), ['Elio', 'Dario', 'Ciro', 'Nilo', 'Ivo']);
    const v = G.guestBookView(b.names, b);
    assert.equal(v.keyOf('Dario'), v.keyOf('Dario (Tito)'));
    const own = [{ name: 'Dario' }];
    assert.ok(!G.guestPickList({ book: v.book, names: [''], own, keyOf: v.keyOf }).includes(c.name));
    assert.ok(!G.guestPickList({ book: v.book, names: ['Dario', ''], index: 1, keyOf: v.keyOf }).includes(c.name));
    // Idempotente.
    assert.deepEqual(build(reported(), [c], b), b);
  });
}

test('v343: la página del jugador une el libro de v342 sin migrar', () => {
  assert.deepEqual(shown(v342Book()), ['Elio', 'Dario', 'Ciro', 'Nilo', 'Ivo']);
  const v = G.guestBookView(NAMES, v342Book());
  assert.ok(!G.guestPickList({ book: v.book, names: [''], own: [{ name: 'Dario' }], keyOf: v.keyOf }).some((n) => n.startsWith('Dario')));
});

test('v343: alias distintos de una misma ficha', () => {
  const c = card(CARD, 'Dario Gómez', 'Daro');
  const rows = rowsFor([['Dario Viejo', { rosterId: CARD }], ['Daro'], ['Dario Gómez', { rosterId: CARD }]]);
  const b = build(rows, [c]);
  assert.deepEqual(b.names, ['Dario Gómez']);
  const v = G.guestBookView(b.names, b);
  assert.equal(v.keyOf('Dario Viejo'), v.keyOf('Dario Gómez'));
  assert.deepEqual(G.guestPickList({ book: v.book, names: ['viej'], mode: 'type', alias: v.aliasesOf, keyOf: v.keyOf }), ['Dario Gómez']);
  assert.equal(G.guestPickAvailable({ book: v.book, names: ['Dario Viejo'], keyOf: v.keyOf }), false);
  // Una app v342 sigue viendo el apodo.
  assert.equal(givenName({ name: 'Dario Gómez', shortName: b.org['Dario Gómez'] }), 'Daro');
});

test('v343: sin ficha, lo escrito y las elecciones con otro nombre', () => {
  const rows = rowsFor([['Dario (Tito)'], ['Dario'], ['Dario (Tito)', { selfGuest: true }]]);
  const b = build(rows, []);
  assert.deepEqual(b.names, ['Dario (Tito)']);
  assert.deepEqual(b.typed, []);
  assert.deepEqual(shown(b), ['Dario']);
  const t = build(rows, [], { names: ['Dario'], typed: ['Dario'] });
  assert.deepEqual(t.names, ['Dario']);
  assert.deepEqual(t.typed, ['Dario']);
  assert.equal(G.guestBookView(t.names, t).keyOf('Dario (Tito)'), 'dario');
  // El jugador escribe un alias: manda lo escrito.
  const names = G.playerBookNames(b, ['Dario']);
  assert.deepEqual(names, ['Dario (Tito)']);
  const after = { names, ...G.playerBookMeta(b, names, ['Dario']) };
  assert.deepEqual(shown(after), ['Dario']);
  const again = build(rows, [], after);
  assert.deepEqual(again.typed, ['Dario']);
});

test('v343: personas distintas siguen separadas', () => {
  assert.equal(build(rowsFor([['Dario (Tito)'], ['Dario (alto)']]), []).names.length, 2);
  assert.equal(build(rowsFor([['Dario Gómez'], ['Dario Pérez']]), []).names.length, 2);
  const two = [card('c1', 'Dario'), card('c2', 'Dario (Tito)')];
  const b = build(rowsFor([['Dario', { rosterId: 'c1' }], ['Dario (Tito)', { rosterId: 'c2' }]]), two);
  assert.equal(b.names.length, 2);
  assert.deepEqual(shown(b).sort(), ['Dario', 'Dario (Tito)']);
  // Un nombre sin ficha que coincide con dos fichas no se une a ninguna.
  const amb = [card('c1', 'Ana Ruiz', 'Anita'), card('c2', 'Ana Sosa', 'Anita')];
  const a = build(rowsFor([['Anita'], ['Ana Ruiz', { rosterId: 'c1' }], ['Ana Sosa', { rosterId: 'c2' }]]), amb);
  assert.equal(a.names.length, 3);
});

test('v343: aclaraciones', () => {
  const one = (name, nick = '') => labels([{ name, nick, short: true }])[0];
  for (const n of ['Dario (Tito)', 'Dario (Tito', 'Dario [Tito]', '(Tito) Dario', 'Dario (amigo de Tito)', 'Dario(Tito)']) assert.equal(one(n), 'Dario', n);
  assert.equal(one('Dario', 'Dario (Tito)'), 'Dario');
  assert.equal(one('Luis', '(Tito) Daro'), 'Daro');
  assert.equal(one('(Tito)'), 'Tito');
  assert.deepEqual(labels([{ name: 'Dario (Tito)', short: true }, { name: 'Dario (alto)', short: true }]), ['Dario (Tito)', 'Dario (alto)']);
  assert.deepEqual(labels([{ name: 'Dario Gómez (Tito)', short: true }, { name: 'Dario Pérez', short: true }]), ['Dario G.', 'Dario P.']);
  assert.deepEqual(labels([{ name: 'Dario Gómez 2', short: true }, { name: 'Dario -Pérez ⚽', short: true }]), ['Dario G.', 'Dario P.']);
  assert.deepEqual(labels([{ name: 'Dario (Tito)', short: false }]), ['Dario (Tito)']);
  for (const n of ['Dario (Tito)', 'Dario (alto)']) assert.ok(!shown(build(rowsFor([[n], ['Dario (otro)']]), [])).some((l) => l.includes('(.')));
});

test('v343: el saludo del anfitrión no cambia', () => {
  assert.equal(givenName({ name: 'Tito (Host)' }), 'Tito');
  assert.equal(givenName({ name: '(Host) Tito' }), '(Host)');
  assert.match(read('js/app.js'), /return givenName\(seen\) \|\| seen\?\.name \|\| person\?\.name \|\| '';/);
});

test('v343: el organizador limpia el libro una vez y no toca otros datos', async () => {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  m.set('f7c-gb2-old-' + ORG, 'true');
  m.set('f7c-gb2-seen-' + ORG, JSON.stringify({ [RID]: NAMES.map((n) => ({ n, a: 1, k: '' })) }));
  const rows = reported();
  const docs = { ['selfGuestBooks/' + RID + '__' + ORG]: { rosterId: RID, organizerUid: ORG, shareToken: 't', ...v342Book(), updatedAt: 1 } };
  const s = new FirebaseStore();
  s.db = {};
  s.actor = { uid: ORG, name: 'Pablo', role: 'organizer' };
  s.state = { ...s.state, players: [], roster: [{ id: RID, name: 'Tito', holders: [ORG] }, SHAPES.prueba()], playersReady: true, rosterReady: true, rosterLocks: {} };
  const writes = [];
  let scans = 0;
  const q = {};
  s.fs = {
    doc: (_d, c, id) => c + '/' + id, collection: () => q, query: () => q, where: () => q, orderBy: () => q, limit: () => q, startAfter: () => q,
    getDocs: async () => { scans++; return { docs: rows.map(({ id, ...d }) => ({ id, data: () => d })) }; },
    runTransaction: async (_d, fn) => fn({ get: async (r) => ({ exists: () => !!docs[r], data: () => docs[r] }), set: (r, v) => { writes.push(r); docs[r] = v; } }),
  };
  await s.syncGuestBooks();
  await s.syncGuestBooks();
  assert.equal(scans, 1);
  assert.deepEqual(writes, ['selfGuestBooks/' + RID + '__' + ORG]);
  assert.deepEqual(docs[writes[0]].names, ['Elio (Tito)', 'Dario (Tito)', 'Ciro (Tito)', 'Nilo', 'Ivo (Tito)']);
  s.state.roster = [s.state.roster[0], card(CARD, 'Dario Gómez', 'Dario')];
  await s.syncGuestBooks();
  assert.ok(docs[writes[0]].names.includes('Dario Gómez'));
  assert.equal(G.guestBookView(docs[writes[0]].names, docs[writes[0]]).keyOf('Dario (Tito)'), 'dario gomez');
});
