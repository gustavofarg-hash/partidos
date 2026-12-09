// v299: al agregar un pago, lo que ya estaba cargado (por cualquier organizador) no se toca: no se borra, no se
// vuelve a crear, no queda «pendiente de confirmar» ni dispara el aviso. Datos inventados: jugador «Nahuel Ficticio»,
// organizadores Gustavo (admin) y Martín.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { buildReceiptParts, keepPartsOrder, paymentParts, paymentRecord, splitKeptNew } from '../js/payments.js';
import { paymentLines } from '../js/log.js';
import { planRows } from '../js/settle.js';

const require = createRequire(import.meta.url);
const logic = require('../functions/logic.js');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

const GUS = { uid: 'gus-uid', name: 'Gustavo' };
const MAR = { uid: 'mar-uid', name: 'Martín' };
const FAB = { uid: 'fab-uid', name: 'Fabián' };
const PEOPLE = [GUS, MAR, FAB];
const identity = (name) => {
  const raw = String(name || '').trim().toLowerCase();
  return PEOPLE.find((p) => p.name.toLowerCase() === raw || (raw === 'gus' && p.uid === GUS.uid)) || { uid: '', name: String(name || '').trim() };
};
const same = (a, b) => {
  const x = identity(a); const y = identity(b);
  return x.uid && y.uid ? x.uid === y.uid : x.name.toLowerCase() === y.name.toLowerCase();
};

// Nahuel se anotó con Martín; Gustavo ya cargó Efectivo $4.000 cobrado por Gustavo.
const nahuel = (extra = {}) => ({
  id: 'p1', matchId: 'm1', name: 'Nahuel Ficticio', signedUpWith: MAR.uid, signedUpWithName: 'Martín',
  paid: true, split: true, cash: 4000, transfer: 0, cashTo: 'Gustavo', transferTo: null, receivedBy: 'Gustavo',
  paidUpdatedBy: 'Gustavo', paidUpdatedAt: 1, amount: 4000, method: 'efectivo',
  ...extra,
});

/** Lo mismo que hace «Guardar» en el formulario de pago de un jugador, hasta el plan de reparto. */
function save(player, form, me, { keepExisting = true, due = 5000 } = {}) {
  const keep = keepExisting
    ? splitKeptNew(player, form, same)
    : { cash: { kept: [], add: form.cash }, transfer: { kept: [], add: form.transfer } };
  const parts = buildReceiptParts({
    cash: keep.cash.add, cashTo: form.cashTo, transfer: keep.transfer.add, transferTo: form.transferTo, credit: 0, creditTo: '',
    kept: [...keep.cash.kept.map((x) => ({ ...x, kind: 'cash' })), ...keep.transfer.kept.map((x) => ({ ...x, kind: 'transfer' }))],
  }, me, identity);
  const [plan] = planRows({ rows: [{ due, signupName: player.signedUpWithName || '', parts }], debts: [] });
  // El documento que queda: lo aplicado por medio y por cobrador (como arma el formulario).
  let cash = 0; let cashTo = null; let transfer = 0; const bits = [];
  for (const slice of plan.applied.used) {
    if (slice.kind === 'cash') { cash += slice.amount; cashTo = cashTo || slice.name; }
    if (slice.kind === 'transfer') {
      transfer += slice.amount;
      const dup = bits.find((b) => same(b.to, slice.name));
      if (dup) dup.amount += slice.amount; else bits.push({ to: slice.name, amount: slice.amount });
    }
  }
  const ordered = keepPartsOrder(bits, player, same);
  const input = {
    paid: true, split: true, freePlay: false, cash, transfer, pendingTransfer: 0, fromCredit: 0,
    cashTo: cash > 0 ? cashTo : null,
    transferTo: ordered.length === 1 ? ordered[0].to : null,
    transferParts: ordered.length > 1 ? ordered : null,
  };
  const rec = paymentRecord(input, me.name, 99);
  assert.ok(rec.ok, rec.error);
  const after = { ...player, ...rec.patch };
  return { plan, after, lines: paymentLines(player, after), pending: plan.pending };
}

