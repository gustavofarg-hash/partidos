// Plantel guardado y búsqueda rápida. Puro: no escribe en Firestore.
// La búsqueda no distingue mayúsculas ni acentos. El teléfono compara solo dígitos.
// Sin WhatsApp, la misma persona se reconoce por el id del plantel y, si no hay, por el nombre.
import { normalizePhone } from './phone.js';
import { phoneKey } from './privacy.js';

export const SUSPENDED_TEXT = 'Está suspendido.';

/**
 * v302: índices de una lista (id → fila, claves de promo…) que se arman una sola vez por tarea.
 * Se descartan al terminar la tarea sincrónica actual (microtarea): una pantalla entera usa el
 * mismo índice y un cambio posterior en la lista nunca ve uno viejo. Si la lista (o lo que se
 * pasa en extra) cambió de largo o de identidad en el medio, se vuelve a armar.
 */
const tickCaches = new Map();
function sameTickExtra(a, b) {
  if (a.length !== b.length) return false;
  const blank = (x) => x == null || (Array.isArray(x) && x.length === 0);
  return a.every((item, i) => item === b[i] || (blank(item) && blank(b[i])));
}
export function tickIndex(name, list, build, extra = []) {
  if (!Array.isArray(list)) return build();
  let cache = tickCaches.get(name);
  if (!cache) { cache = new WeakMap(); tickCaches.set(name, cache); }
  const hit = cache.get(list);
  if (hit && hit.length === list.length && sameTickExtra(hit.extra, extra)) return hit.value;
  const value = build();
  cache.set(list, { length: list.length, extra, value });
  if (!hit) queueMicrotask(() => cache.delete(list));
  return value;
}

// v303: la primera ficha con esa identidad de teléfono (como find), con un índice por tarea.
// Con miles de fichas, buscar por teléfono recorriendo la lista por cada jugador era lo más lento.
const PHONE_ROW_FILTERS = {
  any: () => true,
  id: (item) => !!item?.id,
  visible: (item) => !!item?.id && (item.ownView === true || item.ownName === true),
  own: (item) => !!item?.id && item.ownView === true,
};
export function rowByPhone(list, key, kind = 'any') {
  const wanted = String(key || '');
  if (!wanted) return null;
  const ok = PHONE_ROW_FILTERS[kind] || PHONE_ROW_FILTERS.any;
  if (!Array.isArray(list)) return (list || []).find?.((item) => item && ok(item) && phoneIdentity(item) === wanted) || null;
  const map = tickIndex('rowByPhone:' + kind, list, () => {
    const byKey = new Map();
    for (const item of list) {
      if (!item || !ok(item)) continue;
      const found = phoneIdentity(item);
      if (found && !byKey.has(found)) byKey.set(found, item);
    }
    return byKey;
  });
  return map.get(wanted) || null;
}

/** v302: la primera fila con ese id (como find), con un índice por tarea. */
export function rowById(list, id) {
  if (!Array.isArray(list)) return (list || []).find?.((item) => item?.id === id) || null;
  const map = tickIndex('rowById', list, () => {
    const byId = new Map();
    for (const item of list) {
      const key = item?.id;
      if (key !== undefined && !byId.has(key)) byId.set(key, item);
    }
    return byId;
  });
  return map.get(id) || null;
}
export const SUSPENSION_NOTE_MAX = 300;

export function cleanSuspensionNote(value) {
  return String(value || '').replace(/\r\n/g, '\n').trim().slice(0, SUSPENSION_NOTE_MAX);
}

function suspensionDay(value) {
  const day = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
}

/** Suspensiones ya levantadas que siguen en el documento viejo. La más nueva primero. */
export function cleanSuspensionHistory(list) {
  const rows = [];
  for (const item of Array.isArray(list) ? list : []) {
    const date = suspensionDay(item?.date);
    const note = cleanSuspensionNote(item?.note);
    const lifted = suspensionDay(item?.lifted);
    if (!date || !note || !lifted) continue;
    rows.push({ date, note, lifted });
  }
  return rows;
}

/** La suspensión de ahora, lista para guardarse aparte al sacar el tilde. */
export function liftedSuspensionEvent(current, liftedOn, liftNote) {
  if (current?.suspended !== true) return null;
  const date = suspensionDay(current?.suspensionDate);
  const note = cleanSuspensionNote(current?.suspensionNote);
  const lifted = suspensionDay(liftedOn);
  if (!date || !note || !lifted) return null;
  const reason = cleanSuspensionNote(liftNote);
  return reason ? { date, note, lifted, liftNote: reason } : { date, note, lifted };
}

