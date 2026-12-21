// v296: un titular no puede estar en dos partidos a la misma hora (o que se pisan).
// Un partido dura una hora: 18:00 y 19:00 no se pisan (es la promo de siempre);
// 18:00 y 18:30 sí. La lista de espera no bloquea. Vale entre organizadores.
// Puro: no escribe en Firestore.
import { matchesOverlap } from './match-time.js';
import { playerPromoKey } from './prices.js';
import { occupiesSpot } from './self-signup.js';
import { sortWaiting } from './waiting.js';

export { MATCH_LENGTH_MS, matchStart, matchesOverlap } from './match-time.js';

export const OVERLAP_SELF_TEXT = 'Ya estás anotado en otro partido a esa hora';
export const OVERLAP_ORGANIZER_TEXT = 'Ya está anotado en otro partido a esa hora';

/** Solo identidades seguras: teléfono o ficha. Un nombre suelto no bloquea (dos «Juan» distintos). */
function strongKey(person, players, roster) {
  const key = playerPromoKey(person, players, roster);
  return key.startsWith('p:') || key.startsWith('r:') ? key : '';
}

/**
 * La fila titular de esta persona en otro partido que se pisa con `match`, o null.
 * `person` es lo que se va a anotar ({ name, phone, phoneKey, rosterId }).
 */
export function overlapConflict({ person, match, players, matches, roster, ignorePlayerIds = [] } = {}) {
  if (!person || !match) return null;
  const list = players || [];
  const key = strongKey(person, list, roster);
  if (!key) return null;
  const ignored = ignorePlayerIds && ignorePlayerIds.length ? new Set(ignorePlayerIds.map(String)) : null;
  const byId = new Map((matches || []).map((item) => [item.id, item]));
  const own = byId.get(match.id) || match;
  for (const row of list) {
    if (!row || row.matchId === match.id || !occupiesSpot(row)) continue;
    if (ignored && row.id && ignored.has(String(row.id))) continue;
    const other = byId.get(row.matchId);
    if (!other || !matchesOverlap(own, other)) continue;
    if (strongKey(row, list, roster) === key) return { player: row, match: other };
  }
  return null;
}

export function overlapError(self) {
  return Object.assign(new Error(self ? OVERLAP_SELF_TEXT : OVERLAP_ORGANIZER_TEXT), { code: 'overlap' });
}

/**
 * El primero de la lista de espera que puede pasar a titular: no está (con teléfono o ficha)
 * en otro partido que se pisa. Si el primero ya juega a esa hora, se lo salta y sigue el que sigue.
 */
export function firstEligibleWaiting({ match, waiting, players, matches, roster, skipIds = [] } = {}) {
  const skip = new Set((skipIds || []).map(String));
  const list = sortWaiting(waiting || []);
  for (const person of list) {
    if (!person?.id || skip.has(String(person.id))) continue;
    if (!overlapConflict({ person, match, players, matches, roster, ignorePlayerIds: person.autoDropPlayerIds || [] })) return person;
  }
  return null;
}
