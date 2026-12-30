// v334: invitados desde el Autoservicio. Lógica pura (sin Firestore).
// El anfitrión anota invitados con su link, sin sesión. Cada invitado es una fila de players
// vinculada como en el formulario del organizador (invitedBy / invitedByName), marcada
// selfGuest y con hostRosterId = ficha del anfitrión (para que su link la pueda leer).
import { occupiesSpot, hasWaiting } from './self-signup.js';
import { paymentParts, roundARS } from './payments.js';
import { joinNames } from './guests.js';
import { givenName, nickOf, rowById } from './roster.js';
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
export function organizerGuestNames(players, organizerUid, isAuto = () => false, cap = GUEST_BOOK_MAX) {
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
  for (const [rid, names] of out) out.set(rid, cap === GUEST_BOOK_MAX ? mergeBookNames([], names) : [...new Map(names.map((n) => [foldGuestName(n), n]).reverse()).values()].reverse().slice(0, cap));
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
export function guestPickList({ book, names = [], index = 0, own = [], mode = 'all', alias = null, keyOf = null }) {
  const idOf = (n) => { const k = foldGuestName(n); return k && keyOf ? keyOf(n) : k; };
  const taken = new Set((own || []).map((p) => idOf(p?.name ?? p)).filter(Boolean));
  names.forEach((n, j) => { if (j !== index && foldGuestName(n)) taken.add(idOf(n)); });
  const typed = foldGuestName(names[index] || '');
  if (mode === 'type' && !typed) return [];
  const seen = new Set();
  const out = [];
  for (const n of book || []) {
    const key = foldGuestName(n);
    const id = idOf(n);
    if (!key || taken.has(id) || seen.has(id)) continue;
    if (mode === 'type') {
      if (key === typed) continue;
      if (!key.startsWith(typed)) {
        const more = alias ? (alias(n) || []).map(foldGuestName).filter(Boolean) : [];
        if (!more.length) continue;
        const words = [key, ...more].flatMap((w) => [w, ...w.split(' ').slice(1)]);
        if (!words.some((w) => w.startsWith(typed))) continue;
      }
    }
    seen.add(id);
    out.push(n);
  }
  return out;
}

/** v341: ¿hay algo para elegir en este campo? Mira la lista entera, sin contar el nombre que ya tiene el campo. */
export function guestPickAvailable({ book, names = [], index = 0, own = [], keyOf = null }) {
  const idOf = (n) => (keyOf ? keyOf(n) : foldGuestName(n));
  const mine = idOf(names[index] || '');
  return guestPickList({ book, names, index, own, mode: 'all', keyOf }).some((n) => idOf(n) !== mine);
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

/* ---------- v342: nombres cortos de los invitados que cargó el organizador ---------- */
/**
 * En selfGuestBooks, además de names:
 *   org: { 'Juan Gómez': 'apodo' }  invitados cargados por el organizador ('' = sin apodo)
 *   typed: ['Toto Pérez']           nombres que escribió el jugador; mandan sobre org
 * v343: si la persona tiene otros nombres, el valor de org es 'apodo \u001ealias\u001falias'.
 */
const ORG_SEP = '\u001e';
const ALIAS_SEP = '\u001f';
const NO_NICK = '\u001c';
const APART = '\u001d';
export const GUEST_ALIAS_MAX = 8;

export function encodeOrg(name, nick, aliases = [], apart = false) {
  const n = clean(nick).slice(0, 40);
  const list = aliases.slice(0, GUEST_ALIAS_MAX);
  if (!list.length && !apart) return n;
  // El apodo va primero para que una app v342 siga mostrando el nombre corto.
  const head = n || splitGuestNote(name).base.split(' ')[0] || 'x';
  return head + ' ' + ORG_SEP + (n ? '' : NO_NICK) + (apart ? APART : '') + list.join(ALIAS_SEP);
}
function decodeOrg(value) {
  const raw = String(value ?? '');
  const i = raw.indexOf(ORG_SEP);
  if (i < 0) return { nick: clean(raw).slice(0, 40), aliases: [], apart: false };
  let tail = raw.slice(i + 1);
  let nick = clean(raw.slice(0, i)).slice(0, 40);
  if (tail.startsWith(NO_NICK)) { nick = ''; tail = tail.slice(1); }
  const apart = tail.startsWith(APART);
  if (apart) tail = tail.slice(1);
  return { nick, apart, aliases: tail.split(ALIAS_SEP).map(cleanGuestName).filter(Boolean).slice(0, GUEST_ALIAS_MAX) };
}

export function bookMeta(doc) {
  const org = new Map();
  const alias = new Map();
  const raw = doc?.org && typeof doc.org === 'object' && !Array.isArray(doc.org) ? doc.org : {};
  for (const [name, value] of Object.entries(raw)) {
    const key = foldGuestName(name);
    if (!key) continue;
    const d = decodeOrg(value);
    org.set(key, { name: cleanGuestName(name), ...d });
    for (const a of d.aliases) { const k = foldGuestName(a); if (k && k !== key) alias.set(k, key); }
  }
  for (const k of org.keys()) alias.delete(k);
  const typed = new Set();
  const typedAs = new Map();
  for (const t of Array.isArray(doc?.typed) ? doc.typed : []) {
    const k0 = foldGuestName(t);
    if (!k0) continue;
    const k = alias.get(k0) || k0;
    typed.add(k);
    if (!typedAs.has(k)) typedAs.set(k, cleanGuestName(t));
  }
  const friends = new Map();
  const rawFriends = doc?.friends && typeof doc.friends === 'object' && !Array.isArray(doc.friends) ? doc.friends : {};
  for (const [id, entry] of Object.entries(rawFriends)) {
    const fid = clean(id);
    const name = cleanGuestName(entry?.n);
    if (!fid || !name) continue;
    friends.set(fid, { id: fid, name, nick: clean(entry?.k).slice(0, 40) });
  }
  const taken = new Map();
  const rawTaken = doc?.taken && typeof doc.taken === 'object' && !Array.isArray(doc.taken) ? doc.taken : {};
  for (const [mid, ids] of Object.entries(rawTaken)) {
    if (!mid || !Array.isArray(ids)) continue;
    const set = new Set(ids.map((x) => clean(x)).filter(Boolean));
    if (set.size) taken.set(mid, set);
  }
  return { org, typed, alias, typedAs, friends, taken };
}

/** v343: separa la aclaración entre paréntesis o corchetes del nombre. */
export function splitGuestNote(value) {
  const text = clean(value);
  const notes = [];
  let base = '';
  let note = null;
  let depth = 0;
  for (const ch of text) {
    if (ch === '(' || ch === '[' || ch === '{') {
      if (depth === 0) { note = ''; base += ' '; } else note += ch;
      depth += 1;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) { base += ' '; continue; }
      depth -= 1;
      if (depth === 0) { if (clean(note)) notes.push(clean(note)); note = null; base += ' '; } else note += ch;
    } else if (depth) note += ch;
    else base += ch;
  }
  if (depth && clean(note)) notes.push(clean(note));
  base = clean(base);
  if (!/[\p{L}\p{N}]/u.test(base)) return { base: clean(notes.join(' ')) || text, note: '' };
  return { base, note: notes.join(', ') };
}
const noteKey = (name) => { const s = splitGuestNote(name); return { base: foldGuestName(s.base), note: foldGuestName(s.note) }; };

/** Apodo que se guarda para que el jugador vea lo mismo que givenName del organizador. */
export function guestNickFor(row, roster) {
  const nick = nickOf(row, roster);
  if (nick) return nick;
  const shown = givenName(row, roster);
  return shown && shown !== givenName({ name: row?.name }) ? shown : '';
}

/**
 * Origen de cada nombre de invitado, por ficha. Map(rid -> Map(clave -> { name, typed, row, at, self })).
 * Una fila cargada por el organizador marca el nombre como suyo. Si el jugador lo había
 * anotado antes por Autoservicio, o nunca lo cargó el organizador, es escrito por el jugador.
 * prior: lo ya sabido de antes (mismo formato), para no volver a leer partidos viejos.
 */
export function guestSources(players, organizerUid, isAuto = () => false, prior = null) {
  const uid = String(organizerUid || '').trim();
  const out = new Map();
  if (!uid) return out;
  for (const [rid, mine] of prior || []) out.set(rid, new Map([...mine].map(([k, v]) => [k, { ...v }])));
  const list = (players || []).filter(Boolean);
  const byId = new Map(list.map((p) => [p.id, p]));
  const guests = list.filter((p) => String(p.invitedBy || '').trim() && guestOrganizerOf(p) === uid)
    .sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0) || String(a.matchDate || '').localeCompare(String(b.matchDate || '')));
  for (const g of guests) {
    const host = byId.get(g.invitedBy);
    let rid = '';
    if (host) {
      if (host.invitedBy || host.matchId !== g.matchId) continue;
      rid = String(host.rosterId || '').trim();
    } else rid = String(g.hostRosterId || '').trim();
    const name = cleanGuestName(g.name);
    if (!rid || !name || g.guestAuto === true || isAuto(name)) continue;
    if (!out.has(rid)) out.set(rid, new Map());
    const mine = out.get(rid);
    const key = foldGuestName(name);
    const prev = mine.get(key);
    const at = Number(g.createdAt) || 0;
    if (g.selfGuest === true && !String(g.rosterId || '').trim()) {
      if (!prev) mine.set(key, { name, typed: true, row: null, at, self: at });
      else if (prev.typed) { prev.self = Math.max(prev.self || 0, at); prev.at = Math.min(prev.at, at); }
      else if (at < prev.at) mine.set(key, { name: prev.name, typed: true, row: null, at, self: Math.max(prev.self || 0, at) });
      else prev.self = Math.max(prev.self || 0, at);
      continue;
    }
    const cards = new Set(prev?.cards || []);
    const cid = String(g.rosterId || '').trim();
    if (cid) cards.add(cid);
    if (prev?.typed) {
      if (at < prev.at) mine.set(key, { name, typed: false, row: g, at, self: prev.self || 0, cards: [...cards] });
      continue;
    }
    const row = prev?.row && (Number(prev.row.createdAt) || 0) > at ? prev.row : g;
    mine.set(key, { name, typed: false, row, at: prev ? Math.min(prev.at, at) : at, self: prev?.self || 0, cards: [...cards] });
  }
  return out;
}

