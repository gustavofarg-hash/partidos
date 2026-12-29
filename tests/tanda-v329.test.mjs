// v329: con el cálculo de compensación del día ya hecho, la deuda de un jugador con «Transfiere después»
// a otro organizador pasa a ese organizador (y deja de ser de «Se anotó con»). Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  amountOwed, debtOwedTo, debtOwnerRows, organizerMatchDebt, owesOrganizer, playerDebt, playerMoneyAll, previousDebtFor, previousDebtIndex,
} from '../js/ledger.js';
import { planRows } from '../js/settle.js';

const GUS = { uid: 'uid-gus', name: 'Gus' };
const MAR = { uid: 'uid-mar', name: 'Martín' };
const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const person = { id: 'ros-uno', name: 'Jugador Uno', phone: '5491100001111' };
const matches = [
  { id: 'm-viejo', date: '2026-12-20', time: '19:00', price: 5000 },
  { id: 'm-comp', date: '2026-12-23', time: '19:00', price: 5000 },
  { id: 'm-nuevo', date: '2026-12-27', time: '19:00', price: 5000 },
];
const compensated = new Set(['2026-12-20', '2026-12-23']);
const base = (matchId, extra = {}) => ({
  id: `p-${matchId}`, matchId, rosterId: 'ros-uno', name: 'Jugador Uno', phone: '5491100001111',
  addedBy: 'Gus', addedByUid: GUS.uid, signedUpWith: MAR.uid, signedUpWithName: 'Martín',
  paid: false, split: true, cash: 0, transfer: 0, pendingTransfer: 5000, pendingTo: 'Gus',
  ...extra,
});
// Día compensado: anotado con Martín, transfiere después a Gus.
const target = base('m-comp');
// Día sin compensación todavía: mismo caso.
const later = base('m-nuevo');
const players = [target, later];
const opts = { players, matches, prices, roster: [person] };

test('antes de la compensación: la deuda sigue siendo de Martín (Se anotó con), no de Gus', () => {
  const none = new Set();
  assert.equal(owesOrganizer(later, MAR, matches[2]), true);
  assert.equal(playerDebt({ person, ...opts, organizer: MAR, compensatedDates: none }).total, 10000);
  assert.equal(playerDebt({ person, ...opts, organizer: GUS, compensatedDates: none }).total, 0);
  // Sin pasar compensatedDates, igual que antes.
  assert.equal(playerDebt({ person, ...opts, organizer: MAR }).total, 10000);
  assert.equal(playerDebt({ person, ...opts, organizer: GUS }).total, 0);
  // El día sin compensar no cambia aunque otros días sí estén compensados.
  assert.equal(debtOwedTo(later, MAR, matches[2], 5000, compensated), 5000);
  assert.equal(debtOwedTo(later, GUS, matches[2], 5000, compensated), 0);
});

test('después de la compensación del día: la deuda pasa a Gus y deja de ser de Martín', () => {
  assert.equal(amountOwed(target, opts), 5000);
  assert.equal(debtOwedTo(target, GUS, matches[1], 5000, compensated), 5000);
  assert.equal(debtOwedTo(target, MAR, matches[1], 5000, compensated), 0);
  assert.equal(debtOwedTo(target, { uid: 'uid-gus', name: 'Gustavo' }, matches[1], 5000, compensated), 5000);

  const gus = playerDebt({ person, ...opts, organizer: GUS, compensatedDates: compensated });
  const mar = playerDebt({ person, ...opts, organizer: MAR, compensatedDates: compensated });
  assert.deepEqual(gus.rows.map((r) => r.matchId), ['m-comp']);
  assert.equal(gus.total, 5000);
  // A Martín le queda solo el día que todavía no se compensó.
  assert.deepEqual(mar.rows.map((r) => r.matchId), ['m-nuevo']);
  assert.equal(mar.total, 5000);

  // Aviso de deuda anterior en la tarjeta de un partido posterior.
  const idxGus = previousDebtIndex({ ...opts, organizer: GUS, beforeDate: '2026-12-27', compensatedDates: compensated });
  const idxMar = previousDebtIndex({ ...opts, organizer: MAR, beforeDate: '2026-12-27', compensatedDates: compensated });
  assert.equal(previousDebtFor(idxGus, later, players, [person])?.total, 5000);
  assert.equal(previousDebtFor(idxMar, later, players, [person]), null);

  // «Partidos con deudores» en Historial y «Faltan pagar».
  const mComp = matches[1];
  assert.equal(organizerMatchDebt({ match: mComp, ...opts, organizer: GUS, compensatedDates: compensated }).total, 5000);
  assert.equal(organizerMatchDebt({ match: mComp, ...opts, organizer: MAR, compensatedDates: compensated }).total, 0);
  assert.equal(organizerMatchDebt({ match: mComp, ...opts, organizer: MAR }).total, 5000);

  // Resumen «Pagó / Debe» por organizador en la ficha.
  const owedBy = (money) => Object.fromEntries(money.rows.map((row) => [row.name, row.owed]));
  const money = playerMoneyAll({ person, ...opts, staff: [GUS, MAR], compensatedDates: compensated });
  assert.equal(owedBy(money).Gus, 5000);
  assert.equal(owedBy(money)['Martín'], 5000);
  assert.equal(money.owed, 10000);
  const before = playerMoneyAll({ person, ...opts, staff: [GUS, MAR] });
  assert.equal(owedBy(before)['Martín'], 10000);
  assert.equal(owedBy(before).Gus || 0, 0);
});

