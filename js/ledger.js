// Totales de pagos y de "Agregó", por jugador y por organizador.
// Puro: las pruebas no necesitan Firebase. Un pago sin receivedBy cuenta como "Sin especificar".
import { MESES_CORTOS, numericDate, shortHour, todayISO, toEpoch } from './dates.js';
import { formatARS, isFreePlay, paymentParts, paymentShares, roundARS } from './payments.js';
import { matchById, priceOfMatch, promoForPlayer } from './prices.js';
import { dayMoneyReady } from './roster-load.js';
import { UNSPECIFIED, sameOrganizerIdentity } from './organizers.js';
import { foldText, isNamedGuest, personKey, personKeyOf, personKeys, personKeysOf, phoneIdentity, playerMatchesPerson, rowsOfPerson, sharePersonKey } from './roster.js';
export function receiverLabel(player) {
  const name = String(player?.receivedBy || '').trim();
  return name || UNSPECIFIED;
}

export function addedByLabel(player) {
  const name = String(player?.addedBy || '').trim();
  return name || UNSPECIFIED;
}

export function monthKeyOf(date) {
  return /^\d{4}-\d{2}/.test(date || '') ? String(date).slice(0, 7) : '';
}

/** "Oct 2026" a partir de "2026-10". */
export function monthLabel(key) {
  const y = String(key).slice(0, 4);
  const m = Number(String(key).slice(5, 7));
  const short = MESES_CORTOS[m - 1] || '';
  const nice = short ? short.charAt(0) + short.slice(1).toLowerCase() : String(key);
  return y ? `${nice} ${y}` : String(key);
}

function wants(label, organizer) {
  if (!organizer) return true;
  if (organizer === UNSPECIFIED) return label === UNSPECIFIED;
  return sameOrganizerIdentity(label, organizer);
}

function shareLabel(name) {
  const text = String(name || '').trim();
  return text || UNSPECIFIED;
}

function receivedShares(player) {
  return paymentShares(player).filter((share) => share.kind !== 'pending' && share.amount > 0);
}

function pendingShareList(player) {
  return paymentShares(player).filter((share) => share.kind === 'pending' && share.amount > 0);
}

function ofPerson({ phone, phoneKey, rosterId, name }, players) {
  const person = { id: rosterId || '', phone: phone || '', phoneKey: phoneKey || '', name: name || '' };
  if (!person.phone && !person.phoneKey && !person.id && !person.name) return [];
  return (players || []).filter((player) => playerMatchesPerson(player, person));
}

function summaryKey(player, roster, players) {
  const phone = phoneIdentity(player);
  if (phone) return `p:${phone}`;
  if (player?.rosterId) return `r:${player.rosterId}`;
  // Invitado sin teléfono ni ficha: quien lo invita + su nombre, no cualquiera con ese nombre.
  if (isNamedGuest(player)) return personKey(player, players) || `id:${player?.id || ''}`;
  const named = (roster || []).filter((person) => !phoneIdentity(person) && foldText(person.name) === foldText(player?.name) && person.id);
  if (named.length === 1) return `r:${named[0].id}`;
  const name = foldText(player?.name);
  return name ? `n:${name}` : `id:${player?.id || ''}`;
}

function matchOf(player, matches) {
  return (matches || []).find((match) => match.id === player.matchId) || null;
}

/**
 * Plata cobrada a esta persona, pasados y futuros.
 * La lista de espera no paga: no entra. organizer filtra por quien cobró.
 */
function heldCreditByOrganizer(credits, personKeys) {
  const keys = new Set((personKeys || []).map((key) => String(key || '').trim()).filter(Boolean));
  const by = new Map();
  for (const row of credits || []) {
    const key = String(row?.personKey || '').trim();
    if (!keys.has(key)) continue;
    const amount = roundARS(row?.amount);
    if (!(amount > 0)) continue;
    const who = String(row?.organizerName || '').trim() || UNSPECIFIED;
    by.set(who, roundARS((by.get(who) || 0) + amount));
  }
  return [...by.entries()].map(([name, amount]) => ({ name, amount }));
}

