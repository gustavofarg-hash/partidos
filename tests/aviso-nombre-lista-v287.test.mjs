// v287: el aviso compara el nombre nuevo contra el visible (apodo / displayName)
// y contra el guardado (players.name y el base de la ficha). En el texto va
// el de la lista. Nombres inventados: «Rodrigo Benítez» / apodo «Rodri B».
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { displayName } from '../js/roster.js';
import {
  normalizePlayerName,
  similarListedNames,
  similarPlayerAsk,
  similarPlayerNames,
} from '../js/similar-names.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const mates = [{
  id: 'p-otro',
  name: 'Rodrigo Benítez',
  shortName: '',
  rosterId: 'roster-otro-rodri',
  addedBy: 'Luis',
  signedUpWithName: 'Luis',
}];
const roster = [{
  id: 'roster-otro-rodri',
  name: 'Rodrigo Benítez',
  baseName: 'Rodrigo Benítez',
  shortName: 'Rodri B',
  baseShortName: 'Rodri B',
  ownView: false,
  holders: ['uid-otro'],
  level: 5.5,
}];
const nameOf = (row) => displayName(row, roster);

test('coincide solo el apodo: avisa y en el texto va el nombre de la lista', () => {
  assert.equal(displayName(mates[0], roster), 'Rodri B');
  assert.deepEqual(similarPlayerNames('Rodri B', mates.map((row) => row.name)), []);
  assert.deepEqual(similarListedNames('Rodri B', mates, { nameOf }), ['Rodri B']);
  assert.match(similarPlayerAsk('Rodri B', ['Rodri B']), /partido: Rodri B\./);
});

test('coincide solo el nombre guardado: avisa y en el texto va el de la lista', () => {
  assert.deepEqual(similarPlayerNames('Rodrigo Benítez', ['Rodri B']), []);
  const hits = similarListedNames('Rodrigo Benítez', mates, { nameOf });
  assert.deepEqual(hits, ['Rodri B']);
  assert.match(similarPlayerAsk('Rodrigo Benítez', hits), /partido: Rodri B\./);
  assert.doesNotMatch(similarPlayerAsk('Rodrigo Benítez', hits), /Rodrigo Benítez\./);
});

test('también avisa si el apodo está en la fila del partido y no en la ficha', () => {
  const row = { id: 'p2', name: 'Rodrigo Benítez', shortName: 'Rodri B', rosterId: 'otro' };
  assert.equal(displayName(row, []), 'Rodri B');
  assert.deepEqual(similarPlayerNames('Rodri B', [row.name]), []);
  assert.deepEqual(
    similarListedNames('Rodri B', [row], { nameOf: (item) => displayName(item, []) }),
    ['Rodri B'],
  );
});

test('coincide solo el nombre base de la ficha: en el texto va el visible', () => {
  const row = {
    id: 'p-base',
    name: 'Lucas Pérez',
    docName: 'Lucas Pérez',
    shortName: 'Rodri B',
    rosterId: 'r-base',
  };
  const hits = similarListedNames('Rodrigo Benítez', [row], {
    nameOf: (item) => displayName(item, []),
    alsoNames: () => ['Lucas Pérez', 'Rodrigo Benítez'],
  });
  assert.deepEqual(hits, ['Rodri B']);
});

test('names.{uid} de otro organizador no se usa; vale el apodo base o el nombre mostrado', () => {
  const ficha = {
    id: 'roster-otro-rodri',
    name: 'Rodrigo Benítez',
    baseName: 'Rodrigo Benítez',
    shortName: 'Rodri B',
    baseShortName: 'Rodri B',
    ownView: false,
    holders: ['uid-otro'],
    names: { 'uid-otro': { name: 'Rodri B', shortName: 'Rodri B' } },
  };
  assert.equal(displayName(mates[0], [ficha]), 'Rodri B');
  assert.deepEqual(
    similarListedNames('rodri b', mates, { nameOf: (row) => displayName(row, [ficha]) }),
    ['Rodri B'],
  );
});

