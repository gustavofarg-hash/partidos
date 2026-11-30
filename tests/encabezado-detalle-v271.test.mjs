// v271: en el detalle de Estadísticas, el título del período usa la misma tarjeta que la lista, sin ser clickeable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const wrap = app.slice(app.indexOf('function statsCardWrap'), app.indexOf('function statsDayCardHtml'));
const dayFn = app.slice(app.indexOf('function statsDayBody'), app.indexOf('function spotCountLabel'));
const periodFn = app.slice(app.indexOf('function statsPeriodBody'), app.indexOf('async function resolveAwaiting'));
const helpers = app.slice(app.indexOf('function statsCardWrap'), app.indexOf('function statsExpenseBlock'));

test('el detalle de Día, Mes y Año reutiliza la tarjeta de la lista, sin enlace', () => {
  assert.match(wrap, /href \? `<a class="who" href="\$\{href\}">\$\{inner\}<\/a>` : `<div class="who">\$\{inner\}<\/div>`/);
  assert.match(wrap, /href \? 'li' : 'div'/);
  assert.match(wrap, /href \? 'slot' : 'slot stats-head'/);
  assert.match(dayFn, /statsDayCardHtml\(date, mineOf\(dayMatches\), todayCounts, \{ href: statsHash\('dia', date\) \}\)\.html/);
  assert.match(dayFn, /statsDayCardHtml\(wanted, dayMatches, todayCounts, \{ ids: \{ name: 'stats-day', entitled: 'stats-entitled' \} \}\)/);
  assert.match(periodFn, /statsPeriodCardHtml\(bucket, shares\.get\(bucket\.key\) \|\| 0, wait, \{ href: statsHash\(mode, bucket\.key\) \}\)/);
  assert.match(periodFn, /ids: \{ name: 'stats-period', count: 'stats-period-count', signed: 'stats-signed', entitled: 'stats-entitled' \}/);
  assert.doesNotMatch(dayFn, /<h2 class="section" id="stats-day"/);
  assert.doesNotMatch(periodFn, /<h2 class="section" id="stats-period"/);
  assert.match(dayFn, /\$\{card\.html\}/);
  assert.match(periodFn, /\$\{card\}/);
});

test('en el detalle se conservan los ids y el resto del contenido, y la tarjeta no es clickeable', () => {
  assert.match(dayFn, /Todos los días/);
  assert.match(dayFn, /statsExpenseBlock\('day', wanted, card\.entitled\)/);
  assert.match(dayFn, /id="stats-day-signed"/);
  assert.match(dayFn, /id="stats-day-paid"/);
  assert.match(periodFn, />Todos</);
  assert.match(periodFn, /statsExpenseBlock\(grain, bucket\.key, entitled\)/);
  assert.match(periodFn, /id="stats-collected"/);
  assert.match(helpers, /id="\$\{ids\.name\}"/);
  assert.match(helpers, /id="\$\{ids\.entitled\}"/);
  assert.match(helpers, /id="\$\{ids\.count\}"/);
  assert.match(helpers, /id="\$\{ids\.signed\}"/);
  const head = css.slice(css.indexOf('.slot.stats-head {'), css.indexOf('.stats-expenses'));
  assert.match(head, /\.slot\.stats-head \{[^}]*cursor:\s*default/s);
  assert.match(head, /\.slot\.stats-head:active \{[^}]*background:\s*var\(--card\)/s);
});
