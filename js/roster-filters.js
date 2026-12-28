// v316: filtros y orden de Jugadores. Puro (sin DOM ni store) para poder probarlo.
// Combinan entre sí: Con deuda, Con crédito, Suspendidos, Nivel de juego y la búsqueda; encima va el orden.
import { todayISO, toEpoch } from './dates.js';
import { foldText, isNamedGuest, phoneIdentity, rosterIdForSuspension } from './roster.js';
import { anotoOrganizer } from './ledger.js';
import { storedLevel } from './profile.js';

export const LEVEL_OPS = [
  { value: '', label: 'Sin filtro' },
  { value: 'gte', label: 'Mayor o igual a' },
  { value: 'lte', label: 'Menor o igual a' },
  { value: 'eq', label: 'Igual a' },
];
export const LEVEL_SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export const SORTS = [
  { value: 'alpha', label: 'Alfabéticamente' },
  { value: 'most', label: 'Más partidos jugados' },
  { value: 'least', label: 'Menos partidos jugados' },
  { value: 'levelDesc', label: 'Mayor nivel de juego' },
  { value: 'levelAsc', label: 'Menor nivel de juego' },
];

/** v317: filtro «Inactivos»: meses sin anotarse con este organizador. */
export const INACTIVE_OPTIONS = [
  { value: '', label: 'Cualquiera' },
  { value: '3', label: '3 meses' },
  { value: '6', label: '6 meses' },
  { value: '9', label: '9 meses' },
  { value: '12', label: '1 año' },
];

export const PERIODS = [
  { value: 'all', label: 'Histórico' },
  { value: 'month', label: 'Mes actual' },
  { value: 'range', label: 'Rango de fechas' },
];

/** Primer día que se pide en «Histórico»: antes de cualquier partido cargado. */
export const HISTORIC_FROM = '2000-01-01';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function defaultRosterFilters() {
  return { suspended: false, noPhone: false, inactive: '', levelOp: '', levelScore: 7, sort: 'alpha', period: 'all', from: '', to: '' };
}

/** Deja el estado en una forma conocida (valores inválidos vuelven al valor por defecto). */
export function cleanRosterFilters(input) {
  const base = defaultRosterFilters();
  const src = input && typeof input === 'object' ? input : {};
  const op = LEVEL_OPS.some((item) => item.value === src.levelOp) ? src.levelOp : base.levelOp;
  const score = Math.round(Number(src.levelScore));
  return {
    suspended: src.suspended === true,
    noPhone: src.noPhone === true,
    inactive: INACTIVE_OPTIONS.some((item) => item.value === String(src.inactive ?? '')) ? String(src.inactive ?? '') : base.inactive,
    levelOp: op,
    levelScore: LEVEL_SCORES.includes(score) ? score : base.levelScore,
    sort: SORTS.some((item) => item.value === src.sort) ? src.sort : base.sort,
    period: PERIODS.some((item) => item.value === src.period) ? src.period : base.period,
    from: DAY.test(src.from || '') ? src.from : '',
    to: DAY.test(src.to || '') ? src.to : '',
  };
}

export function sortsByPlayed(filters) {
  return filters?.sort === 'most' || filters?.sort === 'least';
}
export function sortsByLevel(filters) {
  return filters?.sort === 'levelDesc' || filters?.sort === 'levelAsc';
}

/**
 * Cuántos filtros activos hay para el cartel «Filtros (n)»: Con deuda, Con crédito,
 * Suspendidos, Sin teléfono, Nivel de juego, Inactivos y un orden distinto del alfabético. Duplicados no cuenta.
 */
export function activeFilterCount({ debt = false, credit = false, filters } = {}) {
  const f = cleanRosterFilters(filters);
  return (debt === true ? 1 : 0) + (credit === true ? 1 : 0) + (f.suspended ? 1 : 0) + (f.noPhone ? 1 : 0)
    + (f.levelOp ? 1 : 0) + (f.inactive ? 1 : 0) + (f.sort !== 'alpha' ? 1 : 0);
}

