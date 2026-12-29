// Amigos de un jugador y la regla de no anotar dos veces al mismo en un partido.
// Puro: no escribe en Firestore. El organizador frena la repetición en el
// cliente; el Autoservicio además usa un id fijo por partido y ficha.
import { cleanShortName, foldText, guestHostKey, guestIdentityName, isNamedGuest, phoneIdentity } from './roster.js';

export const ALREADY_IN_MATCH = 'Ya está anotado en este partido';
/** En el mismo formulario de invitados, el nombre ya figura en otra fila. */
export const GUEST_FORM_DUP = 'Ya está en este formulario';
/** Lo que ve el jugador si intenta anotarse dos veces. */
export const ALREADY_SIGNED_UP = 'Ya estás anotado en este partido.';

/**
 * Id fijo del alta por Autoservicio: un documento por partido y ficha.
 * Dos toques, dos pestañas o una carrera chocan contra el mismo documento
 * y las reglas no dejan pisarlo. Vacío si falta alguno de los dos.
 */
export function selfSignupPlayerId(matchId, rosterId) {
  const match = String(matchId || '').trim();
  const roster = String(rosterId || '').trim();
  if (!match || !roster || match.includes('/') || roster.includes('/')) return '';
  return `${match}__${roster}`;
}

/** El jugador de esta ficha ya está en el partido: por ficha, o mismo nombre sin otro teléfono. */
export function selfAlreadyInMatch(mates, person) {
  const rosterId = String(person?.id || person?.rosterId || '').trim();
  return alreadyInMatch(mates, {
    name: person?.name || '',
    phone: person?.phone || '',
    phoneKey: person?.phoneKey || '',
    hasPhone: person?.hasPhone === true,
    rosterId,
  }, { roster: true });
}
export const GUEST_CANNOT_INVITE = 'Un invitado no puede agregar invitados.';

export function isGuest(player) {
  return !!String(player?.invitedBy || '').trim();
}

/**
 * El jugador principal al final de la cadena. '' si no es invitado,
 * si falta alguien en el medio, o si la cadena se da vuelta.
 */
export function rootInviterId(player, byId) {
  if (!isGuest(player)) return '';
  const seen = new Set();
  let current = player;
  while (isGuest(current) && current?.id && !seen.has(current.id)) {
    seen.add(current.id);
    const host = byId?.get?.(current.invitedBy);
    if (!host) return '';
    if (!isGuest(host)) return String(host.id);
    current = host;
  }
  return '';
}

/** '' si se puede. Si el anfitrión cargado es invitado, no. */
export function inviteBlock(mates, hostId) {
  const id = String(hostId || '').trim();
  if (!id) return '';
  const host = (mates || []).find((player) => player?.id === id);
  if (host && isGuest(host)) return GUEST_CANNOT_INVITE;
  return '';
}

export function normName(value) {
  return foldText(value).replace(/\s+/g, ' ').trim();
}

/**
 * "Invitado 1 (Nico M.)" (v255), "Invitado 1" o el viejo "Amigo 1".
 * El número es de quien invita, no del partido.
 */
export function isAutoGuestName(name) {
  return /^(?:amigo|invitado) \d+(?: \(.+\))?$/.test(normName(name));
}

/** Sufijo visible, solo en lista / Equipos / texto copiado. No se guarda. */
export const GUEST_OF_LABEL = 'Inv. de';

/**
 * v267: «Juan (Inv. de Agus Y)». Si el nombre ya es automático con el
 * anfitrión entre paréntesis («Invitado 1 (Alfonso L)»), se deja como está
 * para no repetir el sufijo. No toca la ficha ni el documento del partido.
 */
