// v335: tarjeta del Autoservicio, sugerencias del organizador y WhatsApp del grupo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guestSignupLabel, laterGuestLabel, organizerGuestNames, addBookNames } from '../js/self-guests.js';
import { groupConfirmWhatsAppText, confirmWhatsAppText, confirmSlot } from '../js/confirm-notice.js';
import { isAutoGuestName } from '../js/guests.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('v335: versión', () => {
  assert.match(sw, /f7c-v338/);
  assert.match(app, /APP_VERSION = 'f7c-v338'/);
});

test('v335: textos del botón de anotarse', () => {
  assert.equal(guestSignupLabel(0), 'Anotarme');
  assert.equal(guestSignupLabel(1), 'Anotarme con 1 invitado');
  assert.equal(guestSignupLabel(2), 'Anotarme con 2 invitados');
  assert.equal(guestSignupLabel(0, true), 'Anotarme en lista de espera');
  assert.equal(guestSignupLabel(1, true), 'Anotarnos en lista de espera');
  assert.equal(guestSignupLabel(3, true), 'Anotarnos en lista de espera');
  // v336: nunca menciona la espera.
  assert.equal(laterGuestLabel(1), 'Agregar 1 invitado');
  assert.equal(laterGuestLabel(2), 'Agregar 2 invitados');
  assert.equal(laterGuestLabel(2, true), 'Agregar 2 invitados');
});

test('v335: tarjeta opción A', () => {
  const ui = app.slice(app.indexOf('function sgAddLink('), app.indexOf('async function sgSubmit('));
  assert.match(ui, /\+ Agregar invitados/);
  assert.match(ui, /\+ Agregar otro invitado/);
  assert.match(ui, /placeholder="\$\{label\}" aria-label="\$\{label\}"/);
  assert.match(ui, /signupGreetingName\(person\)\} \(yo\)/);
  assert.match(ui, /sgPayHtml\(player, guests, match, hostLabel\)/);
  assert.doesNotMatch(ui, /friend-qty|data-sg-minus|class="fname"|Sumar invitados/);
  assert.match(css, /#self-list \.self-join \.self-btn,\s*#self-list \.self-btn\.sg-fix \{\s*flex: 0 0 96px; width: 96px;/);
  assert.match(css, /#self-list \.self-card \* \{ font-size: inherit; \}/);
});

test('v335: nombres de invitados cargados por el organizador', () => {
  const O = 'orgA';
  const rows = [
    { id: 'h1', matchId: 'm1', rosterId: 'R1', name: 'Juan Prueba' },
    { id: 'h2', matchId: 'm2', rosterId: 'R1', name: 'Juan Prueba' },
    { id: 'h3', matchId: 'm1', rosterId: 'R2', name: 'Otro Prueba' },
    { id: 'g1', matchId: 'm1', matchDate: '2026-10-01', invitedBy: 'h1', name: 'Leo', addedByUid: O, phone: '5491100000000' },
    { id: 'g2', matchId: 'm2', matchDate: '2026-11-01', invitedBy: 'h2', name: 'leo', signedUpWith: O },
    { id: 'g3', matchId: 'm2', matchDate: '2026-11-01', invitedBy: 'h2', name: 'Nico', addedByUid: 'otro', signedUpWith: O },
    { id: 'g4', matchId: 'm1', invitedBy: 'h1', name: 'Invitado 1 (Juan)', addedByUid: O },
    { id: 'g5', matchId: 'm1', invitedBy: 'h1', name: 'Ajeno', addedByUid: 'otro' },
    { id: 'g6', matchId: 'm1', invitedBy: 'h3', name: 'Tomi', addedByUid: O },
    { id: 'g7', matchId: 'm9', invitedBy: 'h1', name: 'Cruzado', addedByUid: O },
  ];
  const map = organizerGuestNames(rows, O, isAutoGuestName);
  assert.deepEqual(map.get('R1'), ['leo', 'Nico']);
  assert.deepEqual(map.get('R2'), ['Tomi']);
  assert.equal(organizerGuestNames(rows, '', isAutoGuestName).size, 0);
  assert.deepEqual(addBookNames(['Facu'], ['facu', 'Leo']), ['Leo', 'Facu']);
  assert.deepEqual(addBookNames(['Facu', 'Leo'], ['Leo']), ['Facu', 'Leo']);
});

test('v335: WhatsApp del grupo', () => {
  const slot = { date: '2027-01-03', time: '21:00', place: 'Polideportivo Colegiales' };
  const s = confirmSlot(slot);
  assert.equal(groupConfirmWhatsAppText('Juan', slot, ['Leo', 'Nico', 'Tomi']), `Hola Juan, quedaste confirmado con tus invitados Leo, Nico y Tomi para el ${s}.`);
  assert.equal(groupConfirmWhatsAppText('Juan', slot, [{ name: 'Leo' }]), `Hola Juan, quedaste confirmado con tu invitado Leo para el ${s}.`);
  assert.equal(groupConfirmWhatsAppText('Juan', slot, ['Facu'], false), `Hola Juan, quedó confirmado tu invitado Facu para el ${s}.`);
  assert.equal(groupConfirmWhatsAppText('Juan', slot, ['Facu', 'Leo'], false), `Hola Juan, quedaron confirmados tus invitados Facu y Leo para el ${s}.`);
  assert.equal(groupConfirmWhatsAppText('Juan', slot, []), confirmWhatsAppText('Juan', slot));
});
