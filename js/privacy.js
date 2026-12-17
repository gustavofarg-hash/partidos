// Teléfono fuera de players y roster. El número vive en playerContacts / rosterContacts.
// phoneKey es SHA-256 del teléfono canónico: alcanza para reconocer a la misma persona
// cuando el que mira no puede leer el número. No es un secreto: sin Cloud Functions
// cualquiera puede probar números hasta encontrar el hash.
import { normalizePhone } from './phone.js';

export const PRIVATE_WA_TEXT = 'El WhatsApp de este jugador es privado';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

/** SHA-256 en hexadecimal. Síncrono: la identidad del jugador no puede esperar una promesa. */
export function sha256Hex(message) {
  const bytes = new TextEncoder().encode(String(message));
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let i = 0; i < padded.length; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + s1 + ch + K[t] + w[t]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (s0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((n) => n.toString(16).padStart(8, '0')).join('');
}

/** Dígitos listos para wa.me, o los dígitos sueltos si no se puede normalizar. */
export function canonicalWa(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const parsed = normalizePhone(raw);
  if (parsed.ok) return parsed.wa;
  return raw.replace(/\D/g, '');
}

/** Hash del teléfono canónico. Vacío si no hay número. */
// v302: el hash se calcula una vez por número (es SHA-256 en JS y se pide miles de veces por pantalla).
const phoneKeyMemo = new Map();
export function phoneKey(phone) {
  const raw = String(phone ?? '');
  const hit = phoneKeyMemo.get(raw);
  if (hit !== undefined) return hit;
  const canon = canonicalWa(phone);
  const key = canon ? sha256Hex(canon) : '';
  if (phoneKeyMemo.size >= 5000) phoneKeyMemo.clear();
  phoneKeyMemo.set(raw, key);
  return key;
}

/** El uid ve el número si es el dueño, si lo comparte la ficha, o si el dueño lo marcó visible. El admin no es excepción. */
export function canSeePhone(contact, uid, entity) {
  if (!uid || !contact?.phone) return false;
  if (contact.ownerUid === uid) return true;
  if (Array.isArray(contact.readers) && contact.readers.includes(uid)) return true;
  if (Array.isArray(entity?.holders) && entity.holders.includes(uid)) return true;
  return contact.visibleToAll === true;
}

/**
 * Copia para la pantalla. El teléfono crudo no sale en el objeto.
 * Si hay número y este uid no lo puede ver, phone queda vacío y phonePrivate es true.
 */

/** Sigue rosterRedirects hasta la ficha que quedó. */
export function followRosterRedirect(id, redirects) {
  let cur = String(id || '');
  const seen = new Set();
  while (cur && redirects?.[cur]?.intoId && !seen.has(cur)) {
    seen.add(cur);
    const next = String(redirects[cur].intoId || '');
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

/**
 * Contacto de esta ficha para este organizador.
 * Si el suyo quedó en el id del duplicado (redirigido), usa ese: no ve el número del otro.
 */
// v303: índice de contactos por ficha final (después de seguir rosterRedirects). Se arma una vez por
// lista de contactos y redirecciones, no una vez por ficha (eran Jugadores × contactos vueltas).
const contactIndexMemo = new WeakMap();
function contactIndex(contacts, redirects) {
  const hit = contactIndexMemo.get(contacts);
  if (hit && hit.redirects === redirects) return hit;
  const order = new Map();
  const byInto = new Map();
  let at = 0;
  for (const [id, contact] of Object.entries(contacts)) {
    order.set(id, at++);
    if (!contact) continue;
    const into = followRosterRedirect(id, redirects) || id;
    let list = byInto.get(into);
    if (!list) byInto.set(into, (list = []));
    list.push(id);
  }
  const built = { redirects, order, byInto };
  contactIndexMemo.set(contacts, built);
  return built;
}

export function contactForRoster(rosterId, contacts, redirects, uid) {
  const target = followRosterRedirect(rosterId, redirects) || String(rosterId || '');
  const mapped = [];
  if (contacts && typeof contacts === 'object') {
    const index = contactIndex(contacts, redirects);
    const ids = new Set(index.byInto.get(target) || []);
    for (const id of [rosterId, target]) if (typeof id === 'string' && index.order.has(id)) ids.add(id);
    const ordered = [...ids].sort((a, b) => index.order.get(a) - index.order.get(b));
    for (const id of ordered) {
      const contact = contacts[id];
      if (!contact) continue;
      const into = followRosterRedirect(id, redirects) || id;
      if (id !== rosterId && id !== target && into !== target) continue;
      mapped.push({ id, contact, exact: id === rosterId || id === target });
    }
  }
  const pick = (rows) => (rows.find((row) => row.exact) || rows[0])?.contact || null;
  const mine = (row) => uid && (row.contact.ownerUid === uid
    || (Array.isArray(row.contact.readers) && row.contact.readers.includes(uid)));
  const owned = mapped.filter((row) => uid && row.contact.ownerUid === uid);
  if (owned.length) return pick(owned);
  const readable = mapped.filter(mine);
  if (readable.length) return pick(readable);
  if (contacts?.[rosterId]) return contacts[rosterId];
  return pick(mapped.filter((row) => !row.exact)) || contacts?.[target] || null;
}

export function attachPhone(entity, contact, uid) {
  const raw = String(entity?.phone || '').trim();
  const { phone: _drop, ...rest } = entity || {};
  const owner = contact?.ownerUid || entity?.phoneOwnerUid || '';
  const shared = contact ? contact.visibleToAll === true : entity?.phoneShared === true;
  const key = String(entity?.phoneKey || '').trim() || contact?.phoneKey || (raw ? phoneKey(raw) : '');
  const has = !!(contact?.phone || raw || entity?.hasPhone);
  let phone = '';
  if (canSeePhone(contact, uid, rest)) phone = String(contact.phone);
  else if (uid && raw && !contact?.phone && (owner === uid || (Array.isArray(rest.holders) && rest.holders.includes(uid)))) phone = raw;
  return {
    ...rest,
    phone,
    phoneKey: key,
    hasPhone: has,
    phoneOwnerUid: owner,
    phoneShared: shared,
    phonePrivate: has && !phone,
  };
}
