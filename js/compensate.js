// Cálculo de compensación del día entre organizadores. Puro.
import { awaitingItems, isFreePlay, paymentParts, paymentShares, roundARS } from './payments.js';
import { orphanSelfSignupOwner } from './ledger.js';
export function splitModeOf(match) {
  return match?.splitMode === 'signed' ? 'signed' : 'equal';
}

/**
 * ¿Falta cargar el pago? v294: un pago pendiente de confirmar (`awaiting`) todavía no es un pago:
 * quien tiene solo eso también cuenta como «falta cargar el pago» y frena la compensación.
 */
export function playerNeedsPayState(player) {
  if (!player || player.waiting === true) return false;
  if (isFreePlay(player)) return false;
  const parts = paymentParts(player);
  return !(parts.received > 0 || parts.pending > 0);
}

function addMoney(map, uid, name, amount) {
  const money = roundARS(amount);
  if (!(money > 0) || !uid) return;
  const row = map.get(uid) || { uid, name: name || '', collected: 0, entitled: 0 };
  if (name && !row.name) row.name = name;
  row.collected = roundARS(row.collected + money);
  map.set(uid, row);
}

function addEntitled(map, uid, name, amount) {
  const money = roundARS(amount);
  if (!uid) return;
  const row = map.get(uid) || { uid, name: name || '', collected: 0, entitled: 0 };
  if (name) row.name = name;
  row.entitled = roundARS(row.entitled + money);
  map.set(uid, row);
}

/** Quién puede anotar. Si el partido es de todos, son todos los organizadores activos. */
export function matchAdders(match, staff) {
  const people = (staff || []).filter((user) => user?.uid && user.active !== false);
  const adders = Array.isArray(match?.adders) ? match.adders : [];
  const open = !adders.length || adders.includes('*');
  if (open) return people.map((user) => ({ uid: user.uid, name: user.name || '' }));
  const ids = new Set(adders.filter((uid) => uid && uid !== '*'));
  if (match?.createdByUid) ids.add(match.createdByUid);
  return people.filter((user) => ids.has(user.uid)).map((user) => ({ uid: user.uid, name: user.name || '' }));
}

function staffByName(staff) {
  const list = staff || [];
  return (name) => {
    const wanted = String(name || '').trim().toLowerCase();
    if (!wanted) return null;
    return list.find((user) => String(user.name || '').trim().toLowerCase() === wanted) || null;
  };
}

/**
 * A quién le corresponde un jugador en «según quién anotó».
 * Se anotó con (uid o nombre), después Agregó. En Autoservicio, Agregó puede
 * tener el nombre del propio jugador: ahí vale el uid, el token o el creador del partido.
 * null: no se sabe de quién es.
 */
export function signedOwner(player, match, staff) {
  const list = staff || [];
  const byUid = (uid) => (uid ? list.find((user) => user?.uid === uid) || null : null);
  const byName = staffByName(list);
  const pick = (user) => (user ? { uid: user.uid, name: user.name || '' } : null);
  const signedUid = String(player?.signedUpWith || '').trim();
  const signedName = String(player?.signedUpWithName || '').trim();
  if (signedUid || signedName) {
    const user = byUid(signedUid) || byName(signedName);
    if (user) return pick(user);
    return signedName ? { uid: `name:${signedName.toLowerCase()}`, name: signedName } : null;
  }
  if (player?.selfSignup === true) {
    const addedUid = String(player?.addedByUid || '').trim();
    if (addedUid) return pick(byUid(addedUid) || byName(player?.addedBy));
    const owner = orphanSelfSignupOwner(player, match);
    return owner ? pick(byUid(owner.uid)) : null;
  }
  const added = String(player?.addedBy || '').trim();
  if (!added) return null;
  return pick(byName(added)) || { uid: `name:${added.toLowerCase()}`, name: added };
}

/**
 * Lo que el jugador pagó para el cálculo: lo cobrado (efectivo, transferencia, crédito) y lo que
 * «transfiere después». v294: lo pendiente de confirmar (`awaiting`) NO suma hasta que el otro
 * organizador lo confirma; ahí pasa a ser efectivo/transferencia/crédito y suma solo.
 */
function playerAmount(player) {
  if (!player || player.waiting === true || isFreePlay(player)) return 0;
  const parts = paymentParts(player);
  return roundARS(parts.received + parts.pending);
}

