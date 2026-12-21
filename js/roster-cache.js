// v311: caché local persistente en IndexedDB para Jugadores (roster) + sincronización incremental (delta).
// Separada por projectId para que prueba y producción nunca se mezclen en el mismo navegador.
// Si IndexedDB no está disponible o falla (ej. incógnito estricto), todas las operaciones degradan
// silenciosamente para que el store haga fallback al listener tradicional.

export const ROSTER_CACHE_DB = 'f7c-roster-cache';
export const ROSTER_CACHE_STORE = 'buckets';
export const ROSTER_CACHE_SCHEMA = 1;
export const ROSTER_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ROSTER_DELTA_MARGIN_MS = 60 * 1000;
export const ROSTER_CACHE_SAVE_DEBOUNCE_MS = 400;

export function rosterCacheKey(projectId, schema = ROSTER_CACHE_SCHEMA) {
  const id = String(projectId || '').trim();
  if (!id) return '';
  return `roster:${id}:v${schema}`;
}

export function isRosterCacheFresh(entry, now = Date.now(), ttlMs = ROSTER_CACHE_TTL_MS) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.version !== ROSTER_CACHE_SCHEMA) return false;
  if (!entry.docs || typeof entry.docs !== 'object' || Array.isArray(entry.docs)) return false;
  const fullSyncAt = Number(entry.fullSyncAt);
  if (!Number.isFinite(fullSyncAt) || fullSyncAt <= 0) return false;
  const age = now - fullSyncAt;
  return age >= 0 && age <= ttlMs;
}

export function rosterDeltaSince(lastSyncMs, marginMs = ROSTER_DELTA_MARGIN_MS) {
  const base = Number(lastSyncMs);
  if (!Number.isFinite(base) || base <= 0) return 0;
  return Math.max(0, Math.floor(base) - Math.max(0, Math.floor(Number(marginMs) || 0)));
}

/**
 * Aplica altas/ediciones (changedDocs: [{ id, data }]) y borrados (deletedIds: string[])
 * sobre un Map<string, object> de fichas crudas. Devuelve { changed, maxUpdatedAt }.
 */
export function applyRosterDelta(docsMap, changedDocs = [], deletedIds = [], blockedIds = null) {
  let changed = false;
  let maxUpdatedAt = 0;
  for (const item of changedDocs || []) {
    const id = String(item?.id || '').trim();
    if (!id) continue;
    if (blockedIds && blockedIds.has(id)) continue;
    const raw = item?.data && typeof item.data === 'object' ? item.data : {};
    const record = { ...raw, id };
    const stamp = Number(record.updatedAt);
    if (Number.isFinite(stamp) && stamp > maxUpdatedAt) maxUpdatedAt = stamp;
    docsMap.set(id, record);
    changed = true;
  }
  for (const rawId of deletedIds || []) {
    const id = String(rawId || '').trim();
    if (!id) continue;
    if (docsMap.delete(id)) changed = true;
  }
  return { changed, maxUpdatedAt };
}

export function isIndexedDbAvailable(idb = globalThis.indexedDB) {
  return !!(idb && typeof idb.open === 'function');
}

function withTimeout(promise, ms, fallback) {
  let timer = 0;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => { timer = 0; resolve(fallback); }, ms);
    if (timer && typeof timer.unref === 'function') timer.unref();
  });
  return Promise.race([
    promise.finally(() => { if (timer) { clearTimeout(timer); timer = 0; } }),
    timeout,
  ]);
}

function openRosterDb(idb) {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = idb.open(ROSTER_CACHE_DB, ROSTER_CACHE_SCHEMA);
    } catch (error) {
      reject(error);
      return;
    }
    req.onupgradeneeded = () => {
      try {
        const db = req.result;
        if (!db.objectStoreNames.contains(ROSTER_CACHE_STORE)) {
          db.createObjectStore(ROSTER_CACHE_STORE, { keyPath: 'key' });
        }
      } catch (error) {
        reject(error);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexeddb-open-error'));
    req.onblocked = () => reject(new Error('indexeddb-blocked'));
  });
}

function runTx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(ROSTER_CACHE_STORE, mode);
    } catch (error) {
      try { db.close(); } catch { /* sin cierre */ }
      reject(error);
      return;
    }
    const store = tx.objectStore(ROSTER_CACHE_STORE);
    let result;
    let settled = false;
    const finish = (ok, val) => {
      if (settled) return;
      settled = true;
      try { db.close(); } catch { /* sin cierre */ }
      if (ok) resolve(val);
      else reject(val);
    };
    let req;
    try {
      req = fn(store);
    } catch (error) {
      finish(false, error);
      return;
    }
    if (req) {
      req.onsuccess = () => { result = req.result; };
      req.onerror = () => finish(false, req.error || new Error('indexeddb-req-error'));
    }
    tx.oncomplete = () => finish(true, result);
    tx.onerror = () => finish(false, tx.error || new Error('indexeddb-tx-error'));
    tx.onabort = () => finish(false, tx.error || new Error('indexeddb-tx-abort'));
  });
}

export async function loadRosterCache(projectId, { idb = globalThis.indexedDB, timeoutMs = 2500 } = {}) {
  const key = rosterCacheKey(projectId);
  if (!key || !isIndexedDbAvailable(idb)) return null;
  const task = (async () => {
    try {
      const db = await openRosterDb(idb);
      const entry = await runTx(db, 'readonly', (store) => store.get(key));
      if (!entry || typeof entry !== 'object') return null;
      return entry;
    } catch {
      return null;
    }
  })();
  return withTimeout(task, timeoutMs, null);
}

export async function saveRosterCache(projectId, payload, { idb = globalThis.indexedDB, timeoutMs = 3000 } = {}) {
  const key = rosterCacheKey(projectId);
  if (!key || !isIndexedDbAvailable(idb)) return false;
  const docs = payload?.docs instanceof Map
    ? Object.fromEntries(payload.docs.entries())
    : (payload?.docs && typeof payload.docs === 'object' ? payload.docs : {});
  const record = {
    key,
    version: ROSTER_CACHE_SCHEMA,
    projectId: String(projectId || '').trim(),
    fullSyncAt: Number(payload?.fullSyncAt) || Date.now(),
    lastSyncMs: Number(payload?.lastSyncMs) || Number(payload?.fullSyncAt) || Date.now(),
    docs,
  };
  const task = (async () => {
    try {
      const db = await openRosterDb(idb);
      await runTx(db, 'readwrite', (store) => store.put(record));
      return true;
    } catch {
      return false;
    }
  })();
  return withTimeout(task, timeoutMs, false);
}

export async function clearRosterCache(projectId, { idb = globalThis.indexedDB, timeoutMs = 2500 } = {}) {
  const key = rosterCacheKey(projectId);
  if (!key || !isIndexedDbAvailable(idb)) return false;
  const task = (async () => {
    try {
      const db = await openRosterDb(idb);
      await runTx(db, 'readwrite', (store) => store.delete(key));
      return true;
    } catch {
      return false;
    }
  })();
  return withTimeout(task, timeoutMs, false);
}