export function paymentLedger({ phone, phoneKey, rosterId, name, players, matches, organizer = null, credits = null, creditKeys = null }) {
  const months = new Map();
  const by = new Map();
  let total = 0;
  let count = 0;
  for (const player of ofPerson({ phone, phoneKey, rosterId, name }, players)) {
    if (player.waiting === true || player.paid !== true) continue;
    const included = receivedShares(player).filter((share) => wants(shareLabel(share.name), organizer));
    if (!included.length) continue;
    const amount = included.reduce((sum, share) => sum + share.amount, 0);
    total += amount;
    count += 1;
    const match = matchOf(player, matches);
    const key = monthKeyOf(match?.date || player.matchDate);
    if (key) months.set(key, (months.get(key) || 0) + amount);
    const seen = new Set();
    for (const share of included) {
      const who = shareLabel(share.name);
      const bucket = by.get(who) || { name: who, amount: 0, count: 0 };
      bucket.amount += share.amount;
      if (!seen.has(who)) bucket.count += 1;
      seen.add(who);
      by.set(who, bucket);
    }
  }
  if (Array.isArray(credits) && Array.isArray(creditKeys)) {
    for (const row of heldCreditByOrganizer(credits, creditKeys)) {
      if (!wants(row.name, organizer)) continue;
      total += row.amount;
      const bucket = by.get(row.name) || { name: row.name, amount: 0, count: 0 };
      bucket.amount += row.amount;
      by.set(row.name, bucket);
    }
  }
  const monthList = [...months.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, amount]) => ({ key, label: monthLabel(key), amount, text: `${monthLabel(key)}: ${formatARS(amount)}` }));
  const byOrganizer = [...by.values()].sort((a, b) => b.amount - a.amount || foldText(a.name).localeCompare(foldText(b.name), 'es'));
  return {
    total,
    count,
    totalText: (count || total > 0) ? `Pagó ${formatARS(total)}` : 'Sin pagos cargados',
    months: monthList,
    byOrganizer,
  };
}

/** Veces que anotaron a esta persona, en la lista principal y en la espera. */
export function signupLedger({ phone, phoneKey, rosterId, name, players, organizer = null }) {
  const by = new Map();
  for (const player of ofPerson({ phone, phoneKey, rosterId, name }, players)) {
    const who = addedByLabel(player);
    if (!wants(who, organizer)) continue;
    by.set(who, (by.get(who) || 0) + 1);
  }
  const byOrganizer = [...by.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || foldText(a.name).localeCompare(foldText(b.name), 'es'));
  return { total: byOrganizer.reduce((sum, row) => sum + row.count, 0), byOrganizer };
}

function bumpName(row, name) {
  if (name && (!row.name || row.name === 'Sin nombre')) row.name = name;
}

/**
 * Resumen de todos: cuánto le pagó cada jugador a cada organizador
 * y cuántas veces lo anotó cada uno. El nombre del plantel gana.
 * Sin teléfono, la fila usa el id del plantel o el nombre.
 */
export function paymentsSummary({ players, roster, organizer = null }) {
  const people = new Map();
  const touch = (key, name) => {
    if (!key) return null;
    if (!people.has(key)) people.set(key, { key, name: name || 'Sin nombre', rosterId: '', fromRoster: false, paid: new Map(), signups: new Map(), pending: 0, pendingBy: new Map() });
    const row = people.get(key);
    bumpName(row, name);
    return row;
  };
  for (const person of roster || []) {
    const phone = phoneIdentity(person);
    const key = phone ? `p:${phone}` : (person.id ? `r:${person.id}` : '');
    const row = touch(key, person.name);
    if (!row) continue;
    row.fromRoster = true;
    if (person.id) row.rosterId = person.id;
    if (person.name) row.name = person.name;
  }
  for (const player of players || []) {
    const row = touch(summaryKey(player, roster, players), player.name);
    if (!row) continue;
    const added = addedByLabel(player);
    if (wants(added, organizer)) row.signups.set(added, (row.signups.get(added) || 0) + 1);
    if (player.waiting === true ) continue;
    if (player.paid === true) {
      const seen = new Set();
      for (const share of receivedShares(player)) {
        const who = shareLabel(share.name);
        if (!wants(who, organizer)) continue;
        const cur = row.paid.get(who) || { name: who, amount: 0, count: 0 };
        cur.amount += share.amount;
        if (!seen.has(who)) cur.count += 1;
        seen.add(who);
        row.paid.set(who, cur);
      }
    }
    for (const share of pendingShareList(player)) {
      const who = shareLabel(share.name);
      if (!wants(who, organizer)) continue;
      row.pending = (row.pending || 0) + share.amount;
      row.pendingBy.set(who, (row.pendingBy.get(who) || 0) + share.amount);
    }
  }
  const list = [];
  for (const row of people.values()) {
    const paid = [...row.paid.values()].sort((a, b) => b.amount - a.amount || foldText(a.name).localeCompare(foldText(b.name), 'es'));
    const signups = [...row.signups.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || foldText(a.name).localeCompare(foldText(b.name), 'es'));
    const pendingBy = [...row.pendingBy.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount || foldText(a.name).localeCompare(foldText(b.name), 'es'));
    if (!paid.length && !signups.length && !(row.pending > 0)) continue;
    list.push({
      key: row.key,
      rosterId: row.rosterId || '',
      name: row.name,
      paid,
      signups,
      pending: row.pending || 0,
      pendingBy,
      paidTotal: paid.reduce((sum, item) => sum + item.amount, 0),
      signupTotal: signups.reduce((sum, item) => sum + item.count, 0),
    });
  }
  list.sort((a, b) => b.paidTotal - a.paidTotal || foldText(a.name).localeCompare(foldText(b.name), 'es'));
  return list;
}

