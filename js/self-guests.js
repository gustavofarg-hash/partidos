// v334: invitados desde el Autoservicio. Lógica pura (sin Firestore).
// El anfitrión anota invitados con su link, sin sesión. Cada invitado es una fila de players
// vinculada como en el formulario del organizador (invitedBy / invitedByName), marcada
// selfGuest y con hostRosterId = ficha del anfitrión (para que su link la pueda leer).
import { occupiesSpot, hasWaiting } from './self-signup.js';
import { paymentParts, roundARS } from './payments.js';
import { joinNames } from './guests.js';
export { joinNames };

export const GUEST_LIMIT_DEFAULT = 10;
export const GUEST_LIMIT_MAX = 20;
export const GUEST_SLOTS = 20;
export const GUEST_NAME_MAX = 60;
export const GUEST_BOOK_MAX = 40;
export const GUEST_LIMIT_TEXT = 'Llegaste al máximo de invitados';
export const GUEST_NAME_REQUIRED_TEXT = 'Escribí el nombre del invitado';
export const GUEST_BRAKE_TEXT = 'Para volver a sumar invitados a este partido, escribile al organizador';
export const GUEST_GROUP = 'selfGuestGroups';
export const GUEST_BOOK = 'selfGuestBooks';

const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
export const foldGuestName = (value) => clean(value).toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function cleanGuestName(value) {
  return clean(value).slice(0, GUEST_NAME_MAX);
}

/** «Límite de invitados» de Ajustes. Sin dato válido, 10. */
export function guestLimitFrom(raw) {
  const n = Number(raw?.guestLimit);
  return Number.isInteger(n) && n >= 0 && n <= GUEST_LIMIT_MAX ? n : GUEST_LIMIT_DEFAULT;
}

/** Jugadores por equipo: la mitad del cupo. */
export function perTeamOf(match) {
  const cap = Number(match?.capacity) > 0 ? Number(match.capacity) : 14;
  return Math.max(1, Math.floor(cap / 2));
}

/** Tope efectivo por jugador y partido: el menor entre el de Ajustes y un equipo menos uno. */
export function effectiveGuestLimit(match, settingsLimit = GUEST_LIMIT_DEFAULT) {
  const setting = Number.isInteger(settingsLimit) ? settingsLimit : GUEST_LIMIT_DEFAULT;
  return Math.max(0, Math.min(setting, perTeamOf(match) - 1));
}

export function guestGroupId(matchId, rosterId) {
  return `${String(matchId || '')}__${String(rosterId || '')}`;
}

export function guestSlotId(hostId, slot) {
  return `${hostId}__g${slot}`;
}

export function isSelfGuest(player) {
  return player?.selfGuest === true && !!String(player?.invitedBy || '').trim();
}

/** Invitados del anfitrión en el partido (los cargue él o el organizador). */
export function guestsOfHost(players, host) {
  if (!host?.id) return [];
  return (players || []).filter((p) => p && p.matchId === host.matchId && String(p.invitedBy || '') === host.id);
}

export function freeGuestSlots(players, hostId) {
  const used = new Set((players || []).map((p) => p?.id));
  const out = [];
  for (let slot = 1; slot <= GUEST_SLOTS; slot += 1) if (!used.has(guestSlotId(hostId, slot))) out.push(slot);
  return out;
}

export function hostState(host) {
  if (!host) return 'none';
  if (host.waiting === true) return 'waiting';
  if (host.tentative === true) return 'pending';
  return 'confirmed';
}

export function matchTaken(match, players) {
  if (Number.isInteger(match?.playerCount)) return match.playerCount;
  return (players || []).filter((p) => p && p.matchId === match?.id && occupiesSpot(p)).length;
}

export function matchCapacityOf(match) {
  return Number(match?.capacity) > 0 ? Number(match.capacity) : 14;
}

/**
 * Dónde entran los invitados nuevos.
 * - Anfitrión nuevo: con el partido completo, todos a la espera; si no, pendientes (aunque no entren todos).
 * - Anfitrión en espera: a la espera.
 * - Anfitrión confirmado: pendiente, salvo partido completo, que va a la espera.
 */
export function guestPlacement({ host, hostIsNew, match, players }) {
  // v336: con alguien en espera, los nuevos van al final de la espera.
  const full = matchTaken(match, players) >= matchCapacityOf(match) || hasWaiting(match, players || []);
  if (hostIsNew) return full ? 'waiting' : 'pending';
  const state = hostState(host);
  if (state === 'waiting') return 'waiting';
  if (state === 'confirmed') return full ? 'waiting' : 'pending';
  return 'blocked';
}

