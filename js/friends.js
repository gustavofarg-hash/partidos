// v344: lista privada de amigos por organizador y su publicación mínima para el Autoservicio.
import { activeSuspensions, cleanShortName, foldText, playerMatchesPerson, rosterHeldBy, phoneDigits } from './roster.js';

export const FRIENDS_MAX = 100;
export const TAKEN_MATCHES_MAX = 60;

const cleanId = (value) => String(value ?? '').trim();
const cleanName = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);

/** Normaliza el mapa { rosterId: [friendId, ...] }: simétrico, sin repetidos ni auto-amistad. */
export function normalizeFriendLists(raw) {
  const sets = new Map();
  const link = (a, b) => {
    const x = cleanId(a);
    const y = cleanId(b);
    if (!x || !y || x === y) return;
    if (!sets.has(x)) sets.set(x, new Set());
    if (!sets.has(y)) sets.set(y, new Set());
    sets.get(x).add(y);
    sets.get(y).add(x);
  };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [id, list] of Object.entries(raw)) {
      if (!Array.isArray(list)) continue;
      for (const other of list) link(id, other);
    }
  }
  const out = {};
  for (const id of [...sets.keys()].sort()) {
    const arr = [...sets.get(id)].sort();
    if (arr.length) out[id] = arr;
  }
  return out;
}

export function friendsOf(lists, rosterId) {
  const id = cleanId(rosterId);
  if (!id || !lists || typeof lists !== 'object') return [];
  const raw = lists[id];
  return Array.isArray(raw) ? raw.map(cleanId).filter((x) => x && x !== id) : [];
}

/** Agrega uno o más amigos a rosterId en ambos sentidos. */
export function addFriends(lists, rosterId, friendIds) {
  const base = normalizeFriendLists(lists);
  const id = cleanId(rosterId);
  if (!id) return base;
  const sets = new Map(Object.entries(base).map(([k, v]) => [k, new Set(v)]));
  for (const raw of friendIds || []) {
    const fid = cleanId(raw);
    if (!fid || fid === id) continue;
    if (!sets.has(id)) sets.set(id, new Set());
    if (!sets.has(fid)) sets.set(fid, new Set());
    sets.get(id).add(fid);
    sets.get(fid).add(id);
  }
  const out = {};
  for (const k of [...sets.keys()].sort()) {
    const arr = [...sets.get(k)].sort();
    if (arr.length) out[k] = arr;
  }
  return out;
}

/** Quita la amistad entre rosterId y friendId en ambos sentidos. */
export function removeFriend(lists, rosterId, friendId) {
  const base = normalizeFriendLists(lists);
  const a = cleanId(rosterId);
  const b = cleanId(friendId);
  if (!a || !b || a === b) return base;
  const out = {};
  for (const [k, arr] of Object.entries(base)) {
    const next = arr.filter((x) => !((k === a && x === b) || (k === b && x === a)));
    if (next.length) out[k] = next;
  }
  return out;
}

/** Quita una ficha borrada de todas las listas de amigos. */
export function removeRosterFromFriends(lists, rosterId) {
  const base = normalizeFriendLists(lists);
  const id = cleanId(rosterId);
  if (!id) return base;
  const out = {};
  for (const [k, arr] of Object.entries(base)) {
    if (k === id) continue;
    const next = arr.filter((x) => x !== id);
    if (next.length) out[k] = next;
  }
  return out;
}

/** Al unir dropId dentro de keepId: pasa todos los amigos al que queda, sin duplicados ni auto-amistad. */
export function mergeFriendLists(lists, keepId, dropId) {
  const keep = cleanId(keepId);
  const drop = cleanId(dropId);
  if (!keep || !drop || keep === drop) return normalizeFriendLists(lists);
  const base = normalizeFriendLists(lists);
  const remapped = {};
  for (const [k, arr] of Object.entries(base)) {
    const nk = k === drop ? keep : k;
    remapped[nk] ||= [];
    for (const x of arr) {
      const nx = x === drop ? keep : x;
      if (nx && nx !== nk) remapped[nk].push(nx);
    }
  }
  return normalizeFriendLists(remapped);
}

