// v296: color de cada organizador para «cobró X» en la tarjeta del jugador.
// El admin conserva el celeste de siempre; los demás reciben violeta, turquesa, verde, rosa,
// naranja… por orden de alta (estable: el alta no cambia). Solo el admin los cambia (Ajustes →
// settings/colors). Nunca ámbar ni rojo: son «pendiente» y «falta pagar». Puro.
import { sameOrganizer, sameOrganizerIdentity } from './organizers.js';

export const ORG_COLORS = [
  { key: 'celeste', label: 'Celeste' },
  { key: 'violeta', label: 'Violeta' },
  { key: 'turquesa', label: 'Turquesa' },
  { key: 'verde', label: 'Verde' },
  { key: 'rosa', label: 'Rosa' },
  { key: 'naranja', label: 'Naranja' },
  { key: 'gris', label: 'Gris' },
];
export const ORG_COLOR_KEYS = ORG_COLORS.map((item) => item.key);
const AUTO_OTHERS = ['violeta', 'turquesa', 'verde', 'rosa', 'naranja', 'gris'];

function millis(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  if (value && typeof value.seconds === 'number') return value.seconds * 1000;
  return Number.MAX_SAFE_INTEGER;
}

function staffAll(users) {
  return (users || []).filter((user) => user && (user.uid || user.id) && (user.role === 'admin' || user.role === 'organizer'));
}

/** uid → clave de color. Incluye organizadores dados de baja, para que nadie cambie de color. */
export function orgColorMap(users, saved = {}) {
  const out = {};
  const staff = staffAll(users)
    .map((user) => ({ ...user, uid: String(user.uid || user.id) }))
    .sort((a, b) => millis(a.createdAt) - millis(b.createdAt) || a.uid.localeCompare(b.uid));
  let next = 0;
  for (const user of staff) {
    if (user.role === 'admin') { out[user.uid] = 'celeste'; continue; }
    out[user.uid] = AUTO_OTHERS[next % AUTO_OTHERS.length];
    next += 1;
  }
  const byUid = saved && typeof saved === 'object' ? (saved.byUid || saved) : {};
  for (const [uid, key] of Object.entries(byUid || {})) {
    if (out[uid] && ORG_COLOR_KEYS.includes(key)) out[uid] = key;
  }
  return out;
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
    if (known.has(uid) && ORG_COLOR_KEYS.includes(key)) byUid[uid] = key;
  }
  return { byUid };
}
