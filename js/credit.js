// Saldo a favor. Es de un jugador con un organizador, no de un partido.
// Puro: el store guarda el documento y la pantalla lo muestra.
import { amountOwed } from './ledger.js';
import { matchAlreadyPlayed } from './profile.js';
import { MAX_AMOUNT, formatARS, paymentParts, roundARS, settlementSummary, settleOldestDebts } from './payments.js';

/** Id estable. personKey puede traer ":" y "|"; la barra no entra en un id. */
export function creditDocId(personKey, organizerUid) {
  const key = String(personKey || '').trim();
  const uid = String(organizerUid || '').trim();
  if (!key || !uid) return '';
  const raw = `${uid}__${key}`.replace(/\//g, '_');
  return raw.length <= 700 ? raw : '';
}

/** Saldo que queda después de sumar (o restar) un monto. */
export function nextCredit(current, delta) {
  const add = roundARS(Number(delta));
  if (!Number.isFinite(add) || add === 0) return { ok: false, error: 'Poné el monto.' };
  const amount = roundARS((Number(current) || 0) + add);
  if (amount < 0) return { ok: false, error: 'No alcanza el saldo a favor.' };
  if (amount > MAX_AMOUNT) return { ok: false, error: 'El monto es muy alto.' };
  return { ok: true, amount };
}

/** Saldos a favor de esta persona, solo los que tienen plata. */
export function creditBalances(credits, personKey) {
  const key = String(personKey || '').trim();
  if (!key) return [];
  const rows = [];
  for (const row of credits || []) {
    if (String(row?.personKey || '').trim() !== key) continue;
    const amount = roundARS(row?.amount);
    if (!(amount > 0)) continue;
    rows.push({
      id: row.id || creditDocId(key, row.organizerUid),
      organizerUid: String(row.organizerUid || '').trim(),
      organizerName: String(row.organizerName || '').trim(),
      amount,
      name: String(row.name || '').trim(),
    });
  }
  rows.sort((a, b) => a.organizerName.localeCompare(b.organizerName, 'es') || a.organizerUid.localeCompare(b.organizerUid));
  return rows;
}

export function creditBalance(credits, personKey, organizerUid) {
  const uid = String(organizerUid || '').trim();
  const row = creditBalances(credits, personKey).find((item) => item.organizerUid === uid);
  return row ? row.amount : 0;
}

export function creditLine(row) {
  const who = String(row?.organizerName || '').trim();
  const amount = formatARS(row?.amount || 0);
  return who ? `Saldo a favor con ${who}: ${amount}` : `Saldo a favor: ${amount}`;
}

/** Misma fuente de nombre que creditLine: organizerName del saldo. */
export function creditAvailableLine(row) {
  const who = String(row?.organizerName || '').trim();
  const amount = formatARS(row?.amount || 0);
  return who ? `Crédito con ${who}: ${amount}` : `Crédito: ${amount}`;
}

/**
 * Cargar crédito no es anotar en el partido. canAdd mira adders y
 * createdByUid: en Firebase el uid de Auth a veces no está en esa lista
 * (la cuenta se recreó, o el partido lo anota solo otro) y el botón no
 * aparecía ni para el admin. Lo ve cualquier organizador o admin.
 */
export function canOfferCredit(actor) {
  const role = String(actor?.role || '');
  if (role === 'admin' || role === 'organizer') return true;
  return !!String(actor?.uid || '').trim();
}

/**
 * Saldos a favor para la ficha y el menú, por organizador.
 * personKeys puede ser uno (el jugador del partido) o varios (la ficha).
 * El organizador logueado aparece aunque el monto sea cero.
 */
export function creditPanelRows(credits, personKeys, organizer) {
  const keys = (Array.isArray(personKeys) ? personKeys : [personKeys])
    .map((key) => String(key || '').trim())
    .filter(Boolean);
  const byOrg = new Map();
  for (const key of keys) {
    for (const row of creditBalances(credits, key)) {
      const prev = byOrg.get(row.organizerUid);
      if (!prev) byOrg.set(row.organizerUid, { ...row });
      else prev.amount = roundARS(prev.amount + row.amount);
    }
  }
  const uid = String(organizer?.uid || '').trim();
  const name = String(organizer?.name || '').trim();
  const rows = [...byOrg.values()];
  if (uid && !rows.some((row) => row.organizerUid === uid)) {
    rows.push({ organizerUid: uid, organizerName: name, amount: 0 });
  }
  rows.sort((a, b) => Number(b.organizerUid === uid) - Number(a.organizerUid === uid)
    || a.organizerName.localeCompare(b.organizerName, 'es')
    || a.organizerUid.localeCompare(b.organizerUid));
  return rows;
}

/**
 * Un crédito nuevo cancela primero las deudas, de la más vieja a la más nueva.
 * debts ya vienen en ese orden y son solo las del organizador que carga.
 * Lo que sobra queda como saldo a favor.
 */
export function creditAgainstDebts(amount, debts) {
  const money = roundARS(Number(amount) || 0);
  if (!(money > 0)) return { ok: false, error: 'Poné el monto.' };
  const plan = settleOldestDebts({ credit: money, debts: debts || [] });
  const rows = (plan.rows || []).filter((row) => row.credit > 0);
  const applied = roundARS(rows.reduce((sum, row) => sum + row.credit, 0));
  return { ok: true, rows, applied, leftover: plan.left };
}

/** Marca local de que este organizador ya corrió el pase retroactivo. */
export function autoCreditPassKey(uid) {
  const id = String(uid || '').trim();
  return id ? `f7c-auto-credit-pass:${id}` : '';
}

/**
 * Quien ya estaba anotado y todavía debe, del partido más viejo al más nuevo.
 * No entra la espera, un partido cancelado, uno ya jugado, ni el saldo de otro organizador.
 * organizerOf resuelve «Se anotó con» (uid, o el nombre de quien lo agregó si el dato viejo no tiene uid).
 */
export function retroactiveCreditIds({ players, matches, prices, roster, organizerUid, organizerOf, now } = {}) {
  const uid = String(organizerUid || '').trim();
  if (!uid) return [];
  const list = Array.isArray(matches) ? matches : [];
  const byId = new Map();
  for (const match of list) if (match?.id) byId.set(match.id, match);
  const rows = [];
  for (const player of players || []) {
    if (!player?.id || player.waiting === true) continue;
    const match = byId.get(player.matchId);
    if (!match || match.cancelled === true || matchAlreadyPlayed(match, now)) continue;
    const orgUid = String((organizerOf ? organizerOf(player) : player.signedUpWith) || '').trim();
    if (orgUid !== uid) continue;
    const owed = amountOwed(player, { players, matches: list, prices, roster });
    if (!(owed > 0)) continue;
    rows.push({ id: String(player.id), date: String(match.date || ''), time: String(match.time || '') });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
  return rows.map((row) => row.id);
}

/**
 * Monto a devolver del saldo con el organizador logueado.
 * Tiene que ser mayor a 0 y no pasar el disponible.
 */
export function creditReturnPlan(amount, available) {
  const money = roundARS(Number(amount));
  const have = roundARS(Number(available) || 0);
  if (!Number.isFinite(Number(amount)) || !Number.isFinite(money) || money < 0) {
    return { ok: false, error: 'El monto no es válido.' };
  }
  if (money === 0) return { ok: false, error: 'Poné el monto.' };
  if (money > have) return { ok: false, error: `Supera el crédito disponible (${formatARS(have)}).` };
  return { ok: true, amount: money };
}

function creditLeftText(amount, organizerName) {
  const money = formatARS(amount);
  const who = String(organizerName || '').trim();
  return who ? `crédito con ${who}: ${money}` : `crédito: ${money}`;
}

/** "Se aplicó $5.000 a 01/10 21hs. Queda como crédito con Gustavo: $3.000." */
export function creditLoadSummary(plan, organizerName = '') {
  if (!plan?.ok) return '';
  const summary = settlementSummary(plan.rows);
  const left = roundARS(plan.leftover || 0);
  if (summary && left > 0) return `${summary}. Queda como ${creditLeftText(left, organizerName)}.`;
  if (summary) return `${summary}.`;
  if (left > 0) return `Quedó como ${creditLeftText(left, organizerName)}.`;
  return 'Crédito cargado.';
}


/** v307: cantidad de movimientos por página en «Ver detalle» del crédito. */
export const CREDIT_HISTORY_PAGE = 20;

/**
 * v307: arma el registro limpio para creditHistory.
 * Devuelve null si falta algún dato esencial o si delta === 0.
 */
export function creditHistoryEntry(input, actor = {}) {
  const delta = roundARS(Number(input?.delta));
  if (!Number.isFinite(delta) || delta === 0) return null;
  const organizerUid = String(input?.organizerUid || '').trim().slice(0, 128);
  const organizerName = String(input?.organizerName || '').trim().slice(0, 40) || 'Organizador';
  const personKey = String(input?.personKey || '').trim().slice(0, 300);
  if (!organizerUid || !personKey) return null;
  const actorUid = String(actor?.uid || input?.actorUid || organizerUid).trim().slice(0, 128);
  const actorName = String(actor?.name || input?.actorName || '').trim().slice(0, 40);
  const playerName = String(input?.playerName ?? input?.name ?? '').trim().slice(0, 80);
  const rosterId = String(input?.rosterId || '').trim().slice(0, 80);
  const match = input?.match || null;
  const matchId = String(input?.matchId ?? match?.id ?? '').trim().slice(0, 80);
  const matchDate = String(input?.matchDate ?? match?.date ?? '').trim().slice(0, 10);
  const matchTime = String(input?.matchTime ?? match?.time ?? '').trim().slice(0, 5);
  let matchLabel = String(input?.matchLabel || '').trim().slice(0, 120);
  if (!matchLabel && matchDate) {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(matchDate);
    const dText = parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : matchDate;
    matchLabel = matchTime ? `${dText} · ${matchTime} hs` : dText;
  }
  const fallbackReason = delta > 0 ? 'Crédito cargado' : 'Crédito usado';
  const reason = String(input?.reason || fallbackReason).trim().slice(0, 200) || fallbackReason;
  const at = typeof input?.at === 'number' && input.at > 0 ? input.at : Date.now();
  return {
    organizerUid,
    organizerName,
    personKey,
    ...(rosterId ? { rosterId } : {}),
    playerName,
    delta,
    reason,
    ...(matchId ? { matchId } : {}),
    ...(matchDate ? { matchDate } : {}),
    ...(matchTime ? { matchTime } : {}),
    ...(matchLabel ? { matchLabel } : {}),
    at,
    actorUid,
    actorName,
  };
}

/** v307: monto signado para «Ver detalle» del crédito (+$5.000 verde, −$5.000 rojo). */
export function formatCreditHistoryAmount(delta) {
  const value = roundARS(Number(delta) || 0);
  const positive = value >= 0;
  return {
    positive,
    text: `${positive ? '+' : '−'}${formatARS(Math.abs(value))}`,
  };
}

/** v307: fecha y hora del movimiento en horario de Buenos Aires (DD/MM/YYYY · HH:MM hs). */
export function formatCreditHistoryDate(at) {
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return '';
  try {
    const d = new Date(at);
    const fmt = new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Buenos_Aires',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    return `${parts.day}/${parts.month}/${parts.year} · ${parts.hour}:${parts.minute} hs`;
  } catch {
    return '';
  }
}

/**
 * v307 (Punto 3): monto efectivamente pagado que queda en el jugador tras
 * devolver crédito automático y deshacer promo, para pasarlo a crédito al suspender.
 * No incluye transferencia pendiente (todavía no cobrada).
 */
export function paidAmountToCredit(player) {
  if (!player) return 0;
  const parts = paymentParts(player);
  return roundARS((parts.cash || 0) + (parts.transfer || 0) + (parts.credit || 0));
}
