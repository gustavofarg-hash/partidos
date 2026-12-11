// Pagos por jugador. Funciones puras: la UI y el store las usan igual,
// y las pruebas no necesitan el navegador ni Firebase.
//
// En el documento del jugador (players/{id}):
//   paid: bool                      (true solo si ya se cobró algo)
//   amount: number | null           (pesos cobrados: efectivo + transferencia)
//   method: "efectivo" | "transferencia" | null
//   cash: number | null             (efectivo cobrado; 0 si el formulario nuevo no usó efectivo)
//   transfer: number | null         (transferencia cobrada)
//   pendingTransfer: number | null  (prometió transferir; NO entra en amount)
//   transferReceivedAt: number | null
//   transferReceivedBy: string | null
//   cashTo: string | null           (quién cobró el efectivo)
//   transferTo: string | null       (quién cobró la transferencia, si es uno solo)
//   transferParts: { to, amount }[] | null  (transferencias a organizadores distintos)
//   pendingTo: string | null        (a quién le va a transferir)
//   receivedBy: string | null       (quién cobró; null = sin especificar)
//   paidUpdatedBy: string
//   paidUpdatedAt: number           (epoch ms)
//
// Un pago viejo no tiene cash/transfer/pendingTransfer: se lee entero
// como efectivo o como transferencia según method.
// Si no hay cashTo/transferTo/pendingTo/transferParts, receivedBy vale
// para el efectivo y para la transferencia.

import { canonicalOrganizerName, sameOrganizer, sameOrganizerIdentity } from './organizers.js';
export const MAX_AMOUNT = 1_000_000_000;
export const MAX_TRANSFER_PARTS = 6;
export const PAYMENT_METHODS = ['efectivo', 'transferencia'];
const METHOD_LABEL = { efectivo: 'Efectivo', transferencia: 'Transferencia', credito: 'Crédito' };

/** Cuánto del saldo alcanza para este partido. El resto sigue debiendo. */
export function autoCreditTake(owed, balance) {
  const due = roundARS(Math.max(0, Number(owed) || 0));
  const have = roundARS(Math.max(0, Number(balance) || 0));
  const pay = roundARS(Math.min(due, have));
  return { pay, left: roundARS(due - pay) };
}

/**
 * Si el partido ya se pagó con crédito automático por encima de la parte
 * de la promo, eso es lo que vuelve al saldo. El efectivo no se toca.
 */
export function autoCreditExcess({ received = 0, fromCredit = 0, auto = false, share = 0 } = {}) {
  if (auto !== true) return 0;
  const over = roundARS((Number(received) || 0) - (Number(share) || 0));
  const credit = roundARS(Math.max(0, Number(fromCredit) || 0));
  if (!(over > 0) || !(credit > 0)) return 0;
  return roundARS(Math.min(credit, over));
}

export function roundARS(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * Reparte un monto en orden. Cada uno recibe como máximo lo que debe.
 * Lo que no alcanza deja en cero a los últimos. Lo que sobra no se asigna.
 */
export function allocateAcrossDebts(amount, dues) {
  let left = roundARS(Math.max(0, Number(amount) || 0));
  const parts = (dues || []).map((due) => {
    const cap = Math.max(0, roundARS(Number(due) || 0));
    const give = Math.min(cap, left);
    left = roundARS(left - give);
    return give;
  });
  return { parts, left };
}

/**
 * Un pago de deudas viejas cubre primero el partido más viejo.
 * Cada parte (efectivo, transferencia, pendiente, crédito) sigue sobre lo que queda.
 * debts ya vienen ordenadas de la más vieja a la más nueva.
 */
export function settleOldestDebts({ cash = 0, transfer = 0, pending = 0, credit = 0, debts = [] } = {}) {
  let leftOwed = (debts || []).map((debt) => Math.max(0, roundARS(Number(debt?.owed) || 0)));
  const take = (amount) => {
    const split = allocateAcrossDebts(amount, leftOwed);
    leftOwed = leftOwed.map((due, i) => roundARS(due - split.parts[i]));
    return split;
  };
  const cashSplit = take(cash);
  const transferSplit = take(transfer);
  const pendingSplit = take(pending);
  const creditSplit = take(credit);
  const rows = (debts || []).map((debt, i) => {
    const applied = roundARS(cashSplit.parts[i] + transferSplit.parts[i] + pendingSplit.parts[i] + creditSplit.parts[i]);
    return {
      ...debt,
      cash: cashSplit.parts[i],
      transfer: transferSplit.parts[i],
      pending: pendingSplit.parts[i],
      credit: creditSplit.parts[i],
      applied,
    };
  }).filter((row) => row.applied > 0);
  return {
    rows,
    left: roundARS(cashSplit.left + transferSplit.left + pendingSplit.left + creditSplit.left),
    // v300d: lo que sobra de cada parte. El efectivo y la transferencia que sobran quedan como saldo a favor.
    cashLeft: cashSplit.left,
    transferLeft: transferSplit.left,
    pendingLeft: pendingSplit.left,
    creditLeft: creditSplit.left,
  };
}

/**
 * v300: lo que queda de «Transfiere después» en un partido viejo después de cobrarle algo.
 * Lo cobrado (efectivo, transferencia, crédito) y lo nuevo que se promete bajan la deuda;
 * el pendiente de antes no puede ser más que lo que todavía falta. owed es lo que faltaba cobrar
 * antes de este pago (el pendiente no cuenta como cobrado). Cobrar todo lo limpia; cobrar 3.000 de
 * 5.000 lo deja en 2.000.
 */
export function pendingAfterSettle({ prevPending = 0, owed = 0, settled = 0 } = {}) {
  const prev = Math.max(0, roundARS(Number(prevPending) || 0));
  const left = Math.max(0, roundARS((Number(owed) || 0) - (Number(settled) || 0)));
  return Math.min(prev, left);
}

/**
 * v300: las partes de un partido viejo después de «Cancelar primero las deudas más viejas».
 * prev: paymentParts de antes. row: lo que le tocó ({ cash, transfer, pending, credit, owed }).
 * Lo cobrado se suma; el «Transfiere después» de antes baja (entero: se limpia; parcial: queda lo que falta).
 */
export function partsAfterOldDebt(prev, row) {
  const cash = roundARS((prev?.cash || 0) + (row?.cash || 0));
  const transfer = roundARS((prev?.transfer || 0) + (row?.transfer || 0));
  const credit = roundARS((prev?.credit || 0) + (row?.credit || 0));
  // Si el pendiente de antes es de otro organizador, no se toca (sameCollector lo decide en la app).
  const kept = row?.keepPending === true ? roundARS(prev?.pending || 0) : pendingAfterSettle({
    prevPending: prev?.pending || 0,
    owed: row?.owed || 0,
    settled: roundARS((row?.cash || 0) + (row?.transfer || 0) + (row?.credit || 0) + (row?.pending || 0)),
  });
  return { cash, transfer, credit, pending: roundARS(kept + (row?.pending || 0)) };
}

/**
 * Lo que sobra de un pago dividido (efectivo y transferencia ya cobrados)
 * queda como saldo a favor de quien paga, con el organizador que lo recibió.
 */
export function splitLeftoverCredit({ playerName, cashLeft = 0, cashTo = '', transferLeft = 0, transferTo = '' } = {}) {
  const items = [];
  const push = (amount, name) => {
    const n = roundARS(amount);
    const who = String(name || '').trim();
    if (!(n > 0) || !who) return;
    const found = items.find((item) => sameOrganizer(item.name, who));
    if (found) found.amount = roundARS(found.amount + n);
    else items.push({ name: who, amount: n });
  };
  push(cashLeft, cashTo);
  push(transferLeft, transferTo);
  const name = String(playerName || '').trim() || 'el jugador';
  return items.map((item) => ({
    ...item,
    text: `Sobra ${formatARS(item.amount)}: queda como saldo a favor de ${name} con ${item.name}.`,
  }));
}

/** "Se aplicó $5.000 a 01/10 21:00 y $2.000 a 08/10 21:00". */
export function settlementSummary(rows) {
  const applied = (rows || []).filter((row) => row.applied > 0 && row.label);
  if (!applied.length) return '';
  const bits = applied.map((row) => `${formatARS(row.applied)} a ${row.label}`);
  if (bits.length === 1) return `Se aplicó ${bits[0]}`;
  const last = bits.pop();
  return `Se aplicó ${bits.join(', ')} y ${last}`;
}

/** "$5.000" / "$5.000,50" — separador de miles "." y decimales ",". */
export function formatARS(amount) {
  const n = roundARS(amount);
  if (!Number.isFinite(n)) return '$0';
  const neg = n < 0;
  const abs = Math.abs(n);
  const cents = Math.round((abs - Math.trunc(abs)) * 100);
  const intPart = Math.trunc(abs).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const body = cents ? `${intPart},${String(cents).padStart(2, '0')}` : intPart;
  return `${neg ? '-' : ''}$${body}`;
}

/**
 * Acepta 5000, 5.000, 5.000,50, 5000,50, $5.000 y 5000.50.
 * Devuelve { ok, amount } o { ok:false, error }.
 */
export function parseAmount(raw) {
  let s = String(raw ?? '').trim().replace(/\s+/g, '').replace(/^\$/, '');
  if (!s) return { ok: false, error: 'Poné el monto.' };
  let normalized;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+(,\d{1,2})?$/.test(s)) {
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    normalized = s;
  } else {
    return { ok: false, error: 'El monto no es válido.' };
  }
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0 || n > MAX_AMOUNT) return { ok: false, error: 'El monto no es válido.' };
  return { ok: true, amount: roundARS(n) };
}

