// v272: en el detalle de Estadísticas no queda nada debajo de «Te quedaron…».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const dayFn = app.slice(app.indexOf('function statsDayBody'), app.indexOf('function spotCountLabel'));
const periodFn = app.slice(app.indexOf('function statsPeriodBody'), app.indexOf('async function resolveAwaiting'));
const listDay = dayFn.slice(0, dayFn.indexOf('const wanted'));
const listPeriod = periodFn.slice(0, periodFn.indexOf("if (grain === 'month' && canPickStatsMonth"));
const detailDay = dayFn.slice(dayFn.indexOf('const wanted'));
const detailPeriod = periodFn.slice(periodFn.indexOf("if (grain === 'month' && canPickStatsMonth"));

test('el detalle de Día, Mes y Año corta debajo de Te quedaron; la lista no cambia', () => {
  assert.match(detailDay, /statsDayCardHtml\(wanted, dayMatches, todayCounts/);
  assert.match(detailDay, /statsExpenseBlock\('day', wanted, card\.entitled\)/);
  assert.doesNotMatch(detailDay, /stats-day-signed|stats-day-paid|stats-day-match|Anotaste en el día|daySignupSummary/);
  assert.doesNotMatch(detailPeriod, /stats-collected|Por medio|Transfiere después|cancelado, no suma|moneyList|profile-block/);
  assert.match(detailPeriod, /statsExpenseBlock\(grain, bucket\.key, entitled\)/);
  assert.match(detailPeriod, /ids: \{ name: 'stats-period', count: 'stats-period-count', signed: 'stats-signed', entitled: 'stats-entitled' \}/);
  // La lista previa y Seleccionar mes siguen igual.
  assert.match(listDay, /statsDayCardHtml\(date, mineOf\(dayMatches\), todayCounts, \{ href: statsHash\('dia', date\), showLeftover: true \}\)\.html/);
  assert.match(listDay, /statsMoreHtml\(\)/);
  assert.match(listPeriod, /statsPeriodCardHtml\(bucket, shares\.get\(bucket\.key\) \|\| 0, wait, \{ href: statsHash\(mode, bucket\.key\), grain, showLeftover: grain === 'month' \}\)/);
  assert.match(listPeriod, /grain === 'month' \? statsMonthPickHtml\(\) : ''/);
  assert.match(app, /id="stats-pick-month">Seleccionar mes<\/button>/);
});