const orgKeyOk = (n) => !!n && !/^__.*__$/.test(n);
/** Campos org y typed que escribe el organizador, limitados a los nombres del libro. */
export function organizerBookMeta(prev, names, sources, roster) {
  const meta = bookMeta(prev);
  const org = {};
  const typed = [];
  for (const n of names || []) {
    const key = foldGuestName(n);
    if (!key) continue;
    const src = sources?.get(key);
    const known = meta.org.get(key);
    if (meta.typed.has(key) || src?.typed) { typed.push(n); continue; }
    if (src?.row && orgKeyOk(n)) { org[n] = guestNickFor(src.row, roster); continue; }
    if (known && orgKeyOk(n)) org[n] = known.nick;
  }
  return { org, typed };
}

/**
 * v343: agrupa los nombres de invitados de una ficha por persona.
 * Devuelve [{ card, members: [source], name }].
 */
export function guestPeople(sources, roster) {
  const list = [...(sources?.values() || [])];
  const cards = new Map();
  const loose = [];
  const cardOf = (s) => {
    const ids = s.cards?.length ? s.cards : (s.row?.rosterId ? [String(s.row.rosterId)] : []);
    return ids;
  };
  for (const s of list) {
    const ids = cardOf(s);
    if (!ids.length) { loose.push(s); continue; }
    const id = String(s.row?.rosterId || '').trim() || ids[ids.length - 1];
    if (!cards.has(id)) cards.set(id, { card: id, members: [], keys: new Set(), person: rowById(roster || [], id) });
    const g = cards.get(id);
    g.members.push(s);
    if (ids.length === 1) g.keys.add(foldGuestName(s.name));
    const sn = foldGuestName(s.row?.shortName);
    if (sn && ids.length === 1) g.keys.add(sn);
  }
  for (const g of cards.values()) {
    for (const v of [g.person?.name, g.person?.shortName]) { const k = foldGuestName(v); if (k) g.keys.add(k); }
  }
  const rest = [];
  const apart = [];
  for (const s of loose) {
    const k = foldGuestName(s.name);
    const hits = [...cards.values()].filter((g) => g.keys.has(k));
    if (hits.length === 1) hits[0].members.push(s);
    else if (hits.length > 1) apart.push(s);
    else rest.push(s);
  }
  // Sin ficha: mismo nombre sin la aclaración, con a lo sumo una aclaración distinta.
  const byBase = new Map();
  for (const s of rest) {
    const b = noteKey(s.name).base;
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(s);
  }
  const groups = [...cards.values()];
  const cardBases = new Map();
  for (const g of cards.values()) {
    const names = [g.person?.name, ...g.members.map((m) => m.name)].filter(Boolean);
    for (const b of new Set(names.map((n) => noteKey(n).base))) {
      if (!cardBases.has(b)) cardBases.set(b, []);
      cardBases.get(b).push(g);
    }
  }
  const notesOf = (names) => new Set(names.map((n) => noteKey(n).note).filter(Boolean));
  for (const [b, members] of byBase) {
    const own = members.map((m) => m.name);
    const near = cardBases.get(b) || [];
    if (near.length === 1) {
      const g = near[0];
      const all = [...own, g.person?.name, ...g.members.map((m) => m.name)].filter(Boolean);
      if (notesOf(all).size <= 1) { g.members.push(...members); continue; }
    }
    if (near.length > 1 || notesOf(own).size > 1) { for (const m of members) groups.push({ card: '', members: [m], apart: true }); continue; }
    groups.push({ card: '', members, apart: near.length === 1 });
  }
  for (const m of apart) groups.push({ card: '', members: [m], apart: true });
  const last = (s) => Math.max(Number(s.row?.createdAt) || 0, s.self || 0, s.at || 0);
  for (const g of groups) {
    g.members.sort((x, y) => (x.at || 0) - (y.at || 0));
    const newest = [...g.members].sort((x, y) => last(y) - last(x))[0];
    g.row = g.members.filter((m) => m.row).sort((x, y) => (Number(y.row.createdAt) || 0) - (Number(x.row.createdAt) || 0))[0]?.row || null;
    g.name = cleanGuestName(g.person?.name) || newest.name;
    g.typed = g.members[0].typed;
  }
  return groups;
}

