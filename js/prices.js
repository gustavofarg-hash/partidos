// Precios del partido y promos del mismo día. Puro: la UI lee el documento
// settings/prices y, si todavía no existe, usa estos defaults.
import { toEpoch } from './dates.js';
import { allocateAcrossDebts, formatARS, isFreePlay, paymentParts, paymentShares, roundARS } from './payments.js';
import { personKey, phoneIdentity, rowById, tickIndex } from './roster.js';
import { matchesOverlap } from './match-time.js';

export const DEFAULT_PRICES = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
export const MAX_PRICE = 1_000_000_000;
export const PRICES_DENIED_READ = 'No se pueden leer los precios. Hay que publicar las reglas de Firestore para settings/prices. Mientras tanto se usan los precios de siempre.';
export const PRICES_DENIED_WRITE = 'No se pudieron guardar los precios. Hay que publicar las reglas de Firestore para settings/prices.';

function asPrice(value, fallback) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_PRICE) return value;
  return fallback;
}

/**
 * Precio por jugador de este partido. Si el partido no lo tiene guardado
 * (los de antes), se usa el de Ajustes.
 */
export function priceOfMatch(match, prices) {
  const n = Number(match?.price);
  if (Number.isInteger(n) && n >= 0 && n <= MAX_PRICE) return n;
  return normalizePrices(prices).matchPrice;
}

/** v346: precio de «Promo especial» guardado en esa fila de jugador (entero ≥ 0), o null. */
export function specialPriceOf(player) {
  if (player?.specialPrice === null || player?.specialPrice === undefined || player?.specialPrice === '') return null;
  const n = Number(player.specialPrice);
  return Number.isInteger(n) && n >= 0 && n <= MAX_PRICE ? n : null;
}

export function hasSpecialPromo(player) {
  return specialPriceOf(player) !== null;
}

/** Precio de ese jugador en ese partido: si tiene promo especial, ese monto; si no, el normal. */
export function matchPriceForPlayer(player, match, prices) {
  const sp = specialPriceOf(player);
  return sp !== null ? sp : priceOfMatch(match, prices);
}

/** Documento de Firestore, o los defaults si no está o está incompleto. */
export function normalizePrices(raw) {
  const src = raw || {};
  return {
    matchPrice: asPrice(src.matchPrice, DEFAULT_PRICES.matchPrice),
    promo2Price: asPrice(src.promo2Price, DEFAULT_PRICES.promo2Price),
    promo3Price: asPrice(src.promo3Price, DEFAULT_PRICES.promo3Price),
  };
}

/** Entero ≥ 0. Acepta 5000 y 5.000. Rechaza centavos. */
export function parsePriceInput(raw) {
  let s = String(raw ?? '').trim().replace(/\s+/g, '').replace(/^\$/, '');
  if (!s) return { ok: false, error: 'Poné el precio.' };
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+$/.test(s)) return { ok: false, error: 'Tiene que ser un número entero, sin centavos.' };
  const n = Number(s);
  if (n > MAX_PRICE) return { ok: false, error: 'El precio es muy alto.' };
  return { ok: true, amount: n };
}

export function priceRecord(input) {
  const matchPrice = parsePriceInput(input?.matchPrice);
  if (!matchPrice.ok) return matchPrice;
  const promo2Price = parsePriceInput(input?.promo2Price);
  if (!promo2Price.ok) return promo2Price;
  const promo3Price = parsePriceInput(input?.promo3Price);
  if (!promo3Price.ok) return promo3Price;
  return { ok: true, patch: { matchPrice: matchPrice.amount, promo2Price: promo2Price.amount, promo3Price: promo3Price.amount } };
}

/**
 * Teléfono (hash) de cada ficha, por id de ficha. Sale de la lista del plantel si se
 * la pasan y, si no, de otra fila de players con la misma ficha que sí lo tenga.
 */
function fichaPhones(players, roster) {
  const map = new Map();
  for (const item of roster || []) {
    const id = String(item?.id || '').trim();
    const phone = id ? phoneIdentity(item) : '';
    if (phone) map.set(id, phone);
  }
  for (const row of players || []) {
    const id = String(row?.rosterId || '').trim();
    if (!id || map.has(id)) continue;
    const phone = phoneIdentity(row);
    if (phone) map.set(id, phone);
  }
  return map;
}

function promoKeyWith(player, players, ficha) {
  const phone = phoneIdentity(player) || ficha.get(String(player?.rosterId || '').trim()) || '';
  if (phone) return `p:${phone}`;
  return personKey(player, players);
}

