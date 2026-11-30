// v270: en Estadísticas > Mes se elige el mes; no se carga el anterior solo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  accumulatePickedMonths,
  canPickStatsMonth,
  shownStatsMonths,
  statsRangesFor,
} from '../js/stats-range.js';

const today = '2026-11-30';

test('se puede elegir cualquier mes ya empezado, de cualquier año; no uno futuro', () => {
  assert.equal(canPickStatsMonth('2026-11', today), true);
  assert.equal(canPickStatsMonth('2026-10', today), true);
  assert.equal(canPickStatsMonth('2019-01', today), true);
  assert.equal(canPickStatsMonth('2026-12', today), false);
  assert.equal(canPickStatsMonth('2027-01', today), false);
  assert.equal(canPickStatsMonth('malo', today), false);
});

test('los meses elegidos se acumulan del más nuevo al más viejo, sin duplicar ni releer', () => {
  const first = accumulatePickedMonths([], '2026-09', today);
  assert.deepEqual(first.months, ['2026-09']);
  assert.equal(first.added, true);
  const second = accumulatePickedMonths(first.months, '2026-10', today);
  assert.deepEqual(second.months, ['2026-10', '2026-09']);
  assert.equal(second.added, true);
  const again = accumulatePickedMonths(second.months, '2026-10', today);
  assert.deepEqual(again.months, ['2026-10', '2026-09']);
  assert.equal(again.added, false);
  assert.equal(again.already, true);
  const current = accumulatePickedMonths(second.months, '2026-11', today);
  assert.deepEqual(current.months, ['2026-10', '2026-09']);
  assert.equal(current.current, true);
  assert.equal(current.added, false);
  assert.deepEqual(shownStatsMonths(today, second.months), ['2026-11', '2026-10', '2026-09']);
  assert.deepEqual(shownStatsMonths(today, ['2026-12', '2026-10', '2026-10']), ['2026-11', '2026-10']);
});

test('Mes solo pide el mes en curso y los elegidos; Día sigue usando Cargar más (monthsBack)', () => {
  assert.deepEqual(statsRangesFor({ mode: 'mes', today }).map((r) => r.from), ['2026-11-01']);
  assert.deepEqual(statsRangesFor({ mode: 'mes', today, monthsBack: 3 }).map((r) => r.from), ['2026-11-01']);
  assert.deepEqual(
    statsRangesFor({ mode: 'mes', today, pickedMonths: ['2026-08', '2019-01'] }).map((r) => r.from),
    ['2026-11-01', '2026-08-01', '2019-01-01'],
  );
  assert.deepEqual(statsRangesFor({ mode: 'dia', today, monthsBack: 1 }).map((r) => r.from), ['2026-11-01', '2026-10-01']);
});

test('la app: Seleccionar mes en Mes, Cargar más solo en Día, botón azul, sin auto-carga en Mes', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(app, /id="stats-pick-month">Seleccionar mes<\/button>/);
  assert.match(app, /class="btn stats-action" id="stats-pick-month"/);
  assert.match(app, /class="btn stats-expense" id="expense-add"/);
  assert.match(css, /\.btn\.stats-action \{[^}]*background:\s*#1d4ed8/s);
  assert.match(app, /grain === 'month' \? statsMonthPickHtml\(\) : ''/);
  assert.match(app, /return `<ul class="slots" id="stats-days">\$\{rows \|\| '<li class="empty-wait">No hay partidos\.<\/li>'\}<\/ul>\$\{statsMoreHtml\(\)\}`/);
  assert.match(app, /id="stats-older" data-stats-older="1">Cargar más<\/button>/);
  // El IntersectionObserver sigue en Día, no se engancha al botón de elegir mes.
  const more = app.slice(app.indexOf('function bindStatsMore'), app.indexOf('function statsMonthHasRows'));
  assert.match(more, /IntersectionObserver/);
  const pick = app.slice(app.indexOf('function bindStatsMonthPick'), app.indexOf('function openStatsMonthPick'));
  assert.doesNotMatch(pick, /IntersectionObserver/);
  assert.match(app, /acc\.already \|\| acc\.current/);
  assert.match(app, /statsExpenseBlock\(grain, bucket\.key, entitled\)/);
});
