// v274: la pestaña se llama Caja; los títulos y el botón hablan de movimientos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const tab = html.slice(html.indexOf('href="#/estadisticas"'), html.indexOf('id="btn-registro"'));

test('la pestaña se llama Caja, con el ícono de bolsa, y conserva ruta e ids', () => {
  assert.match(tab, /href="#\/estadisticas"/);
  assert.match(tab, /id="btn-estadisticas"/);
  assert.match(tab, /data-tab="stats"/);
  assert.match(tab, /<span class="tab-label">Caja<\/span>/);
  assert.doesNotMatch(tab, /tab-label">Estadísticas</);
  assert.match(tab, /class="tab-ico" viewBox="0 0 24 24"/);
  assert.match(tab, /<path d="M9 3h6l-1.5 3h-3z"\/>/);
  assert.match(tab, /<path d="M12 10.5v7"\/>/);
  assert.doesNotMatch(tab, /M5 19V10M10 19V5/);
});

test('los títulos son Movimientos por jugador/día/mes/año y el botón dice Ver partidos jugados (v298)', () => {
  assert.match(app, /title: 'Movimientos por jugador'/);
  assert.match(app, /title: 'Movimientos por día'/);
  assert.match(app, /title: 'Movimientos por mes'/);
  assert.match(app, /title: 'Movimientos por año'/);
  assert.doesNotMatch(app, /title: 'Estadísticas por /);
  assert.match(app, /id="\$\{ids\.stats\}">Ver partidos jugados<\/button>/);
  assert.doesNotMatch(app, />Ver movimientos</);
  assert.doesNotMatch(app, />Ver estadísticas</);
});

test('Total gastado va en un recuadro rojo claro y Ingresar gasto es un botón rojo, sin +', () => {
  assert.match(app, /class="btn stats-expense" id="expense-add"/);
  assert.match(app, /id="expense-add">Ingresar gasto<\/button>/);
  assert.doesNotMatch(app.slice(app.indexOf('function statsExpenseBlock'), app.indexOf('function bindStatsExpenses')), /\+.*Ingresar gasto|Ingresar gasto.*\+/);
  assert.match(css, /\.btn\.stats-spent \{[^}]*background:\s*#fee2e2/s);
  assert.match(css, /\.btn\.stats-spent \{[^}]*border:\s*1px solid #fca5a5/s);
  assert.match(css, /\.btn\.stats-spent \{[^}]*color:\s*#b91c1c/s);
  assert.match(css, /html\.dark \.btn\.stats-spent \{[^}]*background:\s*#3a1515/s);
  assert.match(css, /html\.dark \.btn\.stats-spent \{[^}]*color:\s*#fecaca/s);
  assert.match(css, /\.btn\.stats-expense \{[^}]*background:\s*#dc2626/s);
  assert.match(css, /\.btn\.stats-expense \{[^}]*color:\s*#fff/s);
  // Seleccionar mes sigue azul, no toma el rojo.
  assert.match(app, /class="btn stats-action" id="stats-pick-month"/);
  assert.match(css, /\.btn\.stats-action \{[^}]*background:\s*#1d4ed8/s);
});