/** ¿Este nivel cumple la condición? Sin nivel cargado no cumple ninguna. */
export function levelMatches(level, op, score) {
  if (!op) return true;
  const value = storedLevel(level);
  if (value == null) return false;
  const target = Number(score);
  if (!Number.isFinite(target)) return true;
  if (op === 'gte') return value >= target;
  if (op === 'lte') return value <= target;
  if (op === 'eq') return value === target;
  return true;
}

/**
 * Rango de fechas del período, o null si no hay (Histórico) o está incompleto/invertido.
 * Mes actual: del 1 del mes de hoy a hoy. Rango: Desde y Hasta, en cualquier orden.
 */
export function periodRange(filters, today = todayISO()) {
  const f = cleanRosterFilters(filters);
  if (f.period === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  if (f.period === 'range') {
    if (!f.from && !f.to) return null;
    const a = f.from || f.to;
    const b = f.to || f.from;
    return a <= b ? { from: a, to: b } : { from: b, to: a };
  }
  return null;
}

/** Rango que hay que tener cargado para contar (Histórico: todo hasta hoy). */
export function playedLoadRange(filters, today = todayISO()) {
  const range = periodRange(filters, today);
  if (range) return range.from > today ? null : { from: range.from, to: range.to > today ? today : range.to };
  if (cleanRosterFilters(filters).period === 'all') return { from: HISTORIC_FROM, to: today };
  return null;
}

function matchOf(player, byId) {
  const found = player?.matchId ? byId.get(player.matchId) : null;
  if (found) return found;
  // El historial no baja todos los partidos: la fecha copiada en el jugador alcanza.
  const date = player?.matchDate;
  if (!DAY.test(date || '')) return null;
  const time = /^\d{2}:\d{2}$/.test(player?.matchTime || '') ? player.matchTime : '';
  return { id: player.matchId || '', date, time, startsAt: toEpoch(date, time || '00:00') };
}

function startsAt(match) {
  if (typeof match?.startsAt === 'number' && Number.isFinite(match.startsAt)) return match.startsAt;
  return match?.date ? toEpoch(match.date, match.time) : NaN;
}

/**
 * Partidos JUGADOS por ficha (id de ficha → cantidad), misma cuenta que el perfil:
 * lista principal (no espera, no «No jugó pero pagó»), partido no cancelado y ya empezado.
 * Cuenta un partido una sola vez por ficha. Misma persona que playerMatchesPerson:
 * por id de ficha, por teléfono, o por nombre si ni la fila ni la ficha tienen teléfono.
 * range = { from, to } (días, inclusive) o null para todo lo cargado.
 */
export function playedCountsByRoster({ roster, players, matches, range = null, now = Date.now() } = {}) {
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  const ids = new Set();
  const byPhone = new Map();
  const byName = new Map();
  const add = (map, key, id) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(id);
  };
  for (const person of roster || []) {
    if (!person?.id) continue;
    ids.add(person.id);
    const phone = phoneIdentity(person);
    add(byPhone, phone, person.id);
    if (!phone) add(byName, foldText(person.name), person.id);
  }
  const seen = new Map();
  for (const id of ids) seen.set(id, new Set());
  for (const player of players || []) {
    if (!player || player.waiting === true || player.noPlay === true) continue;
    const match = matchOf(player, byId);
    if (!match?.date || match.cancelled === true) continue;
    if (!Number.isFinite(startsAt(match)) || startsAt(match) >= now) continue;
    if (range?.from && match.date < range.from) continue;
    if (range?.to && match.date > range.to) continue;
    const matchKey = player.matchId || match.id || `${match.date}|${match.time || ''}`;
    const hits = new Set();
    const phone = phoneIdentity(player);
    if (phone) for (const id of byPhone.get(phone) || []) hits.add(id);
    if (player.rosterId && ids.has(player.rosterId)) hits.add(player.rosterId);
    if (!phone && !player.rosterId && !isNamedGuest(player)) {
      for (const id of byName.get(foldText(player.name)) || []) hits.add(id);
    }
    for (const id of hits) seen.get(id).add(matchKey);
  }
  const out = new Map();
  for (const [id, set] of seen) out.set(id, set.size);
  return out;
}

const byName = (a, b) => foldText(a.name).localeCompare(foldText(b.name), 'es') || String(a.id).localeCompare(String(b.id));

