// v288: apodo propio (names.{uid}) en una ficha de otro organizador.
// Unit (sin Firebase). Datos ficticios: Luis / Diego / Pablo Romero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDemoStore } from '../js/store.js';
import { canEditRoster, canEditRosterNick } from '../js/edit-lock.js';
import {
  NICK_OWN_HINT,
  ROSTER_NICK_DENIED,
  displayName,
  nickOf,
  playersSeenBy,
  rosterBase,
  rosterHit,
  rosterNamePlan,
  rosterSeenBy,
  searchRoster,
} from '../js/roster.js';
import { similarListedNames } from '../js/similar-names.js';

const LUIS = { uid: 'luisFicticioV288', name: 'Luis', role: 'organizer' };
const DIEGO = { uid: 'diegoFicticioV288', name: 'Diego', role: 'organizer' };
const DIEGO_ADMIN = { ...DIEGO, role: 'admin' };
const FICHA = {
  id: 'pablo-romero',
  name: 'Pablo Romero',
  shortName: 'Pablo',
  holders: [LUIS.uid],
  createdByUid: LUIS.uid,
  createdBy: 'Luis',
};

function memStore(key) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = key;
  const db = () => JSON.parse(mem.get(key));
  let last = null;
  store.listeners.add((view) => { last = view; });
  const view = () => { store._emit(); return last; };
  return { store, db, view };
}

test('rosterNamePlan: ficha ajena escribe names.{uid}; el único titular sigue en la base', () => {
  assert.equal(rosterNamePlan(FICHA, DIEGO.uid, { shortName: 'Pablo R' }).mode, 'own');
  assert.deepEqual(rosterNamePlan(FICHA, DIEGO.uid, { shortName: 'Pablo R' }).entry, {
    name: 'Pablo Romero',
    shortName: 'Pablo R',
  });
  assert.equal(rosterNamePlan(FICHA, LUIS.uid, { shortName: 'Pablito' }).mode, 'base');
  assert.equal(rosterNamePlan({ name: 'Viejo' }, DIEGO.uid, { shortName: 'Vi' }).mode, 'base');
  const named = { name: 'Pablo Romero', createdBy: 'Luis' };
  assert.equal(rosterNamePlan(named, DIEGO.uid, { shortName: 'Pablo R' }, DIEGO).mode, 'own');
  assert.equal(rosterNamePlan(named, LUIS.uid, { shortName: 'Pablito' }, LUIS).mode, 'base');

  const shared = { ...FICHA, holders: [LUIS.uid, DIEGO.uid] };
  assert.equal(rosterNamePlan(shared, DIEGO.uid, { shortName: 'Pablo R' }).mode, 'own');
});

test('rosterNamePlan: al borrar el apodo ajeno (sin nombre propio) se saca la entrada', () => {
  const withNick = {
    ...FICHA,
    names: { [DIEGO.uid]: { name: 'Pablo Romero', shortName: 'Pablo R' } },
  };
  const plan = rosterNamePlan(withNick, DIEGO.uid, { shortName: '' });
  assert.deepEqual(plan, { mode: 'own', uid: DIEGO.uid, dropOwn: true });
  const custom = {
    ...FICHA,
    holders: [LUIS.uid, DIEGO.uid],
    names: { [DIEGO.uid]: { name: 'Pablito Romero', shortName: 'Pablo R' } },
  };
  const keep = rosterNamePlan(custom, DIEGO.uid, { shortName: '' });
  assert.equal(keep.dropOwn, undefined);
  assert.deepEqual(keep.entry, { name: 'Pablito Romero', shortName: '' });
});

test('rosterSeenBy marca ownName; rosterBase lo saca; el titular no ve el apodo ajeno', () => {
  const person = { ...FICHA, names: { [DIEGO.uid]: { name: 'Pablo Romero', shortName: 'Pablo R' } } };
  const diego = rosterSeenBy(person, DIEGO);
  assert.equal(diego.ownView, false);
  assert.equal(diego.ownName, true);
  assert.equal(diego.name, 'Pablo Romero');
  assert.equal(diego.shortName, 'Pablo R');
  const luis = rosterSeenBy(diego, LUIS);
  assert.equal(luis.ownView, true);
  assert.equal(luis.ownName, false);
  assert.equal(luis.shortName, 'Pablo');
  const base = rosterBase(diego);
  assert.equal('ownName' in base || 'ownView' in base || 'baseName' in base, false);
  assert.equal(base.shortName, 'Pablo');
  assert.deepEqual(base.names[DIEGO.uid], { name: 'Pablo Romero', shortName: 'Pablo R' });
});

test('nickOf y displayName usan el apodo propio aunque no sea titular, y ganan al del partido', () => {
  const roster = [rosterSeenBy({
    ...FICHA,
    names: { [DIEGO.uid]: { name: 'Pablo Romero', shortName: 'Pablo R' } },
  }, DIEGO)];
  const player = { id: 'p1', name: 'Pablo Romero', shortName: 'Otro apodo', rosterId: FICHA.id };
  assert.equal(nickOf(player, roster), 'Pablo R');
  assert.equal(displayName(player, roster), 'Pablo R');
  const seen = playersSeenBy([player], roster);
  assert.equal(seen[0].shortName, 'Pablo R');
  assert.equal(seen[0].docShortName, 'Otro Apodo');
  const luisRoster = [rosterSeenBy(roster[0], LUIS)];
  assert.equal(nickOf(player, luisRoster), 'Pablo');
  assert.equal(displayName(player, luisRoster), 'Pablo');
});

