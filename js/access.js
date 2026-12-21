// Quién ve y quién anota en un partido. Puro: lo usan la app, el store y las pruebas.
// Un partido sin `viewers` es de todos (los de antes). `*` en la lista también es todos.
// El límite cuenta titulares y lista de espera. Las reglas no pueden contarlos: lo frena la app.
import { sameOrganizer, sameOrganizerIdentity } from './organizers.js';

export const EVERYONE = '*';

export function isRestricted(match) {
  const viewers = match?.viewers;
  return Array.isArray(viewers) && viewers.length > 0 && !viewers.includes(EVERYONE);
}

export function canView(match, uid) {
  if (!match) return false;
  if (!isRestricted(match)) return true;
  if (!uid) return false;
  return match.viewers.includes(uid) || match.createdByUid === uid;
}

export function canAdd(match, uid) {
  if (!canView(match, uid)) return false;
  const adders = match?.adders;
  if (!Array.isArray(adders) || !adders.length || adders.includes(EVERYONE)) return true;
  return !!uid && (adders.includes(uid) || match.createdByUid === uid);
}

/** Fecha, hora y nota. Quien no puede anotar lo ve en solo lectura. */
export function canEditMatch(match, uid) {
  return canAdd(match, uid);
}

/** Los permisos los cambia solo quien creó el partido. */
export function canEditAccess(match, uid) {
  return !!match && !!uid && match.createdByUid === uid;
}

/** En un partido restringido borra solo el creador. En uno abierto, quien puede anotar. */
export function canDelete(match, uid) {
  if (!match) return false;
  if (isRestricted(match)) return !!uid && match.createdByUid === uid;
  return canAdd(match, uid);
}

export function limitFor(match, uid) {
  if (!uid) return null;
  const rows = Array.isArray(match?.limits) ? match.limits : [];
  const row = rows.find((item) => item && item.uid === uid);
  if (!row || row.max == null || row.max === '') return null;
  const max = Number(row.max);
  return Number.isInteger(max) && max >= 0 ? max : null;
}

/**
 * v298c: cuántos jugadores (titulares + espera) están anotados CON ese organizador. El límite de cada
 * partido cuenta por «Se anotó con» (signedUpWith), no por quién lo cargó: sirve después para repartir
 * la plata. Una fila vieja, sin signedUpWith, cuenta para quien la agregó (addedByUid, o el nombre).
 * Si el jugador tiene uid, manda el uid; si no, el nombre.
 */
export function addedCount(players, org) {
  const uid = org?.uid || '';
  const name = org?.name || '';
  return (players || []).filter((player) => {
    const ownerUid = String(player?.signedUpWith || player?.addedByUid || '').trim();
    if (uid && ownerUid) return ownerUid === uid;
    const ownerName = player?.signedUpWith ? player?.signedUpWithName : player?.addedBy;
    return !!name && sameOrganizer(ownerName, name);
  }).length;
}

export function limitMessage(max, who) {
  const first = String(who?.name || '').trim().split(/\s+/)[0];
  return who && first ? `${first} llegó a su límite de ${max} jugadores en este partido` : `Llegaste a tu límite de ${max} jugadores en este partido`;
}

/**
 * v298c: el mensaje si anotar `extra` jugadores «con» ese organizador pasa su límite en el partido; si no, ''.
 * `actor` es quien está logueado: con su propio límite el texto sigue siendo «Llegaste a tu límite…».
 */
export function limitBlock(match, players, org, extra = 1, actor = null) {
  const max = limitFor(match, org?.uid);
  if (max == null) return '';
  if (addedCount(players, org) + Math.max(0, Number(extra) || 0) <= max) return '';
  return limitMessage(max, actor?.uid && org?.uid === actor.uid ? null : org);
}

/**
 * v298c: para abrir el alta: ¿alguno de los organizadores de este partido (con quien se puede anotar)
 * todavía tiene lugar en su límite? Si no, el mensaje del primero que llegó al límite (el propio si es el caso).
 */