/** Lugares libres sin contar al grupo pendiente (ni al anfitrión si también está pendiente). */
export function freeSpotsForGroup(match, players, group) {
  const ids = new Set((group || []).map((p) => p.id));
  const taken = (players || []).filter((p) => p && p.matchId === match?.id && occupiesSpot(p) && !ids.has(p.id)).length;
  return Math.max(0, matchCapacityOf(match) - taken);
}


/** Texto del aviso al organizador. */
export function groupNoticeText({ hostName, guests, kind }) {
  const names = (guests || []).map((g) => clean(g.name ?? g));
  const n = names.length;
  const plural = n === 1 ? '1 invitado' : `${n} invitados`;
  if (kind === 'later') return n === 1 ? `${hostName} quiere sumar a ${names[0]}` : `${hostName} quiere sumar a ${n} invitados: ${joinNames(names)}`;
  if (kind === 'waiting') return `${hostName} se anotó en la lista de espera con ${plural}: ${joinNames(names)}`;
  return `${hostName} se quiere anotar con ${plural}: ${joinNames(names)}`;
}

/** Nombres del pedido que ya están anotados en el partido (solo lo ve el organizador). */
export function alreadyInMatchNames(guests, players, matchId) {
  const inMatch = (players || []).filter((p) => p && p.matchId === matchId);
  const ids = new Set((guests || []).map((g) => g.id));
  const out = [];
  for (const g of guests || []) {
    const key = foldGuestName(g.name);
    if (!key) continue;
    if (inMatch.some((p) => !ids.has(p.id) && foldGuestName(p.name) === key)) out.push(clean(g.name));
  }
  return out;
}

export function bookId(rosterId, organizerUid) {
  return `${String(rosterId || '')}__${String(organizerUid || '')}`;
}