/**
 * Misma persona para la promo del día: el teléfono de la fila; si no tiene (una
 * anotación del Autoservicio no lo guarda), el de su ficha (rosterId); si no, el id
 * de la ficha; si no, el nombre. Un invitado sin teléfono ni ficha es «quien lo invita
 * + su nombre» (personKey): la promo solo junta al Invitado 1 del mismo anfitrión.
 * personKey (créditos, deudas) no cambia: solo la promo mira el teléfono de la ficha.
 */
export function playerPromoKey(player, players = [], roster = []) {
  // v302: con el índice por tarea (antes armaba el mapa de fichas en cada llamada).
  const index = promoDayIndex(players, roster);
  return index.keyOf.has(player) ? index.keyOf.get(player) : promoKeyWith(player, players, index.ficha);
}

function whenOf(match) {
  if (!match) return 0;
  if (typeof match.startsAt === 'number' && Number.isFinite(match.startsAt)) return match.startsAt;
  if (match.date) return toEpoch(match.date, match.time);
  return 0;
}

/** v302: el partido con ese id (como find), con un índice por tarea. */
export function matchById(matches, id) {
  return rowById(Array.isArray(matches) ? matches : [], id);
}

/**
 * v302: la clave de promo de cada fila y las filas de cada clave, armadas una vez por tarea
 * (antes se recalculaban todas las filas en cada jugador: lento con mucho historial).
 */
function promoDayIndex(players, roster) {
  const list = Array.isArray(players) ? players : [];
  return tickIndex('promoDay', list, () => {
    const ficha = fichaPhones(list, roster);
    const keyOf = new Map();
    const byKey = new Map();
    for (const other of list) {
      const key = promoKeyWith(other, list, ficha);
      keyOf.set(other, key);
      const rows = byKey.get(key);
      if (rows) rows.push(other);
      else byKey.set(key, [other]);
    }
    return { ficha, keyOf, byKey };
  }, [roster, Array.isArray(roster) ? roster.length : 0]);
}

function personDayRows(player, players, matches, roster) {
  const index = promoDayIndex(players, roster);
  const key = index.keyOf.has(player) ? index.keyOf.get(player) : promoKeyWith(player, players, index.ficha);
  if (!key || player?.waiting === true || isFreePlay(player)) return [];
  const own = matchById(matches, player.matchId);
  const date = own?.date || player.matchDate;
  if (!date) return [];
  const byMatch = new Map();
  for (const other of index.byKey.get(key) || []) {
    if (other?.waiting === true || isFreePlay(other)) continue;
    const match = matchById(matches, other.matchId);
    const day = match?.date || other.matchDate;
    if (day !== date) continue;
    if (!other.matchId || byMatch.has(other.matchId)) continue;
    byMatch.set(other.matchId, {
      match: match || { id: other.matchId, date: day, time: '' },
      player: other,
    });
  }
  return [...byMatch.values()].sort((a, b) => whenOf(a.match) - whenOf(b.match) || String(a.match.id).localeCompare(String(b.match.id)));
}

/**
 * Dueño de un partido «Solo yo» (lo ve y lo anota solo quien lo creó), o '' si es de más gente.
 */
function soloOwner(match) {
  const creator = String(match?.createdByUid || '').trim();
  const viewers = match?.viewers;
  if (!creator || !Array.isArray(viewers) || !viewers.length || viewers.includes('*')) return '';
  return viewers.every((uid) => uid === creator) ? creator : '';
}

/**
 * Titulares (no espera) de la misma persona en partidos con la misma fecha, sin importar
 * qué organizador los creó ni cómo se anotó. Ordenados por hora. Un partido cancelado no
 * entra en la promo. Vacío si no hay con quién agrupar.
 * Única excepción: si ese día no hay ningún partido compartido, dos «Solo yo» de organizadores
 * distintos no se juntan (cada organizador agrupa los suyos). Si hay al menos un compartido,
 * todos los partidos del día forman un solo grupo, también los «Solo» de organizadores distintos.
 * v296: dos partidos que se pisan en el horario no se juntan nunca.
 */