export function signupRoomBlock(match, players, staff, actor) {
  const options = matchStaff(match, staff).map((user) => ({ uid: user.uid, name: user.name }));
  if (actor?.uid && canAdd(match, actor.uid) && !options.some((item) => item.uid === actor.uid)) options.unshift({ uid: actor.uid, name: actor.name });
  if (!options.length) return '';
  const blocks = options.map((item) => limitBlock(match, players, item, 1, actor));
  if (blocks.some((text) => !text)) return '';
  const mine = options.findIndex((item) => item.uid === actor?.uid);
  return blocks[mine >= 0 ? mine : 0];
}

function unique(ids) {
  const out = [];
  for (const id of ids || []) {
    const clean = String(id || '').trim();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}

function namesFor(ids, staff, creator) {
  return ids.filter((uid) => uid !== EVERYONE).map((uid) => {
    const person = (staff || []).find((item) => item.uid === uid);
    const name = person?.name || (uid === creator?.uid ? creator.name : '');
    return name ? { uid, name } : null;
  }).filter(Boolean);
}

/**
 * Arma los campos que se guardan en el partido.
 * Solo yo: viewers y adders quedan en el creador. Si no, los que anotan son un subconjunto de los que ven.
 */
export function buildAccess({ solo, viewerIds, adderIds, limits, staff, creator }) {
  const me = { uid: String(creator?.uid || '').trim(), name: String(creator?.name || '').trim() };
  if (!me.uid) {
    return { solo: false, viewers: [EVERYONE], viewerNames: [], adders: [EVERYONE], adderNames: [], limits: [], createdByUid: '' };
  }
  if (solo) {
    return {
      solo: true,
      viewers: [me.uid],
      viewerNames: [{ uid: me.uid, name: me.name || me.uid }],
      adders: [me.uid],
      adderNames: [{ uid: me.uid, name: me.name || me.uid }],
      limits: [],
      createdByUid: me.uid,
    };
  }
  const known = new Set((staff || []).map((item) => item.uid).filter(Boolean));
  known.add(me.uid);
  const staffIds = [...known];
  let viewers = unique(viewerIds).filter((uid) => uid === EVERYONE || known.has(uid));
  if (!viewers.includes(me.uid) && !viewers.includes(EVERYONE)) viewers.unshift(me.uid);
  if (!viewers.length || viewers.includes(EVERYONE) || staffIds.every((uid) => viewers.includes(uid))) viewers = [EVERYONE];
  let adders = unique(adderIds).filter((uid) => uid === EVERYONE || known.has(uid));
  if (viewers.includes(EVERYONE)) {
    if (!adders.length || adders.includes(EVERYONE) || staffIds.every((uid) => adders.includes(uid))) adders = [EVERYONE];
    else if (!adders.includes(me.uid)) adders.unshift(me.uid);
  } else {
    adders = adders.filter((uid) => viewers.includes(uid));
    if (!adders.includes(me.uid)) adders.unshift(me.uid);
    if (viewers.every((uid) => adders.includes(uid))) adders = viewers.slice();
  }
  const allowed = new Set(adders.includes(EVERYONE) ? [...known] : adders);
  const cleanLimits = [];
  for (const row of limits || []) {
    const uid = String(row?.uid || '').trim();
    if (!uid || uid === EVERYONE || !allowed.has(uid)) continue;
    if (row.max == null || row.max === '') continue;
    const max = Number(row.max);
    if (!Number.isInteger(max) || max < 0 || max > 100) continue;
    cleanLimits.push({ uid, max });
  }
  return {
    solo: false,
    viewers,
    viewerNames: namesFor(viewers, staff, me),
    adders,
    adderNames: namesFor(adders, staff, me),
    limits: cleanLimits,
    createdByUid: me.uid,
  };
}

export function publicAccess(creator) {
  return buildAccess({
    solo: false,
    viewerIds: [EVERYONE],
    adderIds: [EVERYONE],
    limits: [],
    staff: creator?.uid ? [creator] : [],
    creator,
  });
}

/** Importar texto: por defecto solo quien importa. Si destilda Solo yo, queda abierto. */
export function importAccess(creator, solo = true) {
  if (solo === false) return publicAccess(creator);
  return buildAccess({ solo: true, creator });
}

export function accessPatch(access) {
  if (!access) return {};
  return {
    solo: access.solo === true,
    viewers: access.viewers,
    viewerNames: access.viewerNames || [],
    adders: access.adders,
    adderNames: access.adderNames || [],
    limits: access.limits || [],
    createdByUid: access.createdByUid || '',
  };
}

/**
 * v293b: de qué organizador es un jugador. Manda el uid: quien lo anotó a mano
 * (addedByUid) o el dueño del enlace por el que se anotó (addedByUid, y signedUpWith
 * en el mismo valor). Un jugador viejo sin uid se atribuye por el nombre de quien lo anotó.
 */
export function playerOwnerUid(player, staff) {
  const uid = String(player?.addedByUid || player?.signedUpWith || '').trim();
  if (uid) return uid;
  const name = String(player?.addedBy || '').trim();
  if (!name) return '';
  const hit = (staff || []).find((user) => user?.uid && sameOrganizer(user.name, name));
  return hit ? String(hit.uid) : '';
}

/**
 * v293b: organizadores (menos el creador) que tienen jugadores en el partido.
 * Cuentan todos: confirmados, pendientes, en lista de espera y los que no jugaron.
 * Devuelve [{ uid, name, count }].
 */
export function organizersWithPlayers({ match, players, staff } = {}) {
  const creator = String(match?.createdByUid || '').trim();
  const byUid = new Map();
  for (const player of players || []) {
    if (!player || player.matchId !== match?.id) continue;
    const uid = playerOwnerUid(player, staff);
    if (!uid || uid === creator) continue;
    const row = byUid.get(uid) || { uid, name: '', count: 0 };
    row.count += 1;
    if (!row.name) {
      const user = (staff || []).find((item) => item?.uid === uid);
      row.name = String(user?.name || player.signedUpWithName || player.addedBy || '').trim();
    }
    byUid.set(uid, row);
  }
  return [...byUid.values()].map((row) => ({ ...row, name: row.name || 'otro organizador' }));
}

function joinNames(names) {
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

export const ACCESS_LOCK_SOLO = 'No se puede marcar «Solo yo»';
export const ACCESS_LOCK_UNCHECK = 'No se puede destildar';

/** v293b: el aviso, con el nombre del organizador. */
export function accessLockText(kind, organizers) {
  const names = joinNames((organizers || []).map((item) => item.name));
  const many = (organizers || []).length > 1;
  const has = many ? 'ya tienen jugadores anotados' : 'ya tiene jugadores anotados';
  if (kind === 'solo') return `${ACCESS_LOCK_SOLO}: ${names} ${has} en este partido.`;
  return `${ACCESS_LOCK_UNCHECK} a ${names}: ${has} en este partido.`;
}

/**
 * v293b: el creador le dio permiso de anotar a otro organizador (en adders, o con *).
 * Si ese organizador ya tiene jugadores en el partido, el creador no puede sacárselo:
 * ni destildarlo (Ve o Anota), ni sacar el * que se lo da, ni marcar «Solo yo».
 * `access` es lo que arma buildAccess. Devuelve null si se puede, o
 * { kind: 'solo' | 'uncheck', organizers, text }.
 */
export function accessChangeBlock({ match, access, players, staff } = {}) {
  if (!match || !access) return null;
  const next = { createdByUid: match.createdByUid, viewers: access.viewers, adders: access.adders };
  const lost = organizersWithPlayers({ match, players, staff })
    .filter((item) => canAdd(match, item.uid) && !canAdd(next, item.uid));
  if (!lost.length) return null;
  const kind = access.solo === true ? 'solo' : 'uncheck';
  return { kind, organizers: lost, text: accessLockText(kind, lost) };
}

/** Lo que se copia al jugador y a la ficha para que la consulta de Firestore sea válida. */
export function playerAccess(match) {
  const viewers = Array.isArray(match?.viewers) && match.viewers.length ? match.viewers : [EVERYONE];
  const adders = Array.isArray(match?.adders) && match.adders.length ? match.adders : [EVERYONE];
  return { viewers, adders };
}

/**
 * Quién organiza este partido: los que pueden anotar, por uid.
 * Un partido abierto incluye a todos los activos. Haberlo creado no alcanza
 * si otro uid está en adders, y un nombre suelto no da acceso.
 */
/**
 * v310: organizadores que muestran «Organiza:» / «Organizan:» debajo del lugar,
 * ordenados alfabéticamente por nombre corto.
 * - Partido abierto: todos los organizadores activos que pueden anotar.
 * - Partido con lista explícita (adders): incluye también cuentas hoy desactivadas para no perder el Historial.
 * - Si ningún uid resolvió nombre (dato muy viejo), usa createdByUid/createdBy si es un nombre legible.
 * Nunca devuelve UIDs crudos.
 */
export function matchOrganizers(match, staff) {
  if (!match) return null;
  const people = matchStaff(match, staff).map((item) => ({ uid: item.uid, name: item.name }));
  const add = (uid, name) => {
    const cleanName = String(name || '').trim();
    const cleanUid = String(uid || '').trim();
    if (!cleanName) return;
    if (people.some((item) => (cleanUid && item.uid === cleanUid) || sameOrganizer(item.name, cleanName))) return;
    people.push({ uid: cleanUid, name: cleanName });
  };
  const staffList = (staff || []).filter((user) => user && (user.role === 'admin' || user.role === 'organizer' || !('role' in user)));
  const adders = Array.isArray(match.adders) ? match.adders.map((item) => String(item || '').trim()).filter(Boolean) : [];
  if (adders.length && !adders.includes(EVERYONE)) {
    for (const uid of adders) {
      const user = staffList.find((item) => String(item?.uid || item?.id || '').trim() === uid);
      if (user?.name) add(uid, user.name);
    }
  }
  if (!people.length) {
    const creatorUid = String(match.createdByUid || '').trim();
    if (creatorUid) {
      const user = staffList.find((item) => String(item?.uid || item?.id || '').trim() === creatorUid);
      if (user?.name) add(creatorUid, user.name);
    }
  }
  if (!people.length) {
    const createdBy = String(match.createdBy || '').trim();
    const creatorUid = String(match.createdByUid || '').trim();
    if (createdBy && createdBy !== creatorUid) add(creatorUid, createdBy);
  }
  if (!people.length) return null;
  people.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  return {
    label: people.length === 1 ? 'Organiza:' : 'Organizan:',
    people,
  };
}

export function matchOrganizersText(match, staff) {
  const info = matchOrganizers(match, staff);
  if (!info) return '';
  return `${info.label} ${info.people.map((item) => item.name).join(', ')}`;
}

export function matchStaff(match, staff) {
  const people = [];
  for (const user of staff || []) {
    if (user?.active === false) continue;
    const uid = String(user?.uid || '').trim();
    const name = String(user?.name || '').trim();
    if (!uid || !name || !canAdd(match, uid)) continue;
    if (people.some((item) => item.uid === uid || sameOrganizer(item.name, name))) continue;
    people.push({ uid, name });
  }
  return people;
}

/** Nombres para el pago. Quien ya cobró y no organiza sigue en la lista. */
export function payeeNames(match, staff, extra = []) {
  const names = matchStaff(match, staff).map((user) => user.name);
  for (const raw of extra) {
    const name = String(raw || '').trim();
    if (!name || names.some((have) => sameOrganizerIdentity(have, name))) continue;
    names.push(name);
  }
  return names;
}

/** Hay con quién compensar si algún partido del día lo organizan dos o más. */
export function compensationApplies(matches, staff) {
  return (matches || []).some((match) => match?.cancelled !== true && matchStaff(match, staff).length > 1);
}

/** «Se anotó con». Quien ya quedó guardado sigue en la lista aunque ya no organice. */
export function signupOptions(match, staff, extra) {
  const options = matchStaff(match, staff).map((user) => ({ uid: user.uid, name: user.name }));
  const uid = String(extra?.uid || '').trim();
  const name = String(extra?.name || '').trim();
  if (uid && name && !options.some((item) => item.uid === uid)) options.push({ uid, name });
  return options;
}

/** Atribución nueva: el elegido si organiza ese partido; si no, quien está logueado y puede anotar. */
export function signupForMatch(match, signup, actor) {
  const uid = String(signup?.signedUpWith || '').trim();
  const name = String(signup?.signedUpWithName || '').trim();
  if (uid && name && canAdd(match, uid)) return { signedUpWith: uid, signedUpWithName: name };
  const meUid = String(actor?.uid || '').trim();
  const meName = String(actor?.name || '').trim();
  if (meUid && meName && canAdd(match, meUid)) return { signedUpWith: meUid, signedUpWithName: meName };
  return {};
}
