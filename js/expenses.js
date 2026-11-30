// v268: gastos del organizador en Estadísticas (Día, Mes y, en Año, solo totales y lista).
import { dayMonth, isValidDate, todayISO } from './dates.js';
import { MAX_AMOUNT, parseAmount, roundARS } from './payments.js';

export const EXPENSE_DESC_MAX = 200;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;
const ISO_YEAR = /^\d{4}$/;

export function isIsoDay(value) {
  const raw = String(value || '').trim();
  if (!ISO_DAY.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  return isValidDate(y, m, d);
}

export function monthEnd(ym) {
  if (!ISO_MONTH.test(ym || '')) return '';
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(last).padStart(2, '0')}`;
}

/**
 * Rango que entra en el total: en el mes o el año en curso, del 1 hasta hoy;
 * si el período ya terminó, el período entero.
 */
export function expenseRange(grain, key, today = todayISO()) {
  const day = String(today || '').trim();
  if (!isIsoDay(day)) return null;
  if (grain === 'day') {
    if (!isIsoDay(key)) return null;
    return { from: key, to: key };
  }
  if (grain === 'month') {
    if (!ISO_MONTH.test(key || '')) return null;
    const from = `${key}-01`;
    const end = monthEnd(key);
    const to = key === day.slice(0, 7) && end > day ? day : end;
    return { from, to };
  }
  if (grain === 'year') {
    if (!ISO_YEAR.test(String(key || ''))) return null;
    const from = `${key}-01-01`;
    const end = `${key}-12-31`;
    const to = String(key) === day.slice(0, 4) && end > day ? day : end;
    return { from, to };
  }
  return null;
}

export function defaultExpenseDate(grain, key, today = todayISO()) {
  const day = String(today || '').trim();
  if (grain === 'day' && isIsoDay(key)) return key;
  if (grain === 'month' && ISO_MONTH.test(key || '')) {
    if (isIsoDay(day) && day.startsWith(`${key}-`)) return day;
    return `${key}-01`;
  }
  return isIsoDay(day) ? day : '';
}

/** En el mes en curso no se puede elegir un día futuro. */
export function expenseDateBounds(grain, key, today = todayISO()) {
  const day = String(today || '').trim();
  if (grain !== 'month' || !ISO_MONTH.test(key || '')) return null;
  const min = `${key}-01`;
  const end = monthEnd(key);
  const max = isIsoDay(day) && key === day.slice(0, 7) && end > day ? day : end;
  return { min, max };
}

export function leftoverDayLabel(date, today = todayISO()) {
  if (isIsoDay(date) && date === today) return 'Te quedaron en el día de hoy';
  const dm = dayMonth(date);
  return dm ? `Te quedaron el día ${dm}` : 'Te quedaron el día';
}

export function leftoverPeriodLabel(grain) {
  if (grain === 'year') return 'Te quedaron en el año';
  return 'Te quedaron en el mes';
}

export function spentLabel(grain) {
  if (grain === 'day') return 'Total gastado en el día';
  if (grain === 'year') return 'Total gastado en el año';
  return 'Total gastado en el mes';
}

export function expensesInRange(expenses, from, to) {
  if (!isIsoDay(from) || !isIsoDay(to) || from > to) return [];
  return (expenses || [])
    .filter((row) => isIsoDay(row?.date) && row.date >= from && row.date <= to)
    .sort((a, b) => String(b.date).localeCompare(String(a.date))
      || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
      || String(b.id || '').localeCompare(String(a.id || '')));
}

export function expenseTotal(expenses, from, to) {
  return roundARS(expensesInRange(expenses, from, to).reduce((sum, row) => sum + (Number(row.amount) || 0), 0));
}

export function expenseLeftover(entitled, spent) {
  return roundARS((Number(entitled) || 0) - (Number(spent) || 0));
}

export function parseExpenseAmount(raw) {
  const parsed = parseAmount(raw);
  if (!parsed.ok) return parsed;
  if (!(parsed.amount > 0)) return { ok: false, error: 'Poné un importe mayor a 0.' };
  return parsed;
}

export function cleanExpenseDescription(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: false, error: 'Poné una descripción.' };
  if (text.length > EXPENSE_DESC_MAX) return { ok: false, error: `La descripción puede tener hasta ${EXPENSE_DESC_MAX} caracteres.` };
  return { ok: true, description: text };
}

/**
 * Cuerpo que se guarda. El uid es el del organizador. No se reescribe la ficha ni el partido.
 */
export function expenseRecord(input, { uid, now = Date.now(), existing = null } = {}) {
  const owner = String(uid || existing?.uid || '').trim();
  if (!owner) return { ok: false, error: 'No se pudo guardar el gasto.' };
  const date = String(input?.date || '').trim();
  if (!isIsoDay(date)) return { ok: false, error: 'La fecha no es válida.' };
  const money = parseExpenseAmount(input?.amount);
  if (!money.ok) return money;
  if (money.amount > MAX_AMOUNT) return { ok: false, error: 'El monto no es válido.' };
  const desc = cleanExpenseDescription(input?.description);
  if (!desc.ok) return desc;
  const createdAt = existing?.createdAt > 0 ? Number(existing.createdAt) : Number(now) || Date.now();
  return {
    ok: true,
    expense: {
      date,
      amount: money.amount,
      description: desc.description,
      uid: owner,
      createdAt,
      updatedAt: Number(now) || Date.now(),
    },
  };
}
