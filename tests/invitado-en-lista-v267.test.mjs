// v267: el invitado se ve «Juan (Inv. de X)» en la lista, Equipos y el
// texto copiado. No se escribe en la ficha ni en el partido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guestListedName, GUEST_OF_LABEL } from '../js/guests.js';
import { teamsMessage } from '../js/teams.js';

test('Juan (Inv. de Agus Y): el sufijo usa el nombre que se ve del anfitrión', () => {
  assert.equal(GUEST_OF_LABEL, 'Inv. de');
  assert.equal(guestListedName('Juan', 'Agus Y'), 'Juan (Inv. de Agus Y)');
  assert.equal(guestListedName('Jairo', 'Alfonso L'), 'Jairo (Inv. de Alfonso L)');
  assert.equal(guestListedName('Juan', 'Agus Y', { storedName: 'Juan' }), 'Juan (Inv. de Agus Y)');
  // Idempotente: no duplica el sufijo.
  assert.equal(guestListedName('Juan (Inv. de Agus Y)', 'Agus Y'), 'Juan (Inv. de Agus Y)');
});

test('un nombre automático que ya lleva el anfitrión no suma otro sufijo', () => {
  assert.equal(guestListedName('Invitado 1 (Alfonso L)', 'Alfonso L', { storedName: 'Invitado 1 (Alfonso L)' }), 'Invitado 1 (Alfonso L)');
  assert.equal(guestListedName('Invitado 1 (Alfonso L)', 'Alfonso L'), 'Invitado 1 (Alfonso L)');
  assert.equal(guestListedName('Amigo 2 (Agus Y)', 'Agus Y', { storedName: 'Amigo 2 (Agus Y)' }), 'Amigo 2 (Agus Y)');
  // Viejo «Invitado 1» sin paréntesis sí aclara quién invita.
  assert.equal(guestListedName('Invitado 1', 'Alfonso L', { storedName: 'Invitado 1' }), 'Invitado 1 (Inv. de Alfonso L)');
});

test('sin anfitrión o si no es invitado, el nombre no cambia', () => {
  assert.equal(guestListedName('Juan', ''), 'Juan');
  assert.equal(guestListedName('', 'Agus Y'), '');
  assert.equal(guestListedName('  Jairo  ', '  Agus Y  '), 'Jairo (Inv. de Agus Y)');
});

test('el mensaje de Equipos usa el nombre ya armado (vista, no el guardado)', () => {
  const text = teamsMessage({
    when: 'Sábado 29/11 · 20:00 hs',
    venue: 'Sede Ficticia',
    players: [
      { id: 'h', name: 'Agus Y' },
      { id: 'g', name: 'Juan (Inv. de Agus Y)' },
    ],
    teams: { bib: ['g'], plain: ['h'] },
  });
  assert.match(text, /1\. Juan \(Inv\. de Agus Y\)/);
  assert.match(text, /1\. Agus Y/);
  assert.doesNotMatch(text, /invitado de/);
});

test('app.js: lista, Equipos y listText usan listedName; no se escribe la ficha', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const nameRow = app.slice(app.indexOf('function nameRow'), app.indexOf('function nameRow') + 400);
  assert.match(nameRow, /listedName\(p\)/);
  assert.doesNotMatch(nameRow, /shownName\(p\)/);
  assert.match(app, /name: listedName\(player\)/);
  assert.match(app, /suspendedName\(player, listedName\(player\)\)/);
  const list = app.slice(app.indexOf('function listText(m)'), app.indexOf('function waitingSection'));
  assert.match(list, /listedName\(p\)/);
  assert.doesNotMatch(list, /friendSuffix/);
  assert.doesNotMatch(list, /shownName\(p\)/);
  // Solo vista: no hay escritura de ficha ni del nombre del partido en este cambio.
  assert.match(app, /No se escribe en la ficha ni en el partido/);
  const tag = app.slice(app.indexOf('function friendTag'), app.indexOf('function friendSuffix'));
  assert.match(tag, /listedName\(player\) !== shownName\(player\)/);
});