export function sameDayTitulars({ player, players, matches, roster }) {
  const own = matchById(matches, player?.matchId);
  if (own?.cancelled === true) return [];
  const all = personDayRows(player, players, matches, roster).filter((row) => row.match?.cancelled !== true);
  // v296: dos partidos que se pisan (misma hora) nunca van juntos en la promo. Por hora, el
  // primero queda; el que se pisa con uno ya tomado queda suelto, a precio de partido.
  const kept = [];
  for (const row of all) if (!kept.some((other) => matchesOverlap(other.match, row.match))) kept.push(row);
  if (!kept.some((row) => row.match.id === player?.matchId)) return all.filter((row) => row.match.id === player?.matchId);
  const rows = kept;
  const owners = new Set(rows.map((row) => soloOwner(row.match)).filter(Boolean));
  if (owners.size < 2) return rows;
  // Sin compartido: cada organizador agrupa solo sus «Solo»; el de otro organizador no entra.
  if (rows.some((row) => !soloOwner(row.match))) return rows;
  const ownSolo = soloOwner(own);
  if (!ownSolo) return rows;
  return rows.filter((row) => soloOwner(row.match) === ownSolo);
}

/**
 * 2 partidos: promo 2. 3 o más: promo 3, y del cuarto en adelante suma el precio
 * de un partido. El cartel de 3 o más dice siempre la promo 3.
 */
export function promoOffer(count, prices) {
  const p = normalizePrices(prices);
  const n = Number(count) || 0;
  if (n < 2) return null;
  if (n === 2) {
    return { count: n, tier: 2, total: p.promo2Price, label: `Promo 2 partidos por ${formatARS(p.promo2Price)}` };
  }
  const extras = n - 3;
  const total = p.promo3Price + Math.max(0, extras) * p.matchPrice;
  return { count: n, tier: 3, total, label: `Promo 3 partidos por ${formatARS(p.promo3Price)}` };
}

/**
 * Reparte un monto en n partes. El resto de los pesos queda en la primera
 * (9001 en 2 → 4501 y 4500). Los centavos sueltos también van a la primera.
 * La suma cierra con el monto original.
 */
export function splitEven(total, n) {
  const count = Number(n) || 0;
  if (count <= 0) return [];
  const cents = Math.round(roundARS(total) * 100);
  const pesos = Math.floor(cents / 100);
  const loose = cents - pesos * 100;
  const base = Math.floor(pesos / count);
  const rem = pesos - base * count;
  return Array.from({ length: count }, (_, i) => base + (i === 0 ? rem + loose / 100 : 0));
}

/** Reparte efectivo, transferencia y pendiente por separado. La suma de cada uno cierra. */
export function splitPaymentAcross({ cash = 0, transfer = 0, pending = 0, credit = 0 }, n) {
  const cashShares = splitEven(cash, n);
  const transferShares = splitEven(transfer, n);
  const pendingShares = splitEven(pending, n);
  const creditShares = splitEven(credit, n);
  return cashShares.map((part, i) => ({ cash: part, transfer: transferShares[i], pending: pendingShares[i], credit: creditShares[i] }));
}

/**
 * Tope de cada persona al dividir un pago.
 * Con promo, el total del día. Con un solo partido, el precio de ese partido.
 */
export function guestPromoCap({ person, players, matches, prices, roster }) {
  const rows = sameDayTitulars({ player: person, players, matches, roster });
  const norm = normalizePrices(prices);
  if (rows.some((row) => hasSpecialPromo(row.player))) {
    const shares = rows.map((row) => matchPriceForPlayer(row.player, row.match, norm));
    return { rows, cap: roundARS(shares.reduce((sum, n) => sum + n, 0)), special: true, shares };
  }
  if (rows.length >= 2) return { rows, cap: promoOffer(rows.length, norm).total };
  if (rows.length === 1) return { rows, cap: priceOfMatch(rows[0].match, norm) };
  return { rows, cap: 0 };
}

/**
 * Reparte el pago entre el anfitrión y sus invitados, en ese orden, hasta lo que
 * cada uno debe (la promo del día, o el partido si no tiene promo).
 * Lo de cada persona se parte en partes iguales entre sus partidos; el peso que
 * sobra queda en el más temprano. Lo que no entra en esas deudas queda afuera.
 */
