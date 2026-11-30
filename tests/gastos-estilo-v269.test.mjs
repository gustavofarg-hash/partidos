// v269: estilo del botón «Ingresar gasto» y del recuadro «Te quedaron…».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('el botón dice solo «Ingresar gasto», sin más, y es rojo con letra blanca', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const block = app.slice(app.indexOf('function statsExpenseBlock'), app.indexOf('function bindStatsExpenses'));
  assert.match(block, /id="expense-add">Ingresar gasto<\/button>/);
  assert.doesNotMatch(block, /\+.*Ingresar gasto|Ingresar gasto.*\+/);
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const btn = css.slice(css.indexOf('.btn.stats-expense {'), css.indexOf('\n.stats-spent,'));
  assert.match(btn, /background:\s*#dc2626/);
  assert.match(btn, /color:\s*#fff/);
  assert.doesNotMatch(btn, /content:\s*['\"]\+/);
  assert.match(readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), /class="btn stats-expense" id="expense-add"/);
});

test('«Te quedaron…» va en un recuadro celeste; si es negativo, en rojo', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const block = app.slice(app.indexOf('function statsLeftoverBoxHtml'), app.indexOf('function statsSpentButtonHtml'));
  assert.match(block, /left < 0 \? 'stats-leftover is-negative' : 'stats-leftover'/);
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const box = css.slice(css.indexOf('.stats-leftover {'), css.indexOf('.expense-list'));
  assert.match(box, /background:\s*#e8f1fc/);
  assert.match(box, /border:\s*1px solid #8bb4e8/);
  assert.match(box, /\.stats-leftover\.is-negative/);
  assert.match(box, /color:\s*var\(--danger\)/);
});
