// v313: baja automática de otros partidos del mismo día al subir de lista de espera.
// Puro: sin DOM ni Firestore. Lo usan app.js, store.js y las pruebas.
import { canAdd } from './access.js';
import { paidAmountToCredit } from './credit.js';
import { amountOwed } from './ledger.js';
import { sameOrganizer } from './organizers.js';
import { paymentParts, roundARS } from './payments.js';
import { playerPromoKey } from './prices.js';
import { venueLabel } from './venues.js';

export const AUTO_DROP_TITLE = 'Al subirlo al partido bajarlo automáticamente de estos partidos';

/** Etiqueta entre paréntesis del estado de la otra anotación del día. */
export function autoDropStatusLabel(row) {
  if (row?.waiting === true) return '(en espera)';
  if (row?.tentative === true || row?.selfPending === true) return '(a confirmar)';
  return '(titular)';
}

/**
 * Vale solo si el organizador gestiona ese otro partido y el jugador fue agregado
 * manualmente por él o se anotó por Autoservicio con un link suyo.
 */
export function isOwnAutoDropEntry(row, match, actor) {
  const uid = String(actor?.uid || '').trim();
  const actorName = String(actor?.name || '').trim();
  if (!uid || !row || !match || match.cancelled === true) return false;
  if (!canAdd(match, uid)) return false;
  if (row.selfSignup === true) {
    const linkUid = String(row.signedUpWith || row.addedByUid || '').trim();
    if (linkUid) return linkUid === uid;
    const linkName = String(row.signedUpWithName || row.addedBy || '').trim();
    return !!actorName && !!linkName && sameOrganizer(linkName, actorName);
  }
  const addedUid = String(row.addedByUid || '').trim();
  if (addedUid) return addedUid === uid;
  const signedUid = String(row.signedUpWith || '').trim();
  if (signedUid) return signedUid === uid;
  return !!actorName && sameOrganizer(row.addedBy, actorName);
}

/** Etiqueta corta de un partido para mostrar en el check y en el Registro. */
export function autoDropMatchLabel(match, venues = []) {
  const time = String(match?.time || '').trim();
  const venue = match ? String(venueLabel(match, venues) || '').trim() : '';
  return [time, venue].filter(Boolean).join(' · ') || String(match?.date || 'otro partido');
}

/**
 * Otros partidos del mismo día en los que está anotado el jugador en lista de espera
 * y que este organizador puede bajar automáticamente al subirlo.
 */
export function autoDropCandidates({ waitPlayer, match, players = [], matches = [], roster = [], actor = null, venues = [] } = {}) {
  if (!waitPlayer || waitPlayer.waiting !== true || !match?.id || !match.date) return [];
  const key = playerPromoKey(waitPlayer, players, roster);
  if (!key) return [];
  const byId = new Map((matches || []).filter((item) => item?.id).map((item) => [item.id, item]));
  const selected = new Set(Array.isArray(waitPlayer.autoDropPlayerIds) ? waitPlayer.autoDropPlayerIds.map(String) : []);
  const out = [];
  for (const row of players || []) {
    if (!row?.id || row.id === waitPlayer.id || row.matchId === match.id || row.noPlay === true) continue;
    const other = byId.get(row.matchId);
    if (!other || other.cancelled === true || other.date !== match.date) continue;
    if (playerPromoKey(row, players, roster) !== key) continue;
    if (!isOwnAutoDropEntry(row, other, actor)) continue;
    const status = autoDropStatusLabel(row);
    const matchText = autoDropMatchLabel(other, venues);
    out.push({
      playerId: String(row.id),
      matchId: String(other.id),
      time: String(other.time || ''),
      status,
      label: `${matchText} ${status}`,
      checked: selected.has(String(row.id)),
      player: row,
      match: other,
    });
  }
  out.sort((a, b) => a.time.localeCompare(b.time) || a.matchId.localeCompare(b.matchId) || a.playerId.localeCompare(b.playerId));
  return out;
}

/** Actualiza el arreglo persistido de ids marcados para baja automática. */
export function toggleAutoDropId(currentIds, targetId, checked) {
  const id = String(targetId || '').trim();
  const next = new Set((Array.isArray(currentIds) ? currentIds : []).map((x) => String(x || '').trim()).filter(Boolean));
  if (id) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  const arr = [...next];
  return arr.length ? arr : null;
}