export function allocateGuestPromo({ people, players, matches, prices, roster, cash = 0, transfer = 0, pending = 0, credit = 0 } = {}) {
  const bills = (people || []).map((person) => ({ person, ...guestPromoCap({ person, players, matches, prices, roster }) }));
  const dues = bills.map((bill) => bill.cap);
  const cashSplit = allocateAcrossDebts(cash, dues);
  const transferSplit = allocateAcrossDebts(transfer, dues);
  const pendingSplit = allocateAcrossDebts(pending, dues);
  const creditSplit = allocateAcrossDebts(credit, dues);
  const rows = bills.map((bill, i) => {
    const part = {
      cash: cashSplit.parts[i],
      transfer: transferSplit.parts[i],
      pending: pendingSplit.parts[i],
      credit: creditSplit.parts[i],
    };
    let shares;
    if (!bill.rows.length) {
      shares = [];
    } else if (bill.special && bill.rows.length >= 2) {
      const caps = bill.shares || bill.rows.map((row) => matchPriceForPlayer(row.player, row.match, prices));
      const cA = allocateAcrossDebts(part.cash, caps);
      const tA = allocateAcrossDebts(part.transfer, caps.map((c, j) => Math.max(0, roundARS(c - cA.parts[j]))));
      const pA = allocateAcrossDebts(part.pending, caps.map((c, j) => Math.max(0, roundARS(c - cA.parts[j] - tA.parts[j]))));
      const rA = allocateAcrossDebts(part.credit, caps.map((c, j) => Math.max(0, roundARS(c - cA.parts[j] - tA.parts[j] - pA.parts[j]))));
      shares = bill.rows.map((_, j) => ({ cash: cA.parts[j], transfer: tA.parts[j], pending: pA.parts[j], credit: rA.parts[j] }));
    } else {
      shares = splitPaymentAcross(part, bill.rows.length);
    }
    return {
      person: bill.person,
      cap: bill.cap,
      ...part,
      matches: bill.rows.map((row, j) => ({ player: row.player, match: row.match, ...shares[j] })),
    };
  });
  return {
    rows,
    cashLeft: cashSplit.left,
    transferLeft: transferSplit.left,
    pendingLeft: pendingSplit.left,
    creditLeft: creditSplit.left,
    left: roundARS(cashSplit.left + transferSplit.left + pendingSplit.left + creditSplit.left),
  };
}

/** Promo del día (o promo especial v346) para este jugador, con el monto que le toca a este partido. */
export function promoForPlayer({ player, players, matches, prices, roster }) {
  if (!player || player.waiting === true || isFreePlay(player)) return null;
  const rows = sameDayTitulars({ player, players, matches, roster });
  const hasAnySpecial = rows.some((row) => hasSpecialPromo(row.player)) || hasSpecialPromo(player);
  if (hasAnySpecial) {
    const list = rows.length ? rows : [{ player, match: matchById(matches, player.matchId) || { id: player.matchId, date: player.matchDate || '', time: '' } }];
    const shares = list.map((row) => matchPriceForPlayer(row.player, row.match, prices));
    const total = roundARS(shares.reduce((sum, n) => sum + n, 0));
    const index = Math.max(0, list.findIndex((row) => row.player.id === player.id));
    const share = shares[index] ?? matchPriceForPlayer(player, matchById(matches, player.matchId), prices);
    const ownSpecial = hasSpecialPromo(player);
    return {
      count: list.length,
      tier: 0,
      special: true,
      ownSpecial,
      total,
      label: ownSpecial ? `Promo especial · ${formatARS(share)}` : '',
      rows: list,
      index,
      share,
      shares,
    };
  }
  const offer = promoOffer(rows.length, prices);
  if (!offer) return null;
  const index = Math.max(0, rows.findIndex((row) => row.player.id === player.id));
  const shares = splitEven(offer.total, rows.length);
  return { ...offer, special: false, ownSpecial: false, rows, index, share: shares[index] ?? offer.total, shares };
}

function addNamed(parts, name, amount) {
  const money = roundARS(amount);
  if (!(money > 0)) return;
  const key = String(name || '').trim();
  const found = parts.find((part) => part.name === key);
  if (found) found.amount = roundARS(found.amount + money);
  else parts.push({ name: key, amount: money });
}

function collectedSlices(rows) {
  const slices = [];
  for (const row of rows || []) {
    for (const share of paymentShares(row.player)) {
      if (share.kind === 'pending' || !(share.amount > 0)) continue;
      slices.push({
        kind: share.kind === 'received' ? 'cash' : share.kind,
        name: String(share.name || '').trim(),
        amount: roundARS(share.amount),
      });
    }
  }
  return slices;
}