export function guestListedName(name, hostLabel, { storedName = '' } = {}) {
  const shown = String(name || '').trim();
  const host = String(hostLabel || '').trim();
  if (!shown) return '';
  if (!host) return shown;
  const suffix = ` (${GUEST_OF_LABEL} ${host})`;
  if (shown.endsWith(suffix)) return shown;
  const raw = String(storedName || shown).trim();
  if ((isAutoGuestName(raw) || isAutoGuestName(shown)) && /\s\(.+\)$/.test(shown)) return shown;
  return `${shown}${suffix}`;
}

function guestNumber(name) {
  const match = normName(name).match(/^(?:amigo|invitado) (\d+)(?: \(.+\))?$/);
  return match ? Number(match[1]) : 0;
}

/** Tope del nombre de un jugador (firestore.rules: name.size() <= 60). */
export const GUEST_NAME_MAX = 60;

/**
 * v255: el nombre automático lleva entre paréntesis cómo se ve el que invita
 * (su apodo entero, o su Nombre si no tiene): «Invitado 1 (Nico M.)».
 * Si no entra en 60, se corta lo de adentro con «…».
 */
export function autoGuestName(number, hostLabel = '') {
  const base = `Invitado ${number}`;
  const label = String(hostLabel || '').trim().replace(/\s+/g, ' ');
  if (!label) return base;
  const room = GUEST_NAME_MAX - Array.from(base).length - 3;
  if (room < 2) return base;
  const chars = Array.from(label);
  const text = chars.length > room ? `${chars.slice(0, room - 1).join('').trimEnd()}…` : label;
  return `${base} (${text})`;
}

/** v255: el mismo invitado automático del mismo anfitrión, con o sin «(…)». */
export function sameGuestName(a, b) {
  return guestIdentityName(a) === guestIdentityName(b);
}

export function isGenericGuest(player) {
  return !!player?.invitedBy && isAutoGuestName(player?.name);
}

/**
 * ¿Esta persona ya está en el partido, titular o en espera?
 * Manda el id del plantel. Después el teléfono: un número es una sola persona,
 * así que dos jugadores con el mismo teléfono no pueden estar en el mismo partido.
 * Si no, el nombre normalizado; con teléfono en los dos, un número distinto es otra persona.
 * "Invitado N" (o "Amigo N") automático no choca con otro igual: es de quien invita.
 * Un nombre escrito a mano, aunque sea "Amigo 1", sí choca.
 */
export function alreadyInMatch(players, candidate, { roster = true, exceptId = '' } = {}) {
  const name = normName(candidate?.name);
  const rosterId = String(candidate?.rosterId || '').trim();
  const phone = phoneIdentity(candidate || {});
  const generic = candidate?.guestAuto === true || isGenericGuest(candidate);
  const skip = String(exceptId || '').trim();
  for (const player of players || []) {
    if (skip && player?.id === skip) continue;
    const otherRoster = String(player?.rosterId || '').trim();
    // El plantel junta por teléfono. Juan y Nico comparten línea y son dos
    // jugadores: el id solo cuenta si también se pide (el selector de guardados).
    if (roster && rosterId && otherRoster && rosterId === otherRoster) return player;
    const otherPhone = phoneIdentity(player);
    if (phone && otherPhone && phone === otherPhone) return player;
    if (generic && isAutoGuestName(name)) continue;
    if (!name || name !== normName(player?.name)) continue;
    if (phone && otherPhone && phone !== otherPhone) continue;
    return player;
  }
  return null;
}

export const PHONE_TAKEN_PREFIX = 'Ese número ya está anotado en este partido';

/**
 * «Ese número ya está anotado en este partido como Juan (lo anotó Martín).»
 * Cada organizador puede tener a la misma persona con otro nombre.
 */
export function phoneTakenText(name, by = '') {
  const who = String(name || '').trim();
  const adder = String(by || '').trim();
  const as = who ? ` como ${who}` : '';
  const note = adder ? ` (lo anotó ${adder})` : '';
  return `${PHONE_TAKEN_PREFIX}${as}${note}.`;
}

/**
 * Texto para el organizador cuando alreadyInMatch encontró a alguien.
 * Si el número coincide y no es la misma ficha, dice con qué nombre está y quién lo anotó.
 */
