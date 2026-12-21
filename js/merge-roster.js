// v286: unir contactos duplicados de la agenda del organizador.
// Puro: el plan se prueba sin Firebase.
import { labelDate, capitalize } from './dates.js';
import { similarPlayerNames } from './similar-names.js';
import { rosterHeldBy, rosterHolderIds, personKey, phoneIdentity } from './roster.js';
import { creditDocId } from './credit.js';
import { canonicalWa } from './privacy.js';
import { formatARS, methodLabel } from './payments.js';

export const MERGE_NOT_OWN = 'merge-not-own';
export const MERGE_SAME = 'merge-same';
export const MERGE_SHARED_PHONE = 'merge-shared-phone';
export const MERGE_HOLDERS_FULL = 'merge-holders-full';
export const MERGE_PAYMENT_CHOICE = 'merge-payment-choice';

const PAYMENT_FIELDS = [
  'paid', 'amount', 'method', 'receivedBy', 'cash', 'transfer', 'pendingTransfer',
  'fromCredit', 'paidUpdatedBy', 'paidUpdatedAt', 'transferReceivedAt', 'transferReceivedBy',
  'cashTo', 'transferTo', 'pendingTo', 'transferParts', 'freePlay', 'creditTo', 'autoCredit', 'awaiting',
];