/** Reparte lo cobrado en los partidos que siguen. Lo que sobra es saldo de quien cobró. */
function settleCollected({ poolRows, keepRows, slices, newDue, rowTargets = null }) {
  const received = roundARS((slices || []).reduce((sum, slice) => sum + slice.amount, 0));
  const keptTotal = Math.min(received, roundARS(newDue));
  let room = keptTotal;
  const kept = [];
  const creditByName = new Map();
  for (const slice of slices || []) {
    const take = roundARS(Math.min(slice.amount, Math.max(0, room)));
    const extra = roundARS(slice.amount - take);
    if (take > 0) kept.push({ ...slice, amount: take });
    if (extra > 0) creditByName.set(slice.name, roundARS((creditByName.get(slice.name) || 0) + extra));
    room = roundARS(room - take);
  }
  const targets = Array.isArray(rowTargets) && rowTargets.length === (keepRows || []).length
    ? (() => { let rem = keptTotal; return rowTargets.map((cap) => { const t = roundARS(Math.min(Math.max(0, cap), Math.max(0, rem))); rem = roundARS(rem - t); return t; }); })()
    : splitEven(keptTotal, (keepRows || []).length);
  const buckets = (keepRows || []).map((row) => ({
    playerId: row.player.id,
    cashParts: [],
    transferParts: [],
    creditParts: [],
    pending: paymentParts(row.player).pending,
    pendingTo: String(row.player.pendingTo || row.player.paidUpdatedBy || '').trim(),
  }));
  let index = 0;
  let filled = 0;
  for (const slice of kept) {
    let left = slice.amount;
    while (left > 0 && index < buckets.length) {
      const cap = roundARS((targets[index] || 0) - filled);
      if (!(cap > 0)) { index += 1; filled = 0; continue; }
      const take = roundARS(Math.min(left, cap));
      const bucket = buckets[index];
      if (slice.kind === 'transfer') addNamed(bucket.transferParts, slice.name, take);
      else if (slice.kind === 'credit') addNamed(bucket.creditParts, slice.name, take);
      else addNamed(bucket.cashParts, slice.name, take);
      filled = roundARS(filled + take);
      left = roundARS(left - take);
      if (filled >= (targets[index] || 0) - 0.001) { index += 1; filled = 0; }
    }
  }
  const largest = (parts) => [...parts].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))[0]?.name || '';
  const payments = buckets.map((bucket) => {
    const cash = roundARS(bucket.cashParts.reduce((sum, part) => sum + part.amount, 0));
    const transferParts = bucket.transferParts.filter((part) => part.amount > 0);
    const transfer = roundARS(transferParts.reduce((sum, part) => sum + part.amount, 0));
    const creditParts = bucket.creditParts.filter((part) => part.amount > 0);
    const credit = roundARS(creditParts.reduce((sum, part) => sum + part.amount, 0));
    return {
      playerId: bucket.playerId,
      cash,
      cashTo: cash > 0 ? largest(bucket.cashParts) : '',
      transfer,
      transferTo: transferParts.length === 1 ? transferParts[0].name : '',
      transferParts: transferParts.length > 1 ? transferParts.map((part) => ({ to: part.name, amount: part.amount })) : null,
      fromCredit: credit,
      creditTo: credit > 0 ? largest(creditParts) : '',
      pending: bucket.pending,
      pendingTo: bucket.pending > 0 ? bucket.pendingTo : '',
    };
  }).filter((row) => row.cash + row.transfer + row.fromCredit + row.pending > 0);
  const paidIds = new Set(payments.map((row) => row.playerId));
  const clearIds = (poolRows || []).map((row) => row.player.id).filter((id) => id && !paidIds.has(id));
  const credits = [...creditByName.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([name, amount]) => ({ name, amount }));
  return { newDue: roundARS(newDue), received, credits, payments, clearIds };
}

/**
 * Al salir de la promo (gratis, o quitar ese partido), lo ya cobrado se acomoda
 * al precio nuevo: la promo de los que quedan, o el precio de un partido de Ajustes
 * si queda uno solo. No usa el precio propio de ese partido.
 * Un partido cancelado no se queda con una parte: su cobro entra en la cuenta
 * y, si no queda nadie, vuelve entero como saldo.
 * Lo que sobra vuelve como saldo a quien lo había cobrado.
 * «Transfiere después» no se movió: todavía no se cobró.
 */
