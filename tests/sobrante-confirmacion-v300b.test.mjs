// v300b: mientras se confirma el sobrante del pago se ocultan el texto informativo repetido y los botones
// Cancelar/Guardar de abajo; al Cancelar (o cambiar un campo) vuelven. El comportamiento se prueba en
// tests/e2e-sobrante-v300b.mjs (modo demo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
// v300d agregó otra confirmación de sobrante (deudas más viejas) antes; la de v300b es la última.
const block = app.slice(app.lastIndexOf("ask.id = 'pay-over-ask';"), app.lastIndexOf("ask.id = 'pay-over-ask';") + 2600);

test('v300b: la confirmación del sobrante oculta el texto informativo y los botones de abajo', () => {
  assert.match(block, /if \(overDock\) overDock\.hidden = true;/);
  assert.match(block, /if \(overInfo\) overInfo\.hidden = true;/);
  assert.match(css, /#pay-form > \.sheet-actions\[hidden\] \{ display: none; \}/);
});

test('v300b: al Cancelar o cambiar un campo vuelven el texto y los botones', () => {
  assert.match(block, /if \(overDock\) overDock\.hidden = false;/);
  assert.match(block, /if \(overInfo && !ok\) overInfo\.hidden = infoWasHidden;/);
  assert.match(block, /form\.addEventListener\('input', onEdit, true\);/);
  assert.match(block, /form\.addEventListener\('change', onEdit, true\);/);
  assert.match(block, /\$\('#pay-over-no'\)\.onclick = \(\) => done\(false\);/);
  assert.match(block, /\$\('#pay-over-yes'\)\.onclick = \(\) => done\(true\);/);
});

test('v300b: versión', () => {
  assert.match(sw, /const VERSION = 'f7c-v300d'/);
  assert.match(app, /APP_VERSION = 'f7c-v300d'/);
});