/** Historial completo: cada levantada nueva y las que ya estaban en el documento. La más nueva primero. */
export function suspensionHistoryOf(record, events) {
  const rosterId = String(record?.rosterId || '');
  const ownerUid = String(record?.ownerUid || '');
  const extra = [];
  for (const item of Array.isArray(events) ? events : []) {
    if (String(item?.rosterId || '') !== rosterId || String(item?.ownerUid || '') !== ownerUid) continue;
    const row = liftedSuspensionEvent({ suspended: true, suspensionDate: item?.date, suspensionNote: item?.note }, item?.lifted, item?.liftNote);
    if (!row) continue;
    extra.push({ ...row, at: Number(item.at) || 0 });
  }
  extra.sort((a, b) => b.at - a.at || b.lifted.localeCompare(a.lifted) || b.date.localeCompare(a.date));
  return [...extra.map(({ date, note, lifted, liftNote }) => (liftNote ? { date, note, lifted, liftNote } : { date, note, lifted })), ...cleanSuspensionHistory(record?.history)];
}
export const ROSTER_DENIED_READ = 'No se pueden leer los jugadores guardados. Probá de nuevo en un rato; si sigue pasando, avisale a Gustavo.';
export const ROSTER_DENIED_WRITE = 'No se pudo guardar en Jugadores. Probá de nuevo en un rato; si sigue pasando, avisale a Gustavo.';
export const ROSTER_NICK_DENIED = 'No se pudo guardar el apodo. Probá de nuevo en un rato; si sigue pasando, avisale a Gustavo.';
export const NICK_OWN_HINT = 'Tu apodo no cambia lo que ve el organizador que lo agregó';
/** v298: nivel propio en la ficha de otro organizador. */
export const LEVEL_OWN_HINT = 'Tu nivel no cambia lo que ve el organizador que lo agregó. Si lo borrás, vuelve el suyo.';

export function isRosterDenied(error) {
  return error?.code === 'permission-denied';
}

/**
 * v255: «Invitado 2 (Nico M.)» es el mismo invitado que «Invitado 2» del mismo
 * anfitrión: para la promo, el renombre y el saldo no cuenta lo de «(…)».
 * Solo en un nombre automático (Invitado N / Amigo N). Sin «(…)», queda como antes.
 */
export function guestIdentityName(name) {
  const folded = foldText(name);
  const match = folded.replace(/\s+/g, ' ').trim().match(/^((?:amigo|invitado) \d+) \(.*\)$/);
  return match ? match[1] : folded;
}

export function foldText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function phoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Primera letra de cada palabra en mayúscula. El resto de la palabra no se toca. */
export function capitalizeWords(value) {
  return String(value || '').replace(/(^|[^\S\r\n]+)(\p{L})/gu, (_all, lead, letter) => lead + letter.toLocaleUpperCase('es-AR'));
}

export function cleanShortName(value) {
  return capitalizeWords(String(value || '').trim().replace(/\s+/g, ' ')).slice(0, 40);
}

/**
 * v249: cada organizador agenda al jugador con su propio nombre y apodo.
 * La ficha sigue siendo una sola (mismo id, mismo WhatsApp). En la ficha:
 *   names: { [uid]: { name, shortName } }  (shortName '' = sin apodo)
 * Sin entrada para ese uid, valen name y shortName de la ficha (los de
 * siempre): los datos viejos no cambian hasta que alguien edita.
 */
export const ROSTER_NAME_MAX = 60;

/** v298: nivel válido (1 a 10, un decimal) o null. Copia de storedLevel (profile.js importa este módulo). */
function entryLevel(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const tenths = Math.round((n + Number.EPSILON) * 10);
  if (Math.abs(n * 10 - tenths) > 1e-6 || tenths < 10 || tenths > 100) return null;
  return tenths / 10;
}

/**
 * v298: nivel de juego propio de este organizador en una ficha de otro (names.{uid}.level),
 * igual que el apodo propio. null si no cargó uno.
 */
export function ownRosterLevel(person, uid) {
  const id = String(uid || '').trim();
  const map = person?.names;
  if (!id || !map || typeof map !== 'object' || Array.isArray(map)) return null;
  const row = map[id];
  if (!row || typeof row !== 'object') return null;
  return entryLevel(row.level);
}

export function ownRosterEntry(person, uid) {
  const id = String(uid || '').trim();
  const map = person?.names;
  if (!id || !map || typeof map !== 'object' || Array.isArray(map)) return null;
  const row = map[id];
  if (!row || typeof row !== 'object') return null;
  const name = String(row.name || '').trim().replace(/\s+/g, ' ').slice(0, ROSTER_NAME_MAX);
  if (!name) return null;
  return { name, shortName: cleanShortName(row.shortName) };
}

