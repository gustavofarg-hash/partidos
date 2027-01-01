// v300f: una persona con anotaciones por teléfono (p:) y por ficha (r:, p. ej. un Autoservicio viejo sin phoneKey)
// es la misma para sus deudas, en el modal de pago, la tarjeta, el menú y el perfil. Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { amountOwed, playerDebt, previousDebtFor, previousDebtIndex } from '../js/ledger.js';
import { personKey, personKeys, sharePersonKey } from '../js/roster.js';
import { settleOldestDebts } from '../js/payments.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const PK = 'a'.repeat(64);
const ORG = { uid: 'u-gus', name: 'Gustavo' };
const roster = [{ id: 'F1', name: 'Rita M.', phoneKey: PK }, { id: 'F2', name: 'Juan P.', phoneKey: 'b'.repeat(64) }];
const prices = { default: 5000 };
const mk = (id, date) => ({ id, date, time: '17:00', price: 5000 });
const matches = [mk('m24', '2099-11-24'), mk('m28', '2099-11-28'), mk('m11', '2099-12-11'), mk('m17', '2099-12-17'), mk('m30', '2099-12-30')];
const row = (id, matchId, extra = {}) => ({ id, matchId, name: 'Rita M.', rosterId: 'F1', signedUpWith: ORG.uid, signedUpWithName: ORG.name, ...extra });
const players = [
  row('p24', 'm24', { phoneKey: PK, hasPhone: true }),
  row('p28', 'm28', { selfSignup: true, acceptedBy: 'Gustavo' }), // Autoservicio viejo: sin phoneKey
  row('p11', 'm11', { phoneKey: PK, hasPhone: true }),
  row('p17', 'm17', { phoneKey: PK, hasPhone: true }),
  { id: 'j1', matchId: 'm24', name: 'Juan P.', rosterId: 'F2', phoneKey: 'b'.repeat(64), signedUpWith: ORG.uid, signedUpWithName: ORG.name },
];
const ctx = { players, matches, prices, roster };
const dates = (rows) => rows.map((r) => r.date).join(',');

test('v300f: las dos identidades de la misma ficha comparten clave y el otro jugador no', () => {
  const p24 = players[0]; const p28 = players[1];
  assert.equal(personKey(p24, players).startsWith('p:'), true);
  assert.equal(personKey(p28, players), 'r:F1');
  assert.notEqual(personKey(p24, players), personKey(p28, players));
  assert.equal(sharePersonKey(personKeys(p24, players, roster), personKeys(p28, players, roster)), true);
  assert.equal(sharePersonKey(personKeys(p24, players, roster), personKeys(players[4], players, roster)), false);
  // la fila r: sola ya conoce el teléfono por la ficha
  assert.deepEqual(personKeys(p28, players, roster), ['r:F1', `p:${PK}`]);
  assert.equal(personKeys(p24, players, roster)[0], `p:${PK}`);
});

test('v300f: un invitado con nombre sigue siendo solo de su anfitrión', () => {
  const guest = { id: 'g1', matchId: 'm24', name: 'Invitado 1 (Rita M.)', invitedBy: 'p24' };
  const other = { id: 'g2', matchId: 'm28', name: 'Invitado 1 (Rita M.)', invitedBy: 'p28' };
  const all = [...players, guest, other];
  assert.equal(sharePersonKey(personKeys(guest, all, roster), personKeys(other, all, roster)), false);
  assert.equal(sharePersonKey(personKeys(guest, all, roster), personKeys(guest, all, roster)), true);
});

test('v300f: el modal ve las cuatro deudas desde cualquier fila (24/11, 28/11, 11/12 o 17/12)', () => {
  for (const from of players.slice(0, 4)) {
    const keys = personKeys(from, players, roster);
    const rows = players.filter((p) => sharePersonKey(personKeys(p, players, roster), keys) && amountOwed(p, ctx) > 0);
    const ds = rows.map((p) => matches.find((m) => m.id === p.matchId).date).sort();
    assert.deepEqual(ds, ['2099-11-24', '2099-11-28', '2099-12-11', '2099-12-17'], from.id);
  }
});

test('v300f: $16.000 con «las más viejas» saldan 24/11, 28/11, 11/12 y $1.000 del 17/12, sin saldo a favor', () => {
  const debts = ['p24', 'p28', 'p11', 'p17'].map((id) => ({ id, owed: 5000 }));
  const plan = settleOldestDebts({ cash: 16000, debts });
  assert.deepEqual(plan.rows.map((r) => [r.id, r.applied]), [['p24', 5000], ['p28', 5000], ['p11', 5000], ['p17', 1000]]);
  assert.equal(plan.left, 0);
  assert.equal(plan.cashLeft, 0);
});