/** Lo cobrado, incluido lo que transfiere después. No incluye lo pendiente de confirmar. */
export function collectedSlices(player, staff) {
  if (!player || player.waiting === true || isFreePlay(player)) return [];
  const find = staffByName(staff);
  const slices = [];
  for (const share of paymentShares(player)) {
    if (!(share.amount > 0)) continue;
    const user = find(share.name);
    slices.push({ uid: user?.uid || '', name: user?.name || share.name || '', amount: roundARS(share.amount) });
  }
  return slices.filter((slice) => slice.amount > 0);
}

export function splitEqual(total, people) {
  const count = people.length;
  if (!count) return [];
  const cents = Math.round(roundARS(total) * 100);
  const base = Math.floor(cents / count);
  let rem = cents - base * count;
  return people.map((person) => {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem -= 1;
    return { ...person, amount: (base + extra) / 100 };
  });
}

/**
 * v294: lo pendiente de confirmar, que no entra en el cálculo. Una fila por organizador que tiene que
 * confirmar: { uid, name, total, items: [{ playerId, name, matchId, kind, amount }] }.
 */
export function awaitingByOrganizer(match, players, staff) {
  const people = (players || []).filter((player) => player && player.matchId === match.id && player.waiting !== true && !isFreePlay(player));
  const find = staffByName(staff);
  const byKey = new Map();
  for (const player of people) {
    for (const item of awaitingItems(player)) {
      const user = (staff || []).find((row) => row.uid === item.toUid) || find(item.to);
      const uid = user?.uid || item.toUid || `name:${String(item.to || '').toLowerCase()}`;
      const row = byKey.get(uid) || { uid, name: user?.name || item.to || '', total: 0, items: [] };
      row.total = roundARS(row.total + roundARS(item.amount));
      row.items.push({ playerId: player.id, name: player.name || 'Jugador', matchId: match.id, kind: item.kind, amount: roundARS(item.amount) });
      byKey.set(uid, row);
    }
  }
  return [...byKey.values()];
}

export function matchCompensation(match, players, staff) {
  const people = (players || []).filter((player) => player.matchId === match.id && player.waiting !== true);
  const awaiting = awaitingByOrganizer(match, players, staff);
  const missing = people.filter(playerNeedsPayState).map((player) => {
    const hold = awaitingItems(player);
    return {
      playerId: player.id,
      name: player.name || 'Jugador',
      matchId: match.id,
      ...(hold.length ? { awaitingBy: [...new Set(hold.map((item) => item.to).filter(Boolean))] } : {}),
    };
  });
  const rows = new Map();
  const adders = matchAdders(match, staff);
  for (const person of adders) addEntitled(rows, person.uid, person.name, 0);
  let total = 0;
  for (const player of people) {
    const amount = playerAmount(player);
    total = roundARS(total + amount);
    for (const slice of collectedSlices(player, staff)) addMoney(rows, slice.uid, slice.name, slice.amount);
  }
  const ordered = [...adders].sort((a, b) => a.name.localeCompare(b.name, 'es') || a.uid.localeCompare(b.uid));
  if (splitModeOf(match) === 'signed') {
    let unassigned = 0;
    for (const player of people) {
      const amount = playerAmount(player);
      const owner = signedOwner(player, match, staff);
      if (!owner) unassigned = roundARS(unassigned + amount);
      else if (amount > 0 || !owner.uid.startsWith('name:')) addEntitled(rows, owner.uid, owner.name, amount);
    }
    // Sin organizador conocido: se reparte entre los que pueden anotar, como en partes iguales.
    if (unassigned > 0) for (const share of splitEqual(unassigned, ordered)) addEntitled(rows, share.uid, share.name, share.amount);
  } else {
    for (const share of splitEqual(total, ordered)) addEntitled(rows, share.uid, share.name, share.amount);
  }
  return { missing, total, rows: [...rows.values()], awaiting };
}