/**
 * Aplica los filtros (todos juntos, AND) y después el orden.
 * ctx: { debt(person)→número, credit(person)→número, suspended(person)→bool, played(person)→número }.
 * Un filtro apagado no llama a su función (no cuesta nada).
 */
export function applyRosterFilters(people, { debt = false, credit = false, filters, ctx = {} } = {}) {
  const f = cleanRosterFilters(filters);
  let list = [...(people || [])];
  if (debt) list = list.filter((person) => Number(ctx.debt?.(person)) > 0);
  if (credit) list = list.filter((person) => Number(ctx.credit?.(person)) > 0);
  if (f.suspended) list = list.filter((person) => ctx.suspended?.(person) === true);
  // v317: «Sin teléfono»: fichas sin WhatsApp cargado (uno privado de otro organizador sí está cargado).
  if (f.noPhone) list = list.filter((person) => rosterWithoutPhone(person));
  let never = null;
  if (f.inactive) {
    const last = ctx.lastSignup || new Map();
    const cutoff = inactiveCutoff(f.inactive, ctx.today || todayISO());
    list = list.filter((person) => {
      const day = last.get(person.id);
      return !day || day < cutoff;
    });
    never = (person) => !last.get(person.id);
  }
  if (f.levelOp) list = list.filter((person) => levelMatches(person.level, f.levelOp, f.levelScore));
  const sorted = sortRoster(list, f, ctx);
  // v317: los que nunca se anotaron con este organizador van al final.
  if (!never) return sorted;
  return [...sorted.filter((person) => !never(person)), ...sorted.filter((person) => never(person))];
}

/** v317: sin WhatsApp cargado en la ficha (ni visible ni privado). */
export function rosterWithoutPhone(person) {
  if (!person) return false;
  if (String(person.phone || '').trim()) return false;
  return !(person.phonePrivate === true || person.hasPhone === true);
}