test('v300f: playerDebt por clave de menú y por ficha ve las cuatro deudas, en orden', () => {
  const viaMenu = playerDebt({ ...ctx, key: personKey(players[0], players), keys: personKeys(players[0], players, roster), organizer: ORG });
  assert.equal(dates(viaMenu.rows), '2099-11-24,2099-11-28,2099-12-11,2099-12-17');
  assert.equal(viaMenu.total, 20000);
  const viaR = playerDebt({ ...ctx, key: 'r:F1', keys: personKeys(players[1], players, roster), organizer: ORG });
  assert.equal(dates(viaR.rows), '2099-11-24,2099-11-28,2099-12-11,2099-12-17');
  const viaFicha = playerDebt({ ...ctx, person: roster[0], organizer: ORG });
  assert.equal(dates(viaFicha.rows), '2099-11-24,2099-11-28,2099-12-11,2099-12-17');
  // sin `keys` (como antes) una sola identidad: así se partía
  const old = playerDebt({ ...ctx, key: personKey(players[0], players), organizer: ORG });
  assert.equal(dates(old.rows), '2099-11-24,2099-12-11,2099-12-17');
});

test('v300f: la deuda anterior de la tarjeta junta las dos identidades, en ambos sentidos', () => {
  const index = previousDebtIndex({ ...ctx, organizer: ORG, beforeDate: '2099-12-30' });
  for (const p of players.slice(0, 4)) {
    const debt = previousDebtFor(index, p, players, roster);
    assert.equal(dates(debt.rows), '2099-11-24,2099-11-28,2099-12-11,2099-12-17', p.id);
    assert.equal(debt.total, 20000);
  }
  // Juan P. no mezcla
  const juan = previousDebtFor(index, players[4], players, roster);
  assert.equal(juan.total, 5000);
  // una tarjeta de otro día de la misma persona (ej. 30/12) también la ve, aunque su clave no estaba en las filas con deuda
  const later = row('p30', 'm30', { phoneKey: PK, hasPhone: true });
  assert.equal(previousDebtFor(index, later, [...players, later], roster).total, 20000);
  // solo antes de la fecha de la tarjeta
  const upTo28 = previousDebtIndex({ ...ctx, organizer: ORG, beforeDate: '2099-11-28' });
  assert.equal(previousDebtFor(upTo28, players[2], players, roster).rows.length, 1);
});

test('v300f: sin ficha ni teléfono la agrupación sigue como antes (por nombre)', () => {
  const a = { id: 'a', matchId: 'm24', name: 'Juan P.' };
  const b = { id: 'b', matchId: 'm28', name: 'Juan P.' };
  const c = { id: 'c', matchId: 'm28', name: 'Rita M.' };
  const all = [a, b, c];
  assert.equal(sharePersonKey(personKeys(a, all, []), personKeys(b, all, [])), true);
  assert.equal(sharePersonKey(personKeys(a, all, []), personKeys(c, all, [])), false);
});

test('v300f: app.js usa la identidad unificada en el modal, olderDebts, la tarjeta, el menú y el saldo', () => {
  const debtsOf = app.slice(app.indexOf('const debtsOf = (debtPlayers = app.players) => {'), app.indexOf('const debtsOf = (debtPlayers = app.players) => {') + 1400);
  assert.match(debtsOf, /const keys = personKeys\(p, debtPlayers, app\.roster\);/);
  assert.match(debtsOf, /sharePersonKey\(personKeys\(other, debtPlayers, app\.roster\), keys\)/);
  assert.doesNotMatch(debtsOf, /personKey\(other, app\.players\) !== key/);
  const older = app.slice(app.indexOf('function olderDebts('), app.indexOf('function olderDebts(') + 900);
  assert.match(older, /personKeys\(player, app\.players, app\.roster\)/);
  assert.match(older, /sharePersonKey\(personKeys\(other, app\.players, app\.roster\), keys\)/);
  assert.match(app, /const debt = previousDebtFor\(index, player, app\.players, app\.roster\);/);
  assert.match(app, /keys: debtKey && player \? personKeys\(player, app\.players, app\.roster\) : null,/);
  assert.match(app, /if \(player\) for \(const key of personKeys\(player, app\.players, app\.roster\)\) add\(key\);/);
  assert.match(app, /function creditKeyFor\(player, uid\)/);
  assert.match(app, /const creditNow = creditBalance\(app\.credits, creditKeyFor\(p, actor\(\)\.uid\), actor\(\)\.uid\);/);
  // todo el guardado del modal usa la misma clave de saldo; ninguna clave suelta personKey(p) para créditos
  assert.doesNotMatch(app, /creditBalance\(app\.credits, personKey\(p, app\.players\), actor\(\)\.uid\)/);
  assert.doesNotMatch(app, /personKey: personKey\(p, app\.players\),\n\s+organizerUid: found\.uid/);
});

test('v300f: versión', () => {
  assert.match(sw, /const VERSION = 'f7c-v354'/);
  assert.match(app, /APP_VERSION = 'f7c-v354'/);
});
