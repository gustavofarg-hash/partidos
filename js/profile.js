// Perfil del jugador. Puro: las pruebas calculan las estadísticas sin Firebase.
// El perfil es un documento de roster. Con WhatsApp se agrupa por teléfono;
// sin número, por el id del plantel o por el nombre.
import { DIAS, addDays, capitalize, labelDate, todayISO, toEpoch, weekdayOf } from './dates.js';
import { formatARS, paymentShares } from './payments.js';
import { UNSPECIFIED, organizerChipTone, sameOrganizerIdentity } from './organizers.js';
import { foldText, personKey, phoneIdentity, playerMatchesPerson } from './roster.js';
import { playerDebt } from './ledger.js';
import { alreadyInMatch } from './guests.js';
import { isPendingHold, occupiesSpot, PENDING_HOLD_LABEL, signedUpAutoMark } from './self-signup.js';
import { priceOfMatch, promoForPlayer } from './prices.js';
import { courtLabel, venueLabel } from './venues.js';
import { matchStart } from './match-time.js';

export const POSITIONS = ['Arquero', 'Defensa', 'Mediocampo', 'Ataque'];
export const MAX_NOTES = 20;
export const MAX_NOTE_TEXT = 400;

/** Una sola nota privada del organizador sobre el jugador (sin fecha). */
export function cleanPlayerNote(value) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, MAX_NOTE_TEXT);
}

const LEVEL_INPUT = /^\d{1,2}([.,]\d)?$/;

/** Mientras se escribe: un solo decimal. 6,85 queda en 6,8. */
export function filterLevelTyping(raw) {
  let whole = '';
  let sep = '';
  let frac = '';
  for (const ch of String(raw ?? '')) {
    if (ch >= '0' && ch <= '9') {
      if (!sep) {
        if (whole.length < 2) whole += ch;
      } else if (!frac) frac = ch;
    } else if ((ch === ',' || ch === '.') && !sep && whole) sep = ch;
  }
  return whole + sep + frac;
}

/** Vacío no es un nivel. Un segundo decimal no entra. De 1 a 10. */
export function parseLevel(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: true, level: null };
  if (!LEVEL_INPUT.test(text)) return { ok: false, error: 'Usá un solo decimal, como 6,8.' };
  const parts = text.split(/[.,]/);
  const whole = Number(parts[0]);
  const frac = parts.length > 1 ? Number(parts[1]) : 0;
  const tenths = whole * 10 + frac;
  if (tenths < 10 || tenths > 100) return { ok: false, error: 'El nivel va de 1 a 10.' };
  return { ok: true, level: tenths / 10 };
}

/** Número guardado: un decimal entre 1 y 10, o null si no sirve. */
export function storedLevel(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const tenths = Math.round((n + Number.EPSILON) * 10);
  if (Math.abs(n * 10 - tenths) > 1e-6) return null;
  if (tenths < 10 || tenths > 100) return null;
  return tenths / 10;
}

/** Siempre un decimal y coma: 8 → 8,0 y 6.8 → 6,8. */
export function formatLevel(value) {
  const level = storedLevel(value);
  if (level == null) return '';
  const tenths = Math.round((level + Number.EPSILON) * 10);
  const whole = Math.trunc(tenths / 10);
  const frac = Math.abs(tenths % 10);
  return `${whole},${frac}`;
}

/**
 * Lado del cursor en el nivel. La coma o el punto separan.
 * A la izquierda del separador (o antes del final, si todavía no hay decimal) es el entero.
 * A la derecha, el decimal. El campo vacío cuenta como entero.
 */
export function levelStepSide(text, caret) {
  const raw = String(text ?? '');
  if (!raw) return 'integer';
  const at = Math.max(0, Math.min(Number.isFinite(caret) ? caret : 0, raw.length));
  const sep = raw.search(/[.,]/);
  if (sep < 0) return at >= raw.length ? 'decimal' : 'integer';
  return at > sep ? 'decimal' : 'integer';
}

/** Dónde dejar el cursor después de +/− para que siga del mismo lado. */
export function levelCaretAfterStep(beforeText, beforeCaret, afterText) {
  const before = String(beforeText ?? '');
  const after = String(afterText ?? '');
  const caret = Math.max(0, Math.min(Number.isFinite(beforeCaret) ? beforeCaret : 0, before.length));
  if (!after) return 0;
  const side = levelStepSide(before, caret);
  const sep = after.search(/[.,]/);
  if (side === 'decimal') {
    const beforeSep = before.search(/[.,]/);
    if (beforeSep >= 0 && sep >= 0) return Math.min(after.length, sep + Math.max(0, caret - beforeSep));
    return after.length;
  }
  const limit = sep < 0 ? after.length : sep;
  return Math.max(0, Math.min(caret, limit));
}

