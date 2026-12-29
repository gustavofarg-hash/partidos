// v301: recordatorio agrupado entre teléfono (p:) y ficha (r:), aviso de lista de espera en «Jugadores a confirmar»,
// aviso de ping que falla y separación de los botones. Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reminderLinks, upcomingConfirmSlots } from '../js/reminders.js';
import { isSelfWaiting, pendingSelfSignups } from '../js/self-signup.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const PK = 'a'.repeat(64);
const roster = [{ id: 'F1', name: 'Rita M.', phoneKey: PK, phone: '5491100001111' }];
const matches = [
  { id: 'm1', date: '2099-12-20', time: '17:00', venueName: 'Cancha Uno' },
  { id: 'm2', date: '2099-12-20', time: '19:00', venueName: 'Cancha Uno' },
];
const players = [
  { id: 'a', matchId: 'm1', name: 'Rita M.', rosterId: 'F1', phone: '5491100001111', phoneKey: PK, confirmToken: 'T'.repeat(20) },
  { id: 'b', matchId: 'm2', name: 'Rita M.', rosterId: 'F1', selfSignup: true, confirmToken: 'U'.repeat(20) }, // Autoservicio: solo la ficha
  { id: 'c', matchId: 'm2', name: 'Juan P.', rosterId: 'F2', phone: '5491100002222', confirmToken: 'V'.repeat(20) },
];

test('v301: la persona con teléfono en un partido y solo ficha en el otro recibe un único mensaje con ambos horarios', () => {
  const slots = upcomingConfirmSlots({ players, matches, player: players[0], roster, now: new Date('2099-12-19T10:00:00') });
  assert.deepEqual(slots.map((s) => s.playerId).sort(), ['a', 'b']);
  const links = reminderLinks({ match: matches[0], players: [players[0]], origin: 'https://x.test', roster, matches, allPlayers: players, now: new Date('2099-12-19T10:00:00') });
  assert.equal(links.length, 1);
  assert.deepEqual(links[0].alsoIds, ['b']);
  assert.match(decodeURIComponent(links[0].waUrl), /17:00/);
  assert.match(decodeURIComponent(links[0].waUrl), /19:00/);
});

test('v301: otra persona del mismo día no se mezcla', () => {
  const slots = upcomingConfirmSlots({ players, matches, player: players[2], roster, now: new Date('2099-12-19T10:00:00') });
  assert.deepEqual(slots.map((s) => s.playerId), ['c']);
});

test('v301: la lista de espera del Autoservicio llega al mismo organizador y solo a él', () => {
  const rows = [
    { id: 'w1', matchId: 'm1', name: 'Rita M.', selfSignup: true, waiting: true, addedByUid: 'u-gus' },
    { id: 'w2', matchId: 'm1', name: 'Juan P.', selfSignup: true, waiting: true, addedByUid: 'u-mar' },
    { id: 'w3', matchId: 'm1', name: 'Pedro', waiting: true, addedByUid: 'u-gus' }, // a mano: no es Autoservicio
  ];
  assert.equal(isSelfWaiting(rows[0]), true);
  assert.equal(isSelfWaiting(rows[2]), false);
  const mine = pendingSelfSignups({ players: rows, matches, uid: 'u-gus', waiting: true });
  assert.deepEqual(mine.map((r) => r.player.id), ['w1']);
  assert.equal(pendingSelfSignups({ players: rows, matches, uid: 'u-gus' }).length, 0);
});

test('v301: código y estilos del aviso, del ping y del espaciado', () => {
  const app = read('js/app.js');
  const css = read('styles.css');
  const store = read('js/store.js');
  assert.equal(app.includes('selfWaitNotices'), false);
  assert.match(app, /se anotó en la lista de espera<\/p>/);
  assert.match(app, /data-dismiss-waits/); // v331: la × común arriba a la derecha reemplaza al ❎
  assert.match(css, /\.pending-wait-row \.pending-dismiss \{ border-color: #0f7a3d/);
  assert.match(css, /html\.dark \.pending-wait-row \.pending-dismiss \{ border-color: #4ade80/);
  assert.match(css, /\.confirm-row \.slot-actions \{[^}]*gap: 6px/);
  assert.match(css, /\.pending-actions \{[^}]*gap: 10px/);
  assert.match(css, /#slots \.hold-line \.pending-actions \{[^}]*gap: 8px/);
  assert.match(css, /\.pay-recorded li\.pay-pending-row \{[^}]*gap: 12px/);
  assert.match(store, /console\.warn\(`No se pudo guardar el aviso \(signupPings/);
  assert.equal((store.match(/warnPingFailed\(/g) || []).length, 3, 'definición y los dos caminos de anotación');
});