/** v343: libro completo del organizador, una entrada por persona. */
export function organizerBook(prev, names, sources, roster) {
  const meta = bookMeta(prev);
  const people = guestPeople(sources, roster);
  const owner = new Map();
  for (const g of people) {
    g.aliases = new Set(g.members.map((m) => m.name));
    if (g.card && g.person) {
      g.aliases.add(cleanGuestName(g.person.name));
    }
    for (const m of g.members) owner.set(foldGuestName(m.name), g);
  }
  for (const g of people) {
    const k = foldGuestName(g.name);
    if (!owner.has(k)) owner.set(k, g);
    else if (owner.get(k) !== g) g.name = g.members[g.members.length - 1].name;
  }
  // Alias ya guardados de antes.
  for (const [k, o] of meta.org) {
    const g = owner.get(k) || o.aliases.map((a) => owner.get(foldGuestName(a))).find(Boolean);
    if (!g) continue;
    for (const a of [o.name, ...o.aliases]) {
      const ak = foldGuestName(a);
      if (!owner.has(ak)) { owner.set(ak, g); g.aliases.add(a); }
    }
  }
  const typedBy = new Map();
  for (const t of Array.isArray(prev?.typed) ? prev.typed : []) {
    const k = foldGuestName(t);
    const g = owner.get(k);
    if (g && !typedBy.has(g)) typedBy.set(g, cleanGuestName(t));
  }
  const before = mergeBookNames(Array.isArray(prev?.names) ? prev.names : [], []);
  const idOf = (n) => owner.get(foldGuestName(n)) || foldGuestName(n);
  const have = new Set(before.map(idOf));
  const fresh = (names || []).filter((n) => !have.has(idOf(n)));
  const out = [];
  const seen = new Set();
  for (const n of [...fresh, ...before]) {
    const id = idOf(n);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, n: cleanGuestName(n) });
    if (out.length >= GUEST_BOOK_MAX) break;
  }
  // Personas distintas que comparten el nombre sin aclaración: se marcan para no unirlas.
  const baseCount = new Map();
  for (const e of out) {
    const b = noteKey(typeof e.id === 'object' ? e.id.name : e.n).base;
    baseCount.set(b, (baseCount.get(b) || 0) + 1);
  }
  const book = [];
  const org = {};
  const typed = [];
  for (const { id, n } of out) {
    if (typeof id !== 'object') {
      book.push(n);
      const k = id;
      if (meta.typed.has(k)) { typed.push(n); continue; }
      const known = meta.org.get(k);
      if (known && orgKeyOk(n)) org[n] = encodeOrg(n, known.nick, known.aliases, known.apart);
      continue;
    }
    const g = id;
    const hand = typedBy.get(g) || (g.typed ? g.members[0].name : '');
    const name = hand || g.name;
    const nk = foldGuestName(name);
    const aliases = [...new Map([...g.aliases, g.name].filter(Boolean).map((a) => [foldGuestName(a), a])).values()].filter((a) => foldGuestName(a) !== nk);
    const apart = !!g.apart || baseCount.get(noteKey(g.name).base) > 1;
    book.push(name);
    if (hand) {
      typed.push(name);
      if (aliases.length && orgKeyOk(name)) org[name] = encodeOrg(name, '', aliases, apart);
      continue;
    }
    if (!orgKeyOk(name)) continue;
    const nick = g.row ? guestNickFor(g.card ? { ...g.row, rosterId: g.card, name } : g.row, roster) : (meta.org.get(nk)?.nick || '');
    org[name] = encodeOrg(name, nick, aliases, apart);
  }
  return { names: book, org, typed };
}