/** Nombre y apodo de la ficha según la agenda de ese organizador. */
export function rosterNameFor(person, uid) {
  const baseName = String((person && 'baseName' in person ? person.baseName : person?.name) || '');
  const baseShort = cleanShortName(person && 'baseShortName' in person ? person.baseShortName : person?.shortName);
  const own = ownRosterEntry(person, uid);
  return own ? { name: own.name, shortName: own.shortName, own: true } : { name: baseName, shortName: baseShort, own: false };
}

/**
 * La ficha como la ve ese organizador: name y shortName pasan a ser los suyos.
 * Guarda baseName/baseShortName (los de la ficha) para volver a calcular.
 * ownView: la tiene en su agenda.
 * ownName: tiene entrada propia en names.{uid}, aunque no sea titular.
 */
export function rosterSeenBy(person, actor) {
  if (!person || typeof person !== 'object') return person;
  const baseName = String(('baseName' in person ? person.baseName : person.name) || '');
  const baseShortName = cleanShortName('baseShortName' in person ? person.baseShortName : person.shortName);
  const uid = String(actor?.uid || '').trim();
  const seen = rosterNameFor({ ...person, baseName, baseShortName }, uid);
  const out = {
    ...person,
    baseName,
    baseShortName,
    name: seen.name,
    ownView: !!uid && rosterHeldBy(person, actor),
    ownName: !!seen.own,
  };
  if (seen.shortName) out.shortName = seen.shortName;
  else delete out.shortName;
  // v298: el nivel propio (names.{uid}.level) reemplaza al de la ficha solo para este organizador.
  const baseLevel = 'baseLevel' in person ? person.baseLevel : (person.level ?? null);
  const mine = ownRosterLevel(person, uid);
  out.baseLevel = baseLevel;
  out.ownLevel = mine != null;
  if (mine != null) out.level = mine;
  else if (baseLevel != null) out.level = baseLevel;
  else delete out.level;
  return out;
}

/** Saca los campos calculados antes de copiar la ficha a otro lado. */
export function rosterBase(person) {
  if (!person || typeof person !== 'object') return person;
  const { baseName, baseShortName, baseLevel, ownView: _own, ownName: _ownName, ownLevel: _ownLevel, ...rest } = person;
  const out = { ...rest };
  if ('baseLevel' in person) {
    if (baseLevel != null) out.level = baseLevel;
    else delete out.level;
  }
  if ('baseName' in person) out.name = baseName;
  if ('baseShortName' in person) {
    if (baseShortName) out.shortName = baseShortName;
    else delete out.shortName;
  }
  return out;
}

/**
 * Dónde guarda el nombre/apodo que edita este organizador.
 * - 'base': es el único titular (o ficha vieja sin dueño). Se escribe
 *   name/shortName como siempre y se borra su entrada en names si había.
 * - 'own': la ficha es compartida, o es de otro organizador. Se escribe
 *   names[uid] y la agenda del titular no cambia. v288: también cuando
 *   quien edita no es titular.
 * change: { name?, shortName? }. Lo que falta queda como lo ve él ahora.
 */
export function rosterNamePlan(person, uid, change = {}, actor) {
  const id = String(uid || actor?.uid || '').trim();
  const holders = rosterHolderIds(rosterBase(person) || {});
  const current = rosterNameFor(person, id);
  const name = 'name' in change && change.name != null && String(change.name).trim()
    ? String(change.name).trim().replace(/\s+/g, ' ').slice(0, ROSTER_NAME_MAX)
    : current.name;
  const shortName = 'shortName' in change ? cleanShortName(change.shortName) : current.shortName;
  const hasEntry = !!(id && person?.names && typeof person.names === 'object' && person.names[id]);
  const who = { uid: id, name: actor?.name };
  const held = rosterHeldBy(person, who);
  const sole = held && holders.length <= 1;
  const ownMode = !!id && !sole;
  if (ownMode) {
    const base = rosterNameFor(rosterBase(person) || {}, '');
    const dropOwn = !shortName && name === String(base.name || '').trim();
    // v298: el nivel propio queda aunque el nombre/apodo vuelvan a los de la ficha.
    const level = ownRosterLevel(person, id);
    if (dropOwn) return level != null ? { mode: 'own', uid: id, entry: { level } } : { mode: 'own', uid: id, dropOwn: true };
    return { mode: 'own', uid: id, entry: level != null ? { name, shortName, level } : { name, shortName } };
  }
  return { mode: 'base', uid: id, name, shortName, dropOwn: hasEntry };
}