export function duplicateText(hit, candidate) {
  if (!hit) return '';
  const phone = phoneIdentity(candidate || {});
  const other = phoneIdentity(hit);
  const rosterId = String(candidate?.rosterId || '').trim();
  const sameRoster = !!rosterId && rosterId === String(hit?.rosterId || '').trim();
  if (phone && other && phone === other && !sameRoster) {
    return phoneTakenText(hit?.name, hit?.signedUpWithName || hit?.addedBy || '');
  }
  return ALREADY_IN_MATCH;
}

/** El texto es uno de los de «ya está anotado». */
export function isDuplicateText(text) {
  const value = String(text || '');
  if (value === ALREADY_IN_MATCH || value === GUEST_FORM_DUP || value.startsWith(PHONE_TAKEN_PREFIX)) return true;
  // v266: el aviso al guardar nombra a los invitados («Juan ya está anotado…»).
  // No incluye «Ya estás anotado…» del Autoservicio.
  if (/ ya está(?:n)? en este formulario\.?$/.test(value)) return true;
  if (/ ya está anotado en este partido\.?$/.test(value)) return true;
  if (/ ya están anotados en este partido\.?$/.test(value)) return true;
  if (value.includes(': ') && value.includes(PHONE_TAKEN_PREFIX)) return true;
  return false;
}

function typedGuestName(person) {
  return String(person?.name || '').trim().replace(/\s+/g, ' ');
}

