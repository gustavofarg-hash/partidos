// v317: avisos al titular de una ficha cuando otro organizador baja a su jugador
// en un caso en que correspondería sanción. Puro (sin DOM ni store) para probarlo.
import { rosterHeldBy, rosterHolderIds, rosterIdForSuspension } from './roster.js';

export const SANCTION_PINGS = 'sanctionPings';

const ID_OK = /^[^/]{1,200}$/;

function clean(value, max) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
}

/** Ficha en Jugadores de esta fila del partido (id, o teléfono si falta el id). */
export function fichaForPlayer(roster, player) {
  if (!player) return null;
  const id = rosterIdForSuspension(roster || [], player);
  if (!id) return null;
  return (roster || []).find((row) => row?.id === id) || null;
}

/**
 * ¿El organizador actual puede sancionar a este jugador?
 * Sin ficha en Jugadores no hay titular: queda como antes. Con ficha, solo si es titular
 * (holders; si no hay holders, quien la creó). Sin distinción para admin.
 */
export function canSanctionPlayer(roster, player, actor) {
  const ficha = fichaForPlayer(roster, player);
  if (!ficha) return true;
  return rosterHeldBy(ficha, actor);
}

/** Titulares de la ficha (holders, o quien la creó), sin el organizador que la baja. */
export function pingTargets(ficha, actorUid) {
  const me = clean(actorUid, 128);
  return rosterHolderIds(ficha).filter((uid) => uid && uid !== me);
}

function halfStep(value) {
  const n = Math.round(Number(value) * 2) / 2;
  return Number.isFinite(n) ? n : 0;
}

/**
 * Avisos a crear cuando un organizador que NO es titular baja al jugador.
 * Vacío si es titular, si no tiene ficha o si la ficha no tiene titulares conocidos.
 */
export function buildSanctionPings({ roster, player, match, actor, matchLabel = '', now = Date.now(), preview } = {}) {
  const ficha = fichaForPlayer(roster, player);
  if (!ficha || rosterHeldBy(ficha, actor)) return [];
  const byUid = clean(actor?.uid, 128);
  if (!byUid || !ID_OK.test(ficha.id) || !ID_OK.test(String(player?.id || ''))) return [];
  const points = Math.min(0, Math.max(-10, halfStep(preview?.points)));
  return pingTargets(ficha, byUid).map((targetUid) => ({
    id: `${ficha.id}_${player.id}_${targetUid}`,
    data: {
      targetUid,
      rosterId: ficha.id,
      playerId: String(player.id),
      playerName: clean(player.name, 80) || 'Jugador',
      matchId: clean(match?.id, 80),
      matchLabel: clean(matchLabel, 80),
      byUid,
      byName: clean(actor?.name, 40) || 'Organizador',
      reason: clean(preview?.reason, 200) || 'Baja del partido',
      points,
      suggestSuspend: preview?.suggestSuspend === true,
      createdAt: Number(now) || Date.now(),
    },
  }));
}

/** Avisos para este organizador, del más nuevo al más viejo. */
export function mySanctionPings(pings, uid) {
  const me = clean(uid, 128);
  if (!me) return [];
  return (pings || [])
    .filter((row) => row && row.targetUid === me)
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) || String(a.id).localeCompare(String(b.id)));
}

/** Texto de la sanción prefijada: «−1 (motivo)». */
export function pingSanctionText(ping, formatPoints) {
  const points = Number(ping?.points) || 0;
  const shown = typeof formatPoints === 'function' ? formatPoints(points) : String(points);
  return `${shown} (${clean(ping?.reason, 200)})`;
}
