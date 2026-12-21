// v310: detección liviana de cambios del estado para redibujar sin JSON.stringify masivo.
// Compara referencias (O(1) por colección) y objetos chicos planos por clave. Puro.

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function shallowEqualObject(a, b) {
  if (Object.is(a, b)) return true;
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!Object.is(a[key], b[key])) return false;
  }
  return true;
}

/**
 * Compara dos tuplas de valores del estado (prev vs next).
 * - Colecciones (arrays): por referencia (Object.is).
 * - Objetos planos chicos (ej. historyMeta, prices, shareOrganizer): por clave superficial.
 * - Primitivos: Object.is.
 */
export function hasViewChanged(prev, next) {
  if (!Array.isArray(prev) || !Array.isArray(next)) return true;
  if (prev.length !== next.length) return true;
  for (let i = 0; i < next.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (Object.is(a, b)) continue;
    if (isPlainObject(a) && isPlainObject(b) && shallowEqualObject(a, b)) continue;
    return true;
  }
  return false;
}