/** Totales de cada organizador: plata cobrada y veces que anotó a alguien.
 * credits, si viene, suma el saldo que ese organizador todavía tiene.
 * Una devolución baja ese saldo, así que baja lo cobrado. El de otro organizador no entra. */
export function organizerTotals(players, credits = null) {
  const map = new Map();
  const bump = (name) => {
    const key = name || UNSPECIFIED;
    if (!map.has(key)) map.set(key, { name: key, collected: 0, added: 0, pending: 0 });
    return map.get(key);
  };
  for (const player of players || []) {
    bump(addedByLabel(player)).added += 1;
    if (player.waiting === true ) continue;
    if (player.paid === true) {
      for (const share of receivedShares(player)) bump(shareLabel(share.name)).collected += share.amount;
    }
    for (const share of pendingShareList(player)) bump(shareLabel(share.name)).pending += share.amount;
  }
  if (Array.isArray(credits)) {
    for (const row of credits) {
      const amount = roundARS(row?.amount);
      if (!(amount > 0)) continue;
      const who = String(row?.organizerName || '').trim() || UNSPECIFIED;
      bump(who).collected += amount;
    }
  }
  return [...map.values()].sort((a, b) => b.collected - a.collected || b.added - a.added || foldText(a.name).localeCompare(foldText(b.name), 'es'));
}

/** Lo que anotó y lo que cobró una persona. El nombre se compara sin acentos. */
export function mineSummary(players, name) {
  let added = 0;
  let amount = 0;
  let pending = 0;
  for (const player of players || []) {
    if (sameOrganizerIdentity(player.addedBy, name)) added += 1;
    if (player.waiting === true ) continue;
    if (player.paid === true) {
      for (const share of receivedShares(player)) if (sameOrganizerIdentity(share.name, name)) amount += share.amount;
    }
    for (const share of pendingShareList(player)) if (sameOrganizerIdentity(share.name, name)) pending += share.amount;
  }
  const pendingText = pending > 0 ? ` · por transferir ${formatARS(pending)}` : '';
  return { added, amount, pending, text: `Anotaste ${added} · Cobraste ${formatARS(amount)}${pendingText}` };
}

/** Jugadores con transferencia prometida y todavía no cobrada. */
export function pendingTransfers({ players, roster, organizer = null }) {
  const people = new Map();
  let total = 0;
  for (const player of players || []) {
    if (player?.waiting === true ) continue;
    const shares = pendingShareList(player).filter((share) => wants(shareLabel(share.name), organizer));
    if (!shares.length) continue;
    const key = summaryKey(player, roster, players);
    if (!people.has(key)) {
      const saved = (roster || []).find((person) => phoneIdentity(person) && phoneIdentity(person) === phoneIdentity(player))
        || (roster || []).find((person) => person.id && person.id === player.rosterId)
        || (isNamedGuest(player) ? null : (roster || []).find((person) => !phoneIdentity(person) && foldText(person.name) === foldText(player.name)));
      people.set(key, { key, name: saved?.name || player.name || 'Sin nombre', amount: 0, by: new Map() });
    }
    const row = people.get(key);
    for (const share of shares) {
      const who = shareLabel(share.name);
      row.amount += share.amount;
      row.by.set(who, (row.by.get(who) || 0) + share.amount);
      total += share.amount;
    }
  }
  const rows = [...people.values()].map((row) => ({
    key: row.key,
    name: row.name,
    amount: row.amount,
    by: [...row.by.entries()].map(([name, amount]) => ({ name, amount })),
  }));
  rows.sort((a, b) => b.amount - a.amount || foldText(a.name).localeCompare(foldText(b.name), 'es'));
  return { total, rows };
}

function organizerOf(organizer) {
  if (typeof organizer === 'string') return { uid: '', name: organizer, token: '' };
  return {
    uid: String(organizer?.uid || '').trim(),
    name: String(organizer?.name || '').trim(),
    token: String(organizer?.token || '').trim(),
  };
}

/**
 * Autoservicio sin organizador: sin uid ni Se anotó con.
 * En esas altas Agregó quedó con el nombre del propio jugador, no de un organizador.
 */
