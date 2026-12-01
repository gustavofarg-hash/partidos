// v284: nombres parecidos al agregar un jugador al partido.
import { foldText } from './roster.js';

/** Minúsculas, sin tildes, recortado, espacios colapsados. */
export function normalizePlayerName(value) {
  return foldText(value).replace(/\s+/g, ' ').trim();
}

export function levenshtein(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  const rows = left.length + 1;
  const cols = right.length + 1;
  const prev = new Array(cols);
  const cur = new Array(cols);
  for (let j = 0; j < cols; j += 1) prev[j] = j;
  for (let i = 1; i < rows; i += 1) {
    cur[0] = i;
    const ca = left.charAt(i - 1);
    for (let j = 1; j < cols; j += 1) {
      const cost = ca === right.charAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j < cols; j += 1) prev[j] = cur[j];
  }
  return prev[cols - 1];
}

function firstWord(norm) {
  const i = norm.indexOf(' ');
  return i === -1 ? norm : norm.slice(0, i);
}

/** ¿Se parecen lo bastante como para avisar? */
export function namesLookSimilar(a, b) {
  const left = normalizePlayerName(a);
  const right = normalizePlayerName(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const limit = Math.min(left.length, right.length) <= 3 ? 1 : 2;
  if (levenshtein(left, right) <= limit) return true;
  const firstL = firstWord(left);
  const firstR = firstWord(right);
  if (!firstL || !firstR) return false;
  if (firstL === firstR) return true;
  if (Math.min(firstL.length, firstR.length) >= 5 && levenshtein(firstL, firstR) <= 1) return true;
  return false;
}

/**
 * Nombres ya en el partido que se parecen al nuevo, en el orden dado,
 * sin repetir el mismo nombre normalizado.
 */
export function similarPlayerNames(nuevo, existentes) {
  const seen = new Set();
  const hits = [];
  for (const name of existentes || []) {
    const label = String(name || '').trim();
    if (!label) continue;
    if (!namesLookSimilar(nuevo, label)) continue;
    const key = normalizePlayerName(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    hits.push(label);
  }
  return hits;
}

export function similarPlayerAsk(nuevo, similares) {
  const listed = (similares || []).join(', ');
  return `Ya hay un jugador con un nombre parecido en este partido: ${listed}. ¿Querés agregar igual a ${nuevo}?`;
}
