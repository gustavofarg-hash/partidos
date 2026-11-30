// v283: Estadísticas > Año pide lo que falta en un solo rango, no mes por mes en serie.
// Datos ficticios (nombres inventados).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthIsReady, monthRange, statsFetchRange, statsRangesFor, yearMonths, yearRange } from '../js/stats-range.js';
import { FirebaseStore } from '../js/store.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

function fakeFs(data) {
  const calls = [];
  const test1 = (row, w) => {
    const v = row[w.field];
    if (w.op === '==') return v === w.value;
    if (w.op === '>=') return v >= w.value;
    if (w.op === '<=') return v <= w.value;
    if (w.op === '<') return v < w.value;
    if (w.op === 'in') return w.value.includes(v);
    if (w.op === 'array-contains') return (v || []).includes(w.value);
    if (w.op === 'array-contains-any') return (v || []).some((x) => w.value.includes(x));
    throw new Error(w.op);
  };
  return {
    calls,
    collection(_db, col) { return { col }; },
    query(ref, ...parts) { return { col: ref.col, parts }; },
    where(field, op, value) { return { field, op, value }; },
    orderBy(field, dir) { return { orderBy: field, dir }; },
    limit(n) { return { limit: n }; },
    async getDocs(q) {
      calls.push(q);
      const rows = Object.entries(data[q.col] || {}).map(([id, row]) => ({ id, ...row }))
        .filter((row) => q.parts.filter((p) => p.op).every((w) => test1(row, w)));
      return { docs: rows.map(({ id, ...rest }) => ({ id, data: () => rest })) };
    },
  };
}

// Solo noviembre tiene partidos; ene–oct están vacíos, como en producción al 30/11/2026.
function seedYearWithEmptyMonths() {
  const matches = {};
  const players = {};
  for (let day = 1; day <= 22; day += 1) {
    const date = `2026-11-${String(day).padStart(2, '0')}`;
    const id = `${date}_1800`;
    matches[id] = { date, time: '18:00', viewers: ['*'], createdByUid: 'gus' };
    players[`${id}-p0`] = { matchId: id, matchDate: date, name: 'Diego Molina', viewers: ['*'], addedByUid: 'gus' };
  }
  return { matches, players };
}

function storeWith(fs, { oldest = '2026-11-09' } = {}) {
  const store = new FirebaseStore();
  store.fs = fs;
  store.db = {};
  store.actor = { uid: 'gus', name: 'Gustavo', role: 'admin' };
  store._historyBounds = { mode: 'recent', before: '2026-11-23', limit: 30, empty: false };
  store._historySeen = true;
  store.state.historyHasMore = true;
  store.state.historyLoading = false;
  store._historyCursor = oldest;
  store.listeners = new Set([() => {}]);
  store._view = () => ({ ...store.state });
  return store;
}

async function pump(store, ranges) {
  let loaded = 0;
  for (const range of ranges) {
    if (await store.loadStatsRange(range.from, range.to)) loaded += 1;
  }
  return loaded;
}

function matchCalls(fs) {
  return fs.calls.filter((q) => q.col === 'matches');
}

test('Año pide un solo rango; Mes y Día siguen de a un mes', () => {
  const today = '2026-11-23';
  assert.deepEqual(yearRange('2026', today), { from: '2026-01-01', to: '2026-11-22' });
  assert.deepEqual(yearRange('2025', today), { from: '2025-01-01', to: '2025-12-31' });
  assert.equal(yearRange('2027', today), null);
  assert.equal(yearRange('2026', '2026-01-01'), null);
  assert.deepEqual(statsRangesFor({ mode: 'anio', today }), [{ from: '2026-01-01', to: '2026-11-22' }]);
  assert.deepEqual(statsRangesFor({ mode: 'mes', today }), [{ from: '2026-11-01', to: '2026-11-22' }]);
  assert.deepEqual(statsRangesFor({ mode: 'dia', today }), [{ from: '2026-11-01', to: '2026-11-22' }]);
  assert.deepEqual(statsRangesFor({ mode: 'mes', id: '2026-10', today }).map((r) => r.from), ['2026-11-01', '2026-10-01']);
});