/** Lo que escribe el jugador: conserva org tal cual y suma los nombres que escribió. */
export function playerBookMeta(prev, names, typedNow) {
  const meta = bookMeta(prev);
  const idOf = (n) => { const k = foldGuestName(n); return meta.alias.get(k) || k; };
  const now = new Map();
  for (const n of typedNow || []) { const k = idOf(n); if (k && !now.has(k)) now.set(k, cleanGuestName(n)); }
  const typed = [];
  const seen = new Set();
  for (const n of names || []) {
    const k = idOf(n);
    if (seen.has(k) || !(meta.typed.has(k) || now.has(k))) continue;
    seen.add(k);
    typed.push(now.get(k) || meta.typedAs.get(k) || n);
  }
  const out = {};
  if (prev?.org && typeof prev.org === 'object') out.org = prev.org;
  if (prev?.friends && typeof prev.friends === 'object') out.friends = prev.friends;
  if (prev?.taken && typeof prev.taken === 'object') out.taken = prev.taken;
  if (typed.length) out.typed = typed;
  return out;
}

/** v343: al guardar, un alias no vuelve a sumarse como otra persona. */
export function playerBookNames(prev, names) {
  const meta = bookMeta(prev);
  const canon = (n) => { const k = meta.alias.get(foldGuestName(n)); return k ? meta.org.get(k).name : n; };
  return mergeBookNames((Array.isArray(prev?.names) ? prev.names : []).map(canon), (names || []).map(canon));
}

