// v290: en Caja > Jugador, al tocar un mes se ve el detalle de partidos
// en los que el organizador logueado participó, con quién anotó y si pagó.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthDetailPaid, playerOrganizerMonthDetails, playerOrganizerMonths } from '../js/stats.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const statsSrc = readFileSync(new URL('../js/stats.js', import.meta.url), 'utf8');

const now = new Date('2026-12-15T12:00:00-03:00');
const staff = [
  { uid: 'luis', name: 'Luis', role: 'admin', active: true },
  { uid: 'ana', name: 'Ana', role: 'organizer', active: true },
];
const who = { uid: 'luis', name: 'Luis' };
const person = { id: 'diego', name: 'Diego Molina' };
const venues = [{ id: 'norte', name: 'Playón Norte', active: true, order: 1 }];

function row(id, matchId, extra = {}) {
  return {
    id,
    matchId,
    rosterId: 'diego',
    name: 'Diego Molina',
    waiting: false,
    paid: true,
    split: true,
    cash: 0,
    transfer: 0,
    fromCredit: 0,
    ...extra,
  };
}

function match(id, date, extra = {}) {
  return { id, date, time: '19:00', adders: ['luis'], price: 5000, venueName: 'Playón Norte', court: '2', ...extra };
}

test('el detalle incluye partidos que organizó el logueado aunque se haya anotado con otro', () => {
  const matches = [
    match('con-luis', '2026-11-28'),
    match('con-ana', '2026-11-21', { adders: ['luis', 'ana'] }),
    match('solo-ana', '2026-11-15', { adders: ['ana'] }),
    match('oct', '2026-10-09'),
  ];
  const players = [
    row('p1', 'con-luis', { cash: 5000, cashTo: 'Luis', signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('p2', 'con-ana', { cash: 5000, cashTo: 'Ana', signedUpWith: 'ana', signedUpWithName: 'Ana' }),
    row('p3', 'solo-ana', { cash: 5000, cashTo: 'Ana', signedUpWith: 'ana', signedUpWithName: 'Ana' }),
    row('p4', 'oct', { cash: 5000, cashTo: 'Luis', signedUpWith: 'luis', signedUpWithName: 'Luis' }),
  ];
  const months = playerOrganizerMonths({ person, players, matches, prices: {}, staff, who, now });
  const nov = months.find((item) => item.key === '2026-11');
  assert.equal(nov.matches, 2);
  assert.equal(nov.paid, 10000);
  assert.equal(months.find((item) => item.key === '2026-10').matches, 1);
  assert.equal(months.find((item) => item.key === '2026-10').paid, 5000);

  const rows = playerOrganizerMonthDetails({
    person, players, matches, prices: {}, venues, staff, who, month: '2026-11', now,
  });
  assert.deepEqual(rows.map((item) => item.matchId), ['con-luis', 'con-ana']);
  assert.equal(nov.matches, rows.length);
  assert.equal(nov.paid, rows.reduce((sum, item) => sum + item.amount, 0));
  assert.equal(rows[0].when, 'Sábado 28/11 · 19:00');
  assert.equal(rows[0].venue, 'Playón Norte · Cancha 2');
  assert.equal(rows[0].amountText, '$5.000');
  assert.equal(rows[0].paidText, 'Pagó');
  assert.equal(rows[0].addedLabel, 'Anotó: Luis');
  assert.equal(rows[1].addedLabel, 'Anotó: Ana');
  assert.equal(rows[1].when, 'Sábado 21/11 · 19:00');
});

test('Autoservicio pone (auto) y, si no está Se anotó con, se usa Agregó', () => {
  const matches = [
    match('auto', '2026-11-28'),
    match('agrego', '2026-11-21'),
  ];
  const players = [
    row('p1', 'auto', {
      cash: 5000, cashTo: 'Luis', selfSignup: true,
      signedUpWith: 'luis', signedUpWithName: 'Luis', addedBy: 'Luis', addedByUid: 'luis',
    }),
    row('p2', 'agrego', { cash: 5000, cashTo: 'Luis', addedBy: 'Luis', addedByUid: 'luis' }),
  ];
  const rows = playerOrganizerMonthDetails({
    person, players, matches, prices: {}, venues, staff, who, month: '2026-11', now,
  });
  assert.equal(rows[0].addedLabel, 'Anotó: Luis (auto)');
  assert.equal(rows[0].auto, true);
  assert.equal(rows[1].addedLabel, 'Anotó: Luis');
  assert.equal(rows[1].auto, false);
});

test('no entran espera, no jugó, no juega, cancelado, futuro ni otro mes', () => {
  const matches = [
    match('ok', '2026-11-28'),
    match('espera', '2026-11-21'),
    match('noplay', '2026-11-21'),
    match('ausente', '2026-11-21'),
    match('cancel', '2026-11-21', { cancelled: true }),
    match('futuro', '2026-12-20'),
  ];
  const players = [
    row('ok', 'ok', { cash: 5000, cashTo: 'Luis', signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('w', 'espera', { cash: 5000, waiting: true, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('np', 'noplay', { cash: 5000, noPlay: true, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('aus', 'ausente', { cash: 5000, confirmed: 'no', signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('c', 'cancel', { cash: 5000, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('f', 'futuro', { cash: 5000, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
  ];
  const rows = playerOrganizerMonthDetails({
    person, players, matches, prices: {}, venues, staff, who, month: '2026-11', now,
  });
  assert.deepEqual(rows.map((item) => item.matchId), ['ok']);
});

test('Pagó, No pagó, Transfiere después y Juega gratis, y el monto si no pagó es el precio', () => {
  assert.equal(monthDetailPaid({ freePlay: true }).text, 'Juega gratis');
  assert.equal(monthDetailPaid({ split: true, cash: 0, transfer: 0, fromCredit: 0, pendingTransfer: 5000 }).text, 'Transfiere después');
  assert.equal(monthDetailPaid({ split: true, cash: 0, transfer: 0, fromCredit: 0 }).text, 'No pagó');
  assert.equal(monthDetailPaid({ split: true, cash: 4000, cashTo: 'Luis' }).text, 'Pagó');
  assert.equal(monthDetailPaid({ split: true, cash: 4000, cashTo: 'Luis' }).amount, 4000);

  const matches = [
    match('deuda', '2026-11-28'),
    match('pend', '2026-11-21'),
    match('gratis', '2026-11-15'),
  ];
  const players = [
    row('d', 'deuda', { cash: 0, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('p', 'pend', { cash: 0, pendingTransfer: 5000, pendingTo: 'Luis', signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('g', 'gratis', { cash: 0, freePlay: true, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
  ];
  const rows = playerOrganizerMonthDetails({
    person, players, matches, prices: {}, venues, staff, who, month: '2026-11', now,
  });
  assert.equal(rows[0].paidText, 'No pagó');
  assert.equal(rows[0].amountText, '$5.000');
  assert.equal(rows[0].paid, false);
  assert.equal(rows[1].paidText, 'Transfiere después');
  assert.equal(rows[1].amountText, '$5.000');
  assert.equal(rows[2].paidText, 'Juega gratis');
  assert.equal(rows[2].amountText, '$0');
});

test('el resumen del mes coincide con el detalle: impagos suman el precio y Juega gratis suma $0', () => {
  const matches = [
    match('pago', '2026-11-28'),
    match('deuda', '2026-11-21'),
    match('gratis', '2026-11-15'),
    match('otro', '2026-11-08', { adders: ['luis', 'ana'] }),
  ];
  const players = [
    row('p', 'pago', { cash: 5000, cashTo: 'Luis', signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('d', 'deuda', { cash: 0, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('g', 'gratis', { cash: 0, freePlay: true, signedUpWith: 'luis', signedUpWithName: 'Luis' }),
    row('o', 'otro', { cash: 5000, cashTo: 'Ana', signedUpWith: 'ana', signedUpWithName: 'Ana' }),
  ];
  const opts = { person, players, matches, prices: {}, venues, staff, who, now };
  const months = playerOrganizerMonths(opts);
  const nov = months.find((item) => item.key === '2026-11');
  const rows = playerOrganizerMonthDetails({ ...opts, month: '2026-11' });
  assert.equal(rows.length, 4);
  assert.equal(nov.matches, 4);
  assert.equal(nov.paid, 15000);
  assert.equal(nov.paid, rows.reduce((sum, item) => sum + item.amount, 0));
  const free = rows.find((item) => item.matchId === 'gratis');
  assert.equal(free.paidText, 'Juega gratis');
  assert.equal(free.amount, 0);
  assert.equal(rows.find((item) => item.matchId === 'deuda').amount, 5000);
  assert.equal(rows.find((item) => item.matchId === 'deuda').paidText, 'No pagó');
});

test('la fila del mes se abre y se cierra, y el detalle muestra Anotó y si pagó', () => {
  const body = app.slice(app.indexOf('function statsPlayerBody'), app.indexOf('function listedPlayers'));
  assert.match(body, /playerOrganizerMonthDetails\(/);
  assert.match(body, /class="who stats-month-toggle"/);
  assert.match(body, /aria-expanded="\$\{open \? 'true' : 'false'\}"/);
  assert.match(body, /app\.statsOpenMonths/);
  assert.match(body, /item\.addedLabel/);
  assert.match(statsSrc, /Anotó: \$\{display\}/);
  assert.match(body, /class="pay-tag /);
  assert.match(body, /class="played-anoto"/);
  assert.match(app, /function bindStatsMonthDetails\(\)/);
  assert.match(app, /bindStatsMonthDetails\(\);/);
  const bind = app.slice(app.indexOf('function bindStatsMonthDetails'), app.indexOf('function openStatsMonthPick'));
  assert.match(bind, /if \(open\[key\]\) delete open\[key\];/);
  assert.match(bind, /else open\[key\] = true;/);
  assert.match(css, /\.stats-month-detail/);
  assert.match(css, /\.pay-tag\.is-paid/);
  assert.match(css, /\.played-anoto/);
  assert.match(body, /No jugó partidos que organizaste/);
  const dayFn = app.slice(app.indexOf('function statsDayBody'), app.indexOf('function spotCountLabel'));
  const periodFn = app.slice(app.indexOf('function statsPeriodBody'));
  assert.doesNotMatch(dayFn, /playerOrganizerMonths|playerOrganizerMonthDetails/);
  assert.doesNotMatch(periodFn.slice(0, 8000), /playerOrganizerMonths|playerOrganizerMonthDetails/);
});

test('versión f7c-v300f y reglas intactas', () => {
  assert.match(sw, /const VERSION = 'f7c-v300f'/);
  assert.match(app, /const APP_VERSION = 'f7c-v300f'/);
  assert.doesNotMatch(app, /firebase deploy/);
  assert.equal(rules.includes('playerOrganizerMonthDetails'), false);
});
