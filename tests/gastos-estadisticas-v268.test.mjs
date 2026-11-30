// v268: gastos en Estadísticas. Cada organizador ve y carga solo los suyos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cleanExpenseDescription,
  defaultExpenseDate,
  expenseDateBounds,
  expenseLeftover,
  expenseRange,
  expenseRecord,
  expenseTotal,
  expensesInRange,
  leftoverDayLabel,
  leftoverPeriodLabel,
  parseExpenseAmount,
  spentLabel,
} from '../js/expenses.js';
import { formatARS } from '../js/payments.js';

const today = '2026-11-30';

test('el importe es obligatorio y mayor a 0; la descripción también', () => {
  assert.equal(parseExpenseAmount('').ok, false);
  assert.equal(parseExpenseAmount('0').ok, false);
  assert.equal(parseExpenseAmount('-10').ok, false);
  assert.equal(parseExpenseAmount('1.500,50').amount, 1500.5);
  assert.equal(cleanExpenseDescription('  ').ok, false);
  assert.equal(cleanExpenseDescription('Cancha').description, 'Cancha');
  const rec = expenseRecord({ date: today, amount: '2000', description: '  Pelotas  ' }, { uid: 'org-a', now: 10 });
  assert.equal(rec.ok, true);
  assert.deepEqual(rec.expense, {
    date: today, amount: 2000, description: 'Pelotas', uid: 'org-a', createdAt: 10, updatedAt: 10,
  });
  assert.equal(expenseRecord({ date: today, amount: 2000, description: 'X' }, { uid: '' }).ok, false);
});

test('totales del día, del mes (hasta hoy) y del año (hasta hoy)', () => {
  const rows = [
    { id: '1', date: '2026-11-01', amount: 1000, uid: 'a' },
    { id: '2', date: '2026-11-30', amount: 500, uid: 'a' },
    { id: '3', date: '2026-12-01', amount: 800, uid: 'a' },
    { id: '4', date: '2026-10-15', amount: 200, uid: 'a' },
  ];
  const day = expenseRange('day', today, today);
  assert.deepEqual(day, { from: today, to: today });
  assert.equal(expenseTotal(rows, day.from, day.to), 500);

  const month = expenseRange('month', '2026-11', today);
  assert.deepEqual(month, { from: '2026-11-01', to: today });
  assert.equal(expenseTotal(rows, month.from, month.to), 1500);

  const pastMonth = expenseRange('month', '2026-10', today);
  assert.deepEqual(pastMonth, { from: '2026-10-01', to: '2026-10-31' });
  assert.equal(expenseTotal(rows, pastMonth.from, pastMonth.to), 200);

  const year = expenseRange('year', '2026', today);
  assert.deepEqual(year, { from: '2026-01-01', to: today });
  assert.equal(expenseTotal(rows, year.from, year.to), 1700);

  const pastYear = expenseRange('year', '2025', today);
  assert.deepEqual(pastYear, { from: '2025-01-01', to: '2025-12-31' });
});

test('fecha por defecto y límites del mes; el día no se elige', () => {
  assert.equal(defaultExpenseDate('day', '2026-11-15', today), '2026-11-15');
  assert.equal(defaultExpenseDate('month', '2026-11', today), today);
  assert.equal(defaultExpenseDate('month', '2026-10', today), '2026-10-01');
  assert.deepEqual(expenseDateBounds('month', '2026-11', today), { min: '2026-11-01', max: today });
  assert.deepEqual(expenseDateBounds('month', '2026-10', today), { min: '2026-10-01', max: '2026-10-31' });
  assert.equal(expenseDateBounds('day', '2026-11-15', today), null);
});

test('Te quedaron: hoy, otro día, mes y año, con el formato de moneda de la app', () => {
  assert.equal(leftoverDayLabel(today, today), 'Te quedaron en el día de hoy');
  assert.equal(leftoverDayLabel('2026-11-15', today), 'Te quedaron el día 15/11');
  assert.equal(leftoverPeriodLabel('month'), 'Te quedaron en el mes');
  assert.equal(leftoverPeriodLabel('year'), 'Te quedaron en el año');
  assert.equal(spentLabel('day'), 'Total gastado en el día');
  assert.equal(spentLabel('month'), 'Total gastado en el mes');
  assert.equal(spentLabel('year'), 'Total gastado en el año');
  assert.equal(expenseLeftover(5000, 1500), 3500);
  assert.equal(formatARS(expenseLeftover(1000, 1500)), '-$500');
});

test('la lista del período ordena por fecha y no mezcla otro mes', () => {
  const rows = [
    { id: 'a', date: '2026-11-01', amount: 1, createdAt: 1 },
    { id: 'b', date: '2026-11-30', amount: 2, createdAt: 2 },
    { id: 'c', date: '2026-10-31', amount: 3, createdAt: 3 },
  ];
  assert.deepEqual(expensesInRange(rows, '2026-11-01', '2026-11-30').map((row) => row.id), ['b', 'a']);
});

test('app.js: el botón está en Día y Mes, no en Año; listar y borrar sí', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const block = app.slice(app.indexOf('function statsExpenseBlock'), app.indexOf('function bindStatsExpenses'));
  assert.match(block, /grain === 'year' \? '' :/);
  assert.match(block, /Ingresar gasto/);
  assert.match(app, /bindStatsExpenses\('day'/);
  assert.match(app, /bindStatsExpenses\('month'/);
  assert.match(app, /bindStatsExpenses\('year'/);
  const list = app.slice(app.indexOf('function openExpenseList'), app.indexOf('function openExpenseList') + 2500);
  assert.match(list, /grain !== 'year'/);
  assert.match(list, /¿Borrar el gasto/);
  assert.match(app, /type="hidden" name="date"/);
  assert.match(app, /type="date" name="date"/);
  assert.match(app, /collection\(this\.db, 'expenses'\)/ === false ? /store/ : /./);
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  assert.match(store, /collection\(this\.db, 'expenses'\)/);
  assert.match(store, /where\('uid', '==', uid\)/);
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/expenses\/\{expenseId\}/);
  assert.match(rules, /resource\.data\.uid == request\.auth\.uid/);
});
