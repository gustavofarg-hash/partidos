// v284: aviso de nombre parecido al agregar un jugador. Nombres inventados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  namesLookSimilar,
  normalizePlayerName,
  similarPlayerAsk,
  similarPlayerNames,
} from '../js/similar-names.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

test('normaliza tildes, mayúsculas y espacios', () => {
  assert.equal(normalizePlayerName('  Martín  '), 'martin');
  assert.equal(normalizePlayerName('GONZALO PÉREZ'), 'gonzalo perez');
});

test('Martín y martin se consideran parecidos', () => {
  assert.equal(namesLookSimilar('Martín', 'martin'), true);
  assert.deepEqual(similarPlayerNames('martin', ['Martín']), ['Martín']);
});

test('Gonzalo y Gonzalu se consideran parecidos', () => {
  assert.equal(namesLookSimilar('Gonzalo', 'Gonzalu'), true);
  assert.deepEqual(similarPlayerNames('Gonzalu Pérez', ['Gonzalo Pérez']), ['Gonzalo Pérez']);
});

test('Juan y Juan Pérez se consideran parecidos (mismo nombre de pila)', () => {
  assert.equal(namesLookSimilar('Juan', 'Juan Pérez'), true);
  assert.equal(namesLookSimilar('Juan Pérez', 'Juan'), true);
  assert.deepEqual(similarPlayerNames('Juan', ['Laura Benítez', 'Juan Pérez']), ['Juan Pérez']);
});

test('nombres distintos no avisan', () => {
  assert.equal(namesLookSimilar('Diego Molina', 'Laura Benítez'), false);
  assert.deepEqual(similarPlayerNames('Diego Molina', ['Laura Benítez', 'Valentina Paz']), []);
});

test('en nombres muy cortos (≤3) solo avisa con una letra de diferencia', () => {
  assert.equal(namesLookSimilar('Ana', 'Ani'), true);
  assert.equal(namesLookSimilar('Sol', 'Sal'), true);
  assert.equal(namesLookSimilar('Al', 'Bo'), false);
  assert.equal(namesLookSimilar('Ana', 'Juan'), false);
});

test('varios parecidos se listan y el texto del diálogo es el acordado', () => {
  const hits = similarPlayerNames('Juan', ['Juan Pérez', 'Juan Carlos', 'Laura Benítez']);
  assert.deepEqual(hits, ['Juan Pérez', 'Juan Carlos']);
  assert.equal(
    similarPlayerAsk('Juan', hits),
    '⚠️ ATENCIÓN ‼️\n\nYa hay un jugador con un nombre parecido en este partido: Juan Pérez, Juan Carlos. ¿Querés agregar igual a Juan?',
  );
});

test('el aviso está en Agregar jugador, con Agregar igual / Cancelar', () => {
  const add = app.slice(app.indexOf('const hostLabel = usePick'), app.indexOf('function friendRowValues'));
  assert.match(add, /similarListedNames\(incomingName, mates/);
  assert.match(add, /nameOf: shownName/);
  assert.match(add, /askConfirm\(similarPlayerAsk\(incomingName, similar\), \{ okText: 'Agregar igual', alert: true \}\)/);
  assert.match(add, /if \(!ok\) return;/);
  assert.match(add, /alreadyInMatch\(mates, host\)/);
  // No se engancha en el store (Autoservicio y altas automáticas no pasan por acá).
  assert.doesNotMatch(store, /similarPlayerNames|similarListedNames/);
  const friendFn = app.slice(app.indexOf('function openFriendForm'), app.indexOf('function openFriendForm') + 4000);
  assert.doesNotMatch(friendFn, /similarPlayerNames|similarListedNames/);
});

test('no cambia reglas de Firestore', () => {
  assert.doesNotMatch(rules, /similarPlayerNames|Agregar igual/);
});
