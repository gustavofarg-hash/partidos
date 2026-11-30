// v240: qué días le faltan a Estadísticas. El historial trae los últimos 30
// partidos pasados; con más de 30 en el mes, Día y Mes quedaban cortos (en
// noviembre de 2026 arrancaban el 9/11). Estadísticas pide una sola vez lo que
// falta, del 1 del mes hasta el día anterior al más viejo ya cargado.
import { addDays } from './dates.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const YEAR = /^\d{4}$/;

function monthEnd(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(last).padStart(2, '0')}`;
}

/** «2026-11» menos n meses. */
export function shiftMonth(ym, n) {
  if (!MONTH.test(ym || '')) return '';
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + Number(n || 0);
  const year = Math.floor(total / 12);
  const month = total - year * 12 + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}


/** Mes ya empezado: no se puede elegir uno posterior al mes en curso. */
export function canPickStatsMonth(ym, today) {
  if (!MONTH.test(ym || '') || !DAY.test(today || '')) return false;
  return ym <= today.slice(0, 7);
}

function cleanPickedMonths(months, today) {
  const current = DAY.test(today || '') ? today.slice(0, 7) : '';
  return [...new Set((months || []).filter((ym) => canPickStatsMonth(ym, today) && ym !== current))]
    .sort((a, b) => b.localeCompare(a));
}

/**
 * Acumula un mes elegido, del más nuevo al más viejo, sin duplicar ni futuros.
 * El mes actual no entra en la lista (ya está arriba).
 */
export function accumulatePickedMonths(current, ym, today) {
  const months = cleanPickedMonths(current, today);
  if (!canPickStatsMonth(ym, today)) return { months, added: false, already: false };
  if (ym === today.slice(0, 7)) return { months, added: false, already: true, current: true };
  if (months.includes(ym)) return { months, added: false, already: true };
  months.push(ym);
  months.sort((a, b) => b.localeCompare(a));
  return { months, added: true, already: false };
}

/** Mes en curso primero; debajo, los elegidos, del más nuevo al más viejo. */
export function shownStatsMonths(today, pickedMonths = []) {
  if (!DAY.test(today || '')) return [];
  const current = today.slice(0, 7);
  return [current, ...cleanPickedMonths(pickedMonths, today)];
}

/** Días pasados de un mes: del 1 al último, sin llegar a hoy. Null si no hay ninguno. */
export function monthRange(ym, today) {
  if (!MONTH.test(ym || '') || !DAY.test(today || '')) return null;
  const yesterday = addDays(today, -1);
  const from = `${ym}-01`;
  const end = monthEnd(ym);
  const to = end < yesterday ? end : yesterday;
  return from <= to ? { from, to } : null;
}

/**
 * Días pasados de un año: del 1/1 al 31/12, o hasta ayer si es el año en curso.
 * Null si no hay ninguno (año futuro o 1 de enero).
 */
export function yearRange(year, today) {
  if (!YEAR.test(String(year || '')) || !DAY.test(today || '')) return null;
  const from = `${year}-01-01`;
  const end = String(year) < today.slice(0, 4)
    ? `${year}-12-31`
    : (String(year) === today.slice(0, 4) ? addDays(today, -1) : '');
  return end && from <= end ? { from, to: end } : null;
}

/**
 * Los rangos que necesita la pantalla. Siempre el mes en curso (excepto en Año:
 * ahí va un solo rango, del 1/1 hasta ayer o el 31/12). Un mes, un
 * día de otro mes o el año, solo cuando se eligen. `monthsBack`: los meses
 * anteriores que se pidieron con «Cargar más» en Día (no en Mes).
 * `pickedMonths`: meses elegidos a mano en Estadísticas > Mes.
 * v283: Año no se pide mes por mes en serie.
 */
export function statsRangesFor({ mode, id = '', today, monthsBack = 0, pickedMonths = [] } = {}) {
  if (!DAY.test(today || '')) return [];
  const out = [];
  const push = (range) => {
    if (range && !out.some((row) => row.from === range.from && row.to === range.to)) out.push(range);
  };
  const key = String(id || '');
  if (mode === 'anio') {
    const year = YEAR.test(key) ? key : today.slice(0, 4);
    push(yearRange(year, today));
    return out;
  }
  const current = today.slice(0, 7);
  push(monthRange(current, today));
  if (mode !== 'mes') {
    const back = Math.max(0, Math.min(24, Number(monthsBack) || 0));
    for (let i = 1; i <= back; i += 1) push(monthRange(shiftMonth(current, -i), today));
  }
  if (mode === 'mes') {
    for (const ym of shownStatsMonths(today, pickedMonths)) {
      if (ym !== current) push(monthRange(ym, today));
    }
  }
  if (mode === 'mes' && MONTH.test(key) && canPickStatsMonth(key, today)) push(monthRange(key, today));
  if (mode === 'dia' && DAY.test(key)) push(monthRange(key.slice(0, 7), today));
  return out;
}

/** Meses de un año que ya empezaron, del más nuevo al más viejo. */
export function yearMonths(year, today) {
  if (!YEAR.test(String(year || '')) || !DAY.test(today || '')) return [];
  const last = String(year) < today.slice(0, 4) ? 12 : (String(year) === today.slice(0, 4) ? Number(today.slice(5, 7)) : 0);
  const out = [];
  for (let m = last; m >= 1; m -= 1) out.push(`${year}-${String(m).padStart(2, '0')}`);
  return out;
}

/**
 * v245 (pedido 19): un mes está completo si no le falta nada por pedir.
 * `ready(from, to)` lo contesta el store; sin esa función (demo) todo está.
 */
export function monthIsReady(ym, today, ready) {
  const range = monthRange(ym, today);
  if (!range) return true;
  return typeof ready === 'function' ? ready(range.from, range.to) === true : true;
}

/**
 * Lo que hay que pedir de un rango. `loaded`: el historial reciente
 * ({ ready, hasMore, oldest }); null si el historial está filtrado por fecha
 * (entonces no sirve de base y se pide el rango entero). `covered`: lo que ya
 * se pidió en esta sesión. Null si no falta nada o todavía no se sabe.
 */
export function statsFetchRange({ from, to, loaded = null, covered = [] } = {}) {
  if (!DAY.test(from || '') || !DAY.test(to || '') || from > to) return null;
  let end = to;
  if (loaded) {
    if (!loaded.ready) return null;
    // El historial ya trajo todos los partidos pasados.
    if (!loaded.hasMore) return null;
    if (DAY.test(loaded.oldest || '')) {
      const before = addDays(loaded.oldest, -1);
      if (before < end) end = before;
    }
  }
  if (from > end) return null;
  let start = from;
  // Recorta puntas ya pedidas en la sesión (p.ej. el mes en curso, y después el año).
  for (const row of covered || []) {
    if (!row || !DAY.test(row.from || '') || !DAY.test(row.to || '')) continue;
    if (row.from <= start && row.to >= end) return null;
    if (row.from <= start && row.to >= start && row.to < end) {
      const next = addDays(row.to, 1);
      if (next > start) start = next;
    }
  }
  for (const row of covered || []) {
    if (!row || !DAY.test(row.from || '') || !DAY.test(row.to || '')) continue;
    if (row.to >= end && row.from <= end && row.from > start) {
      const prev = addDays(row.from, -1);
      if (prev < end) end = prev;
    }
  }
  if (start > end) return null;
  if ((covered || []).some((row) => row && row.from <= start && row.to >= end)) return null;
  return { from: start, to: end };
}

/** Une lo cargado con lo que trajo Estadísticas. Lo cargado gana (está en vivo). */
export function mergeById(live, extra) {
  const list = Array.isArray(live) ? live : [];
  if (!Array.isArray(extra) || !extra.length) return list;
  const seen = new Set(list.map((row) => row?.id).filter(Boolean));
  const add = extra.filter((row) => row?.id && !seen.has(row.id));
  return add.length ? list.concat(add) : list;
}
