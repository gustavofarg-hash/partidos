// v296: hora de un partido y si dos partidos se pisan. Un partido dura una hora.
import { toEpoch } from './dates.js';

export const MATCH_LENGTH_MS = 60 * 60 * 1000;

/** Inicio del partido: la fecha y la hora guardadas (startsAt solo si faltan). */
export function matchStart(match) {
  if (!match) return NaN;
  if (match.date && /^\d{1,2}:\d{2}$/.test(String(match.time || '').trim())) {
    const time = String(match.time).trim();
    const at = toEpoch(match.date, time.length === 4 ? `0${time}` : time);
    if (Number.isFinite(at)) return at;
  }
  if (typeof match.startsAt === 'number' && Number.isFinite(match.startsAt) && match.startsAt > 1e11) return match.startsAt;
  return NaN;
}

/** Dos partidos distintos del mismo día que empiezan a menos de una hora uno del otro. */
export function matchesOverlap(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.cancelled === true || b.cancelled === true) return false;
  if (a.date && b.date && a.date !== b.date) return false;
  const left = matchStart(a);
  const right = matchStart(b);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
  return Math.abs(left - right) < MATCH_LENGTH_MS;
}