/**
 * v343: lo que ve el jugador, una entrada por persona.
 * Une los alias guardados y, por las dudas, el mismo nombre con una sola aclaración.
 */
export function guestBookView(book, doc, rows = []) {
  const meta = bookMeta(doc);
  const people = new Map();
  const keyMap = new Map();
  const add = (name, row, friend = null) => {
    const k0 = foldGuestName(name);
    if (!k0) return null;
    const k = keyMap.get(k0) || meta.alias.get(k0) || k0;
    let p = people.get(k);
    if (!p) {
      const o = meta.org.get(k);
      const typed = meta.typed.has(k);
      const full = friend?.name || o?.name || cleanGuestName(name);
      const e = friend ? { name: full, nick: friend.nick || '', short: !typed } : guestEntry(full, meta, row);
      p = { key: k, name: full, shown: typed ? (meta.typedAs.get(k) || full) : full, nick: e.nick || '', short: e.short, typed, apart: !!o?.apart, rosterId: friend?.id || '', aliases: new Set([full, ...(o?.aliases || [])]), inBook: false };
      people.set(k, p);
      for (const a of p.aliases) keyMap.set(foldGuestName(a), k);
      keyMap.set(k, k);
    }
    p.aliases.add(cleanGuestName(name));
    keyMap.set(k0, k);
    if (friend) {
      if (!p.rosterId) p.rosterId = friend.id;
      if (!p.typed) {
        p.short = true;
        if (friend.nick && !p.nick) p.nick = friend.nick;
      }
    }
    if (row && !p.short && !p.typed && row.selfGuest !== true && row.invitedBy) { p.short = true; p.nick = clean(row.shortName); }
    return p;
  };
  const rowBy = new Map();
  for (const r of rows || []) { const k = foldGuestName(r?.name); if (k && !rowBy.has(k)) rowBy.set(k, r); }
  for (const n of book || []) { const p = add(n, rowBy.get(foldGuestName(n))); if (p) p.inBook = true; }
  for (const f of meta.friends.values()) { const p = add(f.name, rowBy.get(foldGuestName(f.name)), f); if (p) p.inBook = true; }
  for (const r of rows || []) add(r.name, r);

  const byBase = new Map();
  for (const p of people.values()) {
    const b = noteKey(p.name).base;
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(p);
  }
  for (const group of byBase.values()) {
    if (group.length < 2 || group.some((p) => p.apart)) continue;
    const notes = new Set(group.flatMap((p) => [...p.aliases].map((a) => noteKey(a).note)).filter(Boolean));
    if (notes.size > 1) continue;
    const distinctCards = new Set(group.map((p) => p.rosterId).filter(Boolean));
    if (distinctCards.size > 1) continue;
    const typedOnes = group.filter((p) => p.typed);
    if (typedOnes.length > 1) continue;
    if (!group.some((p) => p.short) && typedOnes.length) continue;
    const [head, ...others] = group;
    for (const o of others) {
      for (const a of o.aliases) { head.aliases.add(a); keyMap.set(foldGuestName(a), head.key); }
      keyMap.set(o.key, head.key);
      if (o.inBook) head.inBook = true;
      if (!head.nick && o.nick) head.nick = o.nick;
      if (!head.rosterId && o.rosterId) head.rosterId = o.rosterId;
      if (o.short) head.short = true;
      people.delete(o.key);
    }
    if (typedOnes.length) { head.typed = true; head.short = false; head.shown = typedOnes[0].shown; }
  }
  for (const p of people.values()) keyMap.set(foldGuestName(p.shown), p.key);
  const keyOf = (name) => { const k = foldGuestName(name?.name ?? name); return keyMap.get(k) || meta.alias.get(k) || k; };
  const list = [...people.values()];
  const takenNamesFor = (matchId) => {
    const ids = meta.taken.get(String(matchId || ''));
    if (!ids?.size) return [];
    const out = [];
    for (const fid of ids) {
      const f = meta.friends.get(fid);
      if (f?.name) out.push(f.name);
    }
    return out;
  };
  return {
    meta, people, keyOf,
    hasFriends: meta.friends.size > 0,
    rosterIdOf: (name) => people.get(keyOf(name))?.rosterId || '',
    takenNamesFor,
    book: list.filter((p) => p.inBook).map((p) => (p.typed ? p.shown : p.name)),
    aliasesOf: (name) => [...(people.get(keyOf(name))?.aliases || [])],
    entries: list.map((p) => ({ key: p.key, name: p.typed ? p.shown : p.name, nick: p.nick, short: p.short })),
  };
}