/** v317: día límite: hoy menos N meses (si el día no existe, el último del mes). */
export function inactiveCutoff(months, today = todayISO()) {
  const n = Number(months) || 0;
  const [y, m, d] = String(today).split('-').map(Number);
  if (!y || !m || !d || !n) return String(today);
  const total = y * 12 + (m - 1) - n;
  const ty = Math.floor(total / 12);
  const tm = total - ty * 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${String(ty).padStart(4, '0')}-${String(tm + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * v317: última inscripción con este organizador por ficha (id → fecha AAAA-MM-DD del partido).
 * Cuenta la fila si «Se anotó con» es este organizador; si ese dato falta, quien la agregó;
 * un Autoservicio sin organizador, el dueño del enlace (anotoOrganizer). Incluye lista de
 * espera y «No jugó pero pagó»: igual se anotó. Partidos futuros también cuentan.
 * Misma persona que playedCountsByRoster (id de ficha, teléfono, o nombre si no hay teléfono).
 */
export function lastSignupWithOrganizer({ roster, players, matches, actor, tokens = null } = {}) {
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  const ids = new Set();
  const byPhone = new Map();
  const byName = new Map();
  const add = (map, key, id) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(id);
  };
  for (const person of roster || []) {
    if (!person?.id) continue;
    ids.add(person.id);
    const phone = phoneIdentity(person);
    add(byPhone, phone, person.id);
    if (!phone) add(byName, foldText(person.name), person.id);
  }
  const meUid = String(actor?.uid || '').trim();
  const meName = foldText(actor?.name || '');
  const mine = (player, match) => {
    const who = anotoOrganizer(player, match, tokens) || {};
    const uid = String(who.uid || '').trim();
    if (uid && meUid) return uid === meUid;
    const name = foldText(who.name || '');
    return !!name && !!meName && name === meName;
  };
  const out = new Map();
  for (const player of players || []) {
    if (!player) continue;
    const match = matchOf(player, byId);
    const date = match?.date;
    if (!DAY.test(date || '')) continue;
    if (!mine(player, byId.get(player.matchId) || match)) continue;
    const hits = new Set();
    const phone = phoneIdentity(player);
    if (phone) for (const id of byPhone.get(phone) || []) hits.add(id);
    if (player.rosterId && ids.has(player.rosterId)) hits.add(player.rosterId);
    if (!phone && !player.rosterId && !isNamedGuest(player)) {
      for (const id of byName.get(foldText(player.name)) || []) hits.add(id);
    }
    if (!hits.size && !player.rosterId) {
      const rid = rosterIdForSuspension(roster || [], player);
      if (rid && ids.has(rid)) hits.add(rid);
    }
    for (const id of hits) {
      const prev = out.get(id);
      if (!prev || date > prev) out.set(id, date);
    }
  }
  return out;
}

export function sortRoster(people, filters, ctx = {}) {
  const f = cleanRosterFilters(filters);
  const list = [...(people || [])];
  if (f.sort === 'most' || f.sort === 'least') {
    const counts = new Map(list.map((person) => [person.id, Number(ctx.played?.(person)) || 0]));
    const dir = f.sort === 'most' ? -1 : 1;
    return list.sort((a, b) => dir * (counts.get(a.id) - counts.get(b.id)) || byName(a, b));
  }
  if (f.sort === 'levelDesc' || f.sort === 'levelAsc') {
    const dir = f.sort === 'levelDesc' ? -1 : 1;
    return list.sort((a, b) => {
      const la = storedLevel(a.level);
      const lb = storedLevel(b.level);
      if (la == null && lb == null) return byName(a, b);
      if (la == null) return 1;
      if (lb == null) return -1;
      return dir * (la - lb) || byName(a, b);
    });
  }
  return list.sort(byName);
}

/** Texto corto del período para el aviso de la lista. */
export function periodLabel(filters, today = todayISO()) {
  const f = cleanRosterFilters(filters);
  if (f.period === 'month') return 'este mes';
  if (f.period === 'range') {
    const range = periodRange(f, today);
    if (!range) return 'en el rango';
    return range.from === range.to ? `el ${range.from}` : `del ${range.from} al ${range.to}`;
  }
  return 'en total';
}

/**
 * v330: partidos jugados de UNA ficha en el período, agrupados por el organizador con quien se anotó
 * («Se anotó con»). Mismas reglas que playedCountsByRoster: sin espera, sin «No jugó pero pagó»,
 * sin cancelados, ya empezados, dentro de range, y un partido una sola vez por ficha.
 * organizerOf(player, match) → { uid, name } (por defecto anotoOrganizer).
 * Devuelve [{ name, count }] de mayor a menor cantidad (empate: alfabético).
 */
export function playedByOrganizerForRoster(rosterId, { roster, players, matches, range = null, now = Date.now(), organizerOf = null } = {}) {
  const person = (roster || []).find((item) => item?.id === rosterId);
  if (!person) return [];
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  const personPhone = phoneIdentity(person);
  const personName = foldText(person.name);
  const seen = new Map();
  for (const player of players || []) {
    if (!player || player.waiting === true || player.noPlay === true) continue;
    const match = matchOf(player, byId);
    if (!match?.date || match.cancelled === true) continue;
    if (!Number.isFinite(startsAt(match)) || startsAt(match) >= now) continue;
    if (range?.from && match.date < range.from) continue;
    if (range?.to && match.date > range.to) continue;
    const phone = phoneIdentity(player);
    const hit = (phone && personPhone && phone === personPhone)
      || (player.rosterId && player.rosterId === person.id)
      || (!phone && !player.rosterId && !personPhone && !isNamedGuest(player) && foldText(player.name) === personName);
    if (!hit) continue;
    const matchKey = player.matchId || match.id || `${match.date}|${match.time || ''}`;
    if (seen.has(matchKey)) continue;
    const who = (typeof organizerOf === 'function' ? organizerOf(player, byId.get(player.matchId) || match) : anotoOrganizer(player, byId.get(player.matchId) || match)) || {};
    seen.set(matchKey, { uid: String(who.uid || '').trim(), name: String(who.name || '').trim() });
  }
  const groups = new Map();
  for (const who of seen.values()) {
    const key = who.uid ? `uid:${who.uid}` : `name:${foldText(who.name)}`;
    const group = groups.get(key) || { name: who.name, count: 0 };
    if (!group.name && who.name) group.name = who.name;
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({ name: group.name || 'Sin organizador', count: group.count }))
    .sort((a, b) => b.count - a.count || foldText(a.name).localeCompare(foldText(b.name), 'es'));
}
