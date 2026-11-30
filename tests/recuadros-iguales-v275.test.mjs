// v275: Te correspondió, Total gastado y Te quedaron comparten el mismo recuadro y la misma separación.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const shared = css.slice(
  css.indexOf('/* Te correspondió, Total gastado y Te quedaron: mismo recuadro y misma separación. */'),
  css.indexOf('.stats-expenses'),
);

test('los tres recuadros de Caja comparten borde, radio, padding, letra y separación', () => {
  assert.match(shared, /\.slot \.stats-entitled/);
  assert.match(shared, /\.slot \.btn\.stats-spent/);
  assert.match(shared, /\.slot \.stats-leftover/);
  assert.match(shared, /margin:\s*8px 0 0/);
  assert.match(shared, /padding:\s*8px 12px/);
  assert.match(shared, /border-radius:\s*12px/);
  assert.match(shared, /border-width:\s*1px/);
  assert.match(shared, /border-style:\s*solid/);
  assert.match(shared, /font-weight:\s*800/);
  assert.match(shared, /font-size:\s*inherit/);
  assert.match(shared, /font-variant-numeric:\s*tabular-nums/);
  assert.match(shared, /min-height:\s*0/);
  // El margen ya no se pisa a 0 en Total gastado (quedaba pegado a Te correspondió).
  const spentColors = css.slice(css.indexOf('.btn.stats-spent {'), css.indexOf('.stats-leftover {'));
  assert.doesNotMatch(spentColors, /margin:\s*0/);
});

test('Te correspondió tiene delineado verde, y los colores de los tres recuadros se conservan en claro y en oscuro', () => {
  assert.match(css, /\.stats-entitled \{[^}]*border:\s*1px solid #8fb82a/s);
  assert.match(css, /html\.dark \.stats-entitled \{[^}]*border-color:\s*#8fb82a/s);
  assert.match(css, /html\.dark \.stats-entitled \{[^}]*background:\s*#243312/s);
  assert.match(css, /\.btn\.stats-spent \{[^}]*background:\s*#fee2e2/s);
  assert.match(css, /\.btn\.stats-spent \{[^}]*border:\s*1px solid #fca5a5/s);
  assert.match(css, /html\.dark \.btn\.stats-spent \{[^}]*background:\s*#3a1515/s);
  assert.match(css, /html\.dark \.btn\.stats-spent \{[^}]*border-color:\s*#f87171/s);
  assert.match(css, /\.stats-leftover \{[^}]*background:\s*#e8f1fc/s);
  assert.match(css, /\.stats-leftover \{[^}]*border:\s*1px solid #8bb4e8/s);
  assert.match(css, /html\.dark \.stats-leftover \{[^}]*background:\s*#152a44/s);
  assert.match(css, /html\.dark \.stats-leftover \{[^}]*border-color:\s*#3d6ea8/s);
});
