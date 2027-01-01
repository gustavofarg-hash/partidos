
// v349: «Promo especial» igual que «Juega gratis», cartel de Promo especial en «Faltan pagar» y anulación entre organizadores.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
function rules(selector) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map((s) => s.trim()).includes(selector)) out.push(m[2]);
  }
  return out;
}

test('v349: la fila de Promo especial no tiene borde, fondo ni casilla naranja propios', () => {
  const line = rules('.special-line').join(';');
  assert.doesNotMatch(line, /border|background|padding/);
  assert.doesNotMatch(rules('.special-line .checkline').join(';'), /margin|font|color|align/);
  assert.equal(rules('.special-line input[type=checkbox]').length, 0, 'la casilla usa el estilo normal');
  const money = rules('.special-money').join(';');
  assert.doesNotMatch(money, /border|background/);
  const input = rules('.special-money input').join(';');
  assert.match(input, /border: 1px solid var\(--line\)/);
  assert.match(input, /border-radius: 12px/);
  assert.match(input, /background: var\(--bg\)/);
  assert.doesNotMatch(css, /#ff8a00; width: 20px/);
});

test('v349: «Faltan pagar (que anoté yo)» muestra la Promo especial debajo del nombre', () => {
  const app = read('js/app.js');
  const owe = app.slice(app.indexOf('function oweBox(m) {'), app.indexOf('function matchCard('));
  assert.match(owe, /owe-detail"><span class="promo-badge\$\{pr\.special \? ' special-badge' : ''\}">/);
  assert.doesNotMatch(app, /function matchSpecialTagsHtml/);
});

test('v349: anular mira el saldo del organizador del movimiento y guarda todo junto', () => {
  const app = read('js/app.js');
  const fn = app.slice(app.indexOf('async function finishAnnul('), app.indexOf('function playerWithPayment('));
  assert.match(fn, /readCreditAmount\(move\.personKey, move\.organizerUid\)/);
  assert.match(fn, /commitAnnul\(/);
  assert.doesNotMatch(fn, /adjustCredit/);
  const store = read('js/store.js');
  assert.equal((store.match(/async commitAnnul\(/g) || []).length, 2);
  assert.match(store, /runTransaction\(this\.db, async \(tx\) => \{[\s\S]*tx\.delete\(batchRef\)/);
  assert.match(read('firestore.rules'), /allow delete: if isActiveStaff\(\) && payBatchReceiverAnnul\(resource\.data\);/);
});

test('v349: versión', () => {
  assert.match(read('sw.js'), /f7c-v354/);
  assert.match(read('js/app.js'), /APP_VERSION = 'f7c-v354'/);
});