export function orphanSelfSignup(player) {
  return player?.selfSignup === true
    && !String(player?.addedByUid || '').trim()
    && !String(player?.signedUpWith || '').trim()
    && !String(player?.signedUpWithName || '').trim();
}

/**
 * Dueño de un Autoservicio sin organizador: el del token del enlace si se conoce
 * (tokens: Map o { token: { uid, name } }), si no el que creó el partido.
 * Nunca el nombre del jugador. null si no hay forma de saberlo.
 */
export function orphanSelfSignupOwner(player, match = null, tokens = null) {
  if (!orphanSelfSignup(player)) return null;
  const token = String(player?.shareToken || '').trim();
  if (token && tokens) {
    const row = tokens instanceof Map ? tokens.get(token) : tokens[token];
    const uid = String(row?.uid || '').trim();
    if (uid) return { uid, name: String(row?.name || '').trim(), token };
  }
  const creator = String(match?.createdByUid || '').trim();
  return creator ? { uid: creator, name: '', token: '' } : null;
}

/**
 * v300e: el organizador a quien se le anotó el jugador: el destinatario final de su deuda y de su saldo a favor.
 * «Se anotó con»; si falta (jugadores viejos), el que lo agregó; un Autoservicio sin organizador, el dueño del enlace.
 * Devuelve { uid, name }; vacío si la fila no dice (quien llama usa el organizador logueado).
 */
export function anotoOrganizer(player, match = null, tokens = null) {
  if (orphanSelfSignup(player)) {
    const owner = orphanSelfSignupOwner(player, match, tokens);
    return owner ? { uid: owner.uid || '', name: owner.name || '' } : { uid: '', name: '' };
  }
  const uid = String(player?.signedUpWith || '').trim();
  const name = String(player?.signedUpWithName || '').trim();
  if (uid || name) return { uid, name };
  return { uid: String(player?.addedByUid || '').trim(), name: String(player?.addedBy || '').trim() };
}

/** Lo anotó este organizador: el uid con el que entró, o el nombre de Agregó. */
export function addedByOrganizer(player, organizer) {
  const who = organizerOf(organizer);
  if (!who.uid && !who.name) return false;
  if (who.uid && player?.addedByUid && player.addedByUid === who.uid) return true;
  return sameOrganizerIdentity(player?.addedBy, who);
}

/**
 * v329: a quién le va a transferir después, si es un organizador con nombre.
 * '' si no hay «Transfiere después» o no dice a quién (o dice «Sin especificar»).
 */
export function pendingDebtName(player) {
  const share = pendingShareList(player)[0];
  if (!share || !(share.amount > 0)) return '';
  const name = String(share.name || '').trim();
  if (!name || sameOrganizerIdentity(name, UNSPECIFIED)) return '';
  return name;
}

function isCompensatedDay(match, compensatedDates) {
  const date = String(match?.date || '');
  if (!date || !compensatedDates) return false;
  if (compensatedDates instanceof Set) return compensatedDates.has(date);
  if (Array.isArray(compensatedDates)) return compensatedDates.includes(date);
  return false;
}

/**
 * v329: partes de la deuda de este jugador, por dueño.
 * Antes del cálculo de compensación del día, toda la deuda es de «Se anotó con» (signup: true).
 * Con el cálculo ya hecho y «Transfiere después» a otro organizador con nombre, la parte
 * «Transfiere después» (hasta lo que debe) pasa a ese organizador; el resto impago, si lo hay,
 * sigue siendo de «Se anotó con». Sin compensatedDates, igual que antes.
 * Devuelve [{ signup: true, amount }] y/o [{ signup: false, name, amount }].
 */
export function debtPortions(player, match, owed, compensatedDates = null) {
  const total = roundARS(Number(owed) || 0);
  if (!(total > 0)) return [];
  const all = [{ signup: true, amount: total }];
  if (!isCompensatedDay(match, compensatedDates)) return all;
  const name = pendingDebtName(player);
  if (!name) return all;
  // Si «Transfiere después» es al mismo con quien se anotó, no cambia nada.
  if (owesOrganizer(player, { name }, match)) return all;
  const signedName = String(player?.signedUpWithName || '').trim();
  if (signedName && sameOrganizerIdentity(signedName, name)) return all;
  const moved = roundARS(Math.min(total, roundARS(paymentParts(player).pending)));
  if (!(moved > 0)) return all;
  const out = [{ signup: false, name, amount: moved }];
  const rest = roundARS(total - moved);
  if (rest > 0) out.push({ signup: true, amount: rest });
  return out;
}

