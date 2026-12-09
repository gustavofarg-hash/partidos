// v299: al pie de la tarjeta del jugador dentro de un partido va la deuda (mismo cálculo y bloque que el perfil),
// solo de días anteriores al partido que se ve y solo lo que le debe al organizador que mira. Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { personKey } from '../js/roster.js';
import { playerDebt, previousDebtIndex } from '../js/ledger.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const GUS = { uid: 'gus-uid', name: 'Gustavo' };
const MAR = { uid: 'mar-uid', name: 'Martín' };
const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const person = { id: 'ros-debe', name: 'Debe Ficticio', phone: '5491100002222' };
const matches = [
  { id: 'm-viejo', date: '2026-11-20', time: '19:00', price: 5000 },
  { id: 'm-ayer', date: '2026-11-25', time: '21:00', price: 5000 },
  { id: 'm-hoy-temprano', date: '2026-12-01', time: '10:00', price: 5000 },
  { id: 'm-hoy', date: '2026-12-01', time: '21:00', price: 5000 },
  { id: 'm-futuro', date: '2026-12-08', time: '21:00', price: 5000 },
];
const row = (matchId, org, extra = {}) => ({
  id: `p-${matchId}`, matchId, rosterId: 'ros-debe', name: 'Debe Ficticio', phone: '5491100002222',
  signedUpWith: org.uid, signedUpWithName: org.name, addedBy: org.name, addedByUid: org.uid, ...extra,
});
const players = [
  row('m-viejo', GUS), row('m-ayer', MAR), row('m-hoy-temprano', GUS), row('m-hoy', GUS), row('m-futuro', MAR),
];
const debt = (organizer, beforeDate) => playerDebt({ person, players, matches, prices, organizer, beforeDate });
const texts = (d) => d.rows.map((r) => r.matchId);

test('sin filtro de fecha (como el perfil) cuenta todos; con beforeDate solo los días anteriores', () => {
  assert.deepEqual(texts(debt(null, '')), ['m-viejo', 'm-ayer', 'm-hoy-temprano', 'm-hoy', 'm-futuro']);
  // Mirando el partido de las 21 del 1/12: ni ese, ni el de las 10 del mismo día, ni el que viene después.
  assert.deepEqual(texts(debt(null, '2026-12-01')), ['m-viejo', 'm-ayer']);
  assert.equal(debt(null, '2026-12-01').total, 10000);
  assert.equal(debt(null, '2026-12-01').text, 'Debe en total: $10.000');
});

test('cada organizador ve solo lo que le debe a él', () => {
  const gus = debt(GUS, '2026-12-01');
  assert.deepEqual(texts(gus), ['m-viejo']);
  assert.equal(gus.text, 'Debe en total: $5.000');
  assert.equal(gus.rows[0].text, '20/11/2026 · 19hs · $5.000');
  const mar = debt(MAR, '2026-12-01');
  assert.deepEqual(texts(mar), ['m-ayer']);
  assert.equal(mar.total, 5000);
  // Otro organizador sin deuda: nada que mostrar.
  const fab = debt({ uid: 'fab-uid', name: 'Fabián' }, '2026-12-01');
  assert.equal(fab.total, 0);
  assert.deepEqual(fab.rows, []);
  assert.equal(fab.text, '');
});

test('si el partido que se ve es el primero, no hay deuda anterior; lo pagado no cuenta', () => {
  assert.equal(debt(GUS, '2026-11-20').total, 0);
  const paid = players.map((p) => (p.matchId === 'm-viejo' ? { ...p, paid: true, amount: 5000, method: 'efectivo' } : p));
  assert.equal(playerDebt({ person, players: paid, matches, prices, organizer: GUS, beforeDate: '2026-12-01' }).total, 0);
});

test('previousDebtIndex: el mismo resultado que playerDebt por jugador, en un solo mapa (una pasada para toda la lista)', () => {
  for (const org of [null, GUS, MAR]) {
    const index = previousDebtIndex({ players, matches, prices, organizer: org, beforeDate: '2026-12-01' });
    const key = personKey(players[0], players);
    const one = playerDebt({ person, players, matches, prices, organizer: org, beforeDate: '2026-12-01', key });
    const many = index.get(key) || { total: 0, rows: [], text: '' };
    assert.equal(many.total, one.total);
    assert.deepEqual(many.rows.map((r) => r.matchId), one.rows.map((r) => r.matchId));
    assert.equal(many.text, one.text);
  }
  const fab = previousDebtIndex({ players, matches, prices, organizer: { uid: 'fab-uid', name: 'Fabián' }, beforeDate: '2026-12-01' });
  assert.equal(fab.size, 0, 'sin deuda con quien mira: nada');
  // Con Fabián como quien se anotó en un partido anterior: aparece para Fabián.
  const withFab = players.map((p) => (p.matchId === 'm-ayer' ? { ...p, signedUpWith: 'fab-uid', signedUpWithName: 'Fabián' } : p));
  const idx = previousDebtIndex({ players: withFab, matches, prices, organizer: { uid: 'fab-uid', name: 'Fabián' }, beforeDate: '2026-12-01' });
  assert.deepEqual([...idx.values()][0].rows.map((r) => r.matchId), ['m-ayer']);
});

test('la tarjeta de la lista usa el índice y abre el partido; el menú ⋮ ya no tiene el bloque', () => {
  assert.match(app, /function previousDebtIndexFor\(match\)/);
  assert.match(app, /function previousDebtCardHtml\(player, index\)/);
  assert.match(app, /beforeDate: match\.date,/);
  assert.match(app, /organizer: me,/);
  // Un solo cálculo por pintado de la lista, no uno por tarjeta.
  assert.equal((app.match(/const prevDebtIndex = previousDebtIndexFor\(m\);/g) || []).length, 1);
  assert.match(app, /\$\{prevDebt\}/);
  // Las filas son enlaces al partido (no abren el pago).
  assert.match(app, /href="#\/partido\/\$\{encodeURIComponent\(row\.matchId\)\}" data-debt-go=/);
  // El bloque del menú ⋮ se quitó: el menú queda como antes de v299.
  assert.doesNotMatch(app, /menu-prev-debt/);
  assert.doesNotMatch(app, /previousDebtBlock/);
  // El panel del perfil sigue con sus líneas (abre el pago).
  assert.match(app, /const rows = debtRowsHtml\(debt, 'debt-list'\);/);
});

test('las reglas no cambian: la lectura es la de siempre (cada organizador lee las filas que ve)', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /allow list: if isActiveStaff\(\) && resource\.data\.viewers\.hasAny\(\[request\.auth\.uid, '\*'\]\);/);
});