test('el mismo rosterId no entra en el aviso de nombre parecido', () => {
  assert.deepEqual(
    similarListedNames('Rodri B', mates, {
      nameOf,
      exceptRosterId: 'roster-otro-rodri',
    }),
    [],
  );
  assert.deepEqual(
    similarListedNames('Rodrigo Benítez', mates, {
      nameOf,
      exceptRosterId: 'roster-otro-rodri',
    }),
    [],
  );
});

test('caracteres invisibles o espacios raros no esconden un nombre igual', () => {
  assert.equal(normalizePlayerName('Rodri\u200b B'), 'rodri b');
  assert.equal(normalizePlayerName('Rodri\u00a0B'), 'rodri b');
  assert.deepEqual(similarPlayerNames('Rodri B', ['Rodri\u200b B']), ['Rodri\u200b B']);
  const row = { id: 'p3', name: 'Rodri B\u200b', rosterId: 'r-3' };
  assert.deepEqual(similarListedNames('Rodri B', [row]), ['Rodri B\u200b']);
});

test('el texto del aviso sigue siendo ⚠️ ATENCIÓN ‼️', () => {
  const text = similarPlayerAsk('Rodri B', ['Rodri B']);
  assert.ok(text.startsWith('⚠️ ATENCIÓN ‼️\n\n'));
  assert.match(text, /¿Querés agregar igual a Rodri B\?$/);
});

test('Agregar jugador (nombre a mano, búsqueda, lugar libre, espera) usa visible y guardado', () => {
  const add = app.slice(app.indexOf('const hostLabel = usePick'), app.indexOf('function friendRowValues'));
  assert.match(add, /similarListedNames\(incomingName, mates/);
  assert.match(add, /nameOf: shownName/);
  assert.match(add, /alsoNames: storedPlayerNames/);
  assert.match(add, /exceptRosterId: host\.rosterId/);
  assert.match(add, /askConfirm\(similarPlayerAsk\(incomingName, similar\), \{ okText: 'Agregar igual', alert: true \}\)/);
  assert.match(app, /function storedPlayerNames\(player\)/);
  // Lugar libre y espera abren el mismo formulario.
  assert.match(app, /function openAddPlayer\(match, \{ waiting = false \} = \{\}\) \{\n  openPlayerForm\(match, null, \{ add: true, waiting: waiting === true \}\);/);
});

test('Anotar desde la ficha también pide confirmación con alerta', () => {
  const block = app.slice(app.indexOf('function bindPartidos'), app.indexOf('function openNoteForm'));
  assert.match(block, /similarListedNames\(incomingName, matesOf\(row\.match\.id\)/);
  assert.match(block, /nameOf: shownName/);
  assert.match(block, /alsoNames: storedPlayerNames/);
  assert.match(block, /exceptRosterId: person\.id/);
  assert.match(block, /askConfirm\(similarPlayerAsk\(incomingName, similar\), \{ okText: 'Agregar igual', alert: true \}\)/);
});

test('Autoservicio, invitados y el store no disparan el aviso', () => {
  const self = app.slice(app.indexOf('function bindSelfSignup'), app.indexOf('function myPendingSignups'));
  assert.doesNotMatch(self, /similarListedNames|similarPlayerNames/);
  const friendFn = app.slice(app.indexOf('function openFriendForm'), app.indexOf('function openFriendForm') + 4000);
  assert.doesNotMatch(friendFn, /similarListedNames|similarPlayerNames/);
  assert.doesNotMatch(store, /similarListedNames|similarPlayerNames/);
});

test('versión f7c-v299c y reglas/funciones intactas', () => {
  assert.match(sw, /const VERSION = 'f7c-v299c'/);
  assert.match(app, /const APP_VERSION = 'f7c-v299c'/);
  assert.doesNotMatch(rules, /similarListedNames|similarPlayerNames|ATENCIÓN/);
});