function portionIsOf(player, portion, organizer, match) {
  if (portion.signup) return owesOrganizer(player, organizer, match);
  const who = organizerOf(organizer);
  if (!who.uid && !who.name) return false;
  return sameOrganizerIdentity(portion.name, who);
}

/**
 * v329: cuánto de lo que debe este jugador (owed) le corresponde a este organizador,
 * con la regla de «Transfiere después» tras la compensación. Sin organizador, todo.
 */
export function debtOwedTo(player, organizer, match, owed, compensatedDates = null) {
  const total = roundARS(Number(owed) || 0);
  if (!organizer) return total > 0 ? total : 0;
  let sum = 0;
  for (const portion of debtPortions(player, match, total, compensatedDates)) {
    if (portionIsOf(player, portion, organizer, match)) sum += portion.amount;
  }
  return roundARS(sum);
}

/**
 * v354: a quién se le debe el «Transfiere después» de este jugador, con la regla de dueño de siempre.
 * Antes del cálculo de compensación del día, es de «Se anotó con». Después, si se transfiere a otro
 * organizador con nombre, esa parte pasa a ese organizador. Devuelve cuánto de lo pendiente es suyo.
 */
export function pendingTransferOwedTo(player, organizer, match, owed, compensatedDates = null) {
  const pending = roundARS(paymentParts(player).pending);
  if (!(pending > 0) || !organizer) return 0;
  // Si lo que debe todavía no se puede calcular (0), la parte pendiente igual define al dueño.
  const debt = roundARS(Number(owed) || 0);
  const portions = debtPortions(player, match, debt > 0 ? debt : pending, compensatedDates);
  const moved = portions.find((portion) => !portion.signup);
  if (moved) return portionIsOf(player, moved, organizer, match) ? roundARS(Math.min(pending, moved.amount)) : 0;
  return owesOrganizer(player, organizer, match) ? pending : 0;
}

/**
 * v329: las partes de una deuda vieja para repartir un sobrante (planRows compara organizerName
 * con quien cobró). Normalmente una; dos si una parte pasó a «Transfiere después» y queda resto.
 */
export function debtOwnerRows(player, match, owed, compensatedDates = null) {
  const signupName = String(player?.signedUpWithName || player?.addedBy || '').trim();
  return debtPortions(player, match, owed, compensatedDates).map((portion) => ({
    owed: portion.amount,
    organizerName: portion.signup ? signupName : portion.name,
  }));
}

/**
 * La deuda es de quien se anotó (Se anotó con).
 * Si ese dato no está (jugadores viejos), queda el de Agregó.
 */
export function owesOrganizer(player, organizer, match = null) {
  const who = organizerOf(organizer);
  if (!who.uid && !who.name) return false;
  if (orphanSelfSignup(player)) {
    // El token del enlace es del organizador que lo compartió.
    const token = String(player?.shareToken || '').trim();
    if (token && who.token) return token === who.token;
    const owner = orphanSelfSignupOwner(player, match);
    return !!(owner && who.uid && owner.uid === who.uid);
  }
  const uid = String(player?.signedUpWith || '').trim();
  const name = String(player?.signedUpWithName || '').trim();
  if (!uid && !name) return addedByOrganizer(player, organizer);
  if (who.uid && uid) return uid === who.uid;
  return !!name && sameOrganizerIdentity(name, who);
}

/**
 * Lo que falta en este partido.
 * Con promo de 2 o 3, el precio de este partido es la parte del día
 * (promoForPlayer), no el precio suelto. Transfiere después no está cobrado.
 * Juega gratis, la lista de espera y un partido cancelado no deben.
 */
export function amountOwed(player, { players, matches, prices, roster, watch, covered, settledDates } = {}) {
  if (!player || player.waiting === true || isFreePlay(player)) return 0;
  const list = Array.isArray(matches) ? matches : [];
  const match = matchById(list, player.matchId);
  if (!match || match.cancelled === true) return 0;
  if (watch instanceof Set && watch.has(match.date)) {
    if (!dayMoneyReady(match.date, list, covered instanceof Set ? covered : new Set(), settledDates instanceof Set ? settledDates : new Set())) return 0;
  }
  const promo = promoForPlayer({ player, players, matches: list, prices, roster });
  const due = promo ? Number(promo.share) : priceOfMatch(match, prices);
  const owed = roundARS(due - paymentParts(player).received);
  return owed > 0 ? owed : 0;
}

