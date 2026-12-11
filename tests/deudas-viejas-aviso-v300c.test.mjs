// v300c: con «Cancelar primero las deudas más viejas» tildado, el aviso de abajo no dice «Paga … de más»
// cuando el pago entra en la suma de las deudas; si la pasa, muestra solo el sobrante real, que no se guarda.
// El comportamiento se prueba en tests/e2e-deudas-viejas-v300c.mjs (modo demo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { settleOldestDebts } from '../js/payments.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const paint = app.slice(app.indexOf('const paintOverpay = () => {'), app.indexOf('const refreshPayHints = () => {'));

test('v300c: el reparto de deudas viejas deja sobrante solo si el pago pasa la suma de todas las deudas', () => {
  const debts = [{ id: 'viejo', owed: 5000 }, { id: 'actual', owed: 5000 }];
  const a = settleOldestDebts({ cash: 6000, debts });
  assert.deepEqual(a.rows.map((r) => r.applied), [5000, 1000]);
  assert.equal(a.left, 0);
  assert.equal(settleOldestDebts({ cash: 10000, debts }).left, 0);
  assert.equal(settleOldestDebts({ cash: 12000, debts }).left, 2000);
});

test('v300c: paintOverpay mira la casilla de deudas viejas antes del aviso común', () => {
  const branch = paint.indexOf('if (oldestBox?.checked && debtsOf().length >= 2) {');
  const common = paint.indexOf('overpayText(paymentPlan() || [])');
  assert.ok(branch > 0 && branch < common);
  const body = paint.slice(branch, common);
  // v300d: el sobrante se calcula con oldestLeftoverNotes (efectivo y transferencia que sobran).
  assert.match(body, /const notes = oldestLeftoverNotes\(plan\);/);
  assert.match(body, /box\.hidden = !\(extra > 0\);/);
  assert.match(body, /quedan como saldo a favor con/);
});

test('v300c: tildar o destildar la casilla actualiza el aviso de abajo', () => {
  const handler = app.slice(app.indexOf('oldestBox.onchange = () => {'), app.indexOf('oldestBox.onchange = () => {') + 300);
  assert.match(handler, /paintOverpay\(\);/);
});

test('v300c: versión', () => {
  assert.match(sw, /const VERSION = 'f7c-v300d'/);
  assert.match(app, /APP_VERSION = 'f7c-v300d'/);
});