export function dayCompensation(matches, players, staff) {
  const active = (matches || []).filter((match) => match?.cancelled !== true);
  const missing = [];
  const awaiting = new Map();
  const rows = new Map();
  for (const match of active) {
    const one = matchCompensation(match, players, staff);
    missing.push(...one.missing.map((item) => ({ ...item, date: match.date, time: match.time })));
    for (const row of one.awaiting) {
      const prev = awaiting.get(row.uid) || { uid: row.uid, name: row.name, total: 0, items: [] };
      prev.total = roundARS(prev.total + row.total);
      prev.items.push(...row.items.map((item) => ({ ...item, date: match.date, time: match.time })));
      awaiting.set(row.uid, prev);
    }
    for (const row of one.rows) {
      const prev = rows.get(row.uid) || { uid: row.uid, name: row.name, collected: 0, entitled: 0 };
      if (row.name) prev.name = row.name;
      prev.collected = roundARS(prev.collected + row.collected);
      prev.entitled = roundARS(prev.entitled + row.entitled);
      rows.set(row.uid, prev);
    }
  }
  const list = [...rows.values()].filter((row) => row.collected > 0 || row.entitled > 0).sort((a, b) => a.name.localeCompare(b.name));
  return { missing, rows: list, transfers: missing.length ? [] : minimalTransfers(list), awaiting: [...awaiting.values()] };
}

/** Quién cobró de más le pasa la diferencia a quien cobró de menos. Lista mínima. */
export function minimalTransfers(rows) {
  const extra = (rows || []).filter((row) => row.collected > row.entitled).map((row) => ({ ...row, left: roundARS(row.collected - row.entitled) })).sort((a, b) => b.left - a.left || a.uid.localeCompare(b.uid));
  const short = (rows || []).filter((row) => row.entitled > row.collected).map((row) => ({ ...row, left: roundARS(row.entitled - row.collected) })).sort((a, b) => b.left - a.left || a.uid.localeCompare(b.uid));
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < extra.length && j < short.length) {
    const amount = roundARS(Math.min(extra[i].left, short[j].left));
    if (amount > 0) {
      transfers.push({
        fromUid: extra[i].uid,
        fromName: extra[i].name,
        toUid: short[j].uid,
        toName: short[j].name,
        amount,
        doneAt: null,
        stale: false,
        removed: false,
      });
    }
    extra[i].left = roundARS(extra[i].left - amount);
    short[j].left = roundARS(short[j].left - amount);
    if (!(extra[i].left > 0)) i += 1;
    if (!(short[j].left > 0)) j += 1;
  }
  return transfers;
}

// v294: `awaiting` ya no entra: el cálculo no lo cuenta. Al confirmarlo pasa a cash/transfer/credit y ahí sí cambia.
export function compensationFingerprint(matches, players, staff) {
  const body = {
    matches: (matches || []).map((match) => ({
      id: match.id, date: match.date, cancelled: match.cancelled === true, split: splitModeOf(match),
      adders: match.adders || [], price: match.price ?? null, createdByUid: match.createdByUid || '',
    })),
    players: (players || []).filter((player) => player.waiting !== true).map((player) => ({
      id: player.id, matchId: player.matchId, free: player.freePlay === true, signed: player.signedUpWith || '',
      added: player.addedBy || '', paid: player.paid === true, amount: player.amount ?? null,
      cash: player.cash ?? null, transfer: player.transfer ?? null, pending: player.pendingTransfer ?? null,
      credit: player.fromCredit ?? null, cashTo: player.cashTo || '', transferTo: player.transferTo || '',
      pendingTo: player.pendingTo || '', creditTo: player.creditTo || '', receivedBy: player.receivedBy || '',
      parts: player.transferParts || null,
    })),
    staff: (staff || []).map((user) => user.uid).sort(),
  };
  return JSON.stringify(body);
}

export function reconcileTransfers(previous, next) {
  const prev = previous || [];
  const fresh = (next || []).map((transfer) => {
    const old = prev.find((item) => item.fromUid === transfer.fromUid && item.toUid === transfer.toUid && !item.removed);
    if (!old?.doneAt) return { ...transfer, doneAt: old?.doneAt || null, stale: false, removed: false };
    return { ...transfer, doneAt: old.doneAt, stale: old.amount !== transfer.amount, removed: false };
  });
  for (const old of prev) {
    if (!old.doneAt || old.removed) continue;
    if (fresh.some((item) => item.fromUid === old.fromUid && item.toUid === old.toUid)) continue;
    fresh.push({ ...old, stale: true, removed: true });
  }
  return fresh;
}
