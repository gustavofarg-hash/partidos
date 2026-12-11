// v300d: con «Cancelar primero las deudas más viejas», el efectivo y la transferencia que sobran después de
// cubrir todas las deudas quedan como saldo a favor del jugador con quien los cobró.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { settleOldestDebts, splitLeftoverCredit } from '../js/payments.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const debts = [{ id: 'viejo', owed: 5000 }, { id: 'actual', owed: 5000 }];

test('v300d: settleOldestDebts separa lo que sobra en efectivo y en transferencia', () => {
  const a = settleOldestDebts({ cash: 12000, debts });
  assert.equal(a.cashLeft, 2000);
  assert.equal(a.transferLeft, 0);
  // 11.000 en efectivo cubren 10.000: sobra 1.000 en efectivo; los 2.000 de transferencia sobran enteros.
  const b = settleOldestDebts({ cash: 11000, transfer: 2000, debts });
  assert.equal(b.cashLeft, 1000);
  assert.equal(b.transferLeft, 2000);
  const c = settleOldestDebts({ cash: 6000, debts });
  assert.equal(c.cashLeft + c.transferLeft, 0);
});

test('v300d: el saldo a favor se agrupa por cobrador, como en el pago dividido', () => {
  const same = splitLeftoverCredit({ playerName: 'Rita M.', cashLeft: 1000, cashTo: 'Gustavo', transferLeft: 2000, transferTo: 'Gustavo' });
  assert.deepEqual(same.map((n) => [n.name, n.amount]), [['Gustavo', 3000]]);
  const diff = splitLeftoverCredit({ playerName: 'Rita M.', cashLeft: 1000, cashTo: 'Gustavo', transferLeft: 2000, transferTo: 'Martín' });
  assert.deepEqual(diff.map((n) => [n.name, n.amount]), [['Gustavo', 1000], ['Martín', 2000]]);
});

test('v300d: el aviso de abajo y el guardado usan el sobrante como saldo a favor', () => {
  assert.match(app, /const oldestLeftoverNotes = \(plan\) =>/);
  assert.match(app, /quedan como saldo a favor con \$\{item\.name\}`\)\.join\(', '\)/);
  assert.doesNotMatch(app, /Sobra \$\{formatARS\(plan\.left\)\} sin aplicar/);
  assert.match(app, /await app\.store\.recordCreditLoad\(\{ match: null, player: \{ \.\.\.p, creditTo: grant\.organizerName \}, amount: grant\.delta, solo: true \}\);\n          \}\n        \}\)\(\);\n        leave\(run\(job/);
  assert.match(app, /No se puede guardar el saldo sin identificar al jugador/);
});

test('v300d: versión', () => {
  assert.match(sw, /const VERSION = 'f7c-v300d'/);
  assert.match(app, /APP_VERSION = 'f7c-v300d'/);
});
