// v280: en la ficha, las tarjetas del mes/crédito/deuda siguen html.dark o el tema claro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const start = css.indexOf('/* v279');
assert.ok(start >= 0, 'el bloque de la ficha del mes tiene que estar en styles.css');
const block = css.slice(start);

test('esas tarjetas no usan prefers-color-scheme: el oscuro va solo con html.dark', () => {
  assert.doesNotMatch(block, /@media\s*\(\s*prefers-color-scheme\s*:/);
});

test('en claro, totales, crédito y deuda tienen fondo de tarjeta y borde suave', () => {
  const totals = block.match(/\.totals-card\s*\{[^}]+\}/)[0];
  const credit = block.match(/\.credit-card\s*\{[^}]+\}/)[0];
  const debt = block.match(/\.debt-card\s*\{[^}]+\}/)[0];
  assert.match(totals, /background:\s*var\(--card\)/);
  assert.doesNotMatch(totals, /#1a2a21/);
  assert.match(totals, /border:\s*1\.5px solid #8aa894/);
  assert.match(totals, /color:\s*var\(--text\)/);
  assert.match(credit, /background:\s*var\(--card\)/);
  assert.match(credit, /border-color:\s*#86b089/);
  assert.match(debt, /background:\s*var\(--card\)/);
  assert.match(debt, /border-color:\s*#f0b4b4/);
});

test('en oscuro las tarjetas y chips quedan igual que en v279', () => {
  assert.match(block, /html\.dark \.totals-card \{ background: #1a2a21; border-color: #5f8170; \}/);
  assert.match(block, /html\.dark \.credit-card \{ border-color: #3d8f5a; background: #15241b; \}/);
  assert.match(block, /html\.dark \.debt-card \{ border-color: #8a3030; background: #241616; \}/);
  assert.match(block, /html\.dark \.org-gus \{ color: #4ade80; background: #12301f; border-color: #3d8f5a; \}/);
  assert.match(block, /html\.dark \.org-martin \{ color: #7dd3fc; background: #0f2a3a; border-color: #3d6ea8; \}/);
});

test('en claro los chips de Gus y Martín quedan con fondo claro y texto oscuro legible', () => {
  const gus = block.match(/\.org-gus\s*\{[^}]+\}/)[0];
  const martin = block.match(/\.org-martin\s*\{[^}]+\}/)[0];
  assert.match(gus, /color:\s*#15803d/);
  assert.match(gus, /background:\s*#e3f4e8/);
  assert.match(martin, /color:\s*#0369a1/);
  assert.match(martin, /background:\s*#e8f1fc/);
  assert.doesNotMatch(gus, /#12301f/);
  assert.doesNotMatch(martin, /#0f2a3a/);
});
