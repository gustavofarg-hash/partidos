// v296 (CDA-43): «Activar notificaciones» del Autoservicio. Lo tildado vive en este celular
// (localStorage, por ficha); el token guarda a qué organizadores se suscribió y si está activo.
// Destildar apaga TODO, también el aviso de «te confirmaron». Puro salvo el storage que se le pasa.
export const NOTIFY_PREFIX = 'f7c-player-notify:';
const MAX_ORGS = 10;

export function notifyKey(rosterId) {
  return NOTIFY_PREFIX + String(rosterId || '').trim();
}

export function readNotifyState(storage, rosterId) {
  const empty = { on: false, orgs: [], links: {}, token: '' };
  try {
    const raw = JSON.parse(storage?.getItem?.(notifyKey(rosterId)) || 'null');
    if (!raw || typeof raw !== 'object') return empty;
    return {
      on: raw.on === true,
      orgs: Array.isArray(raw.orgs) ? raw.orgs.map(String).filter(Boolean).slice(0, MAX_ORGS) : [],
      links: raw.links && typeof raw.links === 'object' ? { ...raw.links } : {},
      token: String(raw.token || ''),
    };
  } catch {
    return empty;
  }
}

export function writeNotifyState(storage, rosterId, state) {
  try { storage?.setItem?.(notifyKey(rosterId), JSON.stringify(state)); } catch { /* sin storage queda destildado */ }
}

/** Tildado en ESTE link: activo y suscripto a su organizador (sin organizador, solo activo). */
export function notifyChecked(state, orgUid) {
  if (!state?.on) return false;
  const uid = String(orgUid || '').trim();
  return uid ? state.orgs.includes(uid) : true;
}

/** Ruta del link para abrir el Autoservicio desde el aviso (solo #/jugador/…). */
export function linkPath(hash) {
  const path = String(hash || '').trim();
  return /^#\/jugador\/[A-Za-z0-9_-]{1,80}(\/[A-Za-z0-9_-]{1,120}){0,2}$/.test(path) ? path : '';
}

/** Tildar suma el organizador del link; destildar apaga todo. */
export function nextNotifyState(state, { on, orgUid = '', path = '', token = '' } = {}) {
  const base = state || { on: false, orgs: [], links: {}, token: '' };
  const keepToken = String(token || base.token || '');
  if (!on) return { on: false, orgs: [], links: {}, token: keepToken };
  const uid = String(orgUid || '').trim();
  const orgs = uid && !base.orgs.includes(uid) ? [...base.orgs, uid].slice(-MAX_ORGS) : [...base.orgs];
  const links = {};
  for (const id of orgs) if (base.links?.[id]) links[id] = base.links[id];
  const clean = linkPath(path);
  if (uid && clean) links[uid] = clean;
  return { on: true, orgs, links, token: keepToken };
}

/** Documento de playerTokens. */
export function playerTokenRecord(rosterId, token, state, now = Date.now()) {
  return {
    rosterId: String(rosterId || '').trim(),
    token: String(token || ''),
    updatedAt: now,
    enabled: state?.on === true,
    orgs: state?.on === true ? [...(state.orgs || [])].slice(0, MAX_ORGS) : [],
    links: state?.on === true ? { ...(state.links || {}) } : {},
  };
}
