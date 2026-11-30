// v265: tocar + o − en «Cuántos invitados» no enfoca un campo de nombre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

function bindGuestQtySrc() {
  const start = app.indexOf('function bindGuestQty');
  const end = app.indexOf('function friendNamesOf');
  assert.ok(start >= 0 && end > start, 'está bindGuestQty');
  return app.slice(start, end);
}

test('bindGuestQty no llama focus ni blur al pintar las filas', () => {
  const src = bindGuestQtySrc();
  assert.equal(src.includes('.focus('), false, 'no hay focus() en bindGuestQty');
  assert.equal(src.includes('.blur('), false, 'no hay blur() en bindGuestQty');
  assert.doesNotMatch(src, /paint\s*\([^)]*,\s*true\s*\)/);
  assert.match(src, /\$\('#friend-plus'\)\.onclick = \(\) => paint\(Number\(input\.value\) \+ 1\);/);
  assert.match(src, /\$\('#friend-minus'\)\.onclick = \(\) => paint\(Number\(input\.value\) - 1\);/);
  assert.match(src, /input\.addEventListener\('change', \(\) => paint\(parseInt\(input\.value, 10\)\)\);/);
});

test('al tocar \+ se sigue armando la fila y se conservan los valores', () => {
  const src = bindGuestQtySrc();
  assert.match(src, /placeholder="Nombre, si lo sabés"/);
  assert.match(src, /kept\[i\]\?\.value/);
  assert.match(src, /kept\[i\]\?\.rosterId/);
  assert.match(src, /class="friend-name"/);
});

test('los dos formularios con el stepper usan el mismo bindGuestQty', () => {
  const calls = [...app.matchAll(/(?<!function )bindGuestQty\(/g)];
  assert.equal(calls.length, 2, 'Agregar jugador y Agregar invitado');
  assert.match(app, /\$\('#friend-count'\)\) refreshGuestHint = bindGuestQty/);
  assert.match(app, /bindGuestQty\(\{ min: 1, value: 1/);
});
