// v300: (1) no anotar a la misma persona en dos partidos a la MISMA fecha y hora (ficha y Autoservicio),
// con la cancha en cada fila. (2) «Transfiere después» baja al cobrar la deuda vieja y su X no borra lo cobrado.
// Nombres inventados: Juan P., Rita M. Organizadores: Ana y Bruno.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAME_TIME_TEXT, matchSignupState, sameTimeLocks } from '../js/profile.js';
import { SELF_SAME_TIME_TEXT, selfSignupRows } from '../js/self-signup.js';
import { courtMark } from '../js/venues.js';
import {
  paymentParts, paymentWithoutShare, paymentShares, partsAfterOldDebt, pendingAfterSettle, settleOldestDebts,
} from '../js/payments.js';
import { amountOwed } from '../js/ledger.js';
import { dayCompensation, matchCompensation } from '../js/compensate.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

const ANA = 'anaUidFicticia123';
const mk = (id, time, court, extra = {}) => ({ id, date: '2099-03-02', time, capacity: 14, createdByUid: ANA, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true, ...(court ? { court } : {}), ...extra });
const JUAN = { id: 'RosterJuanAbcdefgh0001', name: 'Juan P.', phone: '5491100000001', holders: [ANA] };
const row = (match, players = [], person = JUAN) => ({ id: match.id, match, state: matchSignupState({ phone: person.phone, rosterId: person.id, name: person.name, match, players }) });
const on = (matchId, extra = {}) => ({ id: `p-${matchId}`, matchId, name: 'Juan P.', phone: '5491100000001', rosterId: JUAN.id, waiting: false, ...extra });

test('fichas: tildar un partido traba los otros de la misma fecha y hora; destildar los libera', () => {
  const a = mk('a', '20:00', '1'); const b = mk('b', '20:00', '2'); const c = mk('c', '21:00', '3');
  const rows = [row(a), row(b), row(c)];
  assert.deepEqual([...sameTimeLocks(rows, new Set()).locked], []);
  const one = sameTimeLocks(rows, new Set(['a']));
  assert.deepEqual([...one.locked], ['b'], 'solo el de la misma hora');
  assert.equal(one.drop.size, 0);
  assert.deepEqual([...sameTimeLocks(rows, new Set(['a', 'c'])).locked], ['b'], 'otra hora no molesta');
  assert.deepEqual([...sameTimeLocks(rows, new Set()).locked], [], 'al destildar vuelve a estar libre');
});

test('fichas: si ya está anotado en uno, los otros de esa hora quedan trabados (y se saca lo tildado)', () => {
  const a = mk('a', '20:00', '1'); const b = mk('b', '20:00', '2'); const c = mk('c', '20:00', '3');
  const rows = [row(a, [on('a')]), row(b, [on('a')]), row(c, [on('a')])];
  const res = sameTimeLocks(rows, new Set(['b']));
  assert.deepEqual([...res.locked].sort(), ['b', 'c']);
  assert.deepEqual([...res.drop], ['b']);
  // Una anotación en espera no bloquea (igual que overlapConflict).
  const wait = [row(a, [on('a', { waiting: true })]), row(b, [on('a', { waiting: true })])];
  assert.equal(sameTimeLocks(wait, new Set()).locked.size, 0);
  // Pendiente de confirmación (A Confirmar) sí.
  const hold = [row(a, [on('a', { tentative: true, addedByUid: ANA })]), row(b, [on('a', { tentative: true, addedByUid: ANA })])];
  assert.deepEqual([...sameTimeLocks(hold, new Set()).locked], ['b']);
});

test('fichas: dos tildados a la misma hora quedan en uno solo; otra fecha con la misma hora no se traba', () => {
  const a = mk('a', '20:00'); const b = mk('b', '20:00'); const d = mk('d', '20:00', '', { date: '2099-03-03' });
  const res = sameTimeLocks([row(a), row(b), row(d)], new Set(['a', 'b']));
  assert.deepEqual([...res.drop], ['b']);
  assert.deepEqual([...res.locked], ['b']);
  assert.equal(sameTimeLocks([row(a), row(d)], new Set(['a'])).locked.size, 0, 'otro día no es la misma hora');
});

test('la cancha de cada fila: C1, C2, C3; sin número no se muestra', () => {
  assert.equal(courtMark({ court: '1' }), 'C1');
  assert.equal(courtMark({ court: 'Cancha 2' }), 'C2');
  assert.equal(courtMark({ court: '3' }), 'C3');
  assert.equal(courtMark({}), '');
  assert.match(app, /const court = courtMark\(match\);/);
  assert.match(app, /class="signup-court"/);
  assert.match(app, /sameTimeLocks\(base, draft\.ids\)/);
  assert.equal(SAME_TIME_TEXT, 'A esa hora ya está anotado');
});

test('Autoservicio: anotado en uno, el otro a la misma hora no ofrece anotarse; en otra hora sí', () => {
  const now = Date.parse('2099-03-01T12:00:00-03:00');
  const a = mk('a', '20:00', '1'); const b = mk('b', '20:00', '2'); const c = mk('c', '21:00', '3');
  const rows = selfSignupRows({ person: JUAN, matches: [a, b, c], players: [on('a')], now });
  const by = (id) => rows.find((r) => r.match.id === id);
  assert.equal(by('a').action, 'cancel');
  assert.equal(by('b').action, 'blocked');
  assert.equal(by('b').lock, SELF_SAME_TIME_TEXT);
  assert.equal(by('c').action, 'join');
  // Sin anotaciones, ninguno se bloquea.
  assert.deepEqual(selfSignupRows({ person: JUAN, matches: [a, b], players: [], now }).map((r) => r.action), ['join', 'join']);
  // En espera no bloquea.
  assert.equal(selfSignupRows({ person: JUAN, matches: [a, b], players: [on('a', { waiting: true })], now }).find((r) => r.match.id === 'b').action, 'join');
  assert.match(app, /action === 'blocked'/);
});

