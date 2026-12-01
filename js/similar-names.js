// v284: nombres parecidos al agregar un jugador al partido.
import { foldText } from './roster.js';

/** Minúsculas, sin tildes, recortado, espacios colapsados.
 *  También saca caracteres invisibles (zero-width, soft hyphen, bidi marks)
 *  que pueden hacer que dos "Rodri B" no coincidan. */
export function normalizePlayerName(value) {
  return foldText(value)
    .replace(/[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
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

/**
 * Si el nuevo se parece al nombre visible (`nameOf`: apodo, names.{uid},
 * displayName) o a un nombre guardado (`alsoNames`, o si no: name, docName,
 * baseName), avisa. En el resultado va el nombre que se ve en la lista.
 * No incluye a quien tiene el mismo rosterId: ese caso ya tiene su aviso.
 */
export function similarListedNames(nuevo, players, { nameOf, alsoNames, exceptRosterId = '' } = {}) {
  const skip = String(exceptRosterId || '').trim();
  const incoming = (Array.isArray(nuevo) ? nuevo : [nuevo])
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  const seen = new Set();
  const hits = [];
  for (const row of players || []) {
    if (skip && String(row?.rosterId || '').trim() === skip) continue;
    const visible = String((typeof nameOf === 'function' ? nameOf(row) : row?.name) || '').trim();
    const extras = typeof alsoNames === 'function'
      ? (alsoNames(row) || [])
      : [row?.name, row?.docName, row?.baseName];
    const aliases = [visible, ...(Array.isArray(extras) ? extras : [extras])]
      .map((value) => String(value || '').trim())
      .filter(Boolean);
    if (!incoming.some((name) => aliases.some((label) => namesLookSimilar(name, label)))) continue;
    const shown = visible || aliases[0] || '';
    if (!shown) continue;
    const key = normalizePlayerName(shown);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    hits.push(shown);
  }
  return hits;
}

export const SIMILAR_NAME_ALERT = '⚠️ ATENCIÓN ‼️';

export function similarPlayerAsk(nuevo, similares) {
  const listed = (similares || []).join(', ');
  const body = `Ya hay un jugador con un nombre parecido en este partido: ${listed}. ¿Querés agregar igual a ${nuevo}?`;
  return `${SIMILAR_NAME_ALERT}\n\n${body}`;
}

/** Separa la primera línea (el «⚠️ ATENCIÓN ‼️») del resto del texto. */
export function splitAlertMessage(message) {
  const raw = String(message || '');
  const match = raw.match(/^([^\n]+)\n+([\s\S]*)$/);
  if (match) return { lead: match[1], body: match[2] };
  return { lead: SIMILAR_NAME_ALERT, body: raw };
}

/**
 * Dos beeps cortos (Web Audio, sin archivos) y vibración [200, 100, 200].
 * Si el navegador bloquea el audio o no hay vibrate, falla en silencio.
 * `host` sirve para tests; en la app se usa el entorno global.
 */
export function playAlertCue(host = globalThis) {
  try {
    const vibrate = host?.navigator?.vibrate;
    if (typeof vibrate === 'function') vibrate.call(host.navigator, [200, 100, 200]);
  } catch {
    /* ignore */
  }
  try {
    const win = host?.window && (host.window.AudioContext || host.window.webkitAudioContext)
      ? host.window
      : host;
    const Ctx = win?.AudioContext || win?.webkitAudioContext;
    if (typeof Ctx !== 'function') return;
    const ctx = new Ctx();
    const start = (typeof ctx.currentTime === 'number' ? ctx.currentTime : 0) + 0.02;
    const beep = (at, freq, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + dur + 0.01);
    };
    beep(start, 880, 0.11);
    beep(start + 0.18, 698.46, 0.14);
    if (typeof ctx.close === 'function' && typeof setTimeout === 'function') {
      setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 700);
    }
  } catch {
    /* audio bloqueado o no disponible */
  }
}