/**
 * v298: nivel de juego propio en la ficha de otro organizador. Se guarda como el apodo propio,
 * en names.{uid}: { name?, shortName?, level }. level null lo borra y vuelve el de la ficha.
 * Devuelve { uid, entry } (entrada completa a escribir) o { uid, drop: true }.
 */
export function rosterLevelPlan(person, uid, level) {
  const id = String(uid || '').trim();
  const row = id && person?.names && typeof person.names === 'object' ? person.names[id] : null;
  const own = ownRosterEntry(person, id);
  const next = entryLevel(level);
  const entry = own ? { name: own.name, shortName: own.shortName || '' } : {};
  if (next != null) entry.level = next;
  if (!Object.keys(entry).length) return { uid: id, drop: true, had: !!row };
  return { uid: id, entry };
}

/** Al vincular una ficha de otro organizador: lo que escribió queda como suyo. */
export function rosterLinkEntry(person, uid, data = {}) {
  const typed = String(data?.name || '').trim().replace(/\s+/g, ' ').slice(0, ROSTER_NAME_MAX);
  const seen = rosterNameFor(rosterBase(person), '');
  const name = typed || seen.name;
  const shortName = data && 'shortName' in data ? cleanShortName(data.shortName) : '';
  return { name, shortName };
}

/**
 * Ficha con el nombre/apodo que este organizador ve para ese jugador:
 * la tiene en su agenda, o escribió names.{uid} aunque no sea titular (v288).
 */
export function visibleRosterOf(player, roster) {
  const list = roster || [];
  const id = String(player?.rosterId || '').trim();
  if (id) {
    const byId = rowById(list, id);
    if (byId && (byId.ownView === true || byId.ownName === true)) return byId;
  }
  const key = phoneIdentity(player);
  if (!key) return null;
  return rowByPhone(list, key, 'visible');
}

/** La ficha que este organizador tiene en su agenda para ese jugador del partido. */
export function ownRosterOf(player, roster) {
  const list = roster || [];
  const id = String(player?.rosterId || '').trim();
  if (id) {
    const byId = rowById(list, id);
    if (byId) return byId.ownView === true ? byId : null;
  }
  const key = phoneIdentity(player);
  if (!key) return null;
  return rowByPhone(list, key, 'own');
}

/**
 * v249/v288: los jugadores de los partidos con el nombre y apodo de MI
 * agenda, o el names.{uid} propio aunque no sea titular.
 * docName/docShortName guardan lo que dice el partido. Sin nombre propio, queda como está.
 */
const seenByCache = new WeakMap();

function sameSeenRow(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.id === b.id
    && a.name === b.name
    && a.shortName === b.shortName
    && a.docName === b.docName
    && a.docShortName === b.docShortName;
}

export function playersSeenBy(players, roster) {
  const list = Array.isArray(players) ? players : [];
  const rosterRef = roster ?? null;
  const cached = Array.isArray(players) ? seenByCache.get(players) : null;
  if (cached && cached.roster === rosterRef) return cached.result;
  const mine = (roster || []).filter((person) => person?.ownView === true || person?.ownName === true);
  let result = list;
  if (mine.length) {
    let changed = false;
    const mapped = list.map((player) => {
      const own = player ? visibleRosterOf(player, mine) : null;
      if (!own) return player;
      const name = String(own.name || '').trim();
      const short = cleanShortName(own.shortName);
      const docShort = cleanShortName(player.shortName);
      if ((!name || name === player.name) && short === docShort) return player;
      changed = true;
      const out = { ...player, docName: player.name, docShortName: docShort };
      if (name) out.name = name;
      if (short) out.shortName = short;
      else delete out.shortName;
      return out;
    });
    if (changed) {
      if (cached && cached.result.length === mapped.length && mapped.every((row, i) => sameSeenRow(row, cached.result[i]))) {
        result = cached.result;
      } else {
        result = mapped;
      }
    }
  }
  if (Array.isArray(players)) seenByCache.set(players, { roster: rosterRef, result });
  return result;
}

/**
 * En la lista del partido y en Equipos se ve el apodo.
 * Manda el apodo del jugador en ese partido (se carga en Editar jugador).
 * Si no tiene, el de su ficha de Jugadores (por rosterId o, sin ficha
 * vinculada, por el WhatsApp). Si nadie tiene apodo, el nombre.
 */
export function nickOf(player, roster) {
  // v249/v288: manda el apodo propio (agenda o names.{uid}), aunque el partido traiga el de otro.
  const mine = visibleRosterOf(player, roster);
  if (mine) return cleanShortName(mine.shortName);
  const own = cleanShortName(player?.shortName);
  if (own) return own;
  const list = roster || [];
  const person = player?.rosterId ? rowById(list, player.rosterId) : null;
  if (person) return cleanShortName(person.shortName);
  const key = phoneIdentity(player);
  const same = key ? rowByPhone(list, key, 'id') : null;
  return cleanShortName(same?.shortName);
}