export function methodLabel(method) {
  return METHOD_LABEL[method] || '';
}

function finiteMoney(value) {
  const n = Number(value);
  return Number.isFinite(n) ? roundARS(n) : 0;
}

/** Juega gratis: no debe nada, aunque el documento viejo todavía tenga montos. */
export function isFreePlay(player) {
  return player?.freePlay === true;
}

/** true si el documento ya usa efectivo / transferencia / pendiente por separado. */
export function isSplitPayment(player) {
  if (!player) return false;
  return player.cash != null || player.transfer != null || player.pendingTransfer != null || player.fromCredit != null;
}

/**
 * Partes del pago. En un pago viejo, todo el monto va a efectivo o a transferencia.
 * received es solo lo cobrado. pending no entra ahí.
 */
export function paymentParts(player) {
  const empty = { cash: 0, transfer: 0, pending: 0, credit: 0, received: 0, split: false };
  if (!player || isFreePlay(player)) return empty;
  if (!isSplitPayment(player)) {
    if (player.paid !== true) return empty;
    const received = finiteMoney(player.amount);
    if (player.method === 'transferencia') return { ...empty, transfer: received, received };
    if (player.method === 'efectivo') return { ...empty, cash: received, received };
    if (player.method === 'credito') return { ...empty, credit: received, received };
    return { ...empty, received };
  }
  const cash = finiteMoney(player.cash);
  const transfer = finiteMoney(player.transfer);
  const pending = finiteMoney(player.pendingTransfer);
  const credit = finiteMoney(player.fromCredit);
  return { cash, transfer, pending, credit, received: roundARS(cash + transfer + credit), split: true };
}

export function sumParts(players) {
  const acc = { cash: 0, transfer: 0, pending: 0, received: 0 };
  for (const player of players || []) {
    const parts = paymentParts(player);
    acc.cash = roundARS(acc.cash + parts.cash);
    acc.transfer = roundARS(acc.transfer + parts.transfer);
    acc.pending = roundARS(acc.pending + parts.pending);
    acc.received = roundARS(acc.received + parts.received);
  }
  return acc;
}

/** true si el pago ya dice quién cobró cada parte. */
export function hasPaymentDirection(player) {
  if (!player) return false;
  return player.cashTo != null || player.transferTo != null || player.pendingTo != null || player.creditTo != null
    || (Array.isArray(player.transferParts) && player.transferParts.length > 0);
}

/**
 * Cada parte con su organizador. Sin los campos nuevos, receivedBy cubre
 * efectivo y transferencia, y lo pendiente queda en quien lo anotó (paidUpdatedBy).
 */
export function paymentShares(player) {
  const parts = paymentParts(player);
  const directed = hasPaymentDirection(player);
  const legacy = String(player?.receivedBy || '').trim();
  const shares = [];
  if (!parts.split && parts.received > 0 && parts.cash === 0 && parts.transfer === 0 && parts.credit === 0) {
    shares.push({ kind: 'received', name: legacy, amount: parts.received });
  }
  if (parts.cash > 0) {
    shares.push({ kind: 'cash', name: directed ? String(player?.cashTo || '').trim() : legacy, amount: parts.cash });
  }
  if (parts.transfer > 0) {
    if (Array.isArray(player?.transferParts) && player.transferParts.length) {
      for (const part of player.transferParts) {
        const amount = finiteMoney(part?.amount);
        if (amount > 0) shares.push({ kind: 'transfer', name: String(part?.to || '').trim(), amount });
      }
    } else {
      shares.push({
        kind: 'transfer',
        name: directed ? String(player?.transferTo || '').trim() : legacy,
        amount: parts.transfer,
      });
    }
  }
  if (parts.credit > 0) {
    shares.push({ kind: 'credit', name: String(player?.creditTo || '').trim(), amount: parts.credit });
  }
  if (parts.pending > 0) {
    const name = directed ? String(player?.pendingTo || '').trim() : String(player?.paidUpdatedBy || '').trim();
    shares.push({ kind: 'pending', name, amount: parts.pending });
  }
  let transferIndex = 0;
  return shares.map((share) => {
    if (share.kind !== 'transfer' || !(Array.isArray(player?.transferParts) && player.transferParts.length > 1)) return share;
    const row = { ...share, partIndex: transferIndex };
    transferIndex += 1;
    return row;
  });
}