test('al abrir Año con meses vacíos, una sola lectura de partidos (no 11)', async () => {
  const today = '2026-11-23';
  const data = seedYearWithEmptyMonths();

  const beforeFs = fakeFs(data);
  const beforeStore = storeWith(beforeFs);
  const oldRanges = yearMonths('2026', today).map((ym) => monthRange(ym, today));
  assert.equal(oldRanges.length, 11);
  await pump(beforeStore, oldRanges);
  const readsBefore = beforeFs.calls.length;
  const matchBefore = matchCalls(beforeFs).length;
  assert.equal(matchBefore, 11, 'v282 pedía un getDocs de partidos por mes, incluso vacíos');
  // Noviembre (1–8, recortado por el historial) trae jugadores; los 10 meses vacíos no.
  assert.equal(readsBefore, 13);

  const afterFs = fakeFs(data);
  const afterStore = storeWith(afterFs);
  const yearRanges = statsRangesFor({ mode: 'anio', today });
  assert.equal(yearRanges.length, 1);
  const loaded = await pump(afterStore, yearRanges);
  assert.equal(loaded, 1);
  const matchAfter = matchCalls(afterFs);
  assert.equal(matchAfter.length, 1);
  const dates = matchAfter[0].parts.filter((p) => p.field === 'date');
  assert.deepEqual(dates.map((p) => [p.op, p.value]), [['>=', '2026-01-01'], ['<=', '2026-11-08']]);
  const playerAfter = afterFs.calls.filter((q) => q.col === 'players');
  assert.equal(playerAfter.length, 2);
  assert.equal(afterFs.calls.length, 3);
  assert.ok(afterFs.calls.length < readsBefore);
  // Con lo cubierto, cada mes del año ya está listo (para mostrar Te correspondió).
  const ready = (from, to) => afterStore.statsRangeReady(from, to);
  assert.equal(yearMonths('2026', today).every((ym) => monthIsReady(ym, today, ready)), true);
});

test('si el mes en curso ya se pidió, el año solo lee lo anterior en un rango', async () => {
  const today = '2026-11-23';
  const data = seedYearWithEmptyMonths();
  const fs = fakeFs(data);
  const store = storeWith(fs);
  assert.equal(await store.loadStatsRange('2026-11-01', '2026-11-22'), true);
  const afterMonth = fs.calls.length;
  assert.equal(matchCalls(fs).length, 1);
  const loaded = await pump(store, statsRangesFor({ mode: 'anio', today }));
  assert.equal(loaded, 1);
  const extra = fs.calls.slice(afterMonth);
  const extraMatches = extra.filter((q) => q.col === 'matches');
  assert.equal(extraMatches.length, 1);
  const dates = extraMatches[0].parts.filter((p) => p.field === 'date');
  assert.deepEqual(dates.map((p) => [p.op, p.value]), [['>=', '2026-01-01'], ['<=', '2026-10-31']]);
  assert.equal(extra.every((q) => q.col === 'matches'), true, 'ene–oct vacíos: sin lecturas de jugadores');
});

test('la tarjeta de Año sigue ocultando Te correspondió hasta terminar, y la ficha/Mes no cambian el pedido mensual', () => {
  const card = app.slice(app.indexOf('function statsPeriodCardHtml'), app.indexOf('function statsExpenseBlock'));
  assert.match(card, /if \(wait\) return statsCardWrap\(`\$\{name\}\$\{wait\}`/);
  const periodFn = app.slice(app.indexOf('function statsPeriodBody'), app.indexOf('async function resolveAwaiting'));
  assert.match(periodFn, /yearMonths\(key, today\)\.every\(\(ym\) => statsMonthReady\(ym\)\)/);
  assert.match(periodFn, /Sumando los meses… el total puede cambiar/);
  assert.match(app, /function ensureCurrentStatsMonth/);
  assert.match(app, /monthRange\(todayISO\(\)\.slice\(0, 7\), todayISO\(\)\)/);
});
