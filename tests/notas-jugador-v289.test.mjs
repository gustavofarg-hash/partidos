// v289: nota privada del jugador (playerNote) por organizador.
// Unit (sin Firebase). Datos ficticios: Tomás / Facundo / Lucas Ferraro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDemoStore } from '../js/store.js';
import { cleanPlayerNote, MAX_NOTE_TEXT } from '../js/profile.js';

const TOMAS = { uid: 'tomasFicticioV289', name: 'Tomás', role: 'organizer' };
const FACUNDO = { uid: 'facundoFicticioV289', name: 'Facundo', role: 'organizer' };
const NOTE = 'Prefiere jugar de defensor. Avisa siempre a último momento.';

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

test('cleanPlayerNote recorta a 400 y deja vacío si no hay texto', () => {
  assert.equal(MAX_NOTE_TEXT, 400);
  assert.equal(cleanPlayerNote('  hola  '), 'hola');
  assert.equal(cleanPlayerNote(''), '');
  assert.equal(cleanPlayerNote(null), '');
  assert.equal(cleanPlayerNote('x'.repeat(500)).length, 400);
});

test('un organizador guarda, edita y borra su playerNote; el otro no la ve', async () => {
  const { store, db, view } = memStore('f7c-v289-nota-a');
  store.setActor(TOMAS);
  const id = await store.addRoster({ name: 'Lucas Ferraro', shortName: 'Luca' }, 'Tomás');
  await store.setPlayerNote(id, NOTE);
  const seen = view();
  assert.equal(seen.rosterPlayerNotes[id], NOTE);
  assert.deepEqual(seen.rosterNotes[id], []);
  const raw = db().rosterNotes[`${id}_${TOMAS.uid}`];
  assert.equal(raw.ownerUid, TOMAS.uid);
  assert.equal(raw.rosterId, id);
  assert.equal(raw.playerNote, NOTE);
  assert.deepEqual(raw.notes, []);

  store.setActor(FACUNDO);
  const other = view();
  assert.equal(other.rosterPlayerNotes[id], undefined);
  assert.equal(other.rosterNotes[id], undefined);
  await store.setPlayerNote(id, 'Pide sentarse a veces.');
  const facundo = view();
  assert.equal(facundo.rosterPlayerNotes[id], 'Pide sentarse a veces.');
  assert.equal(db().rosterNotes[`${id}_${TOMAS.uid}`].playerNote, NOTE);
  assert.equal(db().rosterNotes[`${id}_${FACUNDO.uid}`].playerNote, 'Pide sentarse a veces.');

  store.setActor(TOMAS);
  assert.equal(view().rosterPlayerNotes[id], NOTE);
  await store.setPlayerNote(id, '  Ahora prefiere el mediocampo.  ');
  assert.equal(view().rosterPlayerNotes[id], 'Ahora prefiere el mediocampo.');
  await store.setPlayerNote(id, '   ');
  assert.equal(view().rosterPlayerNotes[id], undefined);
  assert.equal('playerNote' in db().rosterNotes[`${id}_${TOMAS.uid}`], false);
  assert.equal(db().rosterNotes[`${id}_${FACUNDO.uid}`].playerNote, 'Pide sentarse a veces.');
});

test('guardar notas de partido no borra playerNote, y al revés tampoco', async () => {
  const { store, db, view } = memStore('f7c-v289-nota-b');
  store.setActor(TOMAS);
  const id = await store.addRoster({ name: 'Lucas Ferraro' }, 'Tomás');
  await store.setPlayerNote(id, NOTE);
  await store.patchRoster(id, {
    notes: [{ id: 'n1', matchId: 'm1', matchDate: '2026-12-05', matchTime: '21:00', text: 'Llegó unos minutos tarde y pidió jugar atrás.', createdAt: 1, updatedAt: 1 }],
  });
  let raw = db().rosterNotes[`${id}_${TOMAS.uid}`];
  assert.equal(raw.playerNote, NOTE);
  assert.equal(raw.notes[0].text, 'Llegó unos minutos tarde y pidió jugar atrás.');
  assert.equal(view().rosterPlayerNotes[id], NOTE);
  assert.equal(view().rosterNotes[id].length, 1);

  await store.setPlayerNote(id, 'Prefiere jugar atrás.');
  raw = db().rosterNotes[`${id}_${TOMAS.uid}`];
  assert.equal(raw.playerNote, 'Prefiere jugar atrás.');
  assert.equal(raw.notes[0].text, 'Llegó unos minutos tarde y pidió jugar atrás.');
  assert.equal(view().rosterNotes[id][0].text, 'Llegó unos minutos tarde y pidió jugar atrás.');
});

