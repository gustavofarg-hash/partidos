// v330: Pago sin rebote al abrir el teclado, día de la semana en Historial, «Sin enviar» en confirmaciones
// y detalle de partidos jugados por organizador en Jugadores. Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { weekdayDate } from '../js/dates.js';
import { confirmStatus, confirmSummary } from '../js/reminders.js';
import { playedByOrganizerForRoster, playedCountsByRoster } from '../js/roster-filters.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');

test('v330: versión', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v338'/);
  assert.match(app, /const APP_VERSION = 'f7c-v338'/);
});

test('v330 ítem 1: la hoja de Pago no reacciona al scroll del viewport visual ni suma offsetTop', () => {
  const start = app.indexOf('function syncPayDock(metrics) {');
  const end = app.indexOf('function closeSheet()', start);
  const dock = app.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.match(dock, /const inset = Math\.max\(0, Math\.round\(innerHeight - viewHeight\)\);/);
  assert.doesNotMatch(dock, /innerHeight - \(offsetTop \+ viewHeight\)/);
  assert.doesNotMatch(dock, /visualViewport\.addEventListener\('scroll'/);
  assert.match(dock, /visualViewport\.addEventListener\('resize', \(\) => \{\s*if \(payDockFrame\) return;\s*payDockFrame = requestAnimationFrame/);
  assert.match(dock, /if \(body\.style\.marginBottom !== margin\) body\.style\.marginBottom = margin;/);
  assert.match(dock, /if \(!search && layoutChanged && scroller/);
  // El buscador de guardados (#player-form) sigue usando el mismo ajuste.
  assert.match(dock, /document\.querySelector\('#pay-form'\) \|\| document\.querySelector\('#player-form'\)/);
  assert.match(dock, /rosterSearchKeyboard\(form, inset, viewHeight\)/);
});

test('v330 ítem 2: Historial muestra el día delante de la fecha', () => {
  assert.equal(weekdayDate('2026-12-27'), 'Domingo 27/12/2026');
  assert.equal(weekdayDate('2026-12-28'), 'Lunes 28/12/2026');
  assert.match(app, /<div class="\$\{history \? 'match-day' : 'match-weekday'\}">\$\{esc\(weekdayDate\(m\.date\)\)\}<\/div>/);
  assert.doesNotMatch(app, /class="match-day">\$\{esc\(numericDate\(m\.date\)\)/);
});

test('v330 ítem 3: «Sin enviar» mientras no se mandó el recordatorio', () => {
  assert.deepEqual(confirmStatus({ name: 'Jugador Uno' }), { cls: 'unsent', text: '📨 Sin enviar' });
  assert.deepEqual(confirmStatus({ name: 'Jugador Uno', reminderSentAt: 1700000000000 }), { cls: 'pending', text: '⏳ Sin respuesta' });
  assert.equal(confirmStatus({ confirmed: 'si' }).text, '✅ Confirmó');
  assert.equal(confirmStatus({ confirmed: 'no', reminderSentAt: 5 }).text, '❌ No juega');
  assert.equal(confirmStatus({ waiting: true }), null);
  assert.equal(confirmStatus({ tentative: true }).text, 'Reservado · a confirmar');

  const sum = confirmSummary([
    { confirmed: 'si' }, { confirmed: 'si', reminderSentAt: 3 }, { confirmed: 'si' }, { confirmed: 'si' }, { confirmed: 'si' },
    { reminderSentAt: 10 }, { reminderSentAt: 11 }, { reminderSentAt: 12 }, { reminderSentAt: 13 },
    { reminderSentAt: 14 }, { reminderSentAt: 15 }, { reminderSentAt: 16 }, { reminderSentAt: 17 },
    { name: 'Jugador Dos' },
  ]);
  assert.equal(sum.si, 5);
  assert.equal(sum.no, 0);
  assert.equal(sum.pending, 8);
  assert.equal(sum.unsent, 1);
  assert.equal(sum.text, 'Confirmados: 5 · No juegan: 0 · Sin respuesta: 8 · Sin enviar: 1');

  const mixed = confirmSummary([
    { waiting: true },
    { tentative: true },
    { confirmed: 'no' },
    { reminderSentAt: 1 },
    {},
  ]);
  assert.equal(mixed.hold, 1);
  assert.equal(mixed.no, 1);
  assert.equal(mixed.pending, 1);
  assert.equal(mixed.unsent, 1);
  assert.equal(mixed.text, 'Confirmados: 0 · A confirmar: 1 · No juegan: 1 · Sin respuesta: 1 · Sin enviar: 1');

  assert.match(app, /Sin respuesta: \$\{sum\.pending\} - Sin enviar: \$\{sum\.unsent\}/);
  assert.match(css, /\.confirm-tag\.unsent \{ color: #[0-9a-f]{6}; font-weight: 600; \}/);
  assert.match(css, /html\.dark \.confirm-tag\.unsent \{ color: #[0-9a-f]{6}; \}/);
});

const NOW = Date.parse('2026-12-28T12:00:00-03:00');
const roster = [
  { id: 'r1', name: 'Jugador Uno', phone: '5491100000001' },
  { id: 'r2', name: 'Jugador Dos', phone: '5491100000002' },
];
const mk = (id, date, extra = {}) => ({ id, date, time: '20:00', startsAt: Date.parse(`${date}T20:00:00-03:00`), ...extra });
const matches = [
  mk('m1', '2026-12-01'),
  mk('m2', '2026-12-03'),
  mk('m3', '2026-12-05'),
  mk('m4', '2026-12-08', { cancelled: true }),
  mk('m5', '2026-12-10'),
  mk('m6', '2026-12-30'),
  mk('m7', '2026-11-10'),
];
const players = [
  { id: 'p1', matchId: 'm1', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', signedUpWith: 'u-ana', signedUpWithName: 'Ana' },
  { id: 'p2', matchId: 'm2', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', signedUpWith: 'u-ana', signedUpWithName: 'Ana' },
  { id: 'p2b', matchId: 'm2', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', signedUpWith: 'u-beto', signedUpWithName: 'Beto' },
  { id: 'p3', matchId: 'm3', phone: '5491100000001', name: 'Jugador Uno', signedUpWith: 'u-beto', signedUpWithName: 'Beto' },
  { id: 'p4', matchId: 'm4', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', signedUpWith: 'u-beto', signedUpWithName: 'Beto' },
  { id: 'p5', matchId: 'm5', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', waiting: true, signedUpWith: 'u-beto', signedUpWithName: 'Beto' },
  { id: 'p6', matchId: 'm5', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', noPlay: true, signedUpWith: 'u-beto', signedUpWithName: 'Beto' },
  { id: 'p7', matchId: 'm6', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', signedUpWith: 'u-ana', signedUpWithName: 'Ana' },
  { id: 'p8', matchId: 'm7', rosterId: 'r1', phone: '5491100000001', name: 'Jugador Uno', addedByUid: 'u-caro', addedBy: 'Caro' },
  { id: 'p9', matchId: 'm1', rosterId: 'r2', phone: '5491100000002', name: 'Jugador Dos', signedUpWith: 'u-ana', signedUpWithName: 'Ana' },
];

test('v330 ítem 4: detalle por organizador con las mismas reglas que el total', () => {
  const counts = playedCountsByRoster({ roster, players, matches, now: NOW });
  const detail = playedByOrganizerForRoster('r1', { roster, players, matches, now: NOW });
  assert.deepEqual(detail, [{ name: 'Ana', count: 2 }, { name: 'Beto', count: 1 }, { name: 'Caro', count: 1 }]);
  assert.equal(detail.reduce((acc, row) => acc + row.count, 0), counts.get('r1'));

  const range = { from: '2026-12-01', to: '2026-12-31' };
  const inRange = playedByOrganizerForRoster('r1', { roster, players, matches, range, now: NOW });
  assert.deepEqual(inRange, [{ name: 'Ana', count: 2 }, { name: 'Beto', count: 1 }]);
  assert.equal(inRange.reduce((acc, row) => acc + row.count, 0), playedCountsByRoster({ roster, players, matches, range, now: NOW }).get('r1'));

  assert.deepEqual(playedByOrganizerForRoster('r2', { roster, players, matches, now: NOW }), [{ name: 'Ana', count: 1 }]);
  assert.deepEqual(playedByOrganizerForRoster('nadie', { roster, players, matches, now: NOW }), []);

  const named = playedByOrganizerForRoster('r1', {
    roster, players, matches, now: NOW,
    organizerOf: (player) => ({ uid: player.signedUpWith || player.addedByUid || '', name: `Org ${player.signedUpWithName || player.addedBy || ''}` }),
  });
  assert.deepEqual(named.map((row) => row.name), ['Org Ana', 'Org Beto', 'Org Caro']);
});

test('v330 ítem 4: barrita desplegable solo al ordenar por partidos jugados y con al menos 1', () => {
  assert.match(app, /function rosterPlayedBox\(person, \{ filters, counts \} = \{\}\)/);
  assert.match(app, /if \(!counts \|\| !sortsByPlayed\(filters\) \|\| person\?\.transferSynthetic === true\) return '';/);
  assert.match(app, /if \(!\(n > 0\)\) return '';/);
  assert.match(app, /\$\{rosterPlayedBox\(person, extra\)\}/);
  assert.match(app, /data-roster-played-toggle=/);
  assert.match(app, /Partidos jugados: <b>\$\{n\}<\/b>/);
  assert.match(app, /const playedToggle = e\.target\.closest\('\[data-roster-played-toggle\]'\)/);
  assert.match(app, /app\.rosterPlayedOpen = new Set\(\)/);
  // El detalle se calcula solo si la barrita está abierta.
  const box = app.slice(app.indexOf('function rosterPlayedBox('), app.indexOf('function rosterTransferBox('));
  assert.ok(box.indexOf('if (open) {') < box.indexOf('playedByOrganizerForRoster('));
  // Sin repetir el total arriba: el renglón no muestra «N partidos» cuando hay barrita.
  assert.match(app, /if \(n > 0\) return '';\n    return `<span class="roster-extra" data-roster-played/);
  assert.match(css, /\.owe-box\.played-box \{/);
});

test('v330: firestore.rules y firestore.indexes.json sin cambios de esta tanda', () => {
  assert.ok(!read('firestore.rules').includes('v330'));
  assert.ok(!read('firestore.indexes.json').includes('v330'));
});
