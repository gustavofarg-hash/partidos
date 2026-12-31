// Totales para la pestaña Estadísticas. Puro: no lee Firebase.
// Un partido cancelado no suma plata ni cupo. La espera no debe.
import { dayCompensation, matchAdders, matchCompensation, playerNeedsPayState } from './compensate.js';
import { capitalize, labelDate, todayISO } from './dates.js';
import { groupByInviter } from './guests.js';
import { monthKeyOf, monthLabel } from './ledger.js';
import { sameOrganizer, sameOrganizerIdentity, UNSPECIFIED } from './organizers.js';
import { formatARS, isFreePlay, paymentParts, paymentShares, roundARS } from './payments.js';
import { priceOfMatch, promoForPlayer } from './prices.js';
import { matchAlreadyPlayed, signupOrganizer, startsAtOf } from './profile.js';
import { foldText, personKey, playerMatchesPerson } from './roster.js';
import { signedUpAutoMark } from './self-signup.js';
import { courtLabel, matchCapacity, venueLabel } from './venues.js';
import { rosterSplit } from './waiting.js';

/**
 * v251: cuánto dura un partido para Estadísticas. No hay hora de fin guardada:
 * el partido de hoy se da por terminado esta cantidad de tiempo después del saque.
 */
export const MATCH_LENGTH_MS = 60 * 60 * 1000;

/**
 * v251: hoy entra en Estadísticas (Día, Mes y Año) sin esperar al cambio de día
 * cuando terminó el último partido no cancelado de hoy y además:
 * - con más de un organizador (hay botón de compensación): ya está guardado el
 *   cálculo de compensación del día (compensations/{fecha}). Si después «cambió»,
 *   vale lo guardado hasta Recalcular, igual que los días anteriores;
 * - con un solo organizador: todos los jugadores del día (sin la espera) tienen
 *   cargado cómo pagan (efectivo, transferencia, crédito, transfiere después o gratis).
 * Si todos los partidos de hoy están cancelados, hoy entra enseguida (suma
 * «cancelados» como cualquier día). `matches`: los de hoy de todos los organizadores. Puro.
 */
export function todayStatsReady({ matches, players, multi = false, saved = null, now = Date.now(), length = MATCH_LENGTH_MS } = {}) {
  const today = todayISO(new Date(now));
  const ofToday = (matches || []).filter((match) => match?.id && match.date === today);
  if (!ofToday.length) return false;
  const active = ofToday.filter((match) => match.cancelled !== true);
  // Todos cancelados: no hay nada que jugar ni cobrar, entra ya y suma «cancelados»
  // como los días anteriores.
  if (!active.length) return true;
  const starts = active.map((match) => startsAtOf(match));
  if (starts.some((start) => !Number.isFinite(start))) return false;
  const lastEnd = Math.max(...starts) + length;
  if (now < lastEnd) return false;
  if (multi) return Array.isArray(saved?.rows);
  const ids = new Set(active.map((match) => match.id));
  return !(players || []).some((player) => player && ids.has(player.matchId) && player.waiting !== true && playerNeedsPayState(player));
}

/** v251: cuándo termina el último partido de hoy (ms) o NaN si no hay. */
export function todayLastEnd(matches, now = Date.now(), length = MATCH_LENGTH_MS) {
  const today = todayISO(new Date(now));
  const starts = (matches || []).filter((match) => match?.date === today && match.cancelled !== true).map((match) => startsAtOf(match)).filter(Number.isFinite);
  return starts.length ? Math.max(...starts) + length : NaN;
}

/** Ya pasó, o es hoy y hoy ya entra (v251). */
function countsForStats(match, now, todayCounts) {
  if (matchAlreadyPlayed(match, now)) return true;
  return todayCounts === true && match?.date === todayISO(new Date(now));
}

const METHOD_LABEL = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  credit: 'Crédito',
  received: 'Cobrado',
  pending: 'Transfiere después',
};

function organizerName(name) {
  const text = String(name || '').trim();
  return text || UNSPECIFIED;
}