/** +/− del nivel. El entero suma 1 y deja el decimal; el decimal suma 0,1. null si se sale de 1..10. */
export function stepLevel(level, direction, side = 'integer') {
  const dir = direction < 0 ? -1 : 1;
  if (level == null || level === '') return dir > 0 ? 1 : null;
  const current = storedLevel(level);
  if (current == null) return null;
  const delta = side === 'decimal' ? 1 : 10;
  const tenths = Math.round((current + Number.EPSILON) * 10) + dir * delta;
  if (tenths < 10 || tenths > 100) return null;
  return tenths / 10;
}

export function startsAtOf(match) {
  if (typeof match?.startsAt === 'number' && Number.isFinite(match.startsAt)) return match.startsAt;
  if (match?.date) return toEpoch(match.date, match.time);
  return NaN;
}

function asPerson({ phone, phoneKey, rosterId, name } = {}) {
  return { id: rosterId || '', phone: phone || '', phoneKey: phoneKey || '', name: name || '' };
}

function matchOfPlayer(player, byId) {
  const found = player?.matchId ? byId.get(player.matchId) : null;
  if (found) return found;
  // El historial no baja todos los partidos. La fecha copiada en el jugador
  // alcanza para contarlo; el horario entra cuando el partido está cargado.
  const date = player?.matchDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
  const time = /^\d{2}:\d{2}$/.test(player?.matchTime || '') ? player.matchTime : '';
  return { id: player.matchId || '', date, time, startsAt: toEpoch(date, time || '00:00') };
}

function mainAppearances(who, players, matches) {
  const person = asPerson(who);
  if (!person.phone && !person.phoneKey && !person.id && !person.name) return [];
  const byId = new Map((matches || []).map((m) => [m.id, m]));
  return (players || [])
    .filter((p) => playerMatchesPerson(p, person) && p.waiting !== true)
    .map((player) => ({ player, match: matchOfPlayer(player, byId) }))
    .filter((row) => row.match && Number.isFinite(startsAtOf(row.match)));
}

/** Partidos ya jugados, lista principal, la misma persona. El más reciente primero. */
export function playedMatches({ phone, phoneKey, rosterId, name, players, matches, now = Date.now() }) {
  return mainAppearances({ phone, phoneKey, rosterId, name }, players, matches)
    .filter((row) => startsAtOf(row.match) < now)
    .sort((a, b) => startsAtOf(b.match) - startsAtOf(a.match) || String(b.match.id).localeCompare(String(a.match.id)));
}

const DELETE_DEBT = 'Tiene deuda';
const DELETE_CREDIT = 'Tiene crédito';
const DELETE_PLAYED = 'Jugó partidos';
const DELETE_SIGNED = 'Está anotado en un partido';

function creditKeysFor(person, players) {
  const keys = [];
  const add = (key) => {
    const clean = String(key || '').trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  };
  for (const row of players || []) {
    if (playerMatchesPerson(row, person)) add(personKey(row, players));
  }
  const phone = phoneIdentity(person);
  if (phone) add(`p:${phone}`);
  else if (person?.id) add(`r:${person.id}`);
  else {
    const name = foldText(person?.name);
    if (name) add(`n:${name}`);
  }
  return keys;
}

function hasCreditWith(credits, keys, uid) {
  if (!uid) return false;
  const wanted = new Set(keys);
  return (credits || []).some((row) => wanted.has(String(row?.personKey || '').trim()) && String(row?.organizerUid || '') === uid && Number(row?.amount) > 0);
}

/** Anotado en un partido de hoy o después: titular, espera, pendiente o no jugó pero pagó. */
function signedUpUpcoming(person, players, matches, now) {
  const today = todayISO(new Date(now));
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  return (players || []).some((player) => {
    if (!playerMatchesPerson(player, person)) return false;
    const match = matchOfPlayer(player, byId);
    if (!match?.date || match.date < today) return false;
    return player.waiting === true || player.noPlay === true || player.tentative === true || player.waiting !== true;
  });
}

/**
 * Por qué no se puede borrar de Jugadores, para el organizador logueado.
 * Deuda y saldo son solo con él. Jugó: lista principal de un partido ya empezado,
 * sin «No jugó pero pagó». Anotado: hoy o después, en cualquiera de esas listas.
 */
export function rosterDeleteReasons({ person, players, matches, credits, organizer, prices, now = Date.now(), compensatedDates = null }) {
  if (!person) return [];
  const reasons = [];
  const me = organizer && (organizer.uid || organizer.name) ? organizer : null;
  // v329: la deuda de «Transfiere después» tras la compensación es de quien lo va a cobrar.
  if (playerDebt({ person, players, matches, prices, organizer: me, compensatedDates }).total > 0) reasons.push(DELETE_DEBT);
  if (hasCreditWith(credits, creditKeysFor(person, players), String(organizer?.uid || '').trim())) reasons.push(DELETE_CREDIT);
  const who = { phone: person.phone || '', phoneKey: person.phoneKey || '', rosterId: person.id || '', name: person.name || '' };
  const played = playedMatches({ ...who, players, matches, now }).filter((row) => row.player?.noPlay !== true);
  if (played.length) reasons.push(DELETE_PLAYED);
  if (signedUpUpcoming(person, players, matches, now)) reasons.push(DELETE_SIGNED);
  return reasons;
}