/**
 * v299: al guardar el formulario de pago, qué parte de lo que muestra ya estaba cargada (y no se toca) y
 * qué parte es nueva. El formulario arranca con el pago completo del jugador (efectivo y transferencia con
 * su cobrador); sin esto, lo que cobró otro organizador se leía como un pago nuevo suyo, se borraba y volvía
 * a «pendiente de confirmar». Mismo cobrador y mismo medio: lo que ya estaba se conserva hasta el monto
 * que quedó en el formulario (si lo bajaron, se conserva menos), y solo la diferencia es nueva. Si cambió el
 * cobrador, todo es nuevo. Una transferencia repartida entre varios cobradores con el mismo total y el
 * cobrador de siempre en el formulario se conserva entera.
 * `same(a, b)` dice si dos nombres son el mismo cobrador. Un cobrador que no consta cuenta como el del formulario.
 */
export function splitKeptNew(player, { cash = 0, cashTo = '', transfer = 0, transferTo = '' } = {}, same = null) {
  const alike = typeof same === 'function' ? same : (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const shares = paymentShares(player);
  const out = { cash: { kept: [], add: 0 }, transfer: { kept: [], add: 0 } };
  for (const [kind, wanted, to] of [['cash', cash, cashTo], ['transfer', transfer, transferTo]]) {
    const amount = roundARS(Number(wanted) || 0);
    if (!(amount > 0)) continue;
    const rows = shares.filter((share) => share.kind === kind && share.amount > 0);
    const total = roundARS(rows.reduce((sum, share) => sum + share.amount, 0));
    if (kind === 'transfer' && rows.length > 1 && amount === total && alike(to, rows[0].name)) {
      out.transfer.kept = rows.map((share) => ({ name: share.name, amount: share.amount }));
      continue;
    }
    const mine = rows.filter((share) => !share.name || alike(share.name, to));
    const have = roundARS(mine.reduce((sum, share) => sum + share.amount, 0));
    const keep = roundARS(Math.min(have, amount));
    if (keep > 0) out[kind].kept = [{ name: mine.find((share) => share.name)?.name || String(to || '').trim(), amount: keep }];
    out[kind].add = roundARS(amount - keep);
  }
  return out;
}

/**
 * Los cobros de un guardado, listos para repartirlos entre partidos y deudas (settle.js).
 * `kept` son los que ya estaban cargados y no se tocaron ({ kind, name, amount }): van primero y entran como
 * ya confirmados sea quien sea el cobrador. Lo nuevo de otro organizador (uid distinto de `me`) queda sin
 * confirmar. `identity(name)` devuelve { uid, name }.
 */
export function buildReceiptParts({ cash, cashTo, transfer, transferTo, credit, creditTo, kept = [] }, me, identity, round = roundARS) {
  const part = (kind, amount, name, already) => {
    const money = round(amount);
    if (!(money > 0)) return null;
    const who = identity(name);
    const uid = who.uid;
    return { kind, amount: money, name: who.name || String(name || '').trim() || me.name, uid, confirmed: already === true || !uid || uid === me.uid };
  };
  return [
    ...kept.map((row) => part(row.kind, row.amount, row.name || (row.kind === 'cash' ? cashTo : transferTo), true)),
    part('cash', cash, cashTo), part('transfer', transfer, transferTo), part('credit', credit, creditTo),
  ].filter(Boolean);
}

/** v299: las partes de una transferencia repartida siguen en el orden en que estaban; lo nuevo va al final. */
export function keepPartsOrder(bits, player, same = null) {
  const alike = typeof same === 'function' ? same : (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const before = paymentShares(player).filter((share) => share.kind === 'transfer').map((share) => share.name);
  const rank = (bit) => {
    const at = before.findIndex((name) => alike(name, bit.to));
    return at < 0 ? before.length : at;
  };
  return bits.map((bit, i) => ({ bit, i })).sort((a, b) => rank(a.bit) - rank(b.bit) || a.i - b.i).map((row) => row.bit);
}

/** El pago de este jugador sin esa parte. Lo demás queda igual. */
export function paymentWithoutShare(player, share) {
  const parts = paymentParts(player);
  let cash = parts.cash;
  let transfer = parts.transfer;
  let pending = parts.pending;
  let credit = parts.credit;
  let transferParts = Array.isArray(player?.transferParts)
    ? player.transferParts.map((part) => ({ to: String(part?.to || '').trim(), amount: finiteMoney(part?.amount) })).filter((part) => part.amount > 0 && part.to)
    : null;
  if (share?.kind === 'cash') cash = 0;
  else if (share?.kind === 'credit') credit = 0;
  else if (share?.kind === 'pending') pending = 0;
  else if (share?.kind === 'received') { cash = 0; transfer = 0; credit = 0; }
  else if (share?.kind === 'transfer') {
    if (transferParts && transferParts.length > 1 && Number.isInteger(share.partIndex)) {
      transferParts = transferParts.filter((_, index) => index !== share.partIndex);
      transfer = roundARS(transferParts.reduce((sum, part) => sum + part.amount, 0));
    } else {
      transfer = 0;
      transferParts = null;
    }
  }
  const received = roundARS(cash + transfer + credit);
  if (!(received > 0) && !(pending > 0)) return { paid: false, split: true, freePlay: false };
  const oneTransfer = transferParts && transferParts.length === 1 ? transferParts[0] : null;
  return {
    paid: received > 0,
    split: true,
    freePlay: false,
    cash,
    transfer,
    pendingTransfer: pending,
    fromCredit: credit,
    cashTo: cash > 0 ? (player.cashTo || null) : null,
    transferTo: oneTransfer ? oneTransfer.to : (transfer > 0 && !(transferParts && transferParts.length > 1) ? (player.transferTo || null) : null),
    transferParts: transferParts && transferParts.length > 1 ? transferParts : null,
    pendingTo: pending > 0 ? (player.pendingTo || null) : null,
    creditTo: credit > 0 ? (player.creditTo || null) : null,
    autoCredit: player?.autoCredit === true && credit > 0,
  };
}

/**
 * Al anular una parte: el crédito usado vuelve al saldo.
 * Si efectivo o transferencia habían dejado saldo de más, esa diferencia se saca.
 */
export function annulCreditDeltas(player, share, due = 0) {
  const parts = paymentParts(player);
  const moves = [];
  if (share?.kind === 'credit' && share.amount > 0) {
    moves.push({ name: String(share.name || player?.creditTo || '').trim(), delta: roundARS(share.amount) });
  }
  if (share?.kind === 'cash' || share?.kind === 'transfer' || share?.kind === 'credit' || share?.kind === 'received') {
    const removed = share.kind === 'received' ? parts.received : roundARS(share.amount);
    const next = roundARS(Math.max(0, parts.received - removed));
    const before = roundARS(Math.max(0, parts.received - roundARS(due)));
    const after = roundARS(Math.max(0, next - roundARS(due)));
    const claw = roundARS(before - after);
    if (claw > 0) moves.push({ name: String(share.name || '').trim(), delta: -claw });
  }
  const byName = new Map();
  for (const move of moves) {
    const key = move.name;
    byName.set(key, roundARS((byName.get(key) || 0) + move.delta));
  }
  return [...byName.entries()].filter(([, delta]) => delta !== 0).map(([name, delta]) => ({ name, delta }));
}

function snapshotParts(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((part) => ({ to: String(part?.to || '').trim(), amount: roundARS(part?.amount) }))
    .filter((part) => part.to && part.amount > 0);
}

/** Los montos de un jugador, para saber qué cambió un Guardar. */
export function payBatchSnapshot(player) {
  const parts = paymentParts(player || {});
  return {
    playerId: String(player?.id || ''),
    cash: parts.cash,
    transfer: parts.transfer,
    pending: parts.pending,
    credit: parts.credit,
    cashTo: String(player?.cashTo || '').trim(),
    transferTo: String(player?.transferTo || '').trim(),
    pendingTo: String(player?.pendingTo || '').trim(),
    creditTo: String(player?.creditTo || '').trim(),
    transferParts: snapshotParts(player?.transferParts),
    autoCredit: player?.autoCredit === true,
    freePlay: isFreePlay(player),
  };
}

/** El lote de un Guardar. Primero el que coincide entero; si no, el pendiente que sigue igual. */
export function findPlayerPayBatch(batches, player) {
  const list = (batches || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  const snap = payBatchSnapshot(player);
  const exact = list.find((batch) => {
    const row = (batch.payments || []).find((item) => item.playerId === player.id);
    return row && samePaySnapshot(snap, row.after);
  });
  if (exact) return exact;
  const pending = paymentParts(player).pending;
  if (!(pending > 0)) return null;
  return list.find((batch) => {
    const row = (batch.payments || []).find((item) => item.playerId === player.id);
    if (!row) return false;
    const added = roundARS((row.after?.pending || 0) - (row.before?.pending || 0));
    return added > 0 && roundARS(row.after?.pending || 0) === pending;
  }) || null;
}

/** Filas de ese Guardar a las que les sumó Transfiere después. */
export function payBatchAddedPending(batch) {
  return (batch?.payments || []).filter((row) => roundARS((row.after?.pending || 0) - (row.before?.pending || 0)) > 0);
}

/** Invitados (y el anfitrión) a quienes ese Guardar les dejó el Transfiere después que todavía tienen. */
export function payBatchPendingPeers(players, batch) {
  const peers = [];
  for (const row of batch?.payments || []) {
    const added = roundARS((row.after?.pending || 0) - (row.before?.pending || 0));
    if (!(added > 0)) continue;
    const player = (players || []).find((item) => item.id === row.playerId);
    if (!player) continue;
    if (roundARS(paymentParts(player).pending) !== roundARS(row.after?.pending || 0)) continue;
    peers.push({ player, added });
  }
  return peers;
}

export function samePaySnapshot(a, b) {
  if (!a || !b) return false;
  const keys = ['cash', 'transfer', 'pending', 'credit'];
  if (keys.some((key) => roundARS(a[key]) !== roundARS(b[key]))) return false;
  if (['cashTo', 'transferTo', 'pendingTo', 'creditTo'].some((key) => String(a[key] || '') !== String(b[key] || ''))) return false;
  if (!!a.autoCredit !== !!b.autoCredit || !!a.freePlay !== !!b.freePlay) return false;
  const left = snapshotParts(a.transferParts);
  const right = snapshotParts(b.transferParts);
  if (left.length !== right.length) return false;
  return left.every((part, index) => part.to === right[index].to && part.amount === right[index].amount);
}

/** El pago que había antes de ese Guardar. */
export function payInputFromSnapshot(snap) {
  if (!snap || snap.freePlay) return { freePlay: true, paid: true, split: true };
  const cash = roundARS(snap.cash);
  const transfer = roundARS(snap.transfer);
  const pending = roundARS(snap.pending);
  const credit = roundARS(snap.credit);
  const parts = snapshotParts(snap.transferParts);
  if (!(cash + transfer + credit > 0) && !(pending > 0)) return { paid: false, split: true, freePlay: false };
  return {
    paid: cash + transfer + credit > 0,
    split: true,
    freePlay: false,
    cash,
    transfer,
    pendingTransfer: pending,
    fromCredit: credit,
    cashTo: cash > 0 ? (snap.cashTo || null) : null,
    transferTo: transfer > 0 && parts.length <= 1 ? (snap.transferTo || null) : null,
    transferParts: parts.length > 1 ? parts : null,
    pendingTo: pending > 0 ? (snap.pendingTo || null) : null,
    creditTo: credit > 0 ? (snap.creditTo || null) : null,
    autoCredit: snap.autoCredit === true && credit > 0,
  };
}

export function snapshotAfterPayment(player, input, who) {
  const rec = paymentRecord(input, who, Date.now());
  if (!rec.ok) return null;
  return payBatchSnapshot({ ...(player || {}), ...rec.patch, id: player?.id || '' });
}

/** Quién cobró plata nueva en ese Guardar. */
export function payBatchCollectorNames(batch) {
  const names = [];
  const add = (name) => {
    const clean = String(name || '').trim();
    if (clean && !names.some((have) => sameOrganizerIdentity(have, clean))) names.push(clean);
  };
  for (const row of batch?.payments || []) {
    const before = row?.before || {};
    const after = row?.after || {};
    if (roundARS(after.cash) > roundARS(before.cash)) add(after.cashTo);
    if (roundARS(after.pending) > roundARS(before.pending)) add(after.pendingTo);
    if (roundARS(after.credit) > roundARS(before.credit)) add(after.creditTo);
    if (roundARS(after.transfer) > roundARS(before.transfer)) {
      const parts = snapshotParts(after.transferParts);
      if (parts.length > 1) parts.forEach((part) => add(part.to));
      else add(after.transferTo);
    }
  }
  return names;
}

export function reversedCreditMoves(credits) {
  const by = new Map();
  for (const move of credits || []) {
    const delta = roundARS(-(Number(move?.delta) || 0));
    if (!delta || !move?.organizerUid || !move?.personKey) continue;
    const key = `${move.personKey}|${move.organizerUid}`;
    const prev = by.get(key);
    if (prev) prev.delta = roundARS(prev.delta + delta);
    else by.set(key, {
      personKey: String(move.personKey),
      organizerUid: String(move.organizerUid),
      organizerName: String(move.organizerName || ''),
      name: String(move.name || ''),
      delta,
    });
  }
  return [...by.values()].filter((move) => move.delta !== 0);
}

/**
 * Deshace un Guardar entero si cada jugador sigue igual que cuando se guardó.
 * Si alguien ya cambió un monto, no toca nada.
 */
export function revertPayBatch(players, batch) {
  const rows = Array.isArray(batch?.payments) ? batch.payments : [];
  if (!rows.length) return { ok: false, error: 'changed' };
  const payments = [];
  for (const row of rows) {
    const player = (players || []).find((item) => item.id === row.playerId);
    if (!player || !samePaySnapshot(payBatchSnapshot(player), row.after)) return { ok: false, error: 'changed' };
    payments.push({ id: row.playerId, input: payInputFromSnapshot(row.before), before: row.before, after: row.after });
  }
  return { ok: true, payments, credits: reversedCreditMoves(batch.credits) };
}

function uniqueNames(names) {
  const out = [];
  for (const name of names) {
    if (out.some((have) => sameOrganizer(have, name) || (!have && !name))) continue;
    out.push(name || '');
  }
  return out;
}

/** "Transfiere después $1.500", o "" si no hay nada pendiente. */
export function pendingStatusText(player) {
  const pending = paymentParts(player).pending;
  if (pending <= 0) return '';
  const base = `Transfiere después ${formatARS(pending)}`;
  if (!hasPaymentDirection(player)) return base;
  const name = String(player?.pendingTo || '').trim();
  return name ? `${base} · a ${name}` : base;
}

function paidPartText(parts) {
  const bits = [];
  if (parts.cash > 0) bits.push(`Efectivo ${formatARS(parts.cash)}`);
  if (parts.transfer > 0) bits.push(`Transferencia ${formatARS(parts.transfer)}`);
  if (parts.credit > 0) bits.push(`Crédito ${formatARS(parts.credit)}`);
  return bits.join(' · ');
}

function directedStatusText(player) {
  const parts = paymentParts(player);
  if (parts.received <= 0) return '';
  const shares = paymentShares(player).filter((share) => share.kind !== 'pending');
  const names = uniqueNames(shares.map((share) => share.name));
  const amount = formatARS(parts.received);
  if (names.length <= 1) {
    let base;
    if (parts.cash > 0 && parts.transfer === 0 && parts.credit === 0) base = `Pagó ${amount} · Efectivo`;
    else if (parts.transfer > 0 && parts.cash === 0 && parts.credit === 0) base = `Pagó ${amount} · Transferencia`;
    else if (parts.credit > 0 && parts.cash === 0 && parts.transfer === 0) base = `Pagó ${amount} · Crédito`;
    else base = `Pagó ${amount} · ${paidPartText(parts)}`;
    return names[0] ? `${base} · cobró ${names[0]}` : base;
  }
  const bits = [`Pagó ${amount}`];
  for (const share of shares) {
    const label = share.kind === 'cash' ? 'Efectivo' : share.kind === 'credit' ? 'Crédito' : 'Transferencia';
    const who = share.name ? ` · cobró ${share.name}` : '';
    bits.push(`${label} ${formatARS(share.amount)}${who}`);
  }
  return bits.join(' · ');
}

function receivedStatusText(player) {
  if (!player) return '';
  if (hasPaymentDirection(player)) return directedStatusText(player);
  const parts = paymentParts(player);
  if (!parts.split) {
    if (player.paid !== true && player.paid !== false) return '';
    if (player.paid === false) return 'No pagó';
    const amount = player.amount != null && player.amount !== '' ? formatARS(player.amount) : '';
    const method = methodLabel(player.method);
    const head = ['Pagó', amount].filter(Boolean).join(' ');
    const base = method ? `${head} · ${method}` : head;
    const receiver = String(player.receivedBy || '').trim();
    return receiver ? `${base} · cobró ${receiver}` : base;
  }
  if (parts.received <= 0) return '';
  const amount = formatARS(parts.received);
  let base;
  if (parts.cash > 0 && parts.transfer === 0 && parts.credit === 0) base = `Pagó ${amount} · Efectivo`;
  else if (parts.transfer > 0 && parts.cash === 0 && parts.credit === 0) base = `Pagó ${amount} · Transferencia`;
  else if (parts.credit > 0 && parts.cash === 0 && parts.transfer === 0) base = `Pagó ${amount} · Crédito`;
  else base = `Pagó ${amount} · ${paidPartText(parts)}`;
  const receiver = String(player.receivedBy || '').trim();
  return receiver ? `${base} · cobró ${receiver}` : base;
}

/**
 * v297: en la tarjeta del partido, un renglón por pago: cada medio con cada organizador (sin «Pagó $X» arriba).
 * «Transfirió $5.000 a Gus», «Efectivo $9.000 a Martín», «Usó crédito $2.000». Sin organizador (pagos viejos),
 * «Transfirió $5.000» / «Efectivo $5.000». Lo pendiente no va acá (tiene su cartel). null si no pagó nada.
 */
export function paymentCollectorLines(player) {
  if (!player || isFreePlay(player)) return null;
  const parts = paymentParts(player);
  if (!(parts.received > 0)) return null;
  const rows = [];
  for (const share of paymentShares(player)) {
    if (share.kind === 'pending' || !(share.amount > 0)) continue;
    const name = String(share.name || '').trim();
    const same = rows.find((row) => row.kind === share.kind && ((name && row.name && sameOrganizer(row.name, name)) || (!name && !row.name)));
    if (same) same.amount = roundARS(same.amount + share.amount);
    else rows.push({ kind: share.kind, name, amount: share.amount });
  }
  return {
    lines: rows.map((row) => {
      const money = formatARS(row.amount);
      const to = row.name ? ` a ${row.name}` : '';
      const text = row.kind === 'transfer' ? `Transfirió ${money}${to}`
        : row.kind === 'cash' ? `Efectivo ${money}${to}`
          : row.kind === 'credit' ? `Usó crédito ${money}`
            : `Pagó ${money}${to}`;
      return { name: row.name, kind: row.kind, text };
    }),
  };
}

/** Texto para la fila y para la lista copiada. Incluye lo pendiente. Vacío si todavía no se cargó. */
export function paymentStatusText(player) {
  if (isFreePlay(player)) return 'Juega gratis';
  const pending = pendingStatusText(player);
  const head = receivedStatusText(player);
  if (pending && head && head !== 'No pagó') return `${head} · ${pending}`;
  if (pending) return pending;
  return head;
}

/** Lo que va en verde en la fila, sin repetir el cartel de pendiente. */
export function paymentHeadline(player) {
  const pending = pendingStatusText(player);
  const full = paymentStatusText(player);
  if (!pending) return full;
  if (full === pending) return '';
  return full.endsWith(pending) ? full.slice(0, -pending.length).replace(/ ·\s*$/, '') : full;
}

/** "Recaudado: $45.000 · 9/14 pagaron", o "" si nadie tiene un pago cargado.
 * Quien juega gratis no debe: no suma plata ni entra en el "faltan pagar". */
export function collectedLine(players) {
  const list = (players || []).filter((player) => player && player.waiting !== true);
  const free = list.filter((p) => isFreePlay(p)).length;
  const paying = list.filter((p) => !isFreePlay(p));
  const pending = sumParts(paying).pending;
  const freeText = free ? (free === 1 ? '1 juega gratis' : `${free} juegan gratis`) : '';
  if (!paying.some((p) => p.paid === true || p.paid === false) && pending <= 0) {
    return freeText;
  }
  const paid = paying.filter((p) => p.paid === true);
  const total = paid.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const base = paying.length
    ? `Recaudado: ${formatARS(total)} · ${paid.length}/${paying.length} pagaron`
    : `Recaudado: ${formatARS(0)}`;
  const bits = [base];
  if (freeText) bits.push(freeText);
  if (pending > 0) bits.push(`Transfiere después: ${formatARS(pending)}`);
  return bits.join(' · ');
}

/**
 * Lo que este organizador anotó y lo que le pagaron en estos jugadores.
 * Anotados: se anotaron con él (si no hay uid, quien los agregó).
 * Efectivo y transferencia: solo lo ya cobrado a su nombre. El pendiente no entra.
 */
export function organizerReceipts(players, who) {
  const uid = String(who?.uid || '').trim();
  let added = 0;
  let cash = 0;
  let cashPlayers = 0;
  let transfer = 0;
  let transferPlayers = 0;
  for (const player of players || []) {
    if (!player || player.waiting === true) continue;
    const signed = String(player.signedUpWith || '').trim() || String(player.addedByUid || '').trim();
    if ((uid && signed === uid) || (!signed && sameOrganizerIdentity(player.addedBy, who))) added += 1;
    let cashHere = 0;
    let transferHere = 0;
    for (const share of paymentShares(player)) {
      if (!(share.amount > 0) || !sameOrganizerIdentity(share.name, who)) continue;
      if (share.kind === 'cash') cashHere = roundARS(cashHere + share.amount);
      else if (share.kind === 'transfer') transferHere = roundARS(transferHere + share.amount);
    }
    if (cashHere > 0) {
      cash = roundARS(cash + cashHere);
      cashPlayers += 1;
    }
    if (transferHere > 0) {
      transfer = roundARS(transfer + transferHere);
      transferPlayers += 1;
    }
  }
  return { added, cash, cashPlayers, transfer, transferPlayers };
}

/**
 * «Anotados por mí: 10/14». Solo quien está en la lista (no la espera ni
 * «No jugó pero pagó») y se anotó con este organizador. El 14 es el cupo
 * del partido (jugadores por equipo × 2).
 */
export function mineAddedLabel(players, who, capacity) {
  const onList = (players || []).filter((player) => player && player.waiting !== true && player.noPlay !== true);
  const count = organizerReceipts(onList, who).added;
  const cap = Number(capacity);
  const shown = Number.isInteger(cap) && cap > 0 ? cap : 0;
  return `Anotados por mí: ${count}/${shown}`;
}

/** Efectivo cobrado por este organizador en todos los partidos de ese día. */
export function organizerDayCash(players, matches, date, who) {
  const day = String(date || '');
  if (!day) return 0;
  const ids = new Set((matches || []).filter((match) => match?.date === day).map((match) => match.id));
  const rows = (players || []).filter((player) => player && ids.has(player.matchId));
  return organizerReceipts(rows, who).cash;
}

/**
 * Campos para mergear en el jugador. No toca nombre, teléfono ni partido.
 * { ok:true, patch } o { ok:false, error }.
 */
function receiverValue(input) {
  if (input?.receivedBy == null || String(input.receivedBy).trim() === '') return null;
  const name = String(input.receivedBy).trim().replace(/\s+/g, ' ');
  if (name.length > 40) return { error: 'El nombre de quien cobró es muy largo.' };
  return name;
}

function nameField(value) {
  if (value == null || String(value).trim() === '') return null;
  const name = String(value).trim().replace(/\s+/g, ' ');
  if (name.length > 40) return { error: 'El nombre de quien cobró es muy largo.' };
  return name;
}

function usesSplitInput(input) {
  return !!input && (input.split === true || 'cash' in input || 'transfer' in input || 'pendingTransfer' in input || 'fromCredit' in input);
}

function moneyField(value, error) {
  if (value == null || value === '') return 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) return { error };
  return roundARS(value);
}

function methodOfParts(cash, transfer, credit = 0) {
  const on = [];
  if (cash > 0) on.push('efectivo');
  if (transfer > 0) on.push('transferencia');
  if (credit > 0) on.push('credito');
  return on.length === 1 ? on[0] : null;
}

function freePlayPatch(who, now) {
  return {
    paidUpdatedBy: String(who || ''),
    paidUpdatedAt: now,
    paid: true,
    freePlay: true,
    amount: null,
    method: null,
    receivedBy: null,
    cash: null,
    transfer: null,
    pendingTransfer: null,
    transferReceivedAt: null,
    transferReceivedBy: null,
    cashTo: null,
    transferTo: null,
    pendingTo: null,
    transferParts: null,
    fromCredit: null,
    creditTo: null,
    autoCredit: null,
    awaiting: null,
  };
}

function freeFlag(input) {
  if (!input || !('freePlay' in input)) return {};
  return { freePlay: input.freePlay === true };
}

export function paymentRecord(input, who, now = Date.now()) {
  if (input?.freePlay === true) return { ok: true, patch: freePlayPatch(who, now) };
  if (!usesSplitInput(input)) return legacyPaymentRecord(input, who, now);
  const paid = input?.paid;
  if (paid !== true && paid !== false) return { ok: false, error: 'Indicá si pagó.' };
  const stamp = { paidUpdatedBy: String(who || ''), paidUpdatedAt: now };
  const cleared = {
    ...stamp,
    ...freeFlag(input),
    paid: false,
    amount: null,
    method: null,
    receivedBy: null,
    cash: null,
    transfer: null,
    pendingTransfer: null,
    transferReceivedAt: null,
    transferReceivedBy: null,
    cashTo: null,
    transferTo: null,
    pendingTo: null,
    transferParts: null,
    fromCredit: null,
    creditTo: null,
    autoCredit: null,
  };
  if (paid === false) return { ok: true, patch: cleared };
  const cash = moneyField(input.cash, 'Efectivo inválido.');
  if (typeof cash === 'object') return { ok: false, error: cash.error };
  const transfer = moneyField(input.transfer, 'Transferencia inválida.');
  if (typeof transfer === 'object') return { ok: false, error: transfer.error };
  const pending = moneyField(input.pendingTransfer, 'Monto inválido.');
  if (typeof pending === 'object') return { ok: false, error: pending.error };
  const credit = moneyField(input.fromCredit, 'Crédito inválido.');
  if (typeof credit === 'object') return { ok: false, error: credit.error };
  if (cash + transfer + pending + credit <= 0) return { ok: false, error: 'Poné un monto.' };
  let creditTo = null;
  if (credit > 0) {
    const creditName = nameField(input.creditTo || who);
    if (creditName && typeof creditName === 'object') return { ok: false, error: creditName.error };
    creditTo = creditName;
  }
  const directed = 'cashTo' in input || 'transferTo' in input || 'pendingTo' in input || 'transferParts' in input;
  let cashTo = null;
  let transferTo = null;
  let pendingTo = null;
  let transferParts = null;
  let receivedBy;
  if (directed) {
    const cashName = cash > 0 ? nameField(input.cashTo) : null;
    if (cashName && typeof cashName === 'object') return { ok: false, error: cashName.error };
    cashTo = cashName;
    const pendingName = pending > 0 ? nameField(input.pendingTo) : null;
    if (pendingName && typeof pendingName === 'object') return { ok: false, error: pendingName.error };
    pendingTo = pendingName;
    if (transfer > 0 && Array.isArray(input.transferParts) && input.transferParts.length > 1) {
      if (input.transferParts.length > MAX_TRANSFER_PARTS) return { ok: false, error: 'Demasiados cobros de transferencia.' };
      const built = [];
      for (const part of input.transferParts) {
        const amount = moneyField(part?.amount, 'Transferencia inválida.');
        if (typeof amount === 'object') return { ok: false, error: amount.error };
        const to = nameField(part?.to);
        if (to && typeof to === 'object') return { ok: false, error: to.error };
        if (amount > 0 && to) built.push({ to, amount });
      }
      const sum = roundARS(built.reduce((acc, part) => acc + part.amount, 0));
      if (built.length > 1 && sum === transfer) {
        transferParts = built;
        transferTo = null;
      }
    }
    if (!transferParts && transfer > 0) {
      const transferName = nameField(input.transferTo);
      if (transferName && typeof transferName === 'object') return { ok: false, error: transferName.error };
      transferTo = transferName;
    }
    const who = [];
    if (cashTo) who.push(cashTo);
    if (transferParts) who.push(...transferParts.map((part) => part.to));
    else if (transferTo) who.push(transferTo);
    if (creditTo) who.push(creditTo);
    const names = uniqueNames(who);
    receivedBy = names.length === 1 && names[0] ? names[0] : null;
  } else {
    receivedBy = receiverValue(input);
    if (receivedBy && typeof receivedBy === 'object') return { ok: false, error: receivedBy.error };
  }
  const received = roundARS(cash + transfer + credit);
  return {
    ok: true,
    patch: {
      ...stamp,
      ...freeFlag(input),
      paid: received > 0,
      amount: received > 0 ? received : null,
      method: methodOfParts(cash, transfer, credit),
      receivedBy: received > 0 ? receivedBy : null,
      cash,
      transfer,
      pendingTransfer: pending > 0 ? pending : null,
      cashTo,
      transferTo,
      pendingTo,
      transferParts,
      fromCredit: credit > 0 ? credit : null,
      creditTo: credit > 0 ? creditTo : null,
      autoCredit: input?.autoCredit === true && credit > 0 ? true : null,
      transferReceivedAt: null,
      transferReceivedBy: null,
      ...('awaiting' in (input || {}) ? { awaiting: cleanAwaiting(input.awaiting) } : {}),
    },
  };
}

export function cleanAwaiting(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const out = [];
  for (const item of list) {
    const amount = roundARS(item?.amount);
    const kind = item?.kind === 'transfer' || item?.kind === 'credit' || item?.kind === 'cash' ? item.kind : '';
    const to = String(item?.to || '').trim().slice(0, 40);
    const toUid = String(item?.toUid || '').trim().slice(0, 128);
    const id = String(item?.id || '').trim().slice(0, 40);
    // v292: quién lo cargó (solo él puede cancelarlo). Los pendientes viejos no lo traen.
    const byUid = String(item?.byUid || '').trim().slice(0, 128);
    if (!kind || !(amount > 0) || !to || !toUid || !id) continue;
    out.push({ id, kind, amount, to, toUid, at: Number(item.at) || Date.now(), ...(byUid ? { byUid } : {}) });
    if (out.length >= 8) break;
  }
  return out.length ? out : null;
}

export function awaitingItems(player) {
  return Array.isArray(player?.awaiting) ? player.awaiting.filter((item) => item && item.amount > 0 && item.to) : [];
}

export function awaitingItemText(item) {
  const kind = item?.kind === 'transfer' ? 'Transferencia' : item?.kind === 'credit' ? 'Crédito' : 'Efectivo';
  return `Pendiente de confirmar: ${kind} ${formatARS(item?.amount)} · ${item?.to}`;
}

export function awaitingText(player) {
  const items = awaitingItems(player);
  if (!items.length) return '';
  return items.map(awaitingItemText).join(' · ');
}

/**
 * v292: ¿puede este organizador cancelar el pendiente? Solo quien lo cargó.
 * Quien tiene que confirmarlo (toUid) no. Un pendiente viejo, sin byUid, no
 * dice quién lo cargó: lo puede cancelar cualquier organizador que no sea el
 * destinatario (las reglas ya exigen que pueda anotar en ese partido).
 */
export function canCancelAwaiting(item, uid) {
  const me = String(uid || '').trim();
  if (!item || !me) return false;
  if (String(item.toUid || '') === me) return false;
  if (item.byUid) return String(item.byUid) === me;
  return true;
}

/**
 * v294: nombres de los OTROS organizadores que ya cargaron un pendiente de confirmar para este jugador.
 * Al cargar un pago hay que avisarlo (solo aviso: no frena el guardado). Manda `byUid`; un pendiente
 * viejo sin `byUid` solo se atribuye a otro si el que mira es el destinatario (no pudo cargarlo él).
 */
export function foreignAwaitingAuthors(player, uid, staff) {
  const me = String(uid || '').trim();
  const names = [];
  for (const item of awaitingItems(player)) {
    const by = String(item.byUid || '').trim();
    if (by ? by === me : String(item.toUid || '') !== me) continue;
    const user = by ? (staff || []).find((row) => row?.uid === by) : null;
    const name = String(user?.name || '').trim() || 'Otro organizador';
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

export function awaitingWarningText(names) {
  const list = (names || []).filter(Boolean);
  if (!list.length) return '';
  const who = list.length > 1 ? `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}` : list[0];
  return `${who} ya ${list.length > 1 ? 'cargaron' : 'cargó'} un pago pendiente de confirmar para este jugador.`;
}

/** El pendiente sin ese id; null si no queda ninguno. No toca ningún otro campo del pago. */
export function awaitingWithout(player, itemId) {
  const rest = awaitingItems(player).filter((item) => item.id !== itemId);
  return rest.length ? rest : null;
}

function legacyPaymentRecord(input, who, now) {
  const paid = input?.paid;
  if (paid !== true && paid !== false) return { ok: false, error: 'Indicá si pagó.' };
  const stamp = { paidUpdatedBy: String(who || ''), paidUpdatedAt: now };
  if (paid === false) return { ok: true, patch: { ...stamp, ...freeFlag(input), paid: false, amount: null, method: null, receivedBy: null } };
  const amount = input.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
    return { ok: false, error: 'Monto inválido.' };
  }
  if (input.method !== 'efectivo' && input.method !== 'transferencia') {
    return { ok: false, error: 'Elegí Efectivo o Transferencia.' };
  }
  const receivedBy = receiverValue(input);
  if (receivedBy && typeof receivedBy === 'object') return { ok: false, error: receivedBy.error };
  return { ok: true, patch: { ...stamp, ...freeFlag(input), paid: true, amount: roundARS(amount), method: input.method, receivedBy } };
}

function legacyReceiver(player) {
  return String(player?.receivedBy || '').trim();
}

/** Si el nombre guardado es el apodo de quien cobra, queda el nombre canónico. */
function collectorName(stored, clicker) {
  const clean = String(stored || '').trim();
  if (!clean) return '';
  return canonicalOrganizerName(clean, clicker);
}

function transferBuckets(player, parts) {
  if (Array.isArray(player?.transferParts) && player.transferParts.length) {
    return player.transferParts
      .map((part) => ({ to: String(part?.to || '').trim(), amount: finiteMoney(part?.amount) }))
      .filter((part) => part.amount > 0 && part.to);
  }
  if (parts.transfer <= 0) return [];
  const to = hasPaymentDirection(player) ? String(player?.transferTo || '').trim() : legacyReceiver(player);
  return to ? [{ to, amount: parts.transfer }] : [{ to: '', amount: parts.transfer }];
}

function mergeTransfer(buckets, to, amount) {
  const name = String(to || '').trim();
  const next = buckets.map((part) => ({ ...part }));
  const found = next.find((part) => sameOrganizerIdentity(part.to, name) || (!part.to && !name));
  if (found) found.amount = roundARS(found.amount + amount);
  else next.push({ to: name, amount });
  return next.filter((part) => part.amount > 0);
}

/** Pasa "Transfiere después" a transferencia cobrada. No toca el efectivo. */
export function receivePendingTransfer(player, who, now = Date.now()) {
  const parts = paymentParts(player);
  if (parts.pending <= 0) return { ok: false, error: 'No hay transferencia pendiente.' };
  const directed = hasPaymentDirection(player);
  const clicker = String(who || '').trim();
  const pendingStored = directed
    ? String(player?.pendingTo || '').trim()
    : String(player?.paidUpdatedBy || '').trim();
  const pendingTo = collectorName(pendingStored, clicker) || clicker;
  const cash = parts.split ? parts.cash : (player?.method === 'efectivo' && player?.paid === true ? parts.received : 0);
  const cashStored = cash > 0 ? (directed ? String(player?.cashTo || '').trim() : legacyReceiver(player)) : '';
  const cashTo = collectorName(cashStored, clicker);
  const buckets = mergeTransfer(
    transferBuckets(player, parts)
      .filter((part) => part.to || parts.transfer > 0)
      .map((part) => ({ ...part, to: collectorName(part.to, clicker) || part.to })),
    pendingTo || clicker,
    parts.pending,
  );
  const named = buckets.filter((part) => part.to);
  const useParts = named.length > 1;
  const transfer = roundARS(buckets.reduce((sum, part) => sum + part.amount, 0));
  const transferTo = useParts ? null : (named[0]?.to || pendingTo || clicker || null);
  const receivedNames = uniqueNames([
    ...(cash > 0 && cashTo ? [cashTo] : []),
    ...named.map((part) => part.to),
  ]);
  const received = roundARS(cash + transfer);
  return {
    ok: true,
    patch: {
      paid: true,
      amount: received,
      method: methodOfParts(cash, transfer),
      cash,
      cashTo: cash > 0 ? (cashTo || null) : null,
      transfer,
      transferTo,
      transferParts: useParts ? named.map((part) => ({ to: part.to, amount: part.amount })) : null,
      pendingTransfer: null,
      pendingTo: null,
      transferReceivedAt: now,
      transferReceivedBy: clicker || null,
      receivedBy: receivedNames.length === 1 ? receivedNames[0] : null,
      paidUpdatedBy: clicker,
      paidUpdatedAt: now,
    },
  };
}

/**
 * Varios jugadores (él y cada invitado, o los partidos de una promo) no van
 * en un lote: cada updateDoc es un request aparte, uno después del otro.
 * Un lote suma los get() de las reglas y Firestore lo niega al pasar de 20.
 * El emulador no aplica ese tope.
 */
export async function writePaymentsInOrder(entries, write) {
  for (const entry of entries || []) {
    try {
      await write(entry);
    } catch (error) {
      const fail = error instanceof Error ? error : new Error(String(error?.message || error || 'error'));
      fail.playerId = entry?.id || '';
      fail.paymentWrite = true;
      if (error && error.code && !fail.code) fail.code = error.code;
      throw fail;
    }
  }
}

/** El aviso dice el documento y el código de Firestore, no un texto genérico de reglas. */
export function paymentFailureText(error, playerId) {
  const code = String(error?.code || 'error').replace(/^firestore\//, '');
  const id = String(playerId || error?.playerId || '').trim();
  const where = id ? ` en players/${id}` : '';
  const raw = String(error?.message || '').replace(/^FirebaseError:\s*/i, '').trim();
  const generic = !raw || raw === code || /missing or insufficient permissions/i.test(raw);
  if (code === 'invalid-payment' && !generic) return raw;
  if (!generic) return `No se pudo guardar el pago${where} (${code}). ${raw}`;
  return `No se pudo guardar el pago${where} (${code}).`;
}
