// Quién puede cambiar los datos de un jugador (nombre, WhatsApp, nivel,
// posiciones, notas). No es el acceso al partido: pagar, confirmar, la espera
// y los equipos siguen en quien ya podía anotar.
import { sameOrganizer } from './organizers.js';
import { rosterHeldBy, rosterHolderIds } from './roster.js';

export const EDIT_LOCK_TEXT = 'Solo lo puede editar el organizador que lo agregó';

export function editLockedError() {
  return Object.assign(new Error(EDIT_LOCK_TEXT), { code: 'edit-locked' });
}

/**
 * El uid del creador manda. Si el jugador es viejo y no tiene uid, alcanza
 * con que el nombre guardado sea el del organizador actual (sin tildes ni
 * mayúsculas). Sin uid y sin nombre, nadie lo edita. El admin no es excepción.
 */
export function canEditCreated(record, actor, uidKey, nameKey) {
  if (!record) return false;
  const uid = String(actor?.uid || '');
  const storedUid = String(record[uidKey] || '').trim();
  if (storedUid) return storedUid === uid;
  const storedName = String(record[nameKey] || '').trim();
  if (!storedName) return false;
  return sameOrganizer(storedName, actor?.name);
}

export function canEditPlayer(player, actor) {
  return canEditCreated(player, actor, 'addedByUid', 'addedBy');
}

export function canEditRoster(person, actor) {
  const uid = String(actor?.uid || '').trim();
  if (uid && rosterHolderIds(person).includes(uid) && rosterHeldBy(person, actor)) return true;
  return canEditCreated(person, actor, 'createdByUid', 'createdBy');
}

/** Nombre distinto o un teléfono nuevo. rosterId, pago y espera no cuentan. */
export function playerPatchEditsIdentity(data, player) {
  if (!data || typeof data !== 'object') return false;
  if ('phone' in data) return true;
  if ('name' in data && String(data.name ?? '').trim() !== String(player?.name ?? '').trim()) return true;
  return false;
}

/**
 * El apodo de una ficha de Jugadores: el titular, o cualquier organizador
 * con sesión (guarda su names.{uid} si la ficha es ajena). v288.
 */
export function canEditRosterNick(person, actor) {
  if (!person) return false;
  if (canEditRoster(person, actor)) return true;
  return !!String(actor?.uid || '').trim();
}

/**
 * Puede escribir en el documento del jugador (apodo, pago, espera): el admin
 * o quien tiene permiso de anotar en ese partido. Es lo que pide la regla.
 */
export function canWritePlayer(player, actor) {
  if (!player) return false;
  if (actor?.role === 'admin') return true;
  const adders = Array.isArray(player.adders) ? player.adders : null;
  if (!adders || !adders.length) return true;
  return adders.includes('*') || (!!actor?.uid && adders.includes(actor.uid));
}