// ---------- Pagos ----------
const PRICE = 5000;
const staff = [{ uid: 'ana', name: 'Ana', active: true }, { uid: 'bru', name: 'Bruno', active: true }];
const old = { id: 'old', date: '2099-03-01', time: '20:00', adders: ['*'], splitMode: 'equal', price: PRICE };
const opts = (players) => ({ players, matches: [old], prices: {}, roster: [] });
const oldPlayer = (extra = {}) => ({ id: 'po', matchId: 'old', name: 'Juan P.', waiting: false, signedUpWith: 'ana', signedUpWithName: 'Ana', paid: false, split: true, cash: 0, transfer: 0, fromCredit: 0, pendingTransfer: 5000, pendingTo: 'Ana', ...extra });
const withParts = (player, parts) => ({ ...player, paid: parts.cash + parts.transfer + parts.credit > 0, split: true, cash: parts.cash, transfer: parts.transfer, fromCredit: parts.credit, pendingTransfer: parts.pending });
const settle = (player, pay) => {
  const owed = amountOwed(player, opts([player]));
  const planned = settleOldestDebts({ ...pay, debts: [{ id: player.id, owed }] }).rows[0];
  return withParts(player, partsAfterOldDebt(paymentParts(player), { ...planned, owed }));
};

test('pendingAfterSettle: entero limpia, parcial deja lo que falta, nunca sube', () => {
  assert.equal(pendingAfterSettle({ prevPending: 5000, owed: 5000, settled: 5000 }), 0);
  assert.equal(pendingAfterSettle({ prevPending: 5000, owed: 5000, settled: 3000 }), 2000);
  assert.equal(pendingAfterSettle({ prevPending: 2000, owed: 5000, settled: 1000 }), 2000);
  assert.equal(pendingAfterSettle({ prevPending: 0, owed: 5000, settled: 1000 }), 0);
});

test('deuda vieja cobrada entera en efectivo o transferencia: «Transfiere después» se limpia', () => {
  for (const pay of [{ cash: 5000 }, { transfer: 5000 }]) {
    const after = settle(oldPlayer(), pay);
    const parts = paymentParts(after);
    assert.equal(parts.pending, 0);
    assert.equal(parts.received, 5000);
    assert.equal(amountOwed(after, opts([after])), 0);
    assert.equal(paymentShares(after).some((s) => s.kind === 'pending'), false);
  }
});

test('cobro parcial 3.000 de 5.000: queda «Transfiere después» solo por 2.000 (efectivo y transferencia)', () => {
  for (const [pay, key] of [[{ cash: 3000 }, 'cash'], [{ transfer: 3000 }, 'transfer']]) {
    const after = settle(oldPlayer(), pay);
    const parts = paymentParts(after);
    assert.equal(parts.pending, 2000);
    assert.equal(parts[key], 3000);
    assert.equal(amountOwed(after, opts([after])), 2000, 'la deuda que falta es 2.000');
  }
});

test('un pendiente de otro organizador no se toca (partsAfterOldDebt con keepPending)', () => {
  const prev = { cash: 0, transfer: 0, credit: 0, pending: 5000 };
  assert.equal(partsAfterOldDebt(prev, { cash: 3000, owed: 5000, keepPending: true }).pending, 5000);
  assert.equal(partsAfterOldDebt(prev, { cash: 3000, owed: 5000 }).pending, 2000);
  // y si el cobro trae su propio pendiente, se suma a lo que queda
  assert.equal(partsAfterOldDebt(prev, { cash: 2000, pending: 1000, owed: 5000 }).pending, 3000);
});

test('la compensación no cuenta de más: efectivo 3.000 + pendiente 2.000 = 5.000, no 8.000', () => {
  const after = settle(oldPlayer(), { cash: 3000 });
  const bad = { ...after, pendingTransfer: 5000 };
  const ok = matchCompensation(old, [{ ...after, cashTo: 'Ana' }], staff);
  const was = matchCompensation(old, [{ ...bad, cashTo: 'Ana' }], staff);
  assert.equal(ok.total, 5000);
  assert.equal(was.total, 8000, 'así se contaba antes');
  const day = dayCompensation([old], [{ ...after, cashTo: 'Ana', pendingTo: 'Ana' }], staff);
  assert.equal(day.rows.find((r) => r.uid === 'ana').collected, 5000);
});

test('la X de «Transfiere después» saca solo el pendiente: el efectivo cobrado se queda', () => {
  const after = { ...settle(oldPlayer(), { cash: 3000 }), cashTo: 'Ana' };
  const input = paymentWithoutShare(after, { kind: 'pending', amount: 2000, name: 'Ana' });
  assert.equal(input.cash, 3000);
  assert.equal(input.pendingTransfer, 0);
  assert.equal(input.paid, true);
  assert.equal(input.cashTo, 'Ana');
  // y la X nunca deshace el Guardar entero
  const fn = app.slice(app.indexOf('async function annulRecordedPayment('), app.indexOf('function snapshotAfterFallback('));
  assert.match(fn, /const onlyPending = share\?\.kind === 'pending';/);
  assert.match(fn, /const batch = onlyPending \? null : payBatchForShare\(fresh\);/);
  assert.doesNotMatch(fn.slice(0, fn.indexOf('const batch = onlyPending')), /revertPayBatch/);
});

test('v300: versión y reglas', () => {
  assert.match(sw, /f7c-v300c/);
  assert.match(app, /APP_VERSION = 'f7c-v300c'/);
});