function uniqueTypedNames(people) {
  const out = [];
  const seen = new Set();
  for (const person of people || []) {
    const raw = typedGuestName(person);
    const key = normName(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(raw);
  }
  return out;
}

/** v339: «e» delante de un nombre que empieza con sonido i (Ignacio, Iván, Hilario); «y» con diptongo (Hielo, Ian). */
export function namesJoiner(next) {
  const word = String(next ?? '').trim().toLocaleLowerCase('es').normalize('NFC').replace(/^[^\p{L}]+/u, '');
  const m = /^h?([iíï])(.*)$/u.exec(word);
  if (!m) return 'y';
  if (m[1] === 'í') return 'e';
  const after = m[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0);
  return after && 'aeou'.includes(after) ? 'y' : 'e';
}

/** v339: «Leo, Nico y Tomi» / «Leo e Ignacio». */
export function joinNames(names) {
  const list = (names || []).map((n) => String(n ?? '').trim().replace(/\s+/g, ' ')).filter(Boolean);
  if (list.length <= 1) return list.join('');
  const last = list[list.length - 1];
  return `${list.slice(0, -1).join(', ')} ${namesJoiner(last)} ${last}`;
}

function joinTypedNames(names) {
  return joinNames(names);
}

/** Aviso al guardar: nombra a los invitados tal como se escribieron. */
export function guestGroupDupText(kind, people, phoneText = '') {
  const names = Array.isArray(people) && people.length && typeof people[0] === 'string'
    ? [...new Map(people.filter(Boolean).map((name) => [normName(name), name])).values()]
    : uniqueTypedNames(people);
  const label = joinTypedNames(names);
  if (kind === 'form') {
    if (!label) return GUEST_FORM_DUP;
    return names.length > 1 ? `${label} ya están en este formulario.` : `${label} ya está en este formulario.`;
  }
  if (phoneText && phoneText.startsWith(PHONE_TAKEN_PREFIX)) {
    return label ? `${label}: ${phoneText}` : phoneText;
  }
  if (!label) return ALREADY_IN_MATCH;
  return names.length > 1 ? `${label} ya están anotados en este partido.` : `${label} ya está anotado en este partido.`;
}

function sameRosterOrPhone(a, b) {
  const rosterA = String(a?.rosterId || '').trim();
  const rosterB = String(b?.rosterId || '').trim();
  if (rosterA && rosterB && rosterA === rosterB) return true;
  const phoneA = phoneIdentity(a || {});
  const phoneB = phoneIdentity(b || {});
  return !!(phoneA && phoneB && phoneA === phoneB);
}

function sameFormGuestName(a, b) {
  const nameA = normName(a?.name);
  const nameB = normName(b?.name);
  return !!(nameA && nameB && nameA === nameB);
}

/**
 * v266: en las filas del mismo formulario, el mismo nombre (sin mayúsculas,
 * acentos ni espacios de más), la misma ficha o el mismo WhatsApp es un duplicado.
 */
export function guestFormConflict(others, candidate) {
  for (const other of others || []) {
    if (!other) continue;
    if (sameRosterOrPhone(candidate, other) || sameFormGuestName(candidate, other)) return other;
  }
  return null;
}

/**
 * v266: contra el partido (titular, espera u invitado de otra persona),
 * solo la misma ficha o el mismo WhatsApp. Dos «Juan» escritos a mano,
 * sin ficha ni WhatsApp, no chocan.
 */
export function guestMatchConflict(mates, candidate, { exceptId = '' } = {}) {
  const skip = String(exceptId || '').trim();
  for (const player of mates || []) {
    if (skip && player?.id === skip) continue;
    if (sameRosterOrPhone(candidate, player)) return player;
  }
  return null;
}

/** Texto corto de la sugerencia, igual que en «Buscar guardados». */
export function guestSuggestionTakenLabel(text) {
  if (!text) return '';
  return text === ALREADY_IN_MATCH || text === GUEST_FORM_DUP ? 'Ya anotado' : text;
}

/**
 * Si esta ficha de Jugadores no se puede elegir en un campo de invitado:
 * ya está en otra fila del formulario (nombre, ficha o WhatsApp) o ya está
 * en el partido (ficha o WhatsApp).
 */
export function guestSuggestionTaken(person, { mates = [], formPeople = [] } = {}) {
  if (!person) return '';
  const candidate = {
    name: person.name || '',
    phone: person.phone || '',
    phoneKey: person.phoneKey || '',
    hasPhone: person.hasPhone === true,
    rosterId: person.id || person.rosterId || '',
  };
  if (guestFormConflict(formPeople, candidate)) return GUEST_FORM_DUP;
  if (guestMatchConflict(mates, candidate)) return ALREADY_IN_MATCH;
  return '';
}

/**
 * Duplicado al guardar invitados: entre las filas del formulario (y el anfitrión
 * nuevo, si se anota en el mismo alta) rige el nombre; contra el partido, solo
 * ficha o WhatsApp. El anfitrión nuevo sigue usando alreadyInMatch.
 */
export function guestGroupError(mates, formPeople, { newHost = null } = {}) {
  const rows = [...(formPeople || [])];
  const formHits = [];
  const matchHits = [];
  const phoneHits = [];
  if (newHost) {
    const hostHit = alreadyInMatch(mates, newHost);
    if (hostHit) {
      const text = duplicateText(hostHit, newHost);
      if (text.startsWith(PHONE_TAKEN_PREFIX)) phoneHits.push({ person: newHost, text });
      else matchHits.push(newHost);
    }
    if (guestFormConflict(rows, newHost)) formHits.push(newHost);
  }
  const seen = [];
  for (const person of rows) {
    const prior = guestFormConflict(newHost ? [newHost, ...seen] : seen, person);
    if (prior) {
      formHits.push(prior);
      formHits.push(person);
    }
    const matchHit = guestMatchConflict(mates, person);
    if (matchHit) {
      const text = duplicateText(matchHit, person);
      if (text.startsWith(PHONE_TAKEN_PREFIX)) phoneHits.push({ person, text });
      else matchHits.push(person);
    }
    seen.push(person);
  }
  if (formHits.length) return guestGroupDupText('form', formHits);
  if (matchHits.length) return guestGroupDupText('match', matchHits);
  if (phoneHits.length) return guestGroupDupText('match', phoneHits.map((item) => item.person), phoneHits[0].text);
  return '';
}

/** El primero del grupo que ya está. Cada uno se suma para el que sigue. */
export function firstDuplicate(existing, people) {
  const seen = [...(existing || [])];
  for (const person of people || []) {
    const hit = alreadyInMatch(seen, person);
    if (hit) return { person, hit };
    seen.push(person);
  }
  return null;
}

/**
 * Filas del formulario. Vacío → Invitado N, siguiendo el máximo de quien invita.
 * taken: nombres que esa persona ya trajo a este partido.
 * "Amigo N" viejo cuenta para el máximo. Renombrar "Amigo 1" no reescribe
 * a "Amigo 2": el próximo vacío sigue desde el número más alto que figura.
 */
/** La ficha elegida solo si el texto sigue siendo ese nombre. Si no, queda el invitado escrito. */
export function attachRosterGuest(friend, person) {
  if (!friend || friend.guestAuto === true || !person?.id) return friend;
  if (foldText(friend.name) !== foldText(person.name)) return friend;
  return {
    ...friend,
    name: person.name,
    shortName: cleanShortName(person.shortName) || '',
    phone: person.phone || '',
    rosterId: person.id,
    phoneKey: person.phoneKey || '',
    hasPhone: person.hasPhone === true,
    phoneShared: person.phoneShared === true,
    guestAuto: false,
  };
}

export function resolveFriendNames(typed, taken = [], hostLabel = '') {
  let max = 0;
  for (const name of taken || []) max = Math.max(max, guestNumber(name));
  return (typed || []).map((raw) => {
    const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (name) return { name, guestAuto: false };
    max += 1;
    return { name: autoGuestName(max, hostLabel), guestAuto: true };
  });
}

/**
 * El que invita entra primero a la lista principal. Los amigos siguen,
 * en el orden en que se escribieron. Lo que no entra va a la espera, en orden.
 * forceWait: el alta ya era a la lista de espera, o el que invita está ahí.
 */
export function placeGroup({ mainCount = 0, capacity = 0, count = 0, forceWait = false } = {}) {
  const spots = Math.max(0, capacity - mainCount);
  const n = Math.max(0, count);
  if (forceWait) return { main: 0, wait: n, spots };
  const main = Math.min(n, spots);
  return { main, wait: n - main, spots };
}

export function waitWarning(spots, waiting) {
  const left = Number(waiting) || 0;
  if (left <= 0) return '';
  const free = Math.max(0, Number(spots) || 0);
  const lugar = free === 1 ? 'Queda 1 lugar' : `Quedan ${free} lugares`;
  const van = left === 1 ? '1 va a quedar en lista de espera' : `${left} van a quedar en lista de espera`;
  return `${lugar}: ${van}`;
}

/**
 * En la lista principal, los invitados quedan justo después del jugador
 * principal (el que no es invitado). Un invitado de un invitado, ya cargado,
 * se muestra con ese mismo principal. Si el principal no está en esta lista,
 * el invitado sigue en su lugar. universe trae el partido entero para
 * recorrer la cadena aunque el del medio esté en la otra lista.
 */
export function groupByInviter(players, universe) {
  const list = [...(players || [])];
  const byId = new Map();
  for (const player of universe || list) if (player?.id) byId.set(player.id, player);
  const ids = new Set(list.map((player) => player?.id).filter(Boolean));
  const friends = new Map();
  const roots = [];
  for (const player of list) {
    const root = rootInviterId(player, byId);
    if (root && ids.has(root)) {
      const bucket = friends.get(root) || [];
      bucket.push(player);
      friends.set(root, bucket);
    } else roots.push(player);
  }
  const out = [];
  for (const player of roots) {
    out.push(player);
    out.push(...(friends.get(player.id) || []));
  }
  return out;
}

function matchDay(player, matches) {
  const match = (matches || []).find((item) => item?.id === player?.matchId);
  return match?.date || player?.matchDate || '';
}

/**
 * El mismo invitado (mismo anfitrión + mismo nombre, sin teléfono) en los
 * otros partidos de ese día, cuando hay promo (2 o más en la lista principal).
 * También la copia en espera de ese día, para que el nombre no quede distinto.
 * No incluye al invitado de otro anfitrión aunque se llame igual.
 * No usa personKey: una ficha en un solo partido no los separa.
 */
export function sameDayPromoGuestTwins({ player, players, matches }) {
  if (!player?.id || phoneIdentity(player)) return [];
  if (!String(player.invitedBy || '').trim()) return [];
  const hostKey = guestHostKey(player, players);
  const name = guestIdentityName(player.name);
  const day = matchDay(player, matches);
  if (!hostKey || !name || !day) return [];
  const same = (players || []).filter((other) => {
    if (!other?.id || phoneIdentity(other)) return false;
    if (!String(other.invitedBy || '').trim()) return false;
    if (guestIdentityName(other.name) !== name) return false;
    if (guestHostKey(other, players) !== hostKey) return false;
    return matchDay(other, matches) === day;
  });
  const titularMatches = new Set(same.filter((row) => row.waiting !== true && row.matchId).map((row) => row.matchId));
  if (titularMatches.size < 2) return [];
  return same.filter((other) => other.id !== player.id);
}

/**
 * El mismo invitado (anfitrión + nombre) en los otros partidos del día con promo.
 * No toca al invitado de otro anfitrión aunque se llame igual.
 */
export function sameDayPromoGuestRenames({ player, newName, players, matches }) {
  if (!isNamedGuest(player)) return [];
  const next = String(newName || '').trim().replace(/\s+/g, ' ');
  if (!foldText(next) || foldText(next) === foldText(player?.name)) return [];
  return sameDayPromoGuestTwins({ player, players, matches });
}

/**
 * Qué copiar a los otros partidos del día cuando cambia el nombre o la ficha.
 * El apodo no entra: se copia aparte y no mueve la promo.
 */
export function sameDayPromoGuestEditPatches({ player, patch, players, matches }) {
  if (!player?.id || !patch || phoneIdentity(player)) return [];
  if ('phone' in patch && phoneIdentity({ phone: patch.phone || '', phoneKey: patch.phoneKey || '', hasPhone: patch.hasPhone === true || !!patch.phone })) return [];
  const nextName = 'name' in patch ? String(patch.name || '').trim().replace(/\s+/g, ' ') : '';
  const nameChanges = !!(nextName && foldText(nextName) !== foldText(player.name));
  const incomingRoster = 'rosterId' in patch ? String(patch.rosterId || '').trim() : '';
  const ownRoster = String(player.rosterId || '').trim();
  if (!nameChanges && !(incomingRoster && incomingRoster !== ownRoster)) return [];
  const rosterToShare = incomingRoster || ownRoster;
  return sameDayPromoGuestTwins({ player, players, matches }).map((other) => {
    const next = {};
    if (nameChanges) next.name = nextName;
    if (rosterToShare && !String(other.rosterId || '').trim()) next.rosterId = rosterToShare;
    if ('guestAuto' in patch) next.guestAuto = patch.guestAuto === true;
    if (other.invitedBy) {
      next.invitedBy = other.invitedBy;
      if (other.invitedByName) next.invitedByName = other.invitedByName;
    }
    return { id: other.id, patch: next };
  }).filter((item) => 'name' in item.patch || 'rosterId' in item.patch);
}

/** El apodo que hay que copiar a los otros partidos del día. Vacío borra el apodo. */
export function sameDayPromoGuestNickPatches({ player, shortName, players, matches }) {
  const short = cleanShortName(shortName);
  return sameDayPromoGuestTwins({ player, players, matches })
    .filter((other) => cleanShortName(other.shortName) !== short)
    .map((other) => ({ id: other.id, shortName: short }));
}