test('Facundo, que no es titular, igual puede guardar su propia nota', async () => {
  const { store, view } = memStore('f7c-v289-nota-c');
  store.setActor(TOMAS);
  const id = await store.addRoster({ name: 'Lucas Ferraro' }, 'Tomás');
  store.setActor(FACUNDO);
  await store.setPlayerNote(id, NOTE);
  assert.equal(view().rosterPlayerNotes[id], NOTE);
  await assert.rejects(() => store.patchRoster(id, {
    notes: [{ id: 'n1', matchId: 'm1', matchDate: '2026-12-05', matchTime: '21:00', text: 'No debería poder.', createdAt: 1, updatedAt: 1 }],
  }));
  assert.deepEqual(view().rosterNotes[id] || [], []);
  assert.equal(view().rosterPlayerNotes[id], NOTE);
});

test('al unir fichas, si la que queda ya tiene playerNote se conserva; si no, pasa la de la otra', async () => {
  const { store, db, view } = memStore('f7c-v289-nota-d');
  store.setActor(TOMAS);
  const keep = await store.addRoster({ name: 'Lucas Ferraro' }, 'Tomás');
  const drop = await store.addRoster({ name: 'Luca Ferraro' }, 'Tomás');
  await store.setPlayerNote(keep, 'Nota de la ficha que queda.');
  await store.setPlayerNote(drop, 'Nota de la ficha que se une.');
  await store.mergeRoster(keep, drop, { name: 'Lucas Ferraro' });
  assert.equal(view().rosterPlayerNotes[keep], 'Nota de la ficha que queda.');
  assert.equal(view().rosterPlayerNotes[drop], undefined);
  assert.equal(db().rosterNotes[`${keep}_${TOMAS.uid}`].playerNote, 'Nota de la ficha que queda.');
  assert.equal(db().rosterNotes[`${drop}_${TOMAS.uid}`], undefined);

  const keepEmpty = await store.addRoster({ name: 'Diego Soto' }, 'Tomás');
  const dropOnly = await store.addRoster({ name: 'Di Soto' }, 'Tomás');
  await store.setPlayerNote(dropOnly, 'Solo estaba en la ficha que se une.');
  await store.mergeRoster(keepEmpty, dropOnly, { name: 'Diego Soto' });
  assert.equal(view().rosterPlayerNotes[keepEmpty], 'Solo estaba en la ficha que se une.');
});

test('la tarjeta va arriba de Notas de partido, con el hint, los botones y los colores del mockup', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /const VERSION = 'f7c-v300c'/);
  assert.match(app, /const APP_VERSION = 'f7c-v300c'/);

  const playerAt = app.indexOf('Notas del jugador');
  const matchAt = app.indexOf('Notas de partido');
  assert.ok(playerAt > 0 && playerAt < matchAt);

  assert.match(app, /Solo la ves vos\./);
  assert.match(app, /btn-add-player-note/);
  assert.match(app, /data-player-note-edit/);
  assert.match(app, /data-player-note-del/);
  assert.match(app, /panel-player-notes/);
  assert.match(app, /pnote player-note/);
  assert.match(app, /setPlayerNote/);
  assert.doesNotMatch(app.slice(app.indexOf('function playerNotesMarkup'), app.indexOf('function notesMarkup')), /\.when/);

  assert.match(css, /html\.dark \.panel-player-notes h2 \{ color: #7ee0d6; \}/);
  assert.match(css, /html\.dark \.pnote\.player-note \{ background: #143a42; border-color: #3db8ae; \}/);
});