test('la búsqueda y el aviso de nombre parecido usan el nombre visible propio', () => {
  const roster = [rosterSeenBy({
    ...FICHA,
    names: { [DIEGO.uid]: { name: 'Pablo Romero', shortName: 'Pablo R' } },
  }, DIEGO)];
  assert.equal(rosterHit(roster[0], 'pablo r'), true);
  assert.equal(searchRoster(roster, 'Pablo R').map((row) => row.id).join(), FICHA.id);
  const players = playersSeenBy([{ id: 'p1', name: 'Pablo Romero', shortName: '', rosterId: FICHA.id }], roster);
  const hits = similarListedNames('Pablo Romero', players, { nameOf: (row) => displayName(row, roster) });
  assert.deepEqual(hits, ['Pablo R']);
});

test('canEditRosterNick: un organizador no titular puede guardar su apodo; no edita el resto de la ficha', () => {
  assert.equal(canEditRoster(FICHA, DIEGO), false);
  assert.equal(canEditRosterNick(FICHA, DIEGO), true);
  assert.equal(canEditRosterNick(FICHA, DIEGO_ADMIN), true);
  assert.equal(canEditRosterNick(FICHA, LUIS), true);
  assert.equal(canEditRosterNick(FICHA, { name: 'Diego', role: 'organizer' }), false);
  assert.equal(canEditRosterNick(null, DIEGO), false);
});

test('textos del aviso y de la ayuda en la ficha ajena', () => {
  assert.equal(ROSTER_NICK_DENIED, 'No se pudo guardar el apodo. Probá de nuevo en un rato; si sigue pasando, avisale a Gustavo.');
  assert.equal(NICK_OWN_HINT, 'Tu apodo no cambia lo que ve el organizador que lo agregó');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const roster = readFileSync(new URL('../js/roster.js', import.meta.url), 'utf8');
  assert.match(app, /ROSTER_NICK_DENIED/);
  assert.match(app, /nick-own-hint/);
  assert.match(app, /NICK_OWN_HINT/);
  assert.doesNotMatch(roster, /republicar las reglas de Firestore para la colección roster/);
});

test('demo: Diego guarda su apodo en la ficha de Luis y lo ve en todos los partidos; Luis no cambia', async () => {
  const { store, db, view } = memStore('f7c-test-v288-apodo');
  store.setActor(LUIS);
  const id = await store.addRoster({ name: 'Pablo Romero', shortName: 'Pablo' }, 'Luis');
  const m1 = await store.addMatch({ date: '2026-12-10', time: '20:00', capacity: 14, price: 9000 }, 'Luis');
  const m2 = await store.addMatch({ date: '2026-12-12', time: '21:00', capacity: 14, price: 9000 }, 'Luis');
  const vLuis = view();
  const match1 = vLuis.matches.find((row) => row.id === m1);
  const match2 = vLuis.matches.find((row) => row.id === m2);
  await store.addPlayer(match1, { name: 'Pablo Romero', shortName: 'Pablo', rosterId: id }, 'Luis');
  await store.addPlayer(match2, { name: 'Pablo Romero', shortName: 'Pablo', rosterId: id }, 'Luis');

  store.setActor(DIEGO);
  await store.setRosterNick(id, 'Pablo R');
  const raw = db().roster[id];
  assert.equal(raw.name, 'Pablo Romero');
  assert.equal(raw.shortName, 'Pablo');
  assert.deepEqual(raw.holders, [LUIS.uid]);
  assert.deepEqual(raw.names[DIEGO.uid], { name: 'Pablo Romero', shortName: 'Pablo R' });
  assert.equal(raw.names[LUIS.uid], undefined);
  for (const row of Object.values(db().players || {})) {
    if (row.rosterId === id) assert.equal(row.shortName, 'Pablo');
  }

  const vDiego = view();
  const seen = vDiego.roster.find((row) => row.id === id);
  assert.equal(seen.ownView, false);
  assert.equal(seen.ownName, true);
  assert.equal(seen.shortName, 'Pablo R');
  const diegoPlayers = playersSeenBy(vDiego.players, vDiego.roster).filter((row) => row.rosterId === id);
  assert.equal(diegoPlayers.length, 2);
  for (const player of diegoPlayers) {
    assert.equal(nickOf(player, vDiego.roster), 'Pablo R');
    assert.equal(displayName(player, vDiego.roster), 'Pablo R');
  }

  store.setActor(LUIS);
  const vOwner = view();
  const ownerSeen = vOwner.roster.find((row) => row.id === id);
  assert.equal(ownerSeen.shortName, 'Pablo');
  assert.equal(ownerSeen.name, 'Pablo Romero');
  const luisPlayers = playersSeenBy(vOwner.players, vOwner.roster).filter((row) => row.rosterId === id);
  for (const player of luisPlayers) {
    assert.equal(nickOf(player, vOwner.roster), 'Pablo');
    assert.equal(displayName(player, vOwner.roster), 'Pablo');
  }

  store.setActor(DIEGO);
  await store.setRosterNick(id, '');
  const cleared = db().roster[id];
  assert.equal(cleared.names, undefined);
  assert.equal(cleared.shortName, 'Pablo');
});

test('versión f7c-v300c y la regla corta de names.{uid}', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(sw, /const VERSION = 'f7c-v300c'/);
  assert.match(app, /const APP_VERSION = 'f7c-v300c'/);
  assert.match(rules, /v288: un organizador activo puede guardar solo su names\.\{uid\}/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['names', 'updatedAt'\]\)/);
});
