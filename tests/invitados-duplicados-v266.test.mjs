// v266: en «Cuántos invitados» no se elige ni se guarda un invitado repetido.
// En el formulario, el mismo nombre (normalizado) es duplicado. Contra el
// partido, solo la misma ficha o el mismo WhatsApp.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALREADY_IN_MATCH,
  GUEST_FORM_DUP,
  alreadyInMatch,
  guestFormConflict,
  guestGroupDupText,
  guestGroupError,
  guestMatchConflict,
  guestSuggestionTaken,
  guestSuggestionTakenLabel,
  isDuplicateText,
} from '../js/guests.js';

const juan = { name: 'Juan', phone: '5491100000001', rosterId: 'r-juan', hasPhone: true };
const nico = { name: 'Nico', phone: '5491100000002', rosterId: 'r-nico', hasPhone: true };

test('en el mismo formulario, el nombre se compara sin mayúsculas, acentos ni espacios de más', () => {
  assert.ok(guestFormConflict([{ name: 'Juan Pérez' }], { name: '  juan   perez ' }));
  assert.ok(guestFormConflict([{ name: 'José' }], { name: 'jose' }));
  assert.equal(guestFormConflict([{ name: 'Juan' }], { name: 'Nico' }), null);
  assert.ok(guestFormConflict([{ rosterId: 'r-juan' }], { rosterId: 'r-juan', name: 'Otro' }));
  assert.ok(guestFormConflict([juan], { name: 'Otro', phone: '5491100000001', hasPhone: true }));
  assert.equal(guestFormConflict([{ name: '' }], { name: '' }), null);
});

test('contra el partido, solo chocan la misma ficha o el mismo WhatsApp', () => {
  const mates = [
    { id: 'p1', name: 'Juan', invitedBy: 'h1' },
    { id: 'p2', ...juan, invitedBy: 'h2' },
  ];
  assert.equal(guestMatchConflict(mates, { name: 'Juan' }), null, 'otro Juan escrito a mano, sin ficha ni WhatsApp, entra');
  assert.equal(guestMatchConflict(mates, { name: 'Juan', rosterId: 'r-juan' })?.id, 'p2');
  assert.equal(guestMatchConflict(mates, { name: 'Otro', phone: '5491100000001', hasPhone: true })?.id, 'p2');
  assert.equal(guestMatchConflict(mates, { name: 'Juan' }, { exceptId: 'p1' }), null);
  // alreadyInMatch sigue frenando por nombre: no se cambió, para no tocar el Autoservicio.
  assert.ok(alreadyInMatch(mates, { name: 'juan' }));
});

test('las sugerencias: Ya anotado si ya está en el formulario o en el partido (ficha o WhatsApp)', () => {
  const person = { id: 'r-juan', name: 'Juan', phone: '5491100000001', hasPhone: true };
  assert.equal(guestSuggestionTaken(person, { formPeople: [{ name: 'juan' }] }), GUEST_FORM_DUP);
  assert.equal(guestSuggestionTakenLabel(GUEST_FORM_DUP), 'Ya anotado');
  assert.equal(guestSuggestionTakenLabel(ALREADY_IN_MATCH), 'Ya anotado');
  assert.equal(guestSuggestionTaken(person, { mates: [{ id: 'x', rosterId: 'r-juan' }] }), ALREADY_IN_MATCH);
  assert.equal(guestSuggestionTaken(person, { mates: [{ id: 'x', name: 'Juan' }] }), '', 'un Juan a mano en el partido no bloquea la ficha si no hay ficha ni WhatsApp en esa fila');
  assert.equal(guestSuggestionTaken(person, { mates: [{ id: 'x', phone: '5491100000001', hasPhone: true }] }), ALREADY_IN_MATCH);
  assert.equal(guestSuggestionTaken(nico, { mates: [{ id: 'p2', ...juan }], formPeople: [juan] }), '');
});

test('al guardar, el aviso nombra a los invitados tal como se escribieron', () => {
  assert.equal(
    guestGroupError([], [{ name: '  juan ' }, { name: 'JUAN' }]),
    'juan ya está en este formulario.',
  );
  assert.equal(
    guestGroupError([], [{ name: 'Juan' }, { name: 'Nico' }, { name: 'juan' }]),
    'Juan ya está en este formulario.',
  );
  assert.equal(
    guestGroupError([], [{ name: 'Juan' }, { name: 'Nico' }, { name: 'juan' }, { name: 'NICO' }]),
    'Juan y Nico ya están en este formulario.',
  );
  assert.equal(
    guestGroupError(
      [{ id: 'p2', ...juan }],
      [{ name: 'Ficticio Uno', rosterId: 'r-juan', phone: '5491100000001', hasPhone: true }],
    ),
    'Ficticio Uno ya está anotado en este partido.',
  );
  assert.equal(
    guestGroupError(
      [{ id: 'a', rosterId: 'r-juan' }, { id: 'b', rosterId: 'r-nico' }],
      [
        { name: 'Ficticio Uno', rosterId: 'r-juan' },
        { name: 'Ficticio Dos', rosterId: 'r-nico' },
      ],
    ),
    'Ficticio Uno y Ficticio Dos ya están anotados en este partido.',
  );
  // Dos Juan de distintos anfitriones, a mano, sin WhatsApp: se puede guardar.
  assert.equal(guestGroupError([{ id: 'p1', name: 'Juan', invitedBy: 'h1' }], [{ name: 'Juan', invitedBy: 'h2' }]), '');
  assert.equal(isDuplicateText('Juan ya está anotado en este partido.'), true);
  assert.equal(isDuplicateText('Juan y Nico ya están en este formulario.'), true);
  assert.equal(isDuplicateText('Ya estás anotado en este partido.'), false);
  assert.equal(guestGroupDupText('match', []), ALREADY_IN_MATCH);
});

test('el anfitrión nuevo del mismo alta también entra en la comparación del formulario', () => {
  assert.equal(
    guestGroupError([], [{ name: 'Nico' }], { newHost: { name: 'nico' } }),
    'nico ya está en este formulario.',
  );
});

test('bindGuestSuggest usa el estilo taken de Buscar guardados, y al guardar entra guestGroupError', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const suggest = app.slice(app.indexOf('function bindGuestSuggest'), app.indexOf('function bindGuestQty'));
  assert.match(suggest, /guestSuggestionTaken\(/);
  assert.match(suggest, /guestSuggestionTakenLabel\(/);
  assert.match(suggest, /class="roster-hit\$\{taken \? ' taken' : ''\}/);
  assert.match(suggest, /taken \? ' disabled' : ''/);
  const add = app.slice(app.indexOf('async function addSignedPlayer'), app.indexOf('function sameDayHostMatches'));
  assert.match(add, /guestGroupError\(/);
  assert.doesNotMatch(add, /const dup = signupError\(/);
  assert.match(app, /class="taken friend-dup"/);
  assert.match(app, /bindGuestQty\(\{ min: 0, value: 0/);
  assert.match(app, /bindGuestQty\(\{ min: 1, value: 1/);
});