function topValues(values) {
  const counts = new Map();
  for (const value of values) {
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  let best = [];
  let n = 0;
  for (const [value, count] of counts) {
    if (count > n) { best = [value]; n = count; }
    else if (count === n) best.push(value);
  }
  return best;
}

function whenLabel(match) {
  if (!match?.date) return '';
  const time = match.time ? ` · ${match.time}` : '';
  return `${capitalize(labelDate(match.date))}${time}`;
}

/**
 * Estadísticas de partidos pasados en la lista principal.
 * summary: "Mayormente jueves · 21:00", o "" si todavía no jugó.
 */
export function playerStats({ phone, phoneKey, rosterId, name, players, matches, now = Date.now() }) {
  const played = playedMatches({ phone, phoneKey, rosterId, name, players, matches, now });
  const dates = played.map(({ match }) => ({
    date: match.date,
    time: match.time || '',
    label: whenLabel(match),
  }));
  const weekdays = topValues(played.map(({ match }) => DIAS[weekdayOf(match.date)]));
  const times = topValues(played.map(({ match }) => match.time).filter(Boolean));
  let summary = '';
  if (played.length && weekdays.length) {
    const day = weekdays.join(' y ');
    summary = times.length ? `Mayormente ${day} · ${times.join(' y ')}` : `Mayormente ${day}`;
  }
  return { played: played.length, dates, weekdays, times, summary };
}

function paidShare(player, organizer) {
  if (player?.waiting === true) return 0;
  if (!organizer) return player?.paid === true ? (Number(player.amount) || 0) : 0;
  const name = String(organizer.name || '').trim();
  if (!name) return 0;
  return paymentShares(player).reduce((sum, share) => {
    if (share.kind === 'pending' || !(share.amount > 0)) return sum;
    return sameOrganizerIdentity(share.name, organizer) ? sum + share.amount : sum;
  }, 0);
}

/** Pagos y confirmaciones de la lista principal, pasados y futuros. */
export function playerRecord({ phone, phoneKey, rosterId, name, players, matches, organizer = null }) {
  const rows = mainAppearances({ phone, phoneKey, rosterId, name }, players, matches).map((row) => row.player);
  const paid = organizer
    ? rows.filter((player) => paidShare(player, organizer) > 0)
    : rows.filter((player) => player.paid === true);
  const paidTotal = organizer
    ? paid.reduce((sum, player) => sum + paidShare(player, organizer), 0)
    : paid.reduce((sum, player) => sum + (Number(player.amount) || 0), 0);
  const confirmed = rows.filter((p) => p.confirmed === 'si').length;
  const declined = rows.filter((p) => p.confirmed === 'no').length;
  const answered = confirmed + declined;
  return {
    paidCount: paid.length,
    paidTotal,
    paidText: paid.length ? `Pagó ${formatARS(paidTotal)} en ${paid.length} ${paid.length === 1 ? 'partido' : 'partidos'}` : 'Sin pagos cargados',
    confirmed,
    declined,
    confirmText: !rows.length ? '' : (answered ? `Confirmó ${confirmed} de ${answered}` : 'Sin respuestas de confirmación'),
  };
}


/** Con quién se anotó: Se anotó con, o Agregó si ese dato no está. */
export function signupOrganizer(player) {
  const uid = String(player?.signedUpWith || '').trim();
  const name = String(player?.signedUpWithName || '').trim();
  if (uid || name) return { uid, name };
  return { uid: String(player?.addedByUid || '').trim(), name: String(player?.addedBy || '').trim() };
}

function staffForOrganizer(who, staff) {
  const people = (staff || []).filter((row) => row && (row.uid || row.name));
  if (who?.uid) {
    const hit = people.find((row) => row.uid === who.uid);
    if (hit) return hit;
  }
  if (who?.name) return people.find((row) => sameOrganizerIdentity(row, who)) || null;
  return null;
}

function organizerKey(who) {
  if (who?.uid) return `u:${who.uid}`;
  const name = foldText(who?.name);
  return name ? `n:${name}` : 'n:sin';
}

export function monthPlayedTitle(count) {
  if (!count) return 'Este mes todavía no jugó partidos que organizaste.';
  if (count === 1) return 'Este mes jugó 1 partido que organizaste:';
  return `Este mes jugó ${count} partidos que organizaste:`;
}

function timesWord(n) {
  return `${n} ${n === 1 ? 'partido' : 'partidos'}`;
}

function monthPlayedWhen(match) {
  if (!match?.date) return '';
  const time = match.time ? ` · ${match.time}` : '';
  return `${capitalize(labelDate(match.date))}${time}`;
}

function monthPlayedVenue(match, venues) {
  const venue = venueLabel(match, venues);
  const court = courtLabel(match);
  return [venue, court].filter(Boolean).join(' · ');
}

/**
 * Partidos del mes calendario actual (Buenos Aires) ya jugados,
 * lista principal, no cancelados. Puro para las pruebas.
 */
export function monthPlayedStats({
  phone, phoneKey, rosterId, name, players, matches, prices, venues, staff = [], roster = [], now = Date.now(),
} = {}) {
  const month = todayISO(new Date(now)).slice(0, 7);
  const person = { phone: phone || '', phoneKey: phoneKey || '', id: rosterId || '', name: name || '' };
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  const rows = [];
  for (const player of players || []) {
    if (!playerMatchesPerson(player, person)) continue;
    if (player.waiting === true || player.noPlay === true) continue;
    const match = player.matchId ? byId.get(player.matchId) : null;
    if (!match?.date || match.cancelled === true) continue;
    if (String(match.date).slice(0, 7) !== month) continue;
    if (!Number.isFinite(startsAtOf(match)) || startsAtOf(match) >= now) continue;
    const who = signupOrganizer(player);
    const staffHit = staffForOrganizer(who, staff);
    const resolved = { uid: staffHit?.uid || who.uid || '', name: who.name || staffHit?.name || '' };
    const display = String(who.name || staffHit?.name || '').trim() || UNSPECIFIED;
    const venue = monthPlayedVenue(match, venues);
    // v302: con promo del día, el precio real de ese partido (su parte de la promo) y el cartel de la promo.
    const promo = promoForPlayer({ player, players, matches, prices, roster });
    const price = promo ? Number(promo.share) : priceOfMatch(match, prices);
    rows.push({
      matchId: match.id,
      date: match.date,
      time: match.time || '',
      startsAt: startsAtOf(match),
      when: monthPlayedWhen(match),
      venue,
      price,
      meta: `${venue} · ${formatARS(price)}`,
      promo: promo && (!promo.special || promo.ownSpecial) ? promo.label : '',
      specialPromo: !!promo?.ownSpecial,
      organizerName: display,
      organizer: resolved,
      auto: player.selfSignup === true,
      tone: organizerChipTone(resolved.uid || resolved.name ? resolved : { name: display }),
      label: `${display}${signedUpAutoMark(player)}`,
    });
  }
  rows.sort((a, b) => b.startsAt - a.startsAt || String(b.matchId).localeCompare(String(a.matchId)));
  const buckets = new Map();
  for (const row of rows) {
    const key = organizerKey(row.organizer) || organizerKey({ name: row.organizerName });
    const cur = buckets.get(key) || { key, name: row.organizerName, count: 0, amount: 0, tone: row.tone };
    cur.count += 1;
    cur.amount += row.price;
    if (!cur.name || cur.name === UNSPECIFIED) cur.name = row.organizerName;
    buckets.set(key, cur);
  }
  const totals = [...buckets.values()]
    .sort((a, b) => b.count - a.count || foldText(a.name).localeCompare(foldText(b.name), 'es'))
    .map((row) => ({
      ...row,
      amountText: formatARS(row.amount),
      text: `Con ${row.name}: ${timesWord(row.count)} ${formatARS(row.amount)}`,
    }));
  const totalAmount = rows.reduce((sum, row) => sum + row.price, 0);
  return {
    count: rows.length,
    title: monthPlayedTitle(rows.length),
    rows,
    totals,
    totalAmount,
    totalText: `Total general: ${timesWord(rows.length)} ${formatARS(totalAmount)}`,
  };
}

export function sortedNotes(notes) {
  return [...(notes || [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || String(b.id).localeCompare(String(a.id)));
}

/**
 * Lista principal: hoy (todo el día de calendario) y los que vienen.
 * El horario no los saca: un partido de hoy a la mañana sigue en el inicio a la noche.
 */
export function currentMatches(matches, now = Date.now()) {
  const today = todayISO(new Date(now));
  return [...(matches || [])]
    .filter((match) => match?.date >= today)
    .sort((a, b) => startsAtOf(a) - startsAtOf(b) || String(a.id).localeCompare(String(b.id)));
}

/** Próximos partidos: hoy inclusive hasta hoy + 7, en el calendario de Buenos Aires. */
export const NEAR_DAYS = 7;

export function splitNear(matches, now = Date.now()) {
  const today = todayISO(new Date(now));
  const limit = addDays(today, NEAR_DAYS);
  const rows = (matches || []).filter((match) => match?.date >= today);
  return {
    limit,
    next: rows.filter((match) => match.date <= limit),
    later: rows.filter((match) => match.date > limit),
  };
}

/**
 * Historial: la fecha de calendario ya pasó. El más reciente primero.
 * No borra nada: es el mismo partido, con jugadores y pagos.
 */
export function pastMatches(matches, now = Date.now()) {
  const today = todayISO(new Date(now));
  return [...(matches || [])]
    .filter((match) => match?.date && match.date < today)
    .sort((a, b) => startsAtOf(b) - startsAtOf(a) || String(b.id).localeCompare(String(a.id)));
}

/** Ya se jugó: el día calendario es anterior a hoy, el mismo corte que el historial. */
export function matchAlreadyPlayed(match, now = Date.now()) {
  return !!(match?.date && match.date < todayISO(new Date(now)));
}

/** Cuántos partidos pasados muestra el historial si no hay filtro. */
export const HISTORY_PAGE = 30;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
function cleanDay(value) {
  return ISO_DAY.test(value || '') ? value : '';
}

/**
 * Qué pedir del historial.
 * recent: fecha < hoy, los últimos 30.
 * day: esa fecha, si ya pasó.
 * range: desde-hasta, recortado a días anteriores a hoy.
 */
export function historyBounds(filter, now = Date.now()) {
  const today = todayISO(new Date(now));
  const day = cleanDay(filter?.day);
  if (day) return { mode: 'day', day, empty: day >= today, before: today };
  let from = cleanDay(filter?.from);
  let to = cleanDay(filter?.to);
  if (from || to) {
    if (from && to && from > to) [from, to] = [to, from];
    const yesterday = addDays(today, -1);
    const end = to ? (to < today ? to : yesterday) : yesterday;
    if (from && from > end) return { mode: 'range', from, to: end, empty: true, before: today };
    return { mode: 'range', from, to: end, empty: false, before: today };
  }
  return { mode: 'recent', before: today, limit: HISTORY_PAGE, empty: false };
}

export function historyCaption(bounds, count) {
  if (bounds?.mode === 'day') {
    if (bounds.empty) return 'Esa fecha todavía no pasó. El historial muestra partidos anteriores a hoy.';
    const when = capitalize(labelDate(bounds.day));
    return count ? `Partidos del ${when}.` : `No hay partidos el ${when}.`;
  }
  if (bounds?.mode === 'range') {
    if (bounds.empty) return 'Ese rango no tiene partidos pasados.';
    const from = bounds.from ? capitalize(labelDate(bounds.from)) : '';
    const to = bounds.to ? capitalize(labelDate(bounds.to)) : '';
    const span = from && to ? `Del ${from} al ${to}` : (from ? `Desde el ${from}` : `Hasta el ${to}`);
    return count ? `${span}.` : `${span}: no hay partidos.`;
  }
  if (count > (bounds?.limit || HISTORY_PAGE)) return 'Partidos pasados, los más recientes primero.';
  if (count >= (bounds?.limit || HISTORY_PAGE)) return `Últimos ${bounds?.limit || HISTORY_PAGE}, los más recientes primero.`;
  return 'Partidos pasados, los más recientes primero.';
}

/**
 * Una página del historial, sin cortar el día.
 * Si el tope cae en el medio de una fecha, entran todos los partidos de esa fecha.
 * hasMore: el tope se llenó, así que puede haber días más viejos.
 * before: la fecha más vieja ya incluida; la página siguiente pide fecha menor.
 */
export function historyPageMerge(limited, sameDay, limit = HISTORY_PAGE) {
  const rows = (limited || []).filter((match) => match?.id && match?.date);
  const cap = Number(limit) || 0;
  const hit = cap > 0 && rows.length >= cap;
  let oldest = '';
  for (const match of rows) if (!oldest || match.date < oldest) oldest = match.date;
  const byId = new Map(rows.map((match) => [match.id, match]));
  if (hit && oldest) {
    for (const match of sameDay || []) {
      if (match?.id && match.date === oldest) byId.set(match.id, match);
    }
  }
  return { matches: historySort([...byId.values()]), hasMore: hit, before: oldest };
}

function historySort(rows) {
  return [...rows].sort((a, b) => startsAtOf(b) - startsAtOf(a) || String(b.id).localeCompare(String(a.id)));
}

/** Recorte local (modo demo) con la misma regla que la consulta de Firestore. */
export function historyWindow(matches, filter, now = Date.now(), pageCount = 1) {
  const bounds = historyBounds(filter, now);
  const past = (matches || []).filter((match) => match?.date && match.date < bounds.before);
  if (bounds.empty) return { matches: [], ...bounds, hasMore: false, caption: historyCaption(bounds, 0) };
  let rows = past;
  if (bounds.mode === 'day') rows = past.filter((match) => match.date === bounds.day);
  else if (bounds.mode === 'range') {
    rows = past.filter((match) => (!bounds.from || match.date >= bounds.from) && (!bounds.to || match.date <= bounds.to));
  }
  rows = historySort(rows);
  if (bounds.limit && bounds.mode === 'recent') {
    const cap = bounds.limit * Math.max(1, Number(pageCount) || 1);
    const packed = historyPageMerge(rows.slice(0, cap), rows, cap);
    const hasMore = !!(packed.before && rows.some((match) => match.date < packed.before));
    return { matches: packed.matches, ...bounds, hasMore, caption: historyCaption(bounds, packed.matches.length) };
  }
  return { matches: rows, ...bounds, hasMore: false, caption: historyCaption(bounds, rows.length) };
}

/**
 * Consulta de partidos. Siempre filtra por viewers (el permiso del partido).
 * Próximos: date >= hoy, sin tope. Historial: date < hoy, límite 30, o el rango.
 */
/** Próximos del organizador: hoy y 13 días más. Un tope por cantidad
 * escondía el sábado y el domingo si antes había muchos partidos. */
export const UPCOMING_HORIZON_DAYS = 13;
/** La ficha del jugador muestra ese mismo horizonte, solo de su organizador. */
export const GUEST_HORIZON_DAYS = 13;
/** Tope de «ya vi el aviso» en la ficha. No recorta la lista de partidos. */
export const GUEST_PAGE = 24;

/**
 * Un partido viejo sin playerVisible se ve (el casillero arranca marcado).
 * Firestore no consulta un campo que no está, así que hay que escribirlo.
 * Solo el organizador dueño, solo de hoy en adelante, y solo si el campo falta.
 * viewers * se agrega si la lista no está: sin viewers el partido es de todos.
 * Una lista privada (solo yo) no se abre. playerKey es el token del enlace:
 * con eso la ficha ve el partido aunque otros organizadores no.
 */
export function playerVisibleBackfill(match, { uid, today, name, shareToken } = {}) {
  const owner = String(uid || '').trim();
  const day = String(today || '');
  const id = String(match?.id || '').trim();
  if (!id || !owner || !day) return null;
  if (String(match.date || '') < day) return null;
  const created = String(match.createdByUid || '').trim();
  const adders = Array.isArray(match.adders) ? match.adders.map((item) => String(item || '')) : [];
  const byName = !!name && sameOrganizerIdentity({ name: match.createdBy || '' }, { name });
  const his = created === owner || (!created && (byName || adders.includes(owner)));
  if (!his) return null;
  const patch = {};
  if (!created) patch.createdByUid = owner;
  // Solo si el campo no está. Un false explícito no se vuelve a marcar.
  if (!Object.prototype.hasOwnProperty.call(match, 'playerVisible') || match.playerVisible == null) patch.playerVisible = true;
  // v309: la ficha pide playerVisible == true, así que un visible guardado con null también se marca.
  if (match.playerVisible == null && 'playerVisible' in match) patch.playerVisible = true;
  if (match.playerVisible !== false && (!Array.isArray(match.viewers) || !match.viewers.length)) patch.viewers = ['*'];
  const key = playerLinkKey(match, shareToken);
  if (key && match.playerKey !== key) patch.playerKey = key;
  if (match.playerVisible === false && match.playerKey) patch.playerKey = '';
  if (!Object.keys(patch).length) return null;
  return { id, patch };
}

/**
 * v316: jugadores ya anotados que todavía no llevan el token del enlace del partido.
 * Un partido oculto guarda a sus anotados sin shareToken; cuando pasa a visible hay que
 * sellárselo, o el Autoservicio (que lista por shareToken + rosterId) no los ve y muestra «Anotarme».
 * Devuelve [[playerId, { shareToken }]]. Solo filas de ese partido con rosterId y otro token
 * (sin tocar el token de una anotación de Autoservicio que ya trae el del enlace de su organizador).
 */
export function shareTokenStamps(match, players) {
  const id = String(match?.id || '').trim();
  const key = playerLinkKey(match, match?.playerKey);
  if (!id || !key) return [];
  const out = [];
  for (const player of players || []) {
    if (!player?.id || player.matchId !== id) continue;
    if (!String(player.rosterId || '').trim()) continue;
    if (player.shareToken === key) continue;
    // La anotación del Autoservicio con el enlace de otro organizador conserva el token de ese enlace.
    if (player.selfSignup === true && String(player.shareToken || '').trim()) continue;
    out.push([player.id, { shareToken: key }]);
  }
  return out;
}

/** Token del enlace que habilita la ficha. Vacío si el partido no es para jugadores. */
export function playerLinkKey(match, token) {
  const key = String(token || '').trim();
  if (match?.playerVisible === false) return '';
  if (key.length < 20 || key.length > 80) return '';
  return key;
}

/**
 * Consultas de la página del jugador, sin sesión.
 * v309: con el token del enlace: playerKey == token + fecha (el token es secreto del enlace).
 * Antes: con el uid del enlace: createdByUid + fecha, sin mirar viewers ni playerKey.
 * Así entra un «solo yo» aunque el backfill no haya escrito playerKey, o el
 * token del enlace no sea el que quedó en el partido. Sin uid, solo los
 * abiertos (viewers *). Los 14 días evitan que un tope se coma el fin de semana.
 * playerVisible no entra en la consulta: si falta, el partido se muestra.
 */
export function guestListenPlan({ rosterId, today, organizerUid, shareToken, linkKey } = {}) {
  const id = String(rosterId || '').trim();
  // v237: con el link reseteado, cada consulta de la ficha fija la clave vigente.
  const key = String(linkKey || '').trim();
  const keyFilter = key ? [{ field: 'linkKey', op: '==', value: key }] : [];
  const day = String(today || '');
  const end = day ? addDays(day, GUEST_HORIZON_DAYS) : '';
  const owner = String(organizerUid || '').trim();
  const token = String(shareToken || '').trim();
  const linked = token.length >= 20 && token.length <= 80;
  const dateFilters = [];
  if (day) dateFilters.push({ field: 'date', op: '>=', value: day });
  if (end) dateFilters.push({ field: 'date', op: '<=', value: end });
  // v309: con token del enlace, los partidos de ese organizador (también «solo yo» visibles
  // para jugadores) se piden por playerKey == token. Antes era createdByUid == uid, y esa
  // consulta la podía hacer cualquiera sin sesión conociendo el uid.
  const openFilters = linked
    ? [{ field: 'playerKey', op: '==', value: token }, { field: 'playerVisible', op: '==', value: true }, ...dateFilters]
    : [{ field: 'viewers', op: 'array-contains', value: '*' }, { field: 'playerVisible', op: '==', value: true }, ...dateFilters];
  return {
    rosterId: id,
    until: end,
    matches: {
      collection: 'matches',
      filters: openFilters,
      orderBy: ['date', 'asc'],
      limit: null,
    },
    // Con uid, además de los que creó, los compartidos viewers * de cualquier organizador.
    // v309: con token, la consulta principal ya es playerKey; aparte, los compartidos viewers *.
    linkMatches: linked ? {
      collection: 'matches',
      // v314: las reglas piden playerVisible == true también para los compartidos.
      filters: [{ field: 'viewers', op: 'array-contains', value: '*' }, { field: 'playerVisible', op: '==', value: true }, ...dateFilters],
      orderBy: ['date', 'asc'],
      limit: null,
    } : null,
    linkPlayers: linked && id ? {
      collection: 'players',
      filters: [
        { field: 'shareToken', op: '==', value: token },
        { field: 'rosterId', op: '==', value: id },
        ...keyFilter,
      ],
      orderBy: [],
      limit: null,
    } : null,
    players: id ? {
      collection: 'players',
      filters: [
        { field: 'rosterId', op: '==', value: id },
        ...keyFilter,
        { field: 'viewers', op: 'array-contains', value: '*' },
        ...(day ? [{ field: 'matchDate', op: '>=', value: day }] : []),
        ...(end ? [{ field: 'matchDate', op: '<=', value: end }] : []),
      ],
      orderBy: ['matchDate', 'asc'],
      limit: null,
    } : null,
    seen: id ? {
      collection: 'confirmSeen',
      filters: [{ field: 'rosterId', op: '==', value: id }, ...keyFilter],
      limit: GUEST_PAGE,
    } : null,
  };
}

export function matchQueryPlan(which, bounds, today) {
  const viewers = { field: 'viewers', op: 'array-contains-any' };
  if (which === 'upcoming') {
    const end = today ? addDays(today, UPCOMING_HORIZON_DAYS) : '';
    const filters = [viewers, { field: 'date', op: '>=', value: today }];
    if (end) filters.push({ field: 'date', op: '<=', value: end });
    return {
      filters,
      orderBy: ['date', 'asc'],
      limit: null,
    };
  }
  if (!bounds || bounds.empty) return { empty: true, filters: [viewers], orderBy: [], limit: null };
  if (bounds.mode === 'day') {
    return { filters: [viewers, { field: 'date', op: '==', value: bounds.day }], orderBy: ['date', 'desc'], limit: null };
  }
  if (bounds.mode === 'range') {
    const filters = [viewers];
    if (bounds.from) filters.push({ field: 'date', op: '>=', value: bounds.from });
    if (bounds.to) filters.push({ field: 'date', op: '<=', value: bounds.to });
    return { filters, orderBy: ['date', 'desc'], limit: null };
  }
  return {
    filters: [viewers, { field: 'date', op: '<', value: bounds.before || today }],
    orderBy: ['date', 'desc'],
    limit: HISTORY_PAGE,
  };
}

/**
 * Partidos que todavía se ofrecen para anotar desde el perfil:
 * fecha de hoy en adelante, y que no hayan empezado hace más de 2 horas.
 */
export function upcomingMatches(matches, now = Date.now()) {
  const today = todayISO(new Date(now));
  return [...(matches || [])]
    .filter((match) => match?.date >= today && match?.cancelled !== true && startsAtOf(match) > now - 2 * 3600e3)
    .sort((a, b) => startsAtOf(a) - startsAtOf(b) || String(a.id).localeCompare(String(b.id)));
}

/**
 * Estado de anotar a esta persona en un partido.
 * state: anotado | espera | lleno | libre.
 * Si ya está (teléfono, id del plantel o el mismo nombre), no se vuelve a anotar.
 * Un teléfono distinto con el mismo nombre es otra persona.
 * Si no quedan lugares en la lista principal, va a la espera.
 */
export function matchSignupState({ phone, phoneKey, rosterId, name, match, players }) {
  const cap = match?.capacity || 14;
  const mates = (players || []).filter((player) => player.matchId === match?.id);
  const person = asPerson({ phone, phoneKey, rosterId, name });
  const same = mates.filter((player) => playerMatchesPerson(player, person) || alreadyInMatch([player], { ...person, rosterId: person.id }));
  const mainCount = mates.filter((player) => occupiesSpot(player)).length;
  const spots = Math.max(0, cap - mainCount);
  if (same.length) {
    const onMain = same.some((player) => occupiesSpot(player));
    const found = onMain ? same.find((player) => occupiesSpot(player)) : same[0];
    // v314: en espera, si se marcó «a confirmar» después, la ficha también lo muestra.
    const hold = onMain ? isPendingHold(found) : (found?.tentative === true && found?.noPlay !== true);
    return {
      state: hold ? 'pendiente' : (onMain ? 'anotado' : 'espera'),
      label: hold ? PENDING_HOLD_LABEL : (onMain ? 'Anotado' : 'En espera'),
      willWait: !onMain,
      spots,
      existing: true,
      tentative: hold,
      playerId: found?.id || null,
    };
  }
  if (spots === 0) {
    return { state: 'lleno', label: 'Completo · va a la espera', willWait: true, spots: 0, existing: false, playerId: null };
  }
  const label = spots === 1 ? 'Queda 1' : `Quedan ${spots}`;
  return { state: 'libre', label, willWait: false, spots, existing: false, playerId: null };
}

/**
 * Ids que siguen elegidos para anotar.
 * Si el partido ya no está en la lista, se suelta.
 * Si ya está anotado, el casillero queda trabado aparte y sale de la selección.
 * Si se llenó, se queda: al anotar va a la espera.
 */
export function keptSignupIds(selected, rows) {
  const byId = new Map((rows || []).map((row) => [row.id, row]));
  const keep = [];
  const seen = new Set();
  for (const id of selected || []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const row = byId.get(id);
    if (!row || row.existing) continue;
    keep.push(id);
  }
  return keep;
}

/** v300: texto cuando otro partido a la misma hora ya tiene a la persona (o está tildado). */
export const SAME_TIME_TEXT = 'A esa hora ya está anotado';

/**
 * v300: una persona no se anota en dos partidos a la MISMA fecha y hora.
 * rows: { id, match, state } de los partidos que ve quien mira; selected: ids tildados.
 * Si en ese horario ya está anotada (titular o pendiente de confirmación) o ya hay uno tildado,
 * los demás de ese horario quedan trabados. La espera no cuenta (como en overlapConflict).
 * Devuelve { locked: Set de ids trabados, drop: Set de ids tildados que sobran }.
 */
export function sameTimeLocks(rows, selected) {
  const picked = selected instanceof Set ? selected : new Set(selected || []);
  const groups = new Map();
  for (const row of rows || []) {
    const at = matchStart(row?.match);
    if (!Number.isFinite(at)) continue;
    if (!groups.has(at)) groups.set(at, []);
    groups.get(at).push(row);
  }
  const locked = new Set();
  const drop = new Set();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const taken = group.some((row) => row.state?.existing && row.state.state !== 'espera');
    const open = group.filter((row) => !row.state?.existing);
    const first = taken ? null : open.find((row) => picked.has(row.id));
    for (const row of open) {
      if (first && row.id === first.id) continue;
      if (taken || first) locked.add(row.id);
      if (picked.has(row.id)) drop.add(row.id);
    }
  }
  return { locked, drop };
}

export function noteWhen(note, matches) {
  const match = (matches || []).find((m) => m.id === note?.matchId);
  return whenLabel(match || { date: note?.matchDate, time: note?.matchTime });
}

/**
 * v252: qué muestra un link #/jugador/{id} con sesión.
 * profile: la ficha (es suya, o vino desde un partido). signup: Autoservicio de esa ficha.
 * loading: Jugadores todavía no llegó; no se sabe si la ficha existe, así que «Cargando…»
 * en vez de «NO TENÉS ACCESO» un instante. denied: Jugadores ya llegó y la ficha no está.
 */
export function playerLinkView({ person = null, held = false, fromMatch = false, rosterReady = true } = {}) {
  if (fromMatch || (person && held)) return 'profile';
  if (person) return 'signup';
  return rosterReady === false ? 'loading' : 'denied';
}