export function uniqueIds(ids) {
  const out = [];
  for (const id of ids || []) {
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/** El organizador puede unir esta ficha si la tiene en su agenda (también si es compartida). */
export function canOfferMerge(person, actor) {
  const uid = String(actor?.uid || '').trim();
  if (!person?.id || !uid) return false;
  return rosterHeldBy(person, actor);
}

/** Contactos de la agenda del organizador (incluye fichas compartidas). */
export function ownHeldContacts(roster, actor) {
  return (roster || []).filter((row) => canOfferMerge(row, actor));
}

/** Alias: ahora incluye fichas compartidas. */
export function ownSoleContacts(roster, actor) {
  return ownHeldContacts(roster, actor);
}

/**
 * Pares posibles, usando similarPlayerNames. Sin repetir A-B / B-A.
 * Solo entre los contactos que se pasan (ya filtrados por organizador).
 */
export function duplicateContactPairs(contacts) {
  const rows = (contacts || []).filter((row) => row && row.id && String(row.name || '').trim());
  const pairs = [];
  const seen = new Set();
  for (let i = 0; i < rows.length; i += 1) {
    const left = rows[i];
    const others = rows.filter((row) => row.id !== left.id).map((row) => row.name);
    const hits = similarPlayerNames(left.name, others);
    if (!hits.length) continue;
    for (const name of hits) {
      const right = rows.find((row) => row.id !== left.id && row.name === name);
      if (!right) continue;
      const key = [left.id, right.id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ a: left, b: right });
    }
  }
  return pairs;
}

function matchLabel(match) {
  if (!match?.date) return 'un partido';
  const day = capitalize(labelDate(match.date));
  const time = match.time ? ` ${match.time}` : '';
  return `${day}${time}`;
}

export function hasPayment(player) {
  if (!player) return false;
  if (player.paid === true) return true;
  if (Number(player.amount) > 0) return true;
  if (Number(player.cash) > 0 || Number(player.transfer) > 0) return true;
  if (Number(player.fromCredit) > 0) return true;
  if (Number(player.pendingTransfer) > 0) return true;
  if (player.pendingTransfer === true) return true;
  return false;
}

/** Texto del pago para el diálogo de elección (monto y método). */
export function paymentChoiceLabel(player) {
  const cash = Number(player?.cash) || 0;
  const transfer = Number(player?.transfer) || 0;
  const pending = Number(player?.pendingTransfer) || 0;
  const credit = Number(player?.fromCredit) || 0;
  const amount = Number(player?.amount) || 0;
  const parts = [];
  if (cash > 0) parts.push(`${formatARS(cash)} en efectivo`);
  if (transfer > 0) parts.push(`${formatARS(transfer)} por transferencia`);
  if (pending > 0) parts.push(`${formatARS(pending)} pendiente de transferencia`);
  if (credit > 0) parts.push(`${formatARS(credit)} de crédito`);
  if (parts.length) return parts.join(', ');
  if (amount > 0) {
    const method = methodLabel(player.method);
    return method ? `${formatARS(amount)} · ${method}` : formatARS(amount);
  }
  if (player?.paid === true) return 'Pago cargado';
  return 'Sin pago';
}

function appearance(rosterId, players) {
  const id = String(rosterId || '');
  return (players || []).filter((row) => row && String(row.rosterId || '') === id);
}

/**
 * titular (3) > pendiente/a confirmar (2) > espera (1) > no juega / vacío (0).
 */
export function signupRank(player) {
  if (!player) return -1;
  if (player.waiting === true) return 1;
  if (player.noPlay === true) return 0;
  if (player.tentative === true || player.selfPending === true) return 2;
  return 3;
}

/** Flags de espera/titular para dejar el mejor estado en la ficha que se conserva. */
export function signupStatePatch(from) {
  if (!from) return {};
  if (from.waiting === true) {
    const patch = { waiting: true, tentative: false, tentativeAt: null, noPlay: false, selfPending: false };
    if (from.waitOrder != null) patch.waitOrder = from.waitOrder;
    return patch;
  }
  if (from.noPlay === true) {
    return { noPlay: true, waiting: false, waitOrder: null, tentative: false, tentativeAt: null };
  }
  if (from.tentative === true || from.selfPending === true) {
    const patch = { waiting: false, waitOrder: null, tentative: true, noPlay: false };
    if (from.tentativeAt != null) patch.tentativeAt = from.tentativeAt;
    patch.selfPending = from.selfPending === true;
    return patch;
  }
  const patch = { waiting: false, waitOrder: null, tentative: false, tentativeAt: null, noPlay: false, selfPending: false };
  if (from.rosterAt != null) patch.rosterAt = from.rosterAt;
  return patch;
}

/**
 * Partidos en los que ambos contactos están anotados (titular, espera, pendiente o no jugó).
 * Más reciente primero.
 */
export function overlapMatches(keepId, dropId, players, matches) {
  const keepRows = appearance(keepId, players);
  const dropRows = appearance(dropId, players);
  const byMatch = new Map((matches || []).map((match) => [match.id, match]));
  const out = [];
  const seen = new Set();
  for (const keepPlayer of keepRows) {
    const matchId = String(keepPlayer.matchId || '');
    if (!matchId) continue;
    const dropPlayer = dropRows.find((row) => String(row.matchId || '') === matchId);
    if (!dropPlayer) continue;
    if (seen.has(matchId)) continue;
    seen.add(matchId);
    const match = byMatch.get(matchId) || { id: matchId };
    out.push({
      matchId,
      label: matchLabel(match),
      date: match.date || keepPlayer.matchDate || dropPlayer.matchDate || '',
      time: match.time || '',
      venue: match.venueName || match.venue || '',
      match,
      keepPlayer,
      dropPlayer,
      keepPaid: hasPayment(keepPlayer),
      dropPaid: hasPayment(dropPlayer),
    });
  }
  out.sort((a, b) => String(b.match?.date || '').localeCompare(String(a.match?.date || '')) || String(b.match?.time || '').localeCompare(String(a.match?.time || '')));
  return out;
}

export function bothPaidOverlaps(overlaps) {
  return (overlaps || []).filter((row) => row.keepPaid && row.dropPaid);
}

/** Texto del diálogo previo cuando hay anotaciones en el mismo partido. */
export function overlapAsk(overlaps) {
  const labels = (overlaps || []).map((row) => row.label).filter(Boolean);
  if (!labels.length) return '';
  const list = labels.join(', ');
  const many = labels.length > 1;
  return many
    ? `Estos dos contactos están anotados en los mismos partidos: ${list}. Al unir, queda uno solo en cada uno. ¿Unir igual?`
    : `Estos dos contactos están anotados en el mismo partido: ${list}. Al unir, queda uno solo en ese partido. ¿Unir igual?`;
}

export function mergedHolders(keep, drop) {
  return uniqueIds([...rosterHolderIds(keep || {}), ...rosterHolderIds(drop || {})]);
}

/** Unión de names.{uid}: se conservan las de la ficha que queda; se suman las que solo tenía el duplicado. */
export function mergedNames(keep, drop) {
  const names = { ...(keep?.names || {}) };
  for (const [uid, entry] of Object.entries(drop?.names || {})) {
    if (!names[uid] && entry) names[uid] = { ...entry };
  }
  return names;
}

/**
 * Si otro organizador ve un teléfono en alguna de las fichas y el número
 * elegido es distinto, no unimos: no está definido qué número dejarle visible.
 */
export function sharedPhoneConflict({ keep, drop, actor, phone } = {}) {
  const uid = String(actor?.uid || '').trim();
  const chosen = canonicalWa(phone || '') || '';
  const visible = [];
  for (const person of [keep, drop]) {
    if (!person) continue;
    const others = rosterHolderIds(person).filter((id) => id && id !== uid);
    if (!others.length) continue;
    const current = canonicalWa(person.phone || '') || '';
    if (current) visible.push(current);
  }
  const unique = uniqueIds(visible);
  if (!unique.length) return null;
  if (unique.length > 1) {
    return {
      code: MERGE_SHARED_PHONE,
      message: 'Las dos fichas tienen teléfonos distintos que ve otro organizador. Todavía no está definido cuál número dejarle visible, así que no se unieron.',
    };
  }
  if (chosen !== unique[0]) {
    return {
      code: MERGE_SHARED_PHONE,
      message: 'El otro organizador vería un teléfono distinto al que tiene hoy en su agenda. Todavía no está definido qué número dejarle visible, así que no se unieron.',
    };
  }
  return null;
}

export function mergeBlockReason({ keep, drop, actor } = {}) {
  if (!keep?.id || !drop?.id || keep.id === drop.id) {
    return { code: MERGE_SAME, message: 'Elegí otro contacto.' };
  }
  if (!canOfferMerge(keep, actor) || !canOfferMerge(drop, actor)) {
    return { code: MERGE_NOT_OWN, message: 'Solo podés unir contactos de tu agenda.' };
  }
  const holders = mergedHolders(keep, drop);
  if (holders.length > 8) {
    return { code: MERGE_HOLDERS_FULL, message: 'No se puede unir: la ficha quedaría con más de 8 organizadores.' };
  }
  return null;
}

/**
 * Cómo quedan los contactos: el que une ve el número que eligió;
 * el otro organizador sigue viendo el que ya tenía (se deja su rosterContacts).
 */
export function phoneMergePlan({ keep, drop, keepContact, dropContact, actor, phone } = {}) {
  const uid = String(actor?.uid || '').trim();
  const chosen = canonicalWa(phone || '') || '';
  const keepPhone = canonicalWa(keepContact?.phone || keep?.phone || '') || '';
  const dropPhone = canonicalWa(dropContact?.phone || drop?.phone || '') || '';
  const otherKeep = rosterHolderIds(keep || {}).filter((id) => id && id !== uid);
  const otherDrop = rosterHolderIds(drop || {}).filter((id) => id && id !== uid);
  const keepReserved = otherKeep.length > 0 && !!keepPhone && keepPhone !== chosen;
  const dropReserved = otherDrop.length > 0 && !!dropPhone && dropPhone !== chosen;
  return {
    chosen,
    keepReserved,
    dropReserved,
    leaveKeepContact: keepReserved,
    leaveDropContact: keepReserved || dropReserved,
    writeKeepChosen: !keepReserved && !!chosen,
    writeDropChosen: keepReserved && !!chosen && dropPhone !== chosen,
  };
}

function creditKeysOf(person, players) {
  const keys = [];
  const add = (key) => {
    const clean = String(key || '').trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  };
  if (person?.id) add(`r:${person.id}`);
  const phone = phoneIdentity(person);
  if (phone) add(`p:${phone}`);
  for (const row of players || []) {
    if (String(row?.rosterId || '') !== String(person?.id || '')) continue;
    add(personKey(row, players));
  }
  return keys;
}

export function paymentCopy(from) {
  if (!from) return null;
  const patch = {};
  let any = false;
  for (const key of PAYMENT_FIELDS) {
    if (from[key] === undefined || from[key] === null) continue;
    patch[key] = from[key];
    any = true;
  }
  return any ? patch : null;
}

/**
 * Plan de escritura. keep queda, drop se borra.
 * name y phone son los que eligió el organizador (pueden mezclarse).
 * paymentChoices: { [matchId]: 'keep' | 'drop' } cuando ambos pagaron el mismo partido.
 */
export function mergeRosterPlan({
  keep,
  drop,
  name,
  phone,
  actor,
  players = [],
  matches = [],
  credits = [],
  overlaps = null,
  keepLocked = false,
  dropLocked = false,
  paymentChoices = null,
  keepContact = null,
  dropContact = null,
} = {}) {
  const overlapsNow = overlaps || overlapMatches(keep?.id, drop?.id, players, matches);
  const blocked = mergeBlockReason({ keep, drop, actor });
  if (blocked) return { ok: false, ...blocked };

  const bothPaid = bothPaidOverlaps(overlapsNow);
  const choices = paymentChoices || {};
  if (bothPaid.length) {
    const missing = bothPaid.filter((row) => choices[row.matchId] !== 'keep' && choices[row.matchId] !== 'drop');
    if (missing.length) {
      return {
        ok: false,
        code: MERGE_PAYMENT_CHOICE,
        message: 'Elegí qué pago queda en cada partido donde los dos ya pagaron.',
        overlaps: overlapsNow,
        bothPaid,
        matches: bothPaid,
      };
    }
  }

  const keepName = String(name || keep.name || '').trim();
  const keepPhone = canonicalWa(phone || '') || '';
  const destKey = personKey({ id: keep.id, rosterId: keep.id, phone: keepPhone, phoneKey: phoneIdentity({ phone: keepPhone }) }, []);
  const dropKeys = new Set(creditKeysOf(drop, players));
  const keepKeys = new Set(creditKeysOf(keep, players));
  const fromKeys = new Set([
    ...dropKeys,
    ...keepKeys,
  ]);
  if (destKey) fromKeys.delete(destKey);

  const creditMoves = [];
  for (const row of credits || []) {
    const key = String(row?.personKey || '').trim();
    if (!fromKeys.has(key)) continue;
    if (!destKey || key === destKey) continue;
    const nextId = creditDocId(destKey, row.organizerUid);
    if (!nextId) continue;
    creditMoves.push({
      fromId: row.id || creditDocId(key, row.organizerUid),
      fromKey: key,
      fromDrop: dropKeys.has(key) && !keepKeys.has(key),
      toId: nextId,
      toKey: destKey,
      organizerUid: row.organizerUid,
      organizerName: row.organizerName || '',
      amount: Number(row.amount) || 0,
      name: keepName || row.name || '',
      updatedBy: row.updatedBy || '',
    });
  }

  const dropMatch = new Map();
  for (const row of overlapsNow) dropMatch.set(row.matchId, row);

  const playerPatches = [];
  const playerDeletes = [];
  const invitedByMoves = [];
  const teamReplaces = [];
  const matchCounts = [];

  for (const player of players || []) {
    if (!player?.id) continue;
    const overlap = dropMatch.get(String(player.matchId || ''));
    if (overlap) {
      if (player.id === overlap.dropPlayer.id) {
        playerDeletes.push({ id: player.id, matchId: player.matchId, confirmToken: player.confirmToken || '', shortCode: player.shortCode || '' });
        continue;
      }
      if (player.id === overlap.keepPlayer.id) {
        const patch = { rosterId: keep.id, updatedAt: 0 };
        if (keepName) patch.name = keepName;
        playerPatches.push({ id: player.id, patch });
        continue;
      }
      if (String(player.invitedBy || '') === overlap.dropPlayer.id) {
        invitedByMoves.push({ id: player.id, invitedBy: overlap.keepPlayer.id, invitedByName: keepName || player.invitedByName || '' });
      }
      continue;
    }
    if (String(player.rosterId || '') === drop.id || String(player.rosterId || '') === keep.id) {
      const patch = { rosterId: keep.id, updatedAt: 0 };
      if (keepName) patch.name = keepName;
      playerPatches.push({ id: player.id, patch });
    }
  }

  for (const row of overlapsNow) {
    teamReplaces.push({ matchId: row.matchId, fromPlayerId: row.dropPlayer.id, toPlayerId: row.keepPlayer.id });
    matchCounts.push({ matchId: row.matchId, delta: -1 });
    const keepPatch = playerPatches.find((item) => item.id === row.keepPlayer.id)
      || (playerPatches[playerPatches.push({ id: row.keepPlayer.id, patch: { updatedAt: 0 } }) - 1]);
    const better = signupRank(row.dropPlayer) > signupRank(row.keepPlayer) ? row.dropPlayer : row.keepPlayer;
    Object.assign(keepPatch.patch, signupStatePatch(better));
    const choice = choices[row.matchId];
    if (row.keepPaid && row.dropPaid) {
      if (choice === 'drop') {
        const copy = paymentCopy(row.dropPlayer);
        if (copy) Object.assign(keepPatch.patch, copy);
      }
    } else if (!row.keepPaid && row.dropPaid) {
      const copy = paymentCopy(row.dropPlayer);
      if (copy) Object.assign(keepPatch.patch, copy);
    }
  }
  const byId = new Map();
  for (const row of playerPatches) {
    const prev = byId.get(row.id);
    if (prev) Object.assign(prev.patch, row.patch);
    else byId.set(row.id, row);
  }
  const mergedPatches = [...byId.values()];

  return {
    ok: true,
    keepId: keep.id,
    dropId: drop.id,
    name: keepName,
    phone: keepPhone,
    holders: mergedHolders(keep, drop),
    names: mergedNames(keep, drop),
    mergeFrom: drop.id,
    destKey,
    overlaps: overlapsNow,
    bothPaid,
    playerPatches: mergedPatches,
    playerDeletes,
    invitedByMoves,
    teamReplaces,
    matchCounts,
    creditMoves,
    moveLock: !keepLocked && !!dropLocked,
    redirect: { fromId: drop.id, intoId: keep.id },
    phonePlan: phoneMergePlan({ keep, drop, keepContact, dropContact, actor, phone: keepPhone }),
  };
}

export function mergePhoneLabel(person) {
  const raw = String(person?.phone || '').trim();
  return raw || 'Sin número';
}