/** Suma nombres al libro de invitados anteriores (los más nuevos primero, sin repetir). */
export function mergeBookNames(prev, names) {
  const out = [];
  const seen = new Set();
  for (const name of [...(names || []), ...(prev || [])]) {
    const c = cleanGuestName(name);
    const key = foldGuestName(c);
    if (!c || seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out.slice(0, GUEST_BOOK_MAX);
}

/** v334: lo que vuelve al saldo al rechazar una fila pendiente, igual que el rechazo simple:
 * el crédito automático va a su dueño y lo pagado queda a favor del beneficiario. */
export function rejectGroupCredits(row, plan) {
  if (!row || !plan) return [];
  const parts = paymentParts(row);
  const out = [];
  let left = (parts.cash || 0) + (parts.transfer || 0) + (parts.credit || 0);
  const auto = row.autoCredit === true ? (parts.credit || 0) : 0;
  if (auto > 0 && plan.auto?.personKey && plan.auto?.organizerUid) {
    out.push({ ...plan.auto, delta: roundARS(auto), reason: 'Devolución de crédito automático (baja)', kind: 'auto' });
    left -= auto;
  }
  const paid = roundARS(left);
  if (paid > 0 && plan.paid?.personKey && plan.paid?.organizerUid) {
    out.push({ ...plan.paid, delta: paid, reason: 'Rechazo de a confirmar (pago a crédito)', kind: 'paid' });
  }
  return out;
}

/** v334: ids del grupo que ya no son invitados vivos de ese anfitrión en ese partido. */
export function staleGuestIds(ids, rows, matchId, hostId) {
  return (ids || []).filter((id) => {
    const row = rows?.[id];
    return !row || row.matchId !== matchId || row.invitedBy !== hostId;
  });
}

/** v335: texto del botón de anotarse según cuántos invitados suma. */
export function guestSignupLabel(count, waiting = false) {
  const n = Math.max(0, Number(count) || 0);
  if (waiting) return n ? 'Anotarnos en lista de espera' : 'Anotarme en lista de espera';
  if (!n) return 'Anotarme';
  return `Anotarme con ${n} invitado${n === 1 ? '' : 's'}`;
}

/** v335: quien ya está anotado manda solo los invitados nuevos. */
export function laterGuestLabel(count) {
  const n = Math.max(1, Number(count) || 1);
  // v336: nunca dice si van a la espera.
  return `Agregar ${n} invitado${n === 1 ? '' : 's'}`;
}

/** v335: organizador al que corresponde un invitado (el de «Se anotó con», o quien lo cargó). */
export function guestOrganizerOf(guest) {
  return String(guest?.signedUpWith || guest?.addedByUid || '').trim();
}

/**
 * v335: nombres de los invitados de cada ficha, por organizador. Solo nombres.
 * Devuelve Map(rosterId -> [nombres]), los más nuevos primero.
 */
export function organizerGuestNames(players, organizerUid, isAuto = () => false) {
  const uid = String(organizerUid || '').trim();
  const out = new Map();
  if (!uid) return out;
  const list = (players || []).filter(Boolean);
  const byId = new Map(list.map((p) => [p.id, p]));
  const guests = list.filter((p) => String(p.invitedBy || '').trim() && guestOrganizerOf(p) === uid)
    .sort((a, b) => String(b.matchDate || '').localeCompare(String(a.matchDate || '')) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  for (const g of guests) {
    const host = byId.get(g.invitedBy);
    let rid = '';
    if (host) {
      if (host.invitedBy || host.matchId !== g.matchId) continue;
      rid = String(host.rosterId || '').trim();
    } else rid = String(g.hostRosterId || '').trim();
    if (!rid) continue;
    const name = cleanGuestName(g.name);
    if (!name || g.guestAuto === true || isAuto(name)) continue;
    if (!out.has(rid)) out.set(rid, []);
    out.get(rid).push(name);
  }
  for (const [rid, names] of out) out.set(rid, mergeBookNames([], names));
  return out;
}

/** v335: suma al libro los nombres que faltan, sin mover los que ya estaban. */
export function addBookNames(prev, names) {
  const base = mergeBookNames(prev || [], []);
  const seen = new Set(base.map(foldGuestName));
  const fresh = mergeBookNames([], names || []).filter((n) => !seen.has(foldGuestName(n)));
  if (!fresh.length) return base;
  return [...fresh, ...base].slice(0, GUEST_BOOK_MAX);
}

/* ---------- v336: aviso de baja al organizador ---------- */
/**
 * Qué avisar de una baja del Autoservicio. rows: las filas que salen (el anfitrión primero si sale).
 * La espera no avisa. Si solo salen pendientes, se avisa únicamente si hay gente esperando.
 */
export function dropNoticeFor({ rows, host, match, organizerUid, rosterId, now = Date.now() }) {
  const list = (rows || []).filter((r) => r && occupiesSpot(r));
  const uid = String(organizerUid || '').trim();
  const matchId = String(match?.id || rows?.[0]?.matchId || '');
  if (!list.length || !uid || !matchId || !rosterId) return null;
  const hostRow = list.find((r) => !r.invitedBy);
  const guests = list.filter((r) => r.invitedBy);
  const pending = list.every((r) => r.tentative === true || r.selfPending === true);
  const name = String(hostRow?.name || host?.name || guests[0]?.invitedByName || '');
  if (!name) return null;
  return {
    organizerUid: uid,
    matchId,
    date: String(match?.date || list[0].matchDate || ''),
    rosterId: String(rosterId),
    name,
    kind: hostRow ? 'host' : 'guest',
    guests: guests.slice(0, 20).map((g) => clean(g.name).slice(0, 60)).filter(Boolean),
    pending,
    spots: list.length,
    createdAt: now,
  };
}
export function dropNoticeText(n) {
  const name = clean(n?.name);
  const guests = (n?.guests || []).map(clean).filter(Boolean);
  if (n?.kind === 'guest') return `${guests[0] || 'Un jugador'} (invitado de ${name}) se bajó`;
  if (!guests.length) return `${name} se bajó`;
  return `${name} se bajó con ${guests.length === 1 ? 'su invitado' : 'sus invitados'} ${joinNames(guests)}`;
}

/* ---------- v337: lista de invitados anteriores ---------- */
export const GUEST_PICK_TITLE = 'Seleccioná uno de la lista:';
/**
 * Nombres anteriores que todavía se pueden elegir. own: solo los invitados propios en ese partido
 * (nunca filas ajenas). names: lo escrito en el formulario.
 */
export function guestPickList({ book, names = [], index = 0, own = [], mode = 'all' }) {
  const taken = new Set((own || []).map((p) => foldGuestName(p?.name ?? p)).filter(Boolean));
  names.forEach((n, j) => { if (j !== index && foldGuestName(n)) taken.add(foldGuestName(n)); });
  const typed = foldGuestName(names[index] || '');
  if (mode === 'type' && !typed) return [];
  const seen = new Set();
  const out = [];
  for (const n of book || []) {
    const key = foldGuestName(n);
    if (!key || taken.has(key) || seen.has(key)) continue;
    if (mode === 'type' && (!key.startsWith(typed) || key === typed)) continue;
    seen.add(key);
    out.push(n);
  }
  return out;
}

/** v341: ¿hay algo para elegir en este campo? Mira la lista entera, sin contar el nombre que ya tiene el campo. */
export function guestPickAvailable({ book, names = [], index = 0, own = [] }) {
  const mine = foldGuestName(names[index] || '');
  return guestPickList({ book, names, index, own, mode: 'all' }).some((n) => foldGuestName(n) !== mine);
}

/* ---------- v338: elegir un nombre de la lista con el dedo ---------- */
export const GUEST_PICK_SLOP = 12;
/** Un toque es apoyar y soltar casi en el mismo lugar; si el dedo se movió, es un desliz. */
export function guestPickTap({ dx = 0, dy = 0, moved = false, limit = GUEST_PICK_SLOP } = {}) {
  if (moved) return false;
  return Math.hypot(Number(dx) || 0, Number(dy) || 0) <= limit;
}
/**
 * Elige al soltar el dedo o el botón del mouse, con el nombre que estaba debajo al apoyar.
 * No depende del click: un input del teclado o un repintado entre apoyar y soltar
 * reemplaza el botón y el click se pierde o cae en otra fila.
 */
export function createGuestPickTap({ win, doc, limit = GUEST_PICK_SLOP, swallowMs = 800, selector = '[data-sg-pick]',
  read = (btn) => ({ matchId: btn.dataset.match, index: Number(btn.dataset.sgIndex), name: btn.dataset.sgPick }) }) {
  let gesture = null;
  let swallowUntil = 0;
  let swallowAll = false;
  const stop = () => {
    win.removeEventListener('pointermove', onMove, true);
    win.removeEventListener('pointerup', onUp, true);
    win.removeEventListener('pointercancel', onCancel, true);
  };
  function onMove(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (!guestPickTap({ dx: event.clientX - gesture.x, dy: event.clientY - gesture.y, limit })) gesture.moved = true;
  }
  function finish(act) {
    const g = gesture;
    gesture = null;
    stop();
    swallowUntil = Date.now() + swallowMs;
    swallowAll = act;
    if (act) g.onPick(g.pick);
    else g.onDrop?.();
  }
  function onCancel(event) {
    if (gesture && event.pointerId === gesture.pointerId) finish(false);
  }
  function onUp(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    finish(guestPickTap({ dx: event.clientX - gesture.x, dy: event.clientY - gesture.y, moved: gesture.moved, limit }));
  }
  const swallowing = () => Date.now() < swallowUntil;
  doc.addEventListener('pointerdown', (event) => {
    swallowUntil = 0;
    if (gesture && event.pointerId !== gesture.pointerId) finish(false);
  }, true);
  doc.addEventListener('keydown', () => { swallowUntil = 0; }, true);
  doc.addEventListener('touchend', (event) => {
    if (swallowing() && swallowAll && event.cancelable) event.preventDefault();
  }, { capture: true, passive: false });
  for (const type of ['mousedown', 'mouseup']) {
    doc.addEventListener(type, (event) => {
      if (swallowing() && swallowAll) { event.preventDefault(); event.stopPropagation(); }
    }, true);
  }
  doc.addEventListener('click', (event) => {
    if (!swallowing() || event.detail === 0) return;
    if (!swallowAll && !event.target?.closest?.(selector)) return;
    swallowUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  return {
    active: () => !!gesture,
    bind(root, onPick, onDrop) {
      root.addEventListener('pointerdown', (event) => {
        const btn = event.target?.closest?.(selector);
        if (!btn || btn.disabled || event.isPrimary === false) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        stop();
        gesture = {
          x: event.clientX, y: event.clientY, pointerId: event.pointerId, moved: false, onPick, onDrop,
          pick: read(btn),
        };
        win.addEventListener('pointermove', onMove, true);
        win.addEventListener('pointerup', onUp, true);
        win.addEventListener('pointercancel', onCancel, true);
      });
      // Que el campo no pierda el foco antes de elegir: el teclado puede mandar un input al soltarlo.
      root.addEventListener('mousedown', (event) => {
        if (event.target?.closest?.(selector)) event.preventDefault();
      });
    },
  };
}