test('si pendingTo está vacío, es Sin especificar o es el mismo organizador, no cambia nada', () => {
  const m = matches[1];
  for (const extra of [{ pendingTo: '' }, { pendingTo: null }, { pendingTo: 'Sin especificar' }, { pendingTo: 'Martín' }]) {
    const p = base('m-comp', extra);
    assert.equal(debtOwedTo(p, MAR, m, 5000, compensated), 5000, JSON.stringify(extra));
    assert.equal(debtOwedTo(p, GUS, m, 5000, compensated), 0, JSON.stringify(extra));
  }
  // Sin «Transfiere después» (no pagó nada), sigue siendo de Martín.
  const unpaid = base('m-comp', { pendingTransfer: 0, pendingTo: null, split: false });
  assert.equal(amountOwed(unpaid, { players: [unpaid], matches, prices }), 5000);
  assert.equal(debtOwedTo(unpaid, MAR, m, 5000, compensated), 5000);
  assert.equal(debtOwedTo(unpaid, GUS, m, 5000, compensated), 0);
});

test('pago parcial: la parte «Transfiere después» es de Gus y el resto impago sigue de Martín', () => {
  const m = matches[1];
  const p = base('m-comp', { paid: true, cash: 1000, cashTo: 'Martín', pendingTransfer: 2000, pendingTo: 'Gus' });
  const owed = amountOwed(p, { players: [p], matches, prices });
  assert.equal(owed, 4000);
  assert.equal(debtOwedTo(p, GUS, m, owed, compensated), 2000);
  assert.equal(debtOwedTo(p, MAR, m, owed, compensated), 2000);
  assert.deepEqual(debtOwnerRows(p, m, owed, compensated), [
    { owed: 2000, organizerName: 'Gus' },
    { owed: 2000, organizerName: 'Martín' },
  ]);
});

test('cobro de deuda vieja desde Pago / sobrante: ese partido entra para Gus y no para Martín', () => {
  const m = matches[1];
  const owed = amountOwed(target, opts);
  const debts = debtOwnerRows(target, m, owed, compensated).map((part) => ({ id: target.id, label: '23/12', ...part }));
  assert.deepEqual(debts.map((d) => d.organizerName), ['Gus']);
  const gusPlan = planRows({ rows: [{ due: 0, signupName: 'Gus', parts: [{ kind: 'transfer', amount: 5000, name: 'Gus' }] }], debts })[0];
  assert.deepEqual(gusPlan.applied.settlements.map((s) => [s.id, s.amount]), [[target.id, 5000]]);
  const marPlan = planRows({ rows: [{ due: 0, signupName: 'Martín', parts: [{ kind: 'transfer', amount: 5000, name: 'Martín' }] }], debts })[0];
  assert.equal(marPlan.applied.settlements.length, 0);
  // Antes de la compensación, al revés.
  const old = debtOwnerRows(target, m, owed, new Set()).map((part) => ({ id: target.id, label: '23/12', ...part }));
  assert.deepEqual(old.map((d) => d.organizerName), ['Martín']);
});

test('la app pasa los días compensados (compensations) a los cálculos de deuda', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /function compensatedDateSet\(\)/);
  assert.match(app, /compensatedDates,\n  \};/);
  assert.equal((app.match(/debtOwedTo\(other, me/g) || []).length, 2);
  assert.match(app, /debtOwnerRows\(other, match, owed, compensatedDateSet\(\)\)/);
  assert.match(app, /const APP_VERSION = 'f7c-v343'/);
});
