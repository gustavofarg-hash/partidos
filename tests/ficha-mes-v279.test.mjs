// v279: en la ficha, partidos del mes actual y tarjetas de crédito/deuda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toEpoch } from '../js/dates.js';
import { organizerChipTone } from '../js/organizers.js';
import { monthPlayedStats, monthPlayedTitle, signupOrganizer } from '../js/profile.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const now = Date.parse('2026-11-30T12:00:00-03:00');
const match = (id, date, time, extra = {}) => ({
  id, date, time, startsAt: toEpoch(date, time), cancelled: false, price: 5000, venueName: 'Cancha Central', ...extra,
});
const person = { rosterId: 'ros-andres', name: 'Andrés Palacio' };
const staff = [{ uid: 'gus', name: 'Gustavo' }, { uid: 'mar', name: 'Martín' }];
const base = { rosterId: 'ros-andres', name: 'Andrés Palacio', waiting: false };

function stats(players, matches, extra = {}) {
  return monthPlayedStats({
    ...person, players, matches, prices: { matchPrice: 5000 }, venues: [], staff, now, ...extra,
  });
}

test('el título cuenta los partidos mostrados y el vacío no inventa un 0 provisorio', () => {
  assert.equal(monthPlayedTitle(5), 'Este mes jugó 5 partidos que organizaste:');
  assert.equal(monthPlayedTitle(1), 'Este mes jugó 1 partido que organizaste:');
  assert.equal(monthPlayedTitle(0), 'Este mes todavía no jugó partidos que organizaste.');
});