test('la causa: sin separar lo que ya estaba, el efectivo de Gustavo se leía como pago nuevo de Martín y quedaba pendiente', () => {
  const form = { cash: 4000, cashTo: 'Gustavo', transfer: 1000, transferTo: 'Martín' };
  const bug = save(nahuel(), form, MAR, { keepExisting: false });
  assert.deepEqual(bug.pending.map((p) => [p.kind, p.amount, p.name]), [['cash', 4000, 'Gustavo']], 'se volvía a pedir confirmación');
  assert.equal(bug.after.cash, 0, 'y el efectivo se borraba');
  assert.ok(bug.lines.some((l) => l.type === 'pago borrado'));
});

test('Martín agrega Transferencia $1.000 cobrada por Martín: el efectivo de Gustavo queda intacto', () => {
  const player = nahuel();
  const r = save(player, { cash: 4000, cashTo: 'Gustavo', transfer: 1000, transferTo: 'Martín' }, MAR);
  assert.deepEqual(r.pending, [], 'nada queda para confirmar');
  assert.equal(r.after.cash, 4000);
  assert.equal(r.after.cashTo, 'Gustavo');
  assert.equal(r.after.transfer, 1000);
  assert.equal(r.after.transferTo, 'Martín');
  // Solo el pago nuevo en el Registro: ni borrado ni nuevo del efectivo.
  assert.deepEqual(r.lines.map((l) => [l.type, l.method, l.amount, l.paidTo]), [['pago', 'transferencia', 1000, 'Martín']]);
  assert.equal(paymentParts(r.after).received, 5000);
});

test('Martín agrega una transferencia cobrada por Gustavo: solo esa queda pendiente; el efectivo no', () => {
  const r = save(nahuel(), { cash: 4000, cashTo: 'Gustavo', transfer: 1000, transferTo: 'Gustavo' }, MAR);
  assert.deepEqual(r.pending.map((p) => [p.kind, p.amount, p.name]), [['transfer', 1000, 'Gustavo']]);
  assert.equal(r.after.cash, 4000);
  assert.equal(r.after.cashTo, 'Gustavo');
  assert.equal(r.after.transfer, 0, 'lo nuevo de Gustavo no cuenta hasta que confirme');
  assert.deepEqual(r.lines, []);
});

test('guardar sin cambiar nada no deja pendientes ni líneas', () => {
  const r = save(nahuel(), { cash: 4000, cashTo: 'Gustavo', transfer: 0, transferTo: 'Martín' }, MAR);
  assert.deepEqual(r.pending, []);
  assert.deepEqual(r.lines, []);
  assert.equal(r.after.cash, 4000);
});

test('corregir: bajar el monto del otro se guarda directo (sin pendientes); subirlo pide confirmar solo la diferencia', () => {
  const down = save(nahuel(), { cash: 3000, cashTo: 'Gustavo', transfer: 0, transferTo: 'Martín' }, MAR);
  assert.deepEqual(down.pending, []);
  assert.equal(down.after.cash, 3000);
  assert.equal(down.lines[0].type, 'pago editado');
  const up = save(nahuel(), { cash: 4500, cashTo: 'Gustavo', transfer: 0, transferTo: 'Martín' }, MAR);
  assert.deepEqual(up.pending.map((p) => [p.kind, p.amount, p.name]), [['cash', 500, 'Gustavo']]);
  assert.equal(up.after.cash, 4000, 'los 4.000 de antes no se tocan');
});

test('cambiar el cobrador sí es un cambio: ahora lo cobra Martín, queda cargado a su nombre', () => {
  const r = save(nahuel(), { cash: 4000, cashTo: 'Martín', transfer: 0, transferTo: 'Martín' }, MAR);
  assert.deepEqual(r.pending, []);
  assert.equal(r.after.cashTo, 'Martín');
  assert.equal(r.lines[0].type, 'pago editado');
});

