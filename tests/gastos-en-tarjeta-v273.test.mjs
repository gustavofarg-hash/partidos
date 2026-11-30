// v273: Total gastado y Te quedaron van en la tarjeta del detalle;
// en el listado de Día y Mes, Te quedaron debajo de Te correspondió. Sin lecturas extra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leftoverDayLabel, leftoverPeriodLabel, leftoverLabel, spentLabel, expenseLeftover, expenseTotal, expenseRange } from '../js/expenses.js';

const today = '2026-11-30';
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const dayFn = app.slice(app.indexOf('function statsDayBody'), app.indexOf('function spotCountLabel'));
const periodFn = app.slice(app.indexOf('function statsPeriodBody'), app.indexOf('async function resolveAwaiting'));
const listDay = dayFn.slice(0, dayFn.indexOf('const wanted'));
const listPeriod = periodFn.slice(0, periodFn.indexOf("if (grain === 'month' && canPickStatsMonth"));
const detailDay = dayFn.slice(dayFn.indexOf('const wanted'));
const detailPeriod = periodFn.slice(periodFn.indexOf("if (grain === 'month' && canPickStatsMonth"));
const moneyFn = app.slice(app.indexOf('function statsExpenseFigures'), app.indexOf('function statsDayCardHtml'));
const expenseBlock = app.slice(app.indexOf('function statsExpenseBlock'), app.indexOf('function bindStatsExpenses'));

test('las etiquetas son «Total gastado» y «Te quedaron», sin sufijo de período', () => {
  assert.equal(leftoverLabel(), 'Te quedaron');
  assert.equal(leftoverDayLabel(today, today), 'Te quedaron');
  assert.equal(leftoverDayLabel('2026-11-15', today), 'Te quedaron');
  assert.equal(leftoverPeriodLabel('month'), 'Te quedaron');
  assert.equal(leftoverPeriodLabel('year'), 'Te quedaron');
  assert.equal(spentLabel('day'), 'Total gastado');
  assert.equal(spentLabel('year'), 'Total gastado');
  assert.doesNotMatch(leftoverDayLabel('2026-11-15', today), /en el día|el día 15\/11/);
  assert.doesNotMatch(spentLabel('month'), /en el mes/);
});

test('en el detalle, Total gastado y Te quedaron van dentro de la tarjeta; Ingresar gasto queda afuera', () => {
  assert.match(detailDay, /detailMoney: true/);
  assert.match(detailPeriod, /detailMoney: true/);
  assert.match(moneyFn, /statsSpentButtonHtml\(spent\)/);
  assert.match(moneyFn, /statsLeftoverBoxHtml\(left, \{ id: 'stats-leftover' \}\)/);
  assert.match(app, /class="btn stats-spent" id="\$\{id\}">\$\{esc\(spentLabel\(\)\)\}: \$\{esc\(formatARS\(spent\)\)\}<\/button>/);
  assert.match(expenseBlock, /id="expense-add">Ingresar gasto<\/button>/);
  assert.match(expenseBlock, /grain === 'year' \? '' :/);
  assert.doesNotMatch(expenseBlock, /stats-spent|stats-leftover|Total gastado|Te quedaron/);
  assert.match(detailDay, /statsExpenseBlock\('day', wanted, card\.entitled\)/);
  assert.match(detailPeriod, /statsExpenseBlock\(grain, bucket\.key, entitled\)/);
  assert.match(app, /const spent = \$\('#stats-spent'\)/);
  assert.match(app, /spent\.onclick = \(\) => openExpenseList/);
  const list = app.slice(app.indexOf('function openExpenseList'), app.indexOf('function periodCountLabel'));
  assert.match(list, /grain !== 'year'/);
});

test('en el listado de Día y Mes aparece Te quedaron; en Año no', () => {
  assert.match(listDay, /showLeftover: true/);
  assert.match(listPeriod, /showLeftover: grain === 'month'/);
  assert.doesNotMatch(listPeriod, /showLeftover: grain === 'year'|showLeftover: true/);
  assert.match(moneyFn, /if \(detailMoney\) return/);
  assert.match(moneyFn, /return statsLeftoverBoxHtml\(left\);/);
  assert.doesNotMatch(listDay, /detailMoney/);
  assert.doesNotMatch(listPeriod, /detailMoney/);
});

test('Te quedaron usa los gastos ya cargados en memoria, sin una lectura por tarjeta', () => {
  const rows = [
    { id: '1', date: '2026-11-30', amount: 1500 },
    { id: '2', date: '2026-11-01', amount: 500 },
  ];
  const day = expenseRange('day', today, today);
  const month = expenseRange('month', '2026-11', today);
  assert.equal(expenseTotal(rows, day.from, day.to), 1500);
  assert.equal(expenseLeftover(5000, 1500), 3500);
  assert.equal(expenseTotal(rows, month.from, month.to), 2000);
  assert.equal(expenseLeftover(2000, 2500), -500);
  assert.match(moneyFn, /expenseTotal\(app\.expenses \|\| \[\], range\.from, range\.to\)/);
  const load = store.slice(store.indexOf('async loadStatsRange'), store.indexOf('syncDay('));
  assert.doesNotMatch(load, /collection\(this\.db, 'expenses'\)|getDocs\([^)]*expenses/);
  const expensesWatch = (store.match(/watch\('expenses'/g) || []).length;
  assert.equal(expensesWatch, 1);
  assert.match(store, /watch\('expenses', query\(collection\(this\.db, 'expenses'\), where\('uid', '==', uid\)\)/);
});

test('el recuadro de Te quedaron sigue celeste y rojo si es negativo', () => {
  assert.match(moneyFn, /left < 0 \? 'stats-leftover is-negative' : 'stats-leftover'/);
  const box = css.slice(css.indexOf('.stats-leftover {'), css.indexOf('.expense-list'));
  assert.match(box, /background:\s*#e8f1fc/);
  assert.match(box, /border:\s*1px solid #8bb4e8/);
  assert.match(box, /\.stats-leftover\.is-negative/);
  assert.match(box, /color:\s*var\(--danger\)/);
});