export function displayName(player, roster) {
  const mine = visibleRosterOf(player, roster);
  return nickOf(player, roster) || mine?.name || player?.name || '';
}

/**
 * Cómo se lo saluda en los mensajes. v239: la primera palabra del Nombre corto
 * (el apodo de la lista, igual que nickOf). Sin apodo, el primer término del
 * nombre de la ficha, o el del partido si no hay ficha.
 */
export function givenName(player, roster) {
  const nick = nickOf(player, roster).split(' ').filter(Boolean)[0];
  if (nick) return nick;
  const list = roster || [];
  const id = String(player?.rosterId || '').trim();
  const person = visibleRosterOf(player, list) || (id ? rowById(list, id) : null);
  const source = String(person?.name || player?.name || '').trim().replace(/\s+/g, ' ');
  return source.split(' ').filter(Boolean)[0] || '';
}

/** El nombre completo, solo si en la lista se ve el apodo en su lugar. */
export function fullNameBehind(player, roster) {
  const name = String(visibleRosterOf(player, roster)?.name || player?.name || '').trim();
  if (!name) return '';
  return foldText(displayName(player, roster)) === foldText(name) ? '' : name;
}

/**
 * Después de elegir, la lista muestra solo esa ficha.
 * Si no está entre los resultados de la búsqueda, no se inventa otra fila.
 */
export function visibleRosterHits(found, pickedId, collapsed) {
  const list = Array.isArray(found) ? found : [];
  const id = String(pickedId || '').trim();
  if (!collapsed || !id) return list;
  const chosen = list.find((person) => person?.id === id);
  return chosen ? [chosen] : [];
}

/** true si el texto es el comienzo del nombre, del apodo, del apellido (cualquier palabra) o un tramo del teléfono. */
export function rosterHit(person, query) {
  const raw = String(query || '').trim();
  if (!raw) return true;
  const q = foldText(raw);
  const words = `${foldText(person?.name)} ${foldText(person?.shortName)}`.split(/\s+/).filter(Boolean);
  if (q && words.some((word) => word.startsWith(q))) return true;
  const phone = phoneDigits(person?.phone);
  const digits = phoneDigits(raw);
  if (digits && phone.includes(digits)) return true;
  // v239: varias palabras, en cualquier orden. Cada una tiene que ser el
  // comienzo de una palabra del nombre o del apodo («per juan» encuentra a
  // Juan Pérez). Una palabra de solo números puede ser parte del teléfono.
  const parts = q.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return false;
  return parts.every((part) => {
    if (words.some((word) => word.startsWith(part))) return true;
    const partDigits = /^[\d+()-]+$/.test(part) ? phoneDigits(part) : '';
    return !!partDigits && phone.includes(partDigits);
  });
}

/**
 * La agenda de cada organizador. Sin createdBy ni createdByUid es un jugador
 * de antes: sigue visible para todos, porque no se sabe de quién era.
 */
/** Uids que tienen esta ficha. Sin lista, el creador. Sin creador, nadie (la ficha vieja sigue por el nombre). */
export function rosterHolderIds(person) {
  const listed = Array.isArray(person?.holders)
    ? [...new Set(person.holders.map((id) => String(id || '').trim()).filter(Boolean))]
    : [];
  if (listed.length) return listed;
  const uid = String(person?.createdByUid || '').trim();
  return uid ? [uid] : [];
}

export function rosterHeldBy(person, actor) {
  if (!person) return false;
  const uid = String(actor?.uid || '').trim();
  const holders = rosterHolderIds(person);
  if (uid && holders.includes(uid)) return true;
  if (holders.length) return false;
  const ownerUid = String(person?.createdByUid || '').trim();
  const ownerName = String(person?.createdBy || '').trim();
  if (!ownerUid && !ownerName) return true;
  if (uid && ownerUid === uid) return true;
  const owner = foldText(ownerName);
  return owner !== '' && owner === foldText(actor?.name);
}