/**
 * Resuelve los documentos todavía vigentes entre los marcados en autoDropPlayerIds.
 * Si alguno ya se borró antes de subir al jugador, se omite sin fallar.
 */
export function resolveAutoDropTargets(waitPlayer, players = [], matches = []) {
  const ids = Array.isArray(waitPlayer?.autoDropPlayerIds) ? waitPlayer.autoDropPlayerIds.map(String).filter(Boolean) : [];
  if (!ids.length || !waitPlayer?.id) return [];
  const wanted = new Set(ids);
  const byMatch = new Map((matches || []).filter((item) => item?.id).map((item) => [item.id, item]));
  const targets = [];
  for (const row of players || []) {
    if (!row?.id || !wanted.has(String(row.id))) continue;
    if (row.id === waitPlayer.id || row.matchId === waitPlayer.matchId || row.noPlay === true) continue;
    const match = byMatch.get(row.matchId) || null;
    if (match && match.cancelled === true) continue;
    targets.push({ player: row, match });
  }
  return targets;
}

function addTransferParts(bucket, parts, take, fallbackTo) {
  let left = roundARS(take);
  if (!(left > 0)) return;
  const list = Array.isArray(parts) && parts.length
    ? parts
    : [{ to: fallbackTo || null, amount: left }];
  for (const item of list) {
    if (!(left > 0)) break;
    const amt = roundARS(Math.min(left, Math.max(0, Number(item?.amount) || 0)));
    if (!(amt > 0)) continue;
    bucket.push({ to: item?.to || fallbackTo || null, amount: amt });
    left = roundARS(left - amt);
  }
  if (left > 0) bucket.push({ to: fallbackTo || null, amount: left });
}

function mergeTransferParts(parts) {
  const out = [];
  for (const item of parts || []) {
    const amt = roundARS(Number(item?.amount) || 0);
    if (!(amt > 0)) continue;
    const to = item?.to ? String(item.to).trim() : null;
    const hit = out.find((x) => (x.to || null) === to);
    if (hit) hit.amount = roundARS(hit.amount + amt);
    else out.push({ to, amount: amt });
  }
  return out;
}

/**
 * Calcula cuánto pago trasladar desde los partidos dados de baja automáticamente
 * hacia el partido al que sube, y cuánto excedente pasa a crédito a favor.
 *
 * - Si lo pagado en el/los partidos de baja < precio del partido al que sube:
 *   traslada exactamente el monto pagado (queda pago parcial por la diferencia).
 * - Si lo pagado >= precio del partido al que sube:
 *   cubre el partido al que sube y el excedente va a crédito con el organizador.
 */