test('una transferencia repartida entre dos cobradores se conserva entera al agregar efectivo', () => {
  const player = nahuel({
    cash: 0, cashTo: null, transfer: 3000, transferTo: null, receivedBy: null,
    transferParts: [{ to: 'Gustavo', amount: 2000 }, { to: 'Martín', amount: 1000 }], amount: 3000, method: 'transferencia',
  });
  const r = save(player, { cash: 500, cashTo: 'Martín', transfer: 3000, transferTo: 'Gustavo' }, MAR, { due: 4000 });
  assert.deepEqual(r.pending, []);
  assert.deepEqual(r.after.transferParts, [{ to: 'Gustavo', amount: 2000 }, { to: 'Martín', amount: 1000 }], 'mismo orden que estaba');
  const by = Object.fromEntries(r.after.transferParts.map((p) => [p.to, p.amount]));
  assert.deepEqual(by, { Gustavo: 2000, Martín: 1000 });
  assert.equal(r.after.cash, 500);
  assert.deepEqual(r.lines.map((l) => [l.type, l.method, l.amount]), [['pago', 'efectivo', 500]]);
});

test('splitKeptNew: lo que se conserva y lo nuevo', () => {
  const p = nahuel();
  assert.deepEqual(splitKeptNew(p, { cash: 4000, cashTo: 'Gustavo' }, same).cash, { kept: [{ name: 'Gustavo', amount: 4000 }], add: 0 });
  assert.deepEqual(splitKeptNew(p, { cash: 4500, cashTo: 'Gustavo' }, same).cash, { kept: [{ name: 'Gustavo', amount: 4000 }], add: 500 });
  assert.deepEqual(splitKeptNew(p, { cash: 3000, cashTo: 'Gus' }, same).cash, { kept: [{ name: 'Gustavo', amount: 3000 }], add: 0 }, '«Gus» es Gustavo');
  assert.deepEqual(splitKeptNew(p, { cash: 4000, cashTo: 'Martín' }, same).cash, { kept: [], add: 4000 });
  assert.deepEqual(splitKeptNew(p, { cash: 0, cashTo: 'Gustavo' }, same).cash, { kept: [], add: 0 });
  // Pago viejo, sin cobrador anotado: se conserva (no se vuelve a pedir a nadie).
  const old = { id: 'v', paid: true, amount: 4000, method: 'efectivo', receivedBy: '' };
  assert.deepEqual(splitKeptNew(old, { cash: 4000, cashTo: 'Martín' }, same).cash, { kept: [{ name: 'Martín', amount: 4000 }], add: 0 });
});

test('el aviso «Confirmá lo que anotó…» sale solo por pendientes nuevos, no por los que ya estaban', () => {
  const old = { id: 'a1', kind: 'transfer', amount: 700, to: 'Fabián', toUid: FAB.uid, at: 1, byUid: MAR.uid };
  const fresh = { id: 'b2', kind: 'cash', amount: 500, to: 'Gustavo', toUid: GUS.uid, at: 2, byUid: MAR.uid };
  assert.deepEqual(logic.newPaymentsToConfirm({ awaiting: [old] }, { awaiting: [old, fresh] }).map((i) => i.id), ['b2']);
  assert.deepEqual(logic.newPaymentsToConfirm({ awaiting: [old, fresh] }, { awaiting: [old, fresh], cash: 4000 }), []);
  // El caso del reporte: antes se creaba un pendiente nuevo de Gustavo por su propio efectivo.
  assert.deepEqual(logic.newPaymentsToConfirm({ cash: 4000 }, { cash: 0, awaiting: [{ ...fresh, id: 'c3', amount: 4000 }] }).map((i) => i.toUid), [GUS.uid]);
});

test('la app usa el cobro conservado y no pisa los pendientes que ya había', () => {
  assert.match(app, /splitKeptNew\(row\.player,/);
  assert.match(app, /awaiting: \[\.\.\.awaitingItems\(stored\), \.\.\.entry\.input\.awaiting\]/);
  assert.match(app, /awaiting: \[\.\.\.awaitingItems\(stored\), \.\.\.entry\.awaitingOnly\]/);
  // Confirmar suma al cobrador que confirma y deja el resto como estaba.
  assert.match(app, /paymentShares\(player\)\.filter\(\(share\) => share\.kind === 'transfer'\)/);
});