test('solo el mes actual, ya jugados, lista principal, no cancelados', () => {
  const matches = [
    match('a', '2026-11-29', '18:30'),
    match('b', '2026-11-29', '17:30'),
    match('c', '2026-11-21', '17:30', { venueName: 'Predio Las Flores' }),
    match('d', '2026-11-20', '17:30', { venueName: 'Playón Sur' }),
    match('e', '2026-11-15', '17:30', { venueName: 'Playón Sur' }),
    match('future', '2026-11-30', '21:00'),
    match('oct', '2026-10-20', '17:30'),
    match('cancel', '2026-11-18', '17:30', { cancelled: true }),
  ];
  const players = [
    { ...base, id: '1', matchId: 'a', signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '2', matchId: 'b', signedUpWith: 'gus', signedUpWithName: 'Gus', selfSignup: true },
    { ...base, id: '3', matchId: 'c', signedUpWith: 'mar', signedUpWithName: 'Martín' },
    { ...base, id: '4', matchId: 'd', signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '5', matchId: 'e', signedUpWith: 'mar', signedUpWithName: 'Martín', selfSignup: true },
    { ...base, id: '6', matchId: 'future', signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '7', matchId: 'oct', signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '8', matchId: 'cancel', signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '9', matchId: 'a', waiting: true, signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '10', matchId: 'c', noPlay: true, signedUpWith: 'mar', signedUpWithName: 'Martín' },
  ];
  const out = stats(players, matches);
  assert.equal(out.count, 5);
  assert.equal(out.title, 'Este mes jugó 5 partidos que organizaste:');
  assert.deepEqual(out.rows.map((row) => row.matchId), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(out.rows[0].when, 'Domingo 29/11 · 18:30');
  // v302: a y b son del mismo día (promo 2 por $9.000): cada uno muestra su parte de la promo.
  assert.equal(out.rows[0].meta, 'Cancha Central · $4.500');
  assert.equal(out.rows[0].label, 'Gus');
  assert.equal(out.rows[1].label, 'Gus (auto)');
  assert.equal(out.rows[2].label, 'Martín');
  assert.equal(out.rows[4].label, 'Martín (auto)');
  assert.deepEqual(out.totals.map((row) => row.text), [
    'Con Gus: 3 partidos $14.000',
    'Con Martín: 2 partidos $10.000',
  ]);
  assert.equal(out.totalText, 'Total general: 5 partidos $24.000');
});

test('un partido de hoy ya empezado entra; uno que todavía no, no', () => {
  const matches = [
    match('am', '2026-11-30', '10:00'),
    match('pm', '2026-11-30', '21:00'),
  ];
  const players = [
    { ...base, id: '1', matchId: 'am', signedUpWithName: 'Gus', signedUpWith: 'gus' },
    { ...base, id: '2', matchId: 'pm', signedUpWithName: 'Gus', signedUpWith: 'gus' },
  ];
  const out = stats(players, matches);
  assert.deepEqual(out.rows.map((row) => row.matchId), ['am']);
});

test('Gus y Gustavo se agrupan; el tono sigue la identidad, no un nombre fijo en la etiqueta', () => {
  assert.equal(organizerChipTone({ name: 'Gus' }), 'gus');
  assert.equal(organizerChipTone({ name: 'Gustavo' }), 'gus');
  assert.equal(organizerChipTone({ name: 'Martín' }), 'martin');
  assert.equal(organizerChipTone({ uid: 'x', name: 'Alfonso' }), organizerChipTone({ uid: 'x', name: 'Alfonso L' }));
  const other = organizerChipTone({ uid: 'nuevo-1', name: 'Alfonso' });
  assert.match(other, /^[0-5]$/);
  const matches = [match('a', '2026-11-29', '18:30'), match('b', '2026-11-20', '17:30')];
  const players = [
    { ...base, id: '1', matchId: 'a', signedUpWith: 'gus', signedUpWithName: 'Gus' },
    { ...base, id: '2', matchId: 'b', signedUpWith: 'gus', signedUpWithName: 'Gustavo' },
  ];
  const out = stats(players, matches);
  assert.equal(out.totals.length, 1);
  assert.equal(out.totals[0].count, 2);
  assert.equal(out.totals[0].amount, 10000);
});

test('si no está Se anotó con, se usa Agregó; (auto) solo con selfSignup', () => {
  assert.deepEqual(signupOrganizer({ addedBy: 'Gus', addedByUid: 'gus' }), { uid: 'gus', name: 'Gus' });
  const matches = [match('a', '2026-11-29', '18:30')];
  const manual = stats([{ ...base, id: '1', matchId: 'a', addedBy: 'Gus', addedByUid: 'gus' }], matches);
  assert.equal(manual.rows[0].label, 'Gus');
  const auto = stats([{ ...base, id: '1', matchId: 'a', addedBy: 'Gus', addedByUid: 'gus', selfSignup: true }], matches);
  assert.equal(auto.rows[0].label, 'Gus (auto)');
  assert.equal(auto.rows[0].auto, true);
});

test('la ficha ya no muestra Partidos jugados, pagos ni Confirmó, y arma el bloque del mes', () => {
  const profile = app.slice(app.indexOf('function renderProfile'), app.indexOf('if (app.wantPhoneForm)'));
  assert.doesNotMatch(profile, /<h2>Partidos jugados<\/h2>/);
  assert.doesNotMatch(profile, /Jugó \$\{stats\.played\}/);
  assert.doesNotMatch(profile, /profilePayLine\(person\)/);
  assert.doesNotMatch(profile, /record\.confirmText/);
  assert.doesNotMatch(profile, /id="stat-confirm"/);
  assert.match(profile, /\$\{monthPlayedSection\(person\)\}/);
  const section = app.slice(app.indexOf('function monthPlayedSection'), app.indexOf('function profileMoney'));
  assert.match(section, /Cargando el mes…/);
  assert.match(section, /ensureCurrentStatsMonth\(/);
  assert.match(section, /class="played-list"/);
  assert.match(section, /class="totals-card"/);
  assert.match(section, /class="org org-\$\{esc\(row\.tone\)\}"/);
});

test('crédito y deuda de la ficha van en tarjetas propias; el menú del partido no las fuerza', () => {
  const money = app.slice(app.indexOf('function profileMoney'), app.indexOf('const STATS_MODES'));
  assert.match(money, /playerPanelPieces\(null, person, PROFILE_PANEL, '', \{ moneyCards: true \}\)/);
  const pieces = app.slice(app.indexOf('function playerPanelPieces'), app.indexOf('function bindPlayerPanel'));
  assert.match(pieces, /money-card credit-card/);
  assert.match(pieces, /money-card debt-card/);
  assert.match(pieces, /opts\.moneyCards/);
  assert.match(css, /\.totals-card/);
  assert.match(css, /\.org-gus/);
  assert.match(css, /\.org-martin/);
  assert.match(css, /#4ade80/);
  assert.match(css, /#7dd3fc/);
  assert.match(css, /\.credit-card/);
  assert.match(css, /\.debt-card/);
});

test('si el mes puede exceder los 30 del historial, la ficha pide el rango con la misma función de Caja', () => {
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  assert.match(app, /function ensureCurrentStatsMonth/);
  assert.match(app, /monthRange\(todayISO\(\)\.slice\(0, 7\), todayISO\(\)\)/);
  assert.match(app, /kickStatsPump\(/);
  assert.match(store, /async loadStatsRange/);
});