/** create, duplicate (el mismo organizador ya ve ese WhatsApp) o link (otro organizador, o ya lo tenía pero lo veía privado). */
export function rosterPhoneAction(existing, actor, contact = null) {
  if (!existing) return 'create';
  const uid = String(actor?.uid || '').trim();
  if (!uid) return 'duplicate';
  if (!rosterHeldBy(existing, actor)) return 'link';
  // v305: si ya estaba en holders pero el teléfono era de otro y lo veía como privado,
  // deja vincularlo para sumarse a readers y guardar su propio nombre/apodo.
  const owner = String(contact?.ownerUid || existing?.phoneOwnerUid || '').trim();
  const hasVisiblePhone = !!(contact?.phone && (
    owner === uid
    || (Array.isArray(contact?.readers) && contact.readers.includes(uid))
    || contact?.visibleToAll === true
  )) || (!!String(existing?.phone || '').trim() && existing?.phonePrivate !== true);
  if (existing?.hasPhone === true && owner && owner !== uid && !hasVisiblePhone) return 'link';
  return 'duplicate';
}

/** Notas viejas sin autor: solo el creador de la ficha. Si no hay uid, el único titular. */
export function legacyNoteOwnerUid(person) {
  const created = String(person?.createdByUid || '').trim();
  if (created) return created;
  const holders = rosterHolderIds(person);
  return holders.length === 1 ? holders[0] : '';
}

export function rosterNoteDocId(rosterId, uid) {
  const id = String(rosterId || '').trim();
  const owner = String(uid || '').trim();
  if (!id || !owner) return '';
  return `${id}_${owner}`;
}

export function withHolder(person, uid) {
  const id = String(uid || '').trim();
  const holders = rosterHolderIds(person);
  if (!id || holders.includes(id)) return holders;
  return [...holders, id];
}

export function rosterForOrganizer(roster, actor) {
  const list = roster || [];
  if (!Array.isArray(list)) return list.filter((person) => rosterHeldBy(person, actor));
  // v303: una vez por tarea (se pedía por cada jugador de cada partido en pantalla).
  return tickIndex('rosterForOrganizer', list, () => list.filter((person) => rosterHeldBy(person, actor)),
    [String(actor?.uid || ''), String(actor?.name || '')]);
}

/**
 * El alta de Firestore devuelve el id antes de que el snapshot traiga la ficha.
 * Hasta que ese id llega, la lista sigue mostrando la ficha nueva. Cuando el
 * snapshot ya la tiene, se suelta. Si el plazo se vence, también.
 */
export function withPendingRoster(roster, pending, now) {
  const list = roster || [];
  const id = String(pending?.id || '').trim();
  if (!id || !pending?.person) return { roster: list, pending: null };
  if ((Number(now) || 0) >= (Number(pending.until) || 0)) return { roster: list, pending: null };
  if (list.some((person) => person.id === id)) return { roster: list, pending: null };
  return { roster: list.concat(pending.person), pending };
}

export function searchRoster(roster, query) {
  const list = [...(roster || [])].sort((a, b) => foldText(a.name).localeCompare(foldText(b.name), 'es') || String(a.id).localeCompare(String(b.id)));
  const q = String(query || '').trim();
  if (!q) return list;
  return list.filter((person) => rosterHit(person, q));
}

/** Teléfono listo para wa.me. Si no se puede normalizar, quedan los dígitos. Vacío si no hay número. */
export function canonicalPhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const parsed = normalizePhone(raw);
  return parsed.ok ? parsed.wa : phoneDigits(raw);
}

/** Hash guardado, o el hash del teléfono visible. Vacío si no hay número. */
export function phoneIdentity(entity) {
  const explicit = String(entity?.phoneKey || '').trim();
  if (/^[0-9a-f]{64}$/.test(explicit)) return explicit;
  const phone = canonicalPhone(entity?.phone);
  return phone ? phoneKey(phone) : '';
}

/**
 * Al confirmar una anotación del Autoservicio (la fila nace sin teléfono): copia a la
 * fila la identidad de teléfono de su ficha, para que el mismo jugador cuente como la
 * misma persona en la promo del día. Solo el hash y a quién pertenece: nunca el número.
 * Vacío si la fila ya tiene teléfono o la ficha no tiene.
 */
export function fichaPhonePatch(player, ficha) {
  if (!player || !ficha || phoneIdentity(player)) return {};
  const key = String(ficha.phoneKey || '').trim();
  if (!/^[0-9a-f]{64}$/.test(key)) return {};
  return { phoneKey: key, hasPhone: true, phoneOwnerUid: String(ficha.phoneOwnerUid || ficha.createdByUid || '') };
}

export function suspensionDocId(rosterId, uid) {
  const id = String(rosterId || '').trim();
  const owner = String(uid || '').trim();
  if (!id || !owner) return '';
  return `${id}_${owner}`;
}

/** Id de la ficha: el que viene, o el de la misma persona por teléfono. */
export function rosterIdForSuspension(roster, source) {
  const listed = String(source?.rosterId || '').trim();
  if (listed && (roster || []).some((item) => item?.id === listed)) return listed;
  if (!source?.matchId && source?.id && (roster || []).some((item) => item?.id === source.id)) return source.id;
  const key = phoneIdentity(source);
  if (!key) return listed;
  return rowByPhone(roster || [], key)?.id || listed;
}