const letterWord = (w) => { const m = String(w || '').match(/\p{L}/u); return m ? w.slice(m.index) : ''; };
const nameWords = (text) => splitGuestNote(text).base.split(' ').map(letterWord).filter(Boolean);

/** v343: nombre corto de un invitado del organizador, sin la aclaración. */
export function guestShortName(name, nick = '') {
  const n = nameWords(nick).join(' ');
  const b = nameWords(name).join(' ');
  return givenName({ name: b || clean(name), shortName: n }) || clean(name);
}

/**
 * Etiquetas que ve el jugador. entries: [{ name, nick, short, key? }].
 * Devuelve Map(clave del nombre completo -> etiqueta).
 */
export function guestLabels(entries) {
  const people = new Map();
  for (const e of entries || []) {
    const name = clean(e?.name);
    const key = e?.key || foldGuestName(name);
    if (!key || people.has(key)) continue;
    const base = e.short ? guestShortName(name, e.nick || '') : name;
    const words = nameWords(name);
    const note = splitGuestNote(name).note || splitGuestNote(e?.nick || '').note;
    people.set(key, { key, name, base, words, plain: words.join(' ') || name, note, short: !!e.short, label: base });
  }
  const all = [...people.values()];
  const groups = () => {
    const m = new Map();
    for (const p of all) { const k = foldGuestName(p.label); if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    return [...m.values()].filter((g) => g.length > 1);
  };
  const surname = (p) => (p.words.length > 1 ? p.words[p.words.length - 1] : '');
  const withNote = (p, text) => (p.note ? text + ' (' + p.note + ')' : text);
  const longer = (p) => { const s = p.words.slice(1).join(' '); return s ? p.base + ' ' + s : p.base; };
  const steps = [
    (p) => { const s = surname(p); return s ? p.base + ' ' + [...s][0].toLocaleUpperCase('es') + '.' : withNote(p, p.base); },
    (p) => (surname(p) ? longer(p) : withNote(p, p.base)),
    (p) => withNote(p, longer(p)),
    (p) => withNote(p, foldGuestName(p.base) === foldGuestName(p.words[0] || '') ? p.plain : p.base + ' (' + p.plain + ')'),
  ];
  for (const step of steps) {
    for (const g of groups()) for (const p of g) if (p.short) p.label = step(p);
  }
  for (const g of groups()) {
    let n = 1;
    for (const p of g) if (p.short) { n += 1; p.label = p.label + ' ' + n; }
  }
  return new Map(all.map((p) => [p.key, p.label]));
}

/** Entrada de un nombre para guestLabels según el libro y, si hay, su fila en el partido. */
export function guestEntry(name, meta, row = null) {
  const k0 = foldGuestName(name);
  const key = meta?.alias?.get(k0) || k0;
  if (meta?.typed?.has(key)) return { name, short: false };
  const known = meta?.org?.get(key);
  if (known) return { name, nick: known.nick, short: true };
  if (row && row.selfGuest !== true && row.invitedBy) return { name, nick: clean(row.shortName), short: true };
  return { name, short: false };
}