/** Busca candidatos entre los contactos del organizador por nombre, apodo o teléfono (sin acentos ni mayúsculas). */
export function searchFriendCandidates(roster, query, { excludeId = '', existingIds = [] } = {}) {
  const skip = cleanId(excludeId);
  const existing = new Set((existingIds || []).map(cleanId).filter(Boolean));
  const raw = String(query || '').trim();
  const q = foldText(raw);
  const allDigits = phoneDigits(raw);
  const parts = q ? q.split(/\s+/).filter(Boolean) : [];
  const matches = (person) => {
    if (!person?.id || person.id === skip) return false;
    if (!raw) return true;
    const name = foldText(person.name);
    const nick = foldText(person.shortName);
    const digits = phoneDigits(person.phone);
    if (allDigits && !/[a-z]/i.test(q) && digits.includes(allDigits)) return true;
    return parts.every((part) => {
      if (name.includes(part) || nick.includes(part)) return true;
      const pd = phoneDigits(part);
      return !!pd && !/[a-z]/i.test(part) && digits.includes(pd);
    });
  };
  return [...(roster || [])]
    .filter(matches)
    .sort((a, b) => foldText(a.name).localeCompare(foldText(b.name), 'es') || String(a.id).localeCompare(String(b.id)))
    .map((person) => ({ person, isFriend: existing.has(person.id) }));
}

/**
 * Datos mínimos de amigos que el organizador publica en selfGuestBooks/{rid}__{uid}:
 *   friends: { [friendRosterId]: { n: nombreCompleto, k: apodo } } (sin teléfonos, sin suspendidos)
 *   taken:   { [matchId]: [friendRosterId, ...] } (partidos próximos donde ya está anotado)
 */
export function buildPublishedFriends(rosterId, friendIds, { roster = [], players = [], matches = [], suspensions = [], organizerUid = '', today = '' } = {}) {
  const uid = cleanId(organizerUid);
  const rid = cleanId(rosterId);
  if (!uid || !rid) return { friends: {}, taken: {} };
  const byId = new Map((roster || []).filter(Boolean).map((p) => [p.id, p]));
  const friends = {};
  const activeCards = [];
  for (const rawId of friendIds || []) {
    const fid = cleanId(rawId);
    if (!fid || fid === rid || friends[fid]) continue;
    const card = byId.get(fid);
    if (!card || !rosterHeldBy(card, { uid })) continue;
    if (activeSuspensions(suspensions || [], fid).some((s) => s.ownerUid === uid)) continue;
    const n = cleanName(card.name);
    if (!n) continue;
    const k = cleanShortName(card.shortName) || '';
    friends[fid] = k ? { n, k } : { n };
    activeCards.push(card);
    if (activeCards.length >= FRIENDS_MAX) break;
  }
  const taken = {};
  if (activeCards.length) {
    const upcoming = (matches || [])
      .filter((m) => m && m.id && m.cancelled !== true && m.playerVisible !== false && (!today || String(m.date || '') >= today))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.time || '').localeCompare(String(b.time || '')))
      .slice(0, TAKEN_MATCHES_MAX);
    const byMatch = new Map();
    for (const row of players || []) {
      if (!row || !row.matchId || row.noPlay === true) continue;
      if (!byMatch.has(row.matchId)) byMatch.set(row.matchId, []);
      byMatch.get(row.matchId).push(row);
    }
    for (const m of upcoming) {
      const mRows = byMatch.get(m.id);
      if (!mRows?.length) continue;
      const inMatch = [];
      for (const card of activeCards) {
        if (mRows.some((row) => playerMatchesPerson(row, card))) inMatch.push(card.id);
      }
      if (inMatch.length) taken[m.id] = inMatch;
    }
  }
  return { friends, taken };
}