export function planAutoDropPayment({
  promotedPlayer,
  promotedMatch,
  droppedTargets = [],
  remainingPlayers = [],
  matches = [],
  prices = null,
  roster = [],
  actor = null,
  venues = [],
} = {}) {
  if (!promotedPlayer || !promotedMatch || !droppedTargets.length) {
    return { totalPaid: 0, toApply: 0, surplus: 0, paymentInput: null, creditPlan: null };
  }
  let totalPaid = 0;
  const paidTargets = [];
  for (const item of droppedTargets) {
    const amt = paidAmountToCredit(item?.player);
    if (amt > 0) {
      totalPaid = roundARS(totalPaid + amt);
      paidTargets.push({ ...item, paid: amt });
    }
  }
  if (!(totalPaid > 0)) {
    return { totalPaid: 0, toApply: 0, surplus: 0, paymentInput: null, creditPlan: null };
  }

  const promotedActive = { ...promotedPlayer, waiting: false, waitOrder: null };
  const owed = amountOwed(promotedActive, { players: remainingPlayers, matches, prices, roster });
  const toApply = roundARS(Math.min(totalPaid, Math.max(0, owed)));
  const surplus = roundARS(Math.max(0, totalPaid - toApply));

  let paymentInput = null;
  if (toApply > 0) {
    const prev = paymentParts(promotedPlayer);
    const fallbackWho = String(actor?.name || '').trim() || null;
    let cashAdd = 0;
    let transferAdd = 0;
    let creditAdd = 0;
    let cashTo = prev.cash > 0 ? (promotedPlayer.cashTo || promotedPlayer.receivedBy || null) : null;
    let creditTo = prev.credit > 0 ? (promotedPlayer.creditTo || null) : null;
    const transferParts = [];
    if (prev.transfer > 0) {
      addTransferParts(transferParts, promotedPlayer.transferParts, prev.transfer, promotedPlayer.transferTo || promotedPlayer.receivedBy || fallbackWho);
    }

    let left = toApply;
    for (const item of paidTargets) {
      if (!(left > 0)) break;
      const p = item.player;
      const parts = paymentParts(p);
      if (parts.cash > 0 && left > 0) {
        const take = roundARS(Math.min(left, parts.cash));
        cashAdd = roundARS(cashAdd + take);
        if (!cashTo) cashTo = p.cashTo || p.receivedBy || fallbackWho;
        left = roundARS(left - take);
      }
      if (parts.transfer > 0 && left > 0) {
        const take = roundARS(Math.min(left, parts.transfer));
        transferAdd = roundARS(transferAdd + take);
        addTransferParts(transferParts, p.transferParts, take, p.transferTo || p.receivedBy || fallbackWho);
        left = roundARS(left - take);
      }
      if (parts.credit > 0 && left > 0) {
        const take = roundARS(Math.min(left, parts.credit));
        creditAdd = roundARS(creditAdd + take);
        if (!creditTo) creditTo = p.creditTo || fallbackWho;
        left = roundARS(left - take);
      }
    }

    const totalCash = roundARS((prev.cash || 0) + cashAdd);
    const totalTransfer = roundARS((prev.transfer || 0) + transferAdd);
    const totalCredit = roundARS((prev.credit || 0) + creditAdd);
    const mergedTransfers = mergeTransferParts(transferParts);
    const singleTransferTo = mergedTransfers.length === 1 ? mergedTransfers[0].to : null;

    paymentInput = {
      paid: true,
      split: true,
      freePlay: false,
      cash: totalCash,
      transfer: totalTransfer,
      pendingTransfer: roundARS(prev.pending || 0),
      fromCredit: totalCredit,
      cashTo: totalCash > 0 ? (cashTo || fallbackWho) : null,
      transferTo: totalTransfer > 0 ? (singleTransferTo || fallbackWho) : null,
      transferParts: mergedTransfers.length > 1 ? mergedTransfers : null,
      pendingTo: prev.pending > 0 ? (promotedPlayer.pendingTo || null) : null,
      creditTo: totalCredit > 0 ? (creditTo || fallbackWho) : null,
      autoCredit: promotedPlayer.autoCredit === true && totalCredit > 0,
    };
  }

  let creditPlan = null;
  if (surplus > 0) {
    const src = paidTargets[0]?.player || promotedPlayer;
    const organizerUid = String(src?.signedUpWith || src?.addedByUid || actor?.uid || '').trim();
    const organizerName = String(src?.signedUpWithName || src?.addedBy || actor?.name || '').trim() || 'Organizador';
    const promotedLabel = autoDropMatchLabel(promotedMatch, venues);
    creditPlan = {
      amount: surplus,
      organizerUid,
      organizerName,
      reason: `Sobrante por baja automática al subir a ${promotedLabel}`,
    };
  }

  return { totalPaid, toApply, surplus, paymentInput, creditPlan };
}

/**
 * v345: partidos donde la baja automática sacó a un titular (ocupaba lugar), así que
 * quedó un lugar libre. Se ordenan por hora. Una entrada por partido.
 */
export function freedSpotsAfterAutoDrop(droppedTargets = []) {
  const out = [];
  const seen = new Set();
  for (const item of droppedTargets || []) {
    const row = item?.player;
    const matchId = String(row?.matchId || item?.match?.id || '');
    if (!row || !matchId || seen.has(matchId)) continue;
    if (row.waiting === true || row.noPlay === true) continue;
    seen.add(matchId);
    out.push({ matchId, playerId: String(row.id || ''), time: String(item?.match?.time || '') });
  }
  out.sort((a, b) => a.time.localeCompare(b.time) || a.matchId.localeCompare(b.matchId));
  return out;
}