/** Lo que falta cobrar en un partido, solo de quien anotó el organizador. */
export function organizerMatchDebt({ match, players, matches, prices, roster, organizer, watch, covered, settledDates, compensatedDates = null }) {
  if (!match || match.cancelled === true) return { total: 0, rows: [] };
  const rows = [];
  for (const player of players || []) {
    if (player.matchId !== match.id) continue;
    // v329: tras la compensación, lo de «Transfiere después» es de quien lo va a cobrar.
    const owed = debtOwedTo(player, organizer, match, amountOwed(player, { players, matches, prices, roster, watch, covered, settledDates }), compensatedDates);
    if (!(owed > 0)) continue;
    rows.push({ id: player.id || '', name: String(player.name || 'Sin nombre'), owed });
  }
  rows.sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name, 'es'));
  const total = roundARS(rows.reduce((sum, row) => sum + row.owed, 0));
  return { total, rows };
}

/**
 * El partido ya se jugó: la fecha y la hora ya pasaron, y no está cancelado.
 * Sin hora, cuenta solo si el día ya pasó.
 */
export function matchDebtCounts(match, now = Date.now()) {
  if (!match?.date || match.cancelled === true) return false;
  const time = String(match.time || '').trim();
  if (!/^\d{1,2}:\d{2}$/.test(time)) return match.date < todayISO(new Date(now));
  const clock = time.length === 4 ? `0${time}` : time;
  const start = toEpoch(match.date, clock);
  return Number.isFinite(start) && start <= now;
}

/**
 * Lo que le falta pagar, partido por partido.
 * Debe el precio del partido menos lo ya cobrado (efectivo + transferencia).
 * Con promo, el precio es la parte de ese día. Transfiere después entra en el resto.
 * Juega gratis, la lista de espera y un partido cancelado no suman.
 * playedOnly: solo partidos ya jugados (para recordar el cobro).
 * beforeDate (v299, 'AAAA-MM-DD'): solo partidos de días anteriores a esa fecha.
 */
export function playerDebt({ person, players, matches, prices, roster, organizer = null, key = '', keys = null, playedOnly = false, beforeDate = '', now = Date.now(), watch, covered, settledDates, compensatedDates = null }) {
  const wanted = String(key || '').trim();
  const wantedKeys = Array.isArray(keys) && keys.length ? keys : null;
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  const rows = [];
  // v302: sin clave, solo las filas de esa persona (índice por tarea) en vez de recorrer todas.
  const pool = (wanted || wantedKeys) ? (players || []) : rowsOfPerson(players, person);
  for (const player of pool) {
    // v300f: con `keys` (todas las claves de la persona: teléfono y ficha) cuenta toda fila que comparta alguna.
    const same = (wanted || wantedKeys)
      ? ((wanted && personKeyOf(player, players) === wanted) || (wantedKeys && sharePersonKey(personKeysOf(player, players, roster), wantedKeys)))
      : playerMatchesPerson(player, person);
    if (!same) continue;
    // v329: tras la compensación, lo de «Transfiere después» es de quien lo va a cobrar.
    const owed = debtOwedTo(player, organizer, byId.get(player.matchId) || null, amountOwed(player, { players, matches, prices, roster, watch, covered, settledDates }), compensatedDates);
    if (!(owed > 0)) continue;
    const match = byId.get(player.matchId);
    if (!match) continue;
    if (playedOnly && !matchDebtCounts(match, now)) continue;
    // v299: beforeDate = «solo partidos de días anteriores a este» (no el de ese día ni los que vienen).
    if (beforeDate && !(String(match.date || '') < beforeDate)) continue;
    const when = [numericDate(match.date), shortHour(match.time)].filter(Boolean).join(' · ');
    rows.push({
      matchId: match.id,
      playerId: player.id || '',
      date: match.date || '',
      time: match.time || '',
      owed,
      text: `${when} · ${formatARS(owed)}`,
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || String(a.matchId).localeCompare(String(b.matchId)));
  const total = roundARS(rows.reduce((sum, row) => sum + row.owed, 0));
  return { total, rows, text: total > 0 ? `Debe en total: ${formatARS(total)}` : '' };
}

/**
 * v299b: lo mismo que playerDebt({ organizer, beforeDate }), pero para TODOS los jugadores de una vez, en un mapa por
 * persona (personKey). Sirve para pintar la deuda anterior al pie de cada tarjeta de la lista de un partido sin
 * recorrer todos los jugadores por cada tarjeta. Mapa: personKey -> { total, rows, text }.
 */
export function previousDebtIndex({ players, matches, prices, roster, organizer = null, beforeDate = '', now = Date.now(), watch, covered, settledDates, compensatedDates = null }) {
  const byId = new Map((matches || []).map((match) => [match.id, match]));
  // v300f: las filas de una misma persona (teléfono o ficha) se juntan en un solo grupo (unión de claves).
  const parent = new Map();
  const find = (key) => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root);
    let node = key;
    while (parent.get(node) !== root) { const next = parent.get(node); parent.set(node, root); node = next; }
    return root;
  };
  const owedRows = [];
  for (const player of players || []) {
    // v329: tras la compensación, lo de «Transfiere después» es de quien lo va a cobrar.
    const owed = debtOwedTo(player, organizer, byId.get(player.matchId) || null, amountOwed(player, { players, matches, prices, roster, watch, covered, settledDates }), compensatedDates);
    if (!(owed > 0)) continue;
    const match = byId.get(player.matchId);
    if (!match) continue;
    if (beforeDate && !(String(match.date || '') < beforeDate)) continue;
    const keys = personKeys(player, players, roster);
    if (!keys.length) continue;
    for (const key of keys) if (!parent.has(key)) parent.set(key, key);
    for (const key of keys.slice(1)) parent.set(find(key), find(keys[0]));
    const when = [numericDate(match.date), shortHour(match.time)].filter(Boolean).join(' · ');
    owedRows.push({ first: keys[0], row: { matchId: match.id, playerId: player.id || '', date: match.date || '', time: match.time || '', owed, text: `${when} · ${formatARS(owed)}` } });
  }
  const groups = new Map();
  for (const item of owedRows) {
    const root = find(item.first);
    if (!groups.has(root)) groups.set(root, { total: 0, rows: [], text: '' });
    groups.get(root).rows.push(item.row);
  }
  for (const debt of groups.values()) {
    debt.rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || String(a.matchId).localeCompare(String(b.matchId)));
    debt.total = roundARS(debt.rows.reduce((sum, row) => sum + row.owed, 0));
    debt.text = debt.total > 0 ? `Debe en total: ${formatARS(debt.total)}` : '';
  }
  // Mapa: cada clave de la persona -> su deuda (todas las claves del grupo apuntan a la misma).
  const index = new Map();
  for (const key of parent.keys()) index.set(key, groups.get(find(key)));
  return index;
}