export function activeSuspensions(suspensions, rosterId) {
  const id = String(rosterId || '').trim();
  if (!id) return [];
  return (suspensions || []).filter((row) => row?.suspended === true && row.rosterId === id);
}

/** `*` = el partido es de todos los organizadores. Si no, solo esos uid. */
export function matchOrganizerUids(match) {
  const adders = Array.isArray(match?.adders) ? match.adders.map((uid) => String(uid || '').trim()).filter(Boolean) : [];
  if (!adders.length || adders.includes('*')) return ['*'];
  const ids = [...adders];
  const creator = String(match?.createdByUid || '').trim();
  if (creator && !ids.includes(creator)) ids.push(creator);
  return ids;
}

/** Suspensiones activas de organizadores de este partido. */
export function blockingSuspensions(suspensions, match, rosterId) {
  const rows = activeSuspensions(suspensions, rosterId);
  const orgs = matchOrganizerUids(match);
  if (orgs.includes('*')) return rows;
  const allowed = new Set(orgs);
  return rows.filter((row) => allowed.has(row.ownerUid));
}

export function rosterByPhone(roster, phone) {
  const key = phoneIdentity({ phone });
  if (!key) return null;
  return rowByPhone(roster || [], key);
}

export function rosterByIdentity(roster, key) {
  const id = String(key || '').trim();
  if (!id) return null;
  return rowByPhone(roster || [], id);
}

/**
 * Teléfono visible de la ficha que este organizador ya tiene.
 * Primero la ficha del partido, si está en su agenda. Si no, el mismo teléfono.
 * Vacío si no está en su agenda o esa ficha no muestra número.
 */
export function visibleRosterPhone(player, roster, actor) {
  const mine = rosterForOrganizer(roster, actor);
  const id = String(player?.rosterId || '').trim();
  if (id) {
    const byId = rowById(mine, id);
    if (byId) return String(byId.phone || '').trim();
  }
  const key = phoneIdentity(player);
  if (!key) return '';
  const byPhone = rowByPhone(mine, key);
  return String(byPhone?.phone || '').trim();
}

/** Partidos distintos en los que esta ficha está anotada, titular o en espera. */
export function rosterMatchCount(players, person) {
  const id = String(person?.id || '');
  const matches = new Set();
  for (const player of players || []) {
    if (!player?.matchId) continue;
    if ((id && player.rosterId === id) || playerMatchesPerson(player, person)) matches.add(player.matchId);
  }
  return matches.size;
}

export function rosterInMatchMessage(name, count) {
  const n = Number(count) || 0;
  const partidos = n === 1 ? 'partido' : 'partidos';
  return `${name} está anotado en ${n} ${partidos}. Quitalo de esos partidos antes de borrarlo de Jugadores.`;
}

/**
 * El jugador es esta ficha del plantel.
 * Manda el teléfono (el hash, aunque el número esté oculto). Si ninguno tiene, manda el id del plantel.
 * Si el jugador no tiene teléfono ni id, alcanza el mismo nombre.
 */
/**
 * La misma persona en distintos partidos: teléfono, si no la ficha de
 * Jugadores. Un invitado sin teléfono ni ficha es «quien lo invita + su
 * nombre»: el Invitado 1 de Vinicio y el Invitado 1 de Ernesto son dos
 * personas distintas. Al que invita se lo busca en players (invitedBy es el
 * id del jugador en ese partido) y se usa su propia identidad. El resto, el nombre.
 */
export function personKey(player, players, depth = 0) {
  const phone = phoneIdentity(player);
  if (phone) return `p:${phone}`;
  const rosterId = String(player?.rosterId || '').trim();
  if (rosterId) return `r:${rosterId}`;
  const name = foldText(player?.name);
  if (!name) return '';
  if (isNamedGuest(player)) return `g:${guestHostKey(player, players, depth)}|${guestIdentityName(player?.name)}`;
  return `n:${name}`;
}

/**
 * v300f: todas las claves con las que se conoce a una misma persona: la del teléfono (p:), la de la ficha de
 * Jugadores (r:) y, si la ficha tiene teléfono, también esa. Un Autoservicio viejo sin phoneKey (r:) y las filas con
 * teléfono (p:) de la misma ficha comparten al menos una clave. La primera es siempre personKey de la fila.
 */
