// v296: color de cada organizador para lo que cobró, en la tarjeta del jugador.
// v297: 12 colores. El admin conserva el celeste de siempre. A quien no tiene color se le da el primero
// libre (por orden de alta); si los 12 están usados, se genera uno distinto de los demás («h» + tono).
// Solo el admin los cambia (Organizadores → la tarjeta de cada uno; se guarda en settings/colors) y
// la app del admin guarda sola los que faltan. Nunca ámbar ni rojo: son «pendiente» y «falta pagar». Puro.
import { sameOrganizer, sameOrganizerIdentity } from './organizers.js';

// hue: tono aproximado de cada color, para que uno generado quede lejos de los que ya se usan.
export const ORG_COLORS = [
  { key: 'celeste', label: 'Celeste', hue: 224 },
  { key: 'violeta', label: 'Violeta', hue: 262 },
  { key: 'turquesa', label: 'Turquesa', hue: 175 },
  { key: 'verde', label: 'Verde', hue: 142 },
  { key: 'rosa', label: 'Rosa', hue: 333 },
  { key: 'naranja', label: 'Naranja', hue: 21 },
  { key: 'gris', label: 'Gris', hue: null },
  { key: 'fucsia', label: 'Fucsia', hue: 292 },
  { key: 'marron', label: 'Marrón', hue: 26 },
  { key: 'lima', label: 'Lima', hue: 85 },
  { key: 'cian', label: 'Cian', hue: 195 },
  { key: 'indigo', label: 'Índigo', hue: 244 },
];
export const ORG_COLOR_KEYS = ORG_COLORS.map((item) => item.key);
const GENERATED = /^h(\d{1,3})$/;

/** Clave válida: uno de los 12 o uno generado («h137»: tono 0–359). */
export function isOrgColorKey(key) {
  if (ORG_COLOR_KEYS.includes(key)) return true;
  const match = GENERATED.exec(String(key || ''));
  return !!match && Number(match[1]) < 360;
}

/** Tono de una clave (null para el gris). */
export function orgColorHue(key) {
  const fixed = ORG_COLORS.find((item) => item.key === key);
  if (fixed) return fixed.hue;
  const match = GENERATED.exec(String(key || ''));
  return match ? Number(match[1]) : null;
}

/** Tono que no es rojo (≈345–15) ni ámbar (≈33–65). */
function allowedHue(h) {
  return !(h >= 345 || h <= 15) && !(h >= 33 && h <= 65);
}
const gap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

/** Un color nuevo, lo más lejos posible de los tonos usados. Determinístico. */
export function generatedOrgColor(usedKeys) {
  const hues = [...new Set([...(usedKeys || []), ...ORG_COLOR_KEYS])].map(orgColorHue).filter((h) => typeof h === 'number');
  const taken = new Set(usedKeys || []);
  let best = null;
  let bestGap = -1;
  for (let h = 0; h < 360; h += 1) {
    if (!allowedHue(h) || taken.has(`h${h}`)) continue;
    const near = hues.length ? Math.min(...hues.map((u) => gap(u, h))) : 180;
    if (near > bestGap) { best = h; bestGap = near; }
  }
  return `h${best ?? 200}`;
}

/** Atributos de color para un elemento: clase y, si es generado, el tono. */
export function orgColorAttrs(key) {
  if (!key) return { cls: '', style: '' };
  const match = GENERATED.exec(String(key));
  if (match) return { cls: 'org-c-gen', style: `--org-h:${Number(match[1])}` };
  return { cls: `org-c-${key}`, style: '' };
}

function millis(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  if (value && typeof value.seconds === 'number') return value.seconds * 1000;
  return Number.MAX_SAFE_INTEGER;
}

function staffAll(users) {
  return (users || []).filter((user) => user && (user.uid || user.id) && (user.role === 'admin' || user.role === 'organizer'));
}

function savedByUid(saved) {
  return saved && typeof saved === 'object' ? (saved.byUid || saved) : {};
}

/**
 * uid → clave de color. Incluye organizadores desactivados, para que nadie cambie de color. Lo guardado
 * manda; a quien no tiene se le da el primero libre (el admin, celeste si está libre), por orden de alta.
 */
export function orgColorMap(users, saved = {}) {
  const out = {};
  const staff = staffAll(users)
    .map((user) => ({ ...user, uid: String(user.uid || user.id) }))
    .sort((a, b) => millis(a.createdAt) - millis(b.createdAt) || a.uid.localeCompare(b.uid));
  const byUid = savedByUid(saved);
  for (const user of staff) {
    const key = byUid?.[user.uid];
    if (isOrgColorKey(key)) out[user.uid] = key;
  }
  const used = () => new Set(Object.values(out));
  const admins = staff.filter((user) => user.role === 'admin' && !out[user.uid]);
  for (const user of admins) {
    if (!used().has('celeste')) out[user.uid] = 'celeste';
  }
  for (const user of staff) {
    if (out[user.uid]) continue;
    const taken = used();
    out[user.uid] = ORG_COLOR_KEYS.find((key) => !taken.has(key)) || generatedOrgColor([...taken]);
  }
  return out;
}

/** Los que todavía no tienen color guardado (la app del admin los guarda). Vacío si están todos. */
export function missingOrgColors(users, saved = {}) {
  const byUid = savedByUid(saved);
  const map = orgColorMap(users, saved);
  return Object.keys(map).filter((uid) => !isOrgColorKey(byUid?.[uid]));
}

/** El color de quien cobró, por su nombre en el pago. '' si no es un organizador conocido. */
export function orgColorFor(name, users, map) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  const staff = staffAll(users);
  const user = staff.find((item) => sameOrganizer(item.name, clean))
    || staff.find((item) => sameOrganizerIdentity({ name: item.name }, { name: clean }));
  if (!user) return '';
  return map?.[String(user.uid || user.id)] || '';
}

/** Lo que se guarda en settings/colors: solo uids conocidos y claves válidas. */
export function orgColorRecord(picks, users) {
  const known = new Set(staffAll(users).map((user) => String(user.uid || user.id)));
  const byUid = {};
  for (const [uid, key] of Object.entries(picks || {})) {
    if (known.has(uid) && isOrgColorKey(key)) byUid[uid] = key;
  }
  return { byUid };
}