/** v300f: la deuda anterior de una persona en ese mapa, por cualquiera de sus claves (teléfono o ficha). */
export function previousDebtFor(index, player, players, roster) {
  if (!index || !player) return null;
  for (const key of personKeys(player, players, roster)) {
    const debt = index.get(key);
    if (debt) return debt;
  }
  return null;
}

/** true si hay un pago sin cobrador o un alta sin "Agregó", para mostrar el filtro. */
export function hasUnspecified({ players, phone = null, phoneKey = null, rosterId = null, name = null }) {
  const scoped = phone || phoneKey || rosterId || name;
  const list = scoped ? ofPerson({ phone, phoneKey, rosterId, name }, players) : (players || []);
  return list.some((player) => addedByLabel(player) === UNSPECIFIED
    || (player.waiting !== true && player.paid === true && receivedShares(player).some((share) => shareLabel(share.name) === UNSPECIFIED)));
}

/**
 * v245 (pedido 4): la línea «Pagó $X en N partidos» de la ficha, con todos los
 * organizadores: lo que pagó (a quien lo cobró) y lo que debe o va a pagar
 * (a con quien se anotó, la misma regla de la deuda). Sale de lo ya cargado.
 * staff: [{ uid, name }] para juntar «Gus» y «Gustavo» en la misma cuenta.
 */