export function promoRefundAfterFree({ player, players, matches, prices }) {
  if (!player || player.waiting === true || isFreePlay(player)) return null;
  const all = personDayRows(player, players, matches);
  const active = all.filter((row) => row.match?.cancelled !== true);
  const cancelled = all.filter((row) => row.match?.cancelled === true);
  if (!active.some((row) => row.player.id === player.id)) return null;
  if (active.length < 2 && cancelled.length === 0) return null;
  const others = active.filter((row) => row.player.id !== player.id);
  const norm = normalizePrices(prices);
  const othersSpecial = others.some((row) => hasSpecialPromo(row.player));
  const rowTargets = othersSpecial ? others.map((row) => matchPriceForPlayer(row.player, row.match, norm)) : null;
  const newDue = othersSpecial
    ? roundARS(rowTargets.reduce((sum, n) => sum + n, 0))
    : others.length >= 2
      ? promoOffer(others.length, norm).total
      : others.length === 1
        ? norm.matchPrice
        : 0;
  const leaving = active.filter((row) => row.player.id === player.id);
  return settleCollected({
    poolRows: [...others, ...leaving, ...cancelled],
    keepRows: others,
    slices: collectedSlices([...others, ...leaving, ...cancelled]),
    newDue,
    rowTargets,
  });
}

/**
 * Al cancelar un partido de la promo, lo cobrado de más vuelve como saldo.
 * El partido que queda usa su precio si lo tiene, si no el de Ajustes.
 * Si se cancelan todos, vuelve todo lo cobrado.
 */
export function promoSettleLeaving({ player, players, matches, prices, matchId }) {
  const all = personDayRows(player, players, matches);
  const active = all.filter((row) => row.match?.cancelled !== true);
  const cancelled = all.filter((row) => row.match?.cancelled === true);
  const leaving = active.filter((row) => row.match?.id === matchId);
  const staying = active.filter((row) => row.match?.id !== matchId);
  if (!leaving.length || staying.length + cancelled.length === 0) return null;
  const staySpecial = staying.some((row) => hasSpecialPromo(row.player));
  const rowTargets = staySpecial ? staying.map((row) => matchPriceForPlayer(row.player, row.match, prices)) : null;
  const newDue = staySpecial
    ? roundARS(rowTargets.reduce((sum, n) => sum + n, 0))
    : staying.length >= 2
      ? promoOffer(staying.length, prices).total
      : staying.length === 1
        ? priceOfMatch(staying[0].match, prices)
        : 0;
  return settleCollected({
    poolRows: [...staying, ...leaving, ...cancelled],
    keepRows: staying,
    slices: collectedSlices([...staying, ...leaving, ...cancelled]),
    newDue,
    rowTargets,
  });
}

/**
 * Al reactivar, el partido vuelve a la promo. Si falta plata y hay saldo
 * con quien cobró, se usa. Si sobra, vuelve a ser saldo.
 */
export function promoSettleJoining({ player, players, matches, prices, matchId, balances = [] }) {
  const list = (matches || []).map((match) => (match?.id === matchId ? { ...match, cancelled: false } : match));
  const active = personDayRows(player, players, list).filter((row) => row.match?.cancelled !== true);
  if (active.length < 2 || !active.some((row) => row.match?.id === matchId)) return null;
  const activeSpecial = active.some((row) => hasSpecialPromo(row.player));
  const rowTargets = activeSpecial ? active.map((row) => matchPriceForPlayer(row.player, row.match, prices)) : null;
  const newDue = activeSpecial ? roundARS(rowTargets.reduce((sum, n) => sum + n, 0)) : promoOffer(active.length, prices).total;
  const slices = collectedSlices(active);
  const received = roundARS(slices.reduce((sum, slice) => sum + slice.amount, 0));
  const shortfall = roundARS(Math.max(0, newDue - received));
  const named = new Set(slices.map((slice) => slice.name).filter(Boolean));
  const funds = [...(balances || [])].sort((a, b) => {
    const aName = String(a?.organizerName || a?.name || '').trim();
    const bName = String(b?.organizerName || b?.name || '').trim();
    return (named.has(bName) - named.has(aName)) || aName.localeCompare(bName, 'es');
  });
  const spends = [];
  let need = shortfall;
  for (const fund of funds) {
    if (!(need > 0)) break;
    const name = String(fund?.organizerName || fund?.name || '').trim();
    const take = roundARS(Math.min(roundARS(fund?.amount), need));
    if (!name || !(take > 0)) continue;
    spends.push({ name, amount: take });
    slices.push({ kind: 'credit', name, amount: take });
    need = roundARS(need - take);
  }
  const settled = settleCollected({ poolRows: active, keepRows: active, slices, newDue, rowTargets });
  return { ...settled, spends };
}