function priceDue(player, { players, matches, prices, roster }) {
  if (!player || player.waiting === true || isFreePlay(player)) return 0;
  const match = (matches || []).find((item) => item.id === player.matchId);
  if (!match || match.cancelled === true) return 0;
  const promo = promoForPlayer({ player, players, matches, prices, roster });
  const due = promo ? Number(promo.share) : priceOfMatch(match, prices);
  return Number.isFinite(due) ? due : 0;
}

function bump(map, key, amount) {
  map.set(key, roundARS((map.get(key) || 0) + amount));
}

function methodRows(map) {
  const order = ['cash', 'transfer', 'credit', 'received', 'pending'];
  return [...map.entries()]
    .map(([kind, amount]) => ({ kind, label: METHOD_LABEL[kind] || kind, amount }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.amount - a.amount);
}

function organizerRows(map) {
  return [...map.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'));
}

/** Goles cargados en esas filas. tracked es false si nadie tiene el campo. */
export function countedGoals(players) {
  let goals = 0;
  let tracked = false;
  for (const player of players || []) {
    if (!Number.isInteger(player?.goals)) continue;
    tracked = true;
    if (player.goals > 0) goals += player.goals;
  }
  return { tracked, goals };
}

/**
 * Un partido: quién estuvo, cuánto correspondía y cuánto se cobró.
 * expected es el precio (o la parte de la promo). collected no incluye
 * «Transfiere después».
 */
export function matchTake({ match, players, matches, prices } = {}) {
  const rows = (players || []).filter((player) => player && match?.id && player.matchId === match.id);
  const keys = new Set();
  let main = 0;
  let waiting = 0;
  let noShows = 0;
  let expected = 0;
  let collected = 0;
  let pending = 0;
  const byMethod = new Map();
  const byOrganizer = new Map();
  const all = matches || (match ? [match] : []);
  for (const player of rows) {
    const key = personKey(player, players) || (player.id ? `id:${player.id}` : '');
    if (key) keys.add(key);
    if (player.waiting === true) waiting += 1;
    else if (player.noPlay !== true) main += 1;
    if (player.confirmed === 'no') noShows += 1;
    if (match?.cancelled === true || player.waiting === true) continue;
    expected = roundARS(expected + priceDue(player, { players, matches: all, prices }));
    const parts = paymentParts(player);
    collected = roundARS(collected + parts.received);
    pending = roundARS(pending + parts.pending);
    for (const share of paymentShares(player)) {
      if (!(share.amount > 0)) continue;
      bump(byMethod, share.kind, share.amount);
      if (share.kind !== 'pending') bump(byOrganizer, organizerName(share.name), share.amount);
    }
  }
  const goals = countedGoals(rows);
  return {
    main,
    waiting,
    noShows,
    goals: goals.goals,
    goalsTracked: goals.tracked,
    players: keys.size,
    playerKeys: [...keys],
    expected,
    collected,
    pending,
    byMethod: methodRows(byMethod),
    byOrganizer: organizerRows(byOrganizer),
  };
}

/**
 * La misma ficha, pero la plata es solo la de quien está logueado:
 * lo que le pagaron y lo que correspondía a quienes se anotaron con él.
 * No arma el desglose por organizador.
 */
export function organizerViewTake({ match, players, matches, prices, who } = {}) {
  const take = matchTake({ match, players, matches, prices });
  const name = String(who?.name || '').trim();
  const uid = String(who?.uid || '').trim();
  if (!name && !uid) return { ...take, byOrganizer: [] };
  const rows = (players || []).filter((player) => player && match?.id && player.matchId === match.id);
  const all = matches || (match ? [match] : []);
  let expected = 0;
  let collected = 0;
  let pending = 0;
  const byMethod = new Map();
  if (match?.cancelled !== true) {
    for (const player of rows) {
      if (player.waiting === true) continue;
      if (signupIsMine(player, who)) expected = roundARS(expected + priceDue(player, { players, matches: all, prices }));
      for (const share of paymentShares(player)) {
        if (!(share.amount > 0) || !sameOrganizerIdentity(share.name, who)) continue;
        if (share.kind === 'pending') pending = roundARS(pending + share.amount);
        else {
          collected = roundARS(collected + share.amount);
          bump(byMethod, share.kind, share.amount);
        }
      }
    }
  }
  return {
    ...take,
    expected,
    collected,
    pending,
    byMethod: methodRows(byMethod),
    byOrganizer: [],
  };
}

/**
 * Se anotó con esta persona.
 * Si hay nombre, manda el nombre: en un backup importado en /prueba/ el uid
 * de todos puede haber quedado en el de quien importó, y el nombre no.
 * Sin nombre, manda el uid. Sin uid, el nombre de quien lo agregó.
 */
function signupIsMine(player, who) {
  const named = String(player?.signedUpWithName || '').trim();
  const whoName = String(who?.name || '').trim();
  if (named && whoName) return sameOrganizerIdentity(named, who);
  const uid = String(who?.uid || '').trim();
  const signed = signupOrganizerUid(player);
  if (uid && signed) return signed === uid;
  return sameOrganizerIdentity(player?.addedBy, who);
}

/**
 * Un lugar que él anotó y que tiene plata paga o adeudada.
 * La espera y el juega gratis no entran. «No jugó pero pagó» y quien
 * pagó y después se bajó sí: el lugar sigue contando.
 * Con promo, due es la parte de ese partido, no el total del día.
 */
function signedSpot(player, ctx) {
  if (!player || player.waiting === true || isFreePlay(player)) return null;
  const due = priceDue(player, ctx);
  const parts = paymentParts(player);
  const recorded = roundARS((parts.received || 0) + (parts.pending || 0));
  if (!(due > 0) && !(recorded > 0)) return null;
  const promo = promoForPlayer({ player, players: ctx.players, matches: ctx.matches, prices: ctx.prices, roster: ctx.roster });
  const grouped = !!(promo && !promo.special && promo.count >= 2);
  const match = (ctx.matches || []).find((item) => item.id === player.matchId);
  const person = personKey(player, ctx.players) || player.id || '';
  return {
    due: due > 0 ? due : 0,
    recorded,
    promo: grouped,
    total: grouped ? Number(promo.total) || 0 : 0,
    group: grouped ? `promo:${person}|${match?.date || ''}` : `spot:${player.id || person}`,
  };
}

function emptyPeriod(key, grain) {
  return {
    key,
    label: grain === 'year' ? String(key) : monthLabel(key),
    matches: 0,
    cancelled: 0,
    playerKeys: new Set(),
    spotGroups: new Map(),
    expected: 0,
    collected: 0,
    pending: 0,
    byMethod: new Map(),
    byOrganizer: new Map(),
  };
}

/** Nombre igual, o el apodo corto (Gus / Gustavo). «Gustavo López» no es Gustavo. */
function sameSignupName(a, b) {
  if (sameOrganizer(a, b)) return true;
  const ln = foldText(a);
  const rn = foldText(b);
  if (ln.length < 3 || rn.length < 3) return false;
  const [short, long] = ln.length <= rn.length ? [ln, rn] : [rn, ln];
  if (long.includes(' ')) return false;
  return long.startsWith(short);
}

/**
 * Se anotó con esta persona en el detalle del día.
 * Si hay nombre, tiene que ser él (no alcanza un apellido que empiece igual).
 * Si no hay nombre, manda el uid.
 */
function signedUpBy(player, who) {
  const named = String(player?.signedUpWithName || '').trim();
  const whoName = String(who?.name || '').trim();
  if (named && whoName) return sameSignupName(named, whoName);
  const uid = String(who?.uid || '').trim();
  const signed = signupOrganizerUid(player);
  if (uid && signed) return signed === uid;
  const added = String(player?.addedBy || '').trim();
  return !!(added && whoName && sameSignupName(added, whoName));
}

/** La lista que se ve en el partido: sin espera, sin «No jugó», y solo hasta el cupo. */
export function playingList(players, match) {
  if (!match?.id) return [];
  const mine = (players || []).filter((player) => player && player.matchId === match.id && player.noPlay !== true && player.waiting !== true);
  const ordered = groupByInviter(rosterSplit(mine).main, mine);
  const cap = matchCapacity(match);
  return cap > 0 ? ordered.slice(0, cap) : ordered;
}

function hasPaid(player) {
  const parts = paymentParts(player);
  return (parts.received || 0) + (parts.pending || 0) > 0;
}

/**
 * Quien entra en la plata del partido: los del cupo, más «No jugó pero pagó»
 * si dejó plata (también Transfiere después). La espera no entra.
 */
export function countedForMoney(players, match) {
  const list = playingList(players, match);
  const extra = (players || []).filter((player) => player && player.matchId === match?.id && player.noPlay === true && player.waiting !== true && hasPaid(player));
  return [...list, ...extra];
}

/**
 * Lo que anotó y lo que pagaron en un día, partido por partido.
 * Entran los del cupo que se anotaron con él, y también «No jugó pero pagó»
 * si dejó plata. El tope del partido es el cupo más esos lugares.
 * Pagaron es lo que pusieron, lo cobre quien lo cobre, incluido Transfiere después.
 * La espera no entra. Un cancelado no entra.
 */
export function daySignupSummary({ matches, players, prices, who } = {}) {
  const person = who && typeof who === 'object' ? who : null;
  const ordered = (matches || [])
    .filter((match) => match?.id && match.cancelled !== true)
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')) || String(a.id).localeCompare(String(b.id)));
  const rows = [];
  let spots = 0;
  let paid = 0;
  for (const match of ordered) {
    let matchSpots = 0;
    let matchPaid = 0;
    for (const player of countedForMoney(players, match)) {
      if (!person || !signedUpBy(player, person)) continue;
      matchSpots += 1;
      const parts = paymentParts(player);
      matchPaid = roundARS(matchPaid + (parts.received || 0) + (parts.pending || 0));
    }
    spots += matchSpots;
    paid = roundARS(paid + matchPaid);
    rows.push({ id: match.id, time: match.time || '--:--', spots: matchSpots, paid: matchPaid });
  }
  return { spots, paid, matches: rows };
}

function signedMoney(groups) {
  let count = 0;
  let amount = 0;
  for (const group of groups.values()) {
    count += group.count;
    const raw = Math.max(group.due, group.recorded);
    const money = group.promo && group.total > 0 ? Math.min(raw, group.total) : raw;
    amount = roundARS(amount + money);
  }
  return { count, amount };
}

/**
 * Mes o año. Los partidos son los que organiza quien está logueado, ya jugados
 * (el mismo corte que el historial) y sin cancelados. Hoy entra solo con
 * todayCounts (v251, ver todayStatsReady); los que faltan no entran. Los jugadores son los lugares que anotó él y que tienen plata paga o
 * adeudada. El monto es esa plata, sin importar quién la cobró.
 * Sin `who`, sigue el total del partido: gente distinta y lo cobrado.
 */
export function periodBuckets({ matches, players, prices, grain = 'month', who, staff, now = Date.now(), todayCounts = false } = {}) {
  const person = who && typeof who === 'object' ? who : null;
  const buckets = new Map();
  const source = matches || [];
  const visible = person ? source.filter((match) => matchOrganizedBy(match, staff, person)) : source;
  const spotCtx = { players, matches: source, prices };
  for (const match of visible) {
    if (!match?.id || !/^\d{4}-\d{2}-\d{2}$/.test(match.date || '')) continue;
    if (!countsForStats(match, now, todayCounts)) continue;
    const key = grain === 'year' ? match.date.slice(0, 4) : monthKeyOf(match.date);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, emptyPeriod(key, grain));
    const bucket = buckets.get(key);
    if (match.cancelled === true) {
      bucket.cancelled += 1;
      continue;
    }
    bucket.matches += 1;
    const take = person
      ? organizerViewTake({ match, players, matches: source, prices, who: person })
      : matchTake({ match, players, matches: source, prices });
    for (const item of take.playerKeys) bucket.playerKeys.add(item);
    bucket.expected = roundARS(bucket.expected + take.expected);
    bucket.collected = roundARS(bucket.collected + take.collected);
    bucket.pending = roundARS(bucket.pending + take.pending);
    for (const row of take.byMethod) bump(bucket.byMethod, row.kind, row.amount);
    for (const row of take.byOrganizer) bump(bucket.byOrganizer, row.name, row.amount);
    if (!person) continue;
    for (const player of players || []) {
      if (player?.matchId !== match.id || !signupIsMine(player, person)) continue;
      const spot = signedSpot(player, spotCtx);
      if (!spot) continue;
      const group = bucket.spotGroups.get(spot.group) || { promo: spot.promo, total: spot.total, due: 0, recorded: 0, count: 0 };
      group.count += 1;
      group.due = roundARS(group.due + spot.due);
      group.recorded = roundARS(group.recorded + spot.recorded);
      bucket.spotGroups.set(spot.group, group);
    }
  }
  return [...buckets.values()]
    .sort((a, b) => b.key.localeCompare(a.key))
    .map((bucket) => {
      const signed = person ? signedMoney(bucket.spotGroups) : null;
      return {
        key: bucket.key,
        label: bucket.label,
        matches: bucket.matches,
        cancelled: bucket.cancelled,
        players: signed ? signed.count : bucket.playerKeys.size,
        signedAmount: signed ? signed.amount : bucket.collected,
        expected: bucket.expected,
        collected: bucket.collected,
        pending: bucket.pending,
        byMethod: methodRows(bucket.byMethod),
        byOrganizer: organizerRows(bucket.byOrganizer),
      };
    });
}

function isThisOrganizer(person, who) {
  if (!person) return false;
  return sameOrganizerIdentity(person, who);
}

function activeDayMatches(matches) {
  return (matches || []).filter((match) => match && match.cancelled !== true);
}

function namedAdders(match) {
  const raw = Array.isArray(match?.adderNames) ? match.adderNames : [];
  const names = [];
  for (const item of raw) {
    const name = typeof item === 'string' ? item : item?.name;
    const text = String(name || '').trim();
    if (text && !names.some((have) => sameOrganizerIdentity(have, text))) names.push(text);
  }
  return names;
}

function nameUid(name) {
  const slug = String(name || '').trim().toLowerCase().replace(/\s+/g, '-');
  return slug ? `name:${slug}` : '';
}

function personByName(staff, name) {
  return (staff || []).find((user) => user?.uid && sameOrganizerIdentity(user, { name })) || null;
}

/** Nombres que organizan ese día aunque su cuenta no esté en la lista. */
function namedOrganizers(matches, players) {
  const names = [];
  const add = (name) => {
    const text = String(name || '').trim();
    if (!text || text === UNSPECIFIED || names.some((have) => sameOrganizerIdentity(have, text))) return;
    names.push(text);
  };
  const ids = new Set();
  for (const match of matches || []) {
    if (!match || match.cancelled === true) continue;
    ids.add(match.id);
    for (const name of namedAdders(match)) add(name);
    add(match.createdBy);
  }
  for (const player of players || []) {
    if (!player || !ids.has(player.matchId) || player.waiting === true) continue;
    add(player.signedUpWithName);
    if (!player.signedUpWith && !player.signedUpWithName) add(player.addedBy);
  }
  return names;
}

function staffForShare(staff, matches, players) {
  const people = (staff || [])
    .filter((user) => user?.uid && user.active !== false)
    .map((user) => ({ uid: user.uid, name: user.name || '', active: true }));
  for (const name of namedOrganizers(matches, players)) {
    if (personByName(people, name)) continue;
    const uid = nameUid(name);
    if (!uid) continue;
    people.push({ uid, name, active: true });
  }
  return people;
}

/** Si el partido nombra quién anota, esos nombres mandan sobre un uid reescrito. */
function matchForShare(match, staff) {
  const names = namedAdders(match);
  if (!names.length) return match;
  const adders = [];
  for (const name of names) {
    const user = personByName(staff, name);
    const uid = user?.uid || nameUid(name);
    if (uid && !adders.includes(uid)) adders.push(uid);
  }
  if (!adders.length) return match;
  return { ...match, adders, createdByUid: adders[0] };
}

/** Esta persona organiza el partido: puede anotar, igual que en la compensación. */
export function matchOrganizedBy(match, staff, who) {
  const person = who && typeof who === 'object' ? who : { uid: '', name: '' };
  const names = namedAdders(match);
  if (names.length) return names.some((name) => sameOrganizerIdentity(name, person));
  const created = String(match?.createdBy || '').trim();
  const adders = Array.isArray(match?.adders) ? match.adders : [];
  const open = !adders.length || adders.includes('*');
  // Un partido cerrado creado por otro no es de él, aunque el import haya
  // pisado el uid del creador con el de quien cargó el backup.
  if (created && !open && !sameOrganizerIdentity(created, person)) return false;
  if (matchAdders(match, staff).some((adder) => isThisOrganizer(adder, person))) return true;
  return !!(created && sameOrganizerIdentity(created, person));
}

/** Organizadores del día: quienes pueden anotar en algún partido activo. */
function dayOrganizers(matches, staff) {
  const map = new Map();
  for (const match of activeDayMatches(matches)) {
    for (const person of matchAdders(match, staff)) {
      if (person?.uid) map.set(person.uid, person);
    }
  }
  return [...map.values()];
}

/** Lo cobrado del día, el total que usa el cálculo (incluye pendiente). */
function dayCollected(matches, players, staff) {
  let total = 0;
  for (const match of activeDayMatches(matches)) {
    total = roundARS(total + matchCompensation(match, players, staff).total);
  }
  return total;
}

/**
 * Lo que le corresponde a esta persona en el día.
 * Solo entran los partidos de ese día que ya se jugaron (hoy, solo con todayCounts,
 * v251, ver todayStatsReady). Los que faltan no suman. Un cancelado tampoco.
 * Si el día tiene cálculo de compensación guardado, vale su fila de ahí.
 * Si no: un solo organizador, todo lo cobrado. Más de uno: su fila de
 * dayCompensation según el modo de cada partido. En partes iguales entran
 * todos los que pueden anotar en el partido (canAdd), anoten o no.
 * No es la suma de lo que cobraron todos.
 */
export function organizerDayShare({ matches, players, staff, uid, name, who, saved = null, now = Date.now(), todayCounts = false } = {}) {
  const played = (matches || []).filter((match) => countsForStats(match, now, todayCounts));
  const person = who && typeof who === 'object' ? who : { uid: uid || '', name: name || '' };
  if (!played.some((match) => match?.cancelled !== true)) return 0;
  // Con cálculo guardado manda lo guardado: «le corresponden» de su fila.
  if (Array.isArray(saved?.rows)) return savedShare(saved, person);
  const people = staffForShare(staff, played, players);
  const dayMatches = played.map((match) => matchForShare(match, people));
  const organizers = dayOrganizers(dayMatches, people);
  if (organizers.length <= 1) {
    const only = organizers[0];
    if (!isThisOrganizer(only, person)) return 0;
    return dayCollected(dayMatches, players, people);
  }
  const calc = dayCompensation(dayMatches, players, people);
  const id = String(person.uid || '').trim();
  const row = (id && calc.rows.find((item) => item.uid === id))
    || calc.rows.find((item) => isThisOrganizer(item, person))
    || null;
  return roundARS(row?.entitled || 0);
}

/** Lo que le toca según el cálculo de compensación guardado. Sin fila, nada. */
export function savedShare(saved, who) {
  const person = who && typeof who === 'object' ? who : { uid: '', name: '' };
  const rows = Array.isArray(saved?.rows) ? saved.rows : [];
  const id = String(person.uid || '').trim();
  const row = (id && rows.find((item) => item?.uid === id))
    || rows.find((item) => item && isThisOrganizer(item, person))
    || null;
  return roundARS(Number(row?.entitled) || 0);
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Fechas con un documento de compensación. El partido terminado, solo, no alcanza. */
export function compensationDoneDates(compensations) {
  const dates = new Set();
  for (const row of compensations || []) {
    const date = String(row?.date || row?.id || '');
    if (ISO_DAY.test(date)) dates.add(date);
  }
  return dates;
}

/**
 * Día: del 1 de este mes hasta ayer. Solo días con documento de compensación.
 * Lo usa quien todavía mira el cálculo guardado. La lista de Estadísticas
 * ya no pasa por acá: muestra los partidos jugados aunque no haya cálculo.
 */
export function currentMonthDiaDates({ today, done } = {}) {
  if (!ISO_DAY.test(today || '')) return [];
  const set = done instanceof Set ? done : compensationDoneDates(done);
  const monthStart = `${today.slice(0, 7)}-01`;
  return [...set].filter((date) => date >= monthStart && date <= today).sort((a, b) => b.localeCompare(a));
}

/**
 * Estadísticas > Día: todos los partidos ya jugados de este mes, no cancelados,
 * en los que organiza quien está logueado. No hace falta un cálculo guardado.
 * Hoy entra solo con todayCounts (v251, ver todayStatsReady). Gus y Gustavo son el mismo organizador.
 */
export function diaDatesForOrganizer({ today, matches, staff, who, todayCounts = false } = {}) {
  const person = who && typeof who === 'object' ? who : { uid: '', name: '' };
  if (!ISO_DAY.test(today || '')) return [];
  const monthStart = `${today.slice(0, 7)}-01`;
  const dates = new Set();
  for (const match of matches || []) {
    const date = String(match?.date || '');
    if (!ISO_DAY.test(date) || date < monthStart || date > today || (date === today && todayCounts !== true)) continue;
    if (match.cancelled === true) continue;
    if (!matchOrganizedBy(match, staff, person)) continue;
    dates.add(date);
  }
  return [...dates].sort((a, b) => b.localeCompare(a));
}

/** Con quién se anotó. Si no hay uid, vale quien lo agregó. */
export function signupOrganizerUid(player) {
  const signed = String(player?.signedUpWith || '').trim();
  if (signed) return signed;
  return String(player?.addedByUid || '').trim();
}

/** Lo cobrado de verdad: efectivo, transferencia y crédito. Transfiere después no entra. */
function paidReceived(player) {
  if (!player || player.waiting === true || isFreePlay(player)) return 0;
  return roundARS(paymentParts(player).received || 0);
}

function matchVenueText(match, venues) {
  return [venueLabel(match, venues), courtLabel(match)].filter(Boolean).join(' · ');
}

function monthDetailWhen(match) {
  if (!match?.date) return '';
  const time = match.time ? ` · ${match.time}` : '';
  return `${capitalize(labelDate(match.date))}${time}`;
}

function signupDisplayName(player, staff) {
  const who = signupOrganizer(player);
  if (who.name) return who.name;
  if (who.uid) {
    const hit = (staff || []).find((row) => row?.uid === who.uid);
    const name = String(hit?.name || '').trim();
    if (name) return name;
  }
  return '';
}

/** Pagó / No pagó / Transfiere después / Juega gratis. */
export function monthDetailPaid(player) {
  if (isFreePlay(player)) return { kind: 'free', text: 'Juega gratis', amount: 0 };
  const received = paidReceived(player);
  if (received > 0) return { kind: 'paid', text: 'Pagó', amount: received };
  const pending = paymentParts(player).pending || 0;
  if (pending > 0) return { kind: 'pending', text: 'Transfiere después', amount: 0 };
  return { kind: 'unpaid', text: 'No pagó', amount: 0 };
}

function monthKeyFrom(value) {
  return monthKeyOf(value) || (/^\d{4}-\d{2}$/.test(String(value || '')) ? String(value) : '');
}

/**
 * Partidos que esa persona ya jugó, no cancelados, en los que el organizador
 * logueado participó (puede anotar). No exige que se haya anotado con él ni
 * que haya pagado. El monto es lo cobrado si pagó; si no, el precio (o $0 si
 * juega gratis). No entran espera, «No jugó» ni «No juega». Un partido se
 * cuenta una sola vez.
 */
export function playerOrganizerMatchRows({
  person, players, matches, prices, venues, staff = [], who, now = Date.now(),
} = {}) {
  if (!person) return [];
  const visible = (matches || []).filter((match) => match?.id && ISO_DAY.test(match.date || ''));
  const ctx = { players, matches, prices };
  const byMatch = new Map();
  for (const player of players || []) {
    if (!playerMatchesPerson(player, person)) continue;
    if (player.waiting === true || player.noPlay === true || player.confirmed === 'no') continue;
    const match = visible.find((item) => item.id === player.matchId);
    if (!match || match.cancelled === true || !matchAlreadyPlayed(match, now)) continue;
    if (!matchOrganizedBy(match, staff, who)) continue;
    if (byMatch.has(match.id)) continue;
    const paid = monthDetailPaid(player);
    const due = priceDue(player, ctx);
    const promo = promoForPlayer({ player, players, matches, prices, roster: ctx.roster });
    const amount = paid.kind === 'paid' ? paid.amount : due;
    const display = signupDisplayName(player, staff) || UNSPECIFIED;
    byMatch.set(match.id, {
      matchId: match.id,
      date: match.date,
      time: match.time || '',
      startsAt: startsAtOf(match),
      when: monthDetailWhen(match),
      venue: matchVenueText(match, venues),
      amount,
      amountText: formatARS(amount),
      paid: paid.kind === 'paid',
      paidKind: paid.kind,
      paidText: paid.text,
      organizerName: display,
      auto: player.selfSignup === true,
      addedLabel: `Anotó: ${display}${signedUpAutoMark(player)}`,
      promo: promo && (!promo.special || promo.ownSpecial) ? promo.label : '',
      specialPromo: !!promo?.ownSpecial,
    });
  }
  return [...byMatch.values()].sort((a, b) => b.startsAt - a.startsAt || String(b.matchId).localeCompare(String(a.matchId)));
}

/** Detalle de un mes en Caja > Jugador. Mismas filas que el resumen de ese mes. */
export function playerOrganizerMonthDetails(opts = {}) {
  const key = monthKeyFrom(opts.month);
  if (!key) return [];
  return playerOrganizerMatchRows(opts).filter((row) => monthKeyOf(row.date) === key);
}

/**
 * Mes a mes, los partidos que esa persona ya jugó en los que el organizador
 * logueado participó, los haya pagado o no. El total es la suma de los montos
 * del detalle: lo cobrado si pagó, el precio si no, $0 si juega gratis.
 * `paid` en cada mes es esa suma (no solo lo cobrado).
 */
export function playerOrganizerMonths({ person, players, matches, who, staff = [], prices, now = Date.now() } = {}) {
  const rows = playerOrganizerMatchRows({ person, players, matches, prices, staff, who, now });
  const months = new Map();
  for (const item of rows) {
    const key = monthKeyOf(item.date);
    if (!key) continue;
    const row = months.get(key) || { key, label: monthLabel(key), matches: 0, paid: 0 };
    row.matches += 1;
    row.paid = roundARS(row.paid + (Number(item.amount) || 0));
    months.set(key, row);
  }
  return [...months.values()].sort((a, b) => b.key.localeCompare(a.key));
}

/**
 * Lo que le corresponde al organizador en cada mes (o año).
 * Cada día usa organizerDayShare, o sea el mismo cálculo de la hoja, y solo
 * con los partidos de ese día que ya se jugaron.
 * Un día con varios partidos entra una sola vez. Uno con un solo
 * organizador suma lo que esa función le asigna.
 * Mes y Año suman los días ya jugados; un día con cálculo guardado usa lo guardado.
 */
export function organizerShareByPeriod({ matches, players, staff, uid, name, who, grain = 'month', savedFor = null, now = Date.now(), todayCounts = false } = {}) {
  const byDay = new Map();
  for (const match of matches || []) {
    if (!match?.id || !/^\d{4}-\d{2}-\d{2}$/.test(match.date || '')) continue;
    if (!byDay.has(match.date)) byDay.set(match.date, []);
    byDay.get(match.date).push(match);
  }
  const totals = new Map();
  for (const [date, dayMatches] of byDay) {
    const key = grain === 'year' ? date.slice(0, 4) : monthKeyOf(date);
    if (!key) continue;
    const saved = typeof savedFor === 'function' ? savedFor(date) : null;
    const share = organizerDayShare({ matches: dayMatches, players, staff, uid, name, who, saved, now, todayCounts });
    totals.set(key, roundARS((totals.get(key) || 0) + share));
  }
  return totals;
}