export function playerMoneyAll({ person, players, matches, prices, roster, staff = [], watch, covered, settledDates, compensatedDates = null } = {}) {
  const people = (staff || []).filter((row) => row && (row.uid || row.name));
  const staffFor = (who) => {
    const id = organizerOf(who);
    if (!id.uid && !id.name) return null;
    if (id.uid) {
      const hit = people.find((row) => row.uid === id.uid);
      if (hit) return hit;
    }
    return id.name ? people.find((row) => sameOrganizerIdentity(row.name, id.name)) || null : null;
  };
  const by = new Map();
  const bucket = (who) => {
    const id = organizerOf(who);
    const hit = staffFor(id);
    const name = String(hit?.name || id.name || '').trim() || UNSPECIFIED;
    const key = hit?.uid ? `u:${hit.uid}` : (id.uid ? `u:${id.uid}` : `n:${foldText(name)}`);
    if (!by.has(key)) by.set(key, { key, uid: hit?.uid || id.uid || '', name, paid: 0, owed: 0 });
    return by.get(key);
  };
  const byMatch = new Map((matches || []).map((match) => [match.id, match]));
  const mine = (players || []).filter((player) => playerMatchesPerson(player, person));
  let paid = 0;
  let paidCount = 0;
  let owed = 0;
  let owedCount = 0;
  for (const player of mine) {
    if (player.waiting !== true && player.paid === true) {
      const shares = receivedShares(player);
      for (const share of shares) {
        bucket(share.name).paid += share.amount;
        paid += share.amount;
      }
      if (shares.length) paidCount += 1;
    }
    const amount = amountOwed(player, { players, matches, prices, roster, watch, covered, settledDates });
    if (!(amount > 0)) continue;
    const match = byMatch.get(player.matchId) || null;
    let who;
    if (orphanSelfSignup(player)) who = orphanSelfSignupOwner(player, match) || { name: '' };
    else if (String(player.signedUpWith || '').trim() || String(player.signedUpWithName || '').trim()) who = { uid: player.signedUpWith || '', name: player.signedUpWithName || '' };
    else who = { uid: player.addedByUid || '', name: player.addedBy || '' };
    // v329: tras la compensación, lo de «Transfiere después» pasa a quien lo va a cobrar.
    for (const portion of debtPortions(player, match, amount, compensatedDates)) {
      bucket(portion.signup ? who : { name: portion.name }).owed += portion.amount;
    }
    owed += amount;
    owedCount += 1;
  }
  const rows = [...by.values()]
    .map((row) => ({ ...row, paid: roundARS(row.paid), owed: roundARS(row.owed) }))
    .filter((row) => row.paid > 0 || row.owed > 0)
    .map((row) => ({ ...row, text: [row.paid > 0 ? `${row.name}: pagó ${formatARS(row.paid)}` : `${row.name}: pagó $0`, row.owed > 0 ? `debe ${formatARS(row.owed)}` : ''].filter(Boolean).join(' · ') }))
    .sort((a, b) => (b.paid + b.owed) - (a.paid + a.owed) || foldText(a.name).localeCompare(foldText(b.name), 'es'));
  paid = roundARS(paid);
  owed = roundARS(owed);
  const times = (n) => `${n} ${n === 1 ? 'partido' : 'partidos'}`;
  const paidPart = paidCount ? `Pagó ${formatARS(paid)} en ${times(paidCount)}` : '';
  const owedPart = owedCount ? `Debe ${formatARS(owed)} en ${times(owedCount)}` : '';
  return {
    paid,
    paidCount,
    owed,
    owedCount,
    rows,
    text: [paidPart, owedPart].filter(Boolean).join(' · ') || 'Sin pagos cargados',
  };
}

/**
 * v324: jugadores marcados «Transfiere después» (pendingTransfer > 0) en los partidos donde participa
 * el organizador con sesión (`participates(match)`). Entran agendados, no agendados e invitados.
 * Una fila por persona (misma clave que los resúmenes), con el total pendiente y sus partidos.
 */
export function pendingTransferPeople({ players, matches, roster, participates = null, include = null } = {}) {
  const byId = new Map((matches || []).filter((match) => match?.id).map((match) => [match.id, match]));
  const groups = new Map();
  for (const player of players || []) {
    if (!player || player.waiting === true) continue;
    const pending = roundARS(paymentParts(player).pending);
    if (!(pending > 0)) continue;
    const match = byId.get(player.matchId);
    if (!match || match.cancelled === true) continue;
    if (typeof participates === 'function' && !participates(match)) continue;
    // v354: en Jugadores solo entran los «Transfiere después» que se le deben al organizador con sesión.
    if (typeof include === 'function' && !include(player, match)) continue;
    const key = summaryKey(player, roster, players) || `id:${player.id || ''}`;
    if (!groups.has(key)) groups.set(key, { key, players: [], rows: [], total: 0 });
    const group = groups.get(key);
    group.players.push(player);
    const when = [numericDate(match.date), shortHour(match.time)].filter(Boolean).join(' · ');
    group.rows.push({ matchId: match.id, playerId: player.id || '', date: match.date || '', time: match.time || '', owed: pending, text: `${when} · ${formatARS(pending)}` });
    group.total = roundARS(group.total + pending);
  }
  const out = [];
  for (const group of groups.values()) {
    group.rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || String(a.matchId).localeCompare(String(b.matchId)));
    const withRoster = group.players.find((player) => player.rosterId && (roster || []).some((person) => person.id === player.rosterId));
    const saved = (withRoster && (roster || []).find((person) => person.id === withRoster.rosterId))
      || (roster || []).find((person) => phoneIdentity(person) && group.players.some((player) => phoneIdentity(player) === phoneIdentity(person)))
      || (roster || []).find((person) => group.players.some((player) => playerMatchesPerson(player, person)))
      || null;
    out.push({ key: group.key, rosterId: saved?.id || '', person: saved, player: withRoster || group.players[0], total: group.total, rows: group.rows });
  }
  return out;
}
