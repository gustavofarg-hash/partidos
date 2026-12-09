// v299: al pie de la tarjeta del jugador dentro de un partido va la deuda (mismo cálculo y bloque que el perfil),
// solo de días anteriores al partido que se ve y solo lo que le debe al organizador que mira. Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playerDebt } from '../js/ledger.js';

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

test('la tarjeta reutiliza el cálculo del perfil y arma el bloque sin duplicar lógica', () => {
  assert.match(app, /function previousDebtBlock\(player, match\)/);
  assert.match(app, /beforeDate: match\.date,/);
  assert.match(app, /organizer: me,/);
  // Mismas líneas rojas que el panel del perfil, con el mismo gesto al tocar.
  assert.match(app, /const rows = debtRowsHtml\(debt, 'debt-list'\);/);
  assert.match(app, /debtRowsHtml\(debt, 'menu-prev-debt-list'\)/);
  assert.match(app, /#debt-list, #menu-prev-debt-list/);
  assert.match(app, /\$\{previousDebtBlock\(p, match\)\}`\);/);
});

test('las reglas no cambian: la lectura es la de siempre (cada organizador lee las filas que ve)', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /allow list: if isActiveStaff\(\) && resource\.data\.viewers\.hasAny\(\[request\.auth\.uid, '\*'\]\);/);
});