export function personKeys(player, players, roster = []) {
  const keys = [];
  const add = (key) => {
    const clean = String(key || '').trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  };
  add(personKey(player, players));
  const phone = phoneIdentity(player);
  const rosterId = String(player?.rosterId || '').trim();
  if (phone) add(`p:${phone}`);
  if (rosterId) add(`r:${rosterId}`);
  const list = Array.isArray(roster) ? roster : [];
  const ficha = (rosterId && list.find((item) => item?.id === rosterId))
    || (phone ? list.find((item) => phoneIdentity(item) === phone) : null);
  if (ficha?.id) {
    add(`r:${ficha.id}`);
    const fichaPhone = phoneIdentity(ficha);
    if (fichaPhone) add(`p:${fichaPhone}`);
  }
  return keys;
}

/** v300f: dos filas son la misma persona si comparten alguna clave (teléfono o ficha). */
export function sharePersonKey(keysA, keysB) {
  const set = new Set(keysA || []);
  return (keysB || []).some((key) => set.has(key));
}

/** Invitado que solo se conoce por el nombre (sin teléfono ni ficha). */
export function isNamedGuest(player) {
  return !!String(player?.invitedBy || '').trim() && !phoneIdentity(player) && !String(player?.rosterId || '').trim();
}

/** Identidad de quien invita. Si no está en la lista, el id del jugador que invita (solo vale en ese partido). */
export function guestHostKey(player, players, depth = 0) {
  const hostId = String(player?.invitedBy || '').trim();
  const host = depth < 2 ? rowById(players, hostId) : null;
  return (host && personKey(host, players, depth + 1)) || `id:${hostId}`;
}

/** v302: personKey de una fila, guardada por tarea (las listas largas la piden muchas veces). */
export function personKeyOf(player, players) {
  if (!Array.isArray(players) || !player || typeof player !== 'object') return personKey(player, players);
  const memo = tickIndex('personKeyOf', players, () => new Map());
  if (!memo.has(player)) memo.set(player, personKey(player, players));
  return memo.get(player);
}

/** v302: personKeys de una fila, guardadas por tarea. */
export function personKeysOf(player, players, roster = []) {
  if (!Array.isArray(players) || !player || typeof player !== 'object') return personKeys(player, players, roster);
  const memo = tickIndex('personKeysOf', players, () => new Map(), [roster, Array.isArray(roster) ? roster.length : 0]);
  if (!memo.has(player)) memo.set(player, personKeys(player, players, roster));
  return memo.get(player);
}

/**
 * v302: las filas de players que son esta persona (lo mismo que filtrar con playerMatchesPerson),
 * en el orden de la lista, buscando en un índice por tarea en vez de recorrer todo para cada ficha.
 */
export function rowsOfPerson(players, person) {
  if (!person) return [];
  if (!Array.isArray(players)) return (players || []).filter?.((row) => playerMatchesPerson(row, person)) || [];
  const index = tickIndex('rowsOfPerson', players, () => {
    const byPhone = new Map();
    const byRoster = new Map();
    const byName = new Map();
    const pos = new Map();
    const push = (map, key, row) => { const list = map.get(key); if (list) list.push(row); else map.set(key, [row]); };
    players.forEach((row, i) => {
      if (!row) return;
      pos.set(row, i);
      const phone = phoneIdentity(row);
      if (phone) push(byPhone, phone, row);
      if (row.rosterId) push(byRoster, row.rosterId, row);
      if (!phone && !row.rosterId && !isNamedGuest(row)) {
        const name = foldText(row.name);
        if (name) push(byName, name, row);
      }
    });
    return { byPhone, byRoster, byName, pos };
  });
  const found = new Set();
  const phone = phoneIdentity(person);
  if (phone) for (const row of index.byPhone.get(phone) || []) found.add(row);
  if (person.id) for (const row of index.byRoster.get(person.id) || []) found.add(row);
  if (!phone) {
    const name = foldText(person.name);
    if (name) for (const row of index.byName.get(name) || []) found.add(row);
  }
  return [...found].filter((row) => playerMatchesPerson(row, person)).sort((a, b) => index.pos.get(a) - index.pos.get(b));
}

export function playerMatchesPerson(player, person) {
  if (!player || !person) return false;
  const phoneP = phoneIdentity(player);
  const phoneR = phoneIdentity(person);
  if (phoneP && phoneR && phoneP === phoneR) return true;
  if (player.rosterId && person.id && player.rosterId === person.id) return true;
  if (phoneP || player.rosterId || phoneR) return false;
  // Un invitado sin teléfono ni ficha no es nadie de Jugadores por tener el mismo nombre.
  if (isNamedGuest(player)) return false;
  const left = foldText(player.name);
  const right = foldText(person.name);
  return !!left && left === right;
}
