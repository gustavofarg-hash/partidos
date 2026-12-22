// Tanda v311: caché local persistente en IndexedDB para Jugadores (roster) + sincronización delta + tombstones + lazy fallback acotado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ROSTER_CACHE_SCHEMA,
  ROSTER_CACHE_TTL_MS,
  ROSTER_DELTA_MARGIN_MS,
  applyRosterDelta,
  clearRosterCache,
  isRosterCacheFresh,
  loadRosterCache,
  rosterCacheKey,
  rosterDeltaSince,
  saveRosterCache,
} from '../js/roster-cache.js';
import { FirebaseStore } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function createMockIndexedDb({ failOpen = false } = {}) {
  const stores = new Map();
  return {
    _stores: stores,
    open(name) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (failOpen) {
          req.error = new Error('mock-idb-open-failed');
          req.onerror?.();
          return;
        }
        if (!stores.has(name)) stores.set(name, new Map());
        const dbStores = stores.get(name);
        const db = {
          objectStoreNames: { contains: (s) => dbStores.has(s) },
          createObjectStore(s) {
            if (!dbStores.has(s)) dbStores.set(s, new Map());
            return {};
          },
          transaction(storeName) {
            const table = dbStores.get(storeName) || new Map();
            dbStores.set(storeName, table);
            const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
            const finish = (r, val) => {
              queueMicrotask(() => {
                r.result = val;
                r.onsuccess?.();
                tx.oncomplete?.();
              });
            };
            tx.objectStore = () => ({
              get(key) {
                const r = { result: undefined, onsuccess: null, onerror: null };
                finish(r, table.has(key) ? structuredClone(table.get(key)) : undefined);
                return r;
              },
              put(val) {
                const r = { result: undefined, onsuccess: null, onerror: null };
                table.set(val.key, structuredClone(val));
                finish(r, val.key);
                return r;
              },
              delete(key) {
                const r = { result: undefined, onsuccess: null, onerror: null };
                table.delete(key);
                finish(r, undefined);
                return r;
              },
            });
            return tx;
          },
          close() {},
        };
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

function makeSnap(entries) {
  return {
    docs: entries.map(([id, data]) => ({ id, data: () => ({ ...data }) })),
  };
}

function makeMockFs({ initialDocs = [], failGetDocs = false } = {}) {
  const calls = { getDocs: [], onSnapshot: [], batches: [], updates: [] };
  const handlers = {};
  const fs = {
    collection(_db, name) { return { _type: 'col', name }; },
    doc(_db, col, id) { return { _type: 'doc', col, id }; },
    where(field, op, val) { return { _type: 'where', field, op, val }; },
    query(col, ...clauses) { return { _type: 'query', col: col.name, clauses }; },
    deleteField() { return { _type: 'deleteField' }; },
    async getDocs(ref) {
      calls.getDocs.push(ref);
      if (failGetDocs) throw Object.assign(new Error('network-fail'), { code: 'unavailable' });
      return makeSnap(initialDocs);
    },
    onSnapshot(ref, onNext, onErr) {
      const colName = ref._type === 'query' ? ref.col : ref.name;
      calls.onSnapshot.push({ ref, colName });
      handlers[colName] = { onNext, onErr, ref };
      return () => { delete handlers[colName]; };
    },
    async addDoc(_col, body) {
      calls.updates.push({ op: 'addDoc', body });
      return { id: 'ficha_nueva_1' };
    },
    async updateDoc(ref, body) {
      calls.updates.push({ op: 'updateDoc', ref, body });
    },
    async setDoc(ref, body) {
      calls.updates.push({ op: 'setDoc', ref, body });
    },
    writeBatch() {
      const ops = [];
      return {
        delete(ref) { ops.push({ op: 'delete', ref }); },
        set(ref, data) { ops.push({ op: 'set', ref, data }); },
        update(ref, data) { ops.push({ op: 'update', ref, data }); },
        async commit() { calls.batches.push(ops); },
      };
    },
  };
  return { fs, calls, handlers };
}

test('v311: rosterCacheKey separa proyectos y isRosterCacheFresh respeta TTL de 7 días', () => {
  const kTrial = rosterCacheKey('mis-partidos-prueba');
  const kProd = rosterCacheKey('futbol-partidos');
  assert.notEqual(kTrial, kProd);
  assert.equal(rosterCacheKey(''), '');

  const now = 1_700_000_000_000;
  assert.equal(isRosterCacheFresh({ version: ROSTER_CACHE_SCHEMA, fullSyncAt: now - 1000, docs: {} }, now), true);
  assert.equal(isRosterCacheFresh({ version: ROSTER_CACHE_SCHEMA, fullSyncAt: now - ROSTER_CACHE_TTL_MS, docs: {} }, now), true);
  assert.equal(isRosterCacheFresh({ version: ROSTER_CACHE_SCHEMA, fullSyncAt: now - ROSTER_CACHE_TTL_MS - 1, docs: {} }, now), false);
  assert.equal(isRosterCacheFresh({ version: 999, fullSyncAt: now - 1000, docs: {} }, now), false);
  assert.equal(isRosterCacheFresh(null, now), false);

  assert.equal(rosterDeltaSince(100_000), 100_000 - ROSTER_DELTA_MARGIN_MS);
  assert.equal(rosterDeltaSince(10_000), 0);
});

test('v311: applyRosterDelta fusiona altas/ediciones, ignora redirects y aplica borrados', () => {
  const map = new Map([
    ['r1', { id: 'r1', name: 'Uno', updatedAt: 100 }],
    ['r2', { id: 'r2', name: 'Dos', updatedAt: 100 }],
  ]);
  const res = applyRosterDelta(
    map,
    [
      { id: 'r1', data: { name: 'Uno Editado', updatedAt: 250 } },
      { id: 'r3', data: { name: 'Tres', updatedAt: 300 } },
      { id: 'r_redir', data: { name: 'Viejo', updatedAt: 400 } },
    ],
    ['r2'],
    new Set(['r_redir']),
  );
  assert.equal(res.changed, true);
  assert.equal(res.maxUpdatedAt, 300);
  assert.equal(map.get('r1').name, 'Uno Editado');
  assert.equal(map.has('r2'), false);
  assert.equal(map.get('r3').name, 'Tres');
  assert.equal(map.has('r_redir'), false);
});

test('v311: IndexedDB guarda/lee aislado por proyecto y degrada silenciosamente si falla', async () => {
  const idb = createMockIndexedDb();
  const now = Date.now();
  assert.equal(await saveRosterCache('mis-partidos-prueba', { fullSyncAt: now, lastSyncMs: now, docs: { a: { id: 'a', name: 'Prueba' } } }, { idb }), true);
  assert.equal(await saveRosterCache('futbol-partidos', { fullSyncAt: now, lastSyncMs: now, docs: { b: { id: 'b', name: 'Prod' } } }, { idb }), true);

  const trial = await loadRosterCache('mis-partidos-prueba', { idb });
  const prod = await loadRosterCache('futbol-partidos', { idb });
  assert.deepEqual(Object.keys(trial.docs), ['a']);
  assert.deepEqual(Object.keys(prod.docs), ['b']);

  assert.equal(await clearRosterCache('mis-partidos-prueba', { idb }), true);
  assert.equal(await loadRosterCache('mis-partidos-prueba', { idb }), null);
  assert.deepEqual(Object.keys((await loadRosterCache('futbol-partidos', { idb })).docs), ['b']);

  const broken = createMockIndexedDb({ failOpen: true });
  assert.equal(await loadRosterCache('mis-partidos-prueba', { idb: broken }), null);
  assert.equal(await saveRosterCache('mis-partidos-prueba', { fullSyncAt: now, lastSyncMs: now, docs: {} }, { idb: broken }), false);
  assert.equal(await loadRosterCache('mis-partidos-prueba', { idb: null }), null);
});

test('v311: primera apertura (fría) lee getDocs una vez, guarda caché y engancha delta; segunda apertura (tibia) hace 0 getDocs y aplica delta + tombstones', async () => {
  const idb = createMockIndexedDb();
  const projectId = 'mis-partidos-prueba';

  // Apertura fría
  const mock1 = makeMockFs({
    initialDocs: [
      ['r1', { name: 'Jugador Uno', updatedAt: 1000, holders: ['u1'] }],
      ['r2', { name: 'Jugador Dos', updatedAt: 2000, holders: ['u1'] }],
    ],
  });
  const s1 = new FirebaseStore();
  s1.actor = { uid: 'u1', name: 'Org', role: 'admin' };
  s1.fs = mock1.fs;
  s1.db = { app: { options: { projectId } } };
  s1._listening = true;
  s1._rosterCacheIdb = idb;
  await s1._listenRoster();
  // Esperar microtask del saveRosterCache en segundo plano
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(mock1.calls.getDocs.length, 1);
  assert.equal(s1.state.rosterReady, true);
  assert.equal(s1.state.roster.length, 2);
  assert.ok(mock1.handlers.roster, 'engancha listener delta de roster');
  assert.equal(mock1.handlers.roster.ref._type, 'query');
  assert.equal(mock1.handlers.roster.ref.clauses[0].field, 'updatedAt');
  assert.ok(mock1.handlers.rosterDeletes, 'engancha listener de tombstones rosterDeletes');
  s1._stop();

  // Apertura tibia en el mismo dispositivo
  const mock2 = makeMockFs({ initialDocs: [] });
  const s2 = new FirebaseStore();
  s2.actor = { uid: 'u1', name: 'Org', role: 'admin' };
  s2.fs = mock2.fs;
  s2.db = { app: { options: { projectId } } };
  s2._listening = true;
  s2._rosterCacheIdb = idb;
  await s2._listenRoster();

  assert.equal(mock2.calls.getDocs.length, 0, 'apertura tibia: 0 lecturas completas de Firebase');
  assert.equal(s2.state.rosterReady, true);
  assert.equal(s2.state.roster.length, 2);

  // Llega un delta en vivo (edición + alta)
  mock2.handlers.roster.onNext(makeSnap([
    ['r1', { name: 'Jugador Uno Nuevo', updatedAt: Date.now(), holders: ['u1'] }],
    ['r3', { name: 'Jugador Tres', updatedAt: Date.now(), holders: ['u1'] }],
  ]));
  assert.equal(s2.state.roster.length, 3);
  assert.equal(s2.state.roster.find((r) => r.id === 'r1').name, 'Jugador Uno Nuevo');

  // Llega un tombstone de borrado en vivo
  mock2.handlers.rosterDeletes.onNext(makeSnap([
    ['r2', { deletedAt: Date.now() }],
  ]));
  assert.equal(s2.state.roster.length, 2);
  assert.equal(s2.state.roster.some((r) => r.id === 'r2'), false);
  s2._stop();
});

test('v311: caché expirado (> 7 días) hace resync completo y fallback sin IndexedDB usa onSnapshot tradicional', async () => {
  const idb = createMockIndexedDb();
  const projectId = 'mis-partidos-prueba';
  const expired = Date.now() - ROSTER_CACHE_TTL_MS - 60_000;
  await saveRosterCache(projectId, {
    fullSyncAt: expired,
    lastSyncMs: expired,
    docs: { old: { id: 'old', name: 'Viejo' } },
  }, { idb });

  const mock = makeMockFs({
    initialDocs: [['fresh', { name: 'Fresco', updatedAt: Date.now(), holders: ['u1'] }]],
  });
  const s = new FirebaseStore();
  s.actor = { uid: 'u1', name: 'Org', role: 'admin' };
  s.fs = mock.fs;
  s.db = { app: { options: { projectId } } };
  s._listening = true;
  s._rosterCacheIdb = idb;
  await s._listenRoster();
  assert.equal(mock.calls.getDocs.length, 1);
  assert.deepEqual(s.state.roster.map((r) => r.id), ['fresh']);
  s._stop();

  // Fallback cuando IndexedDB no existe
  const mockFallback = makeMockFs();
  const sf = new FirebaseStore();
  sf.actor = { uid: 'u1', name: 'Org', role: 'admin' };
  sf.fs = mockFallback.fs;
  sf.db = { app: { options: { projectId } } };
  sf._listening = true;
  sf._rosterCacheIdb = null;
  await sf._listenRoster();
  assert.equal(mockFallback.calls.getDocs.length, 0);
  assert.equal(mockFallback.handlers.roster.ref._type, 'col', 'usa listener completo tradicional');
  sf._stop();
});

test('v311: deleteRoster escribe tombstone en rosterDeletes en el mismo lote y addRoster estampa updatedAt', async () => {
  const mock = makeMockFs();
  const s = new FirebaseStore();
  s.actor = { uid: 'u1', name: 'Org', role: 'admin' };
  s.fs = mock.fs;
  s.db = { app: { options: { projectId: 'mis-partidos-prueba' } } };
  s._rosterMap = new Map([['r_del', { id: 'r_del', name: 'Borrar', holders: ['u1'] }]]);
  s.state.roster = [{ id: 'r_del', name: 'Borrar', holders: ['u1'] }];
  s._contactsLive = false;

  await s.deleteRoster('r_del');
  assert.equal(mock.calls.batches.length, 1);
  const ops = mock.calls.batches[0];
  assert.ok(ops.some((o) => o.op === 'delete' && o.ref.col === 'roster' && o.ref.id === 'r_del'));
  assert.ok(ops.some((o) => o.op === 'set' && o.ref.col === 'rosterDeletes' && o.ref.id === 'r_del' && typeof o.data.deletedAt === 'number'));
  assert.equal(s._rosterMap.has('r_del'), false);

  // addRoster con teléfono también estampa updatedAt en su updateDoc posterior
  const storeCode = read('js/store.js');
  assert.ok(storeCode.includes('hasPhone: true, phone: deleteField(), phoneShared: data.phoneShared === true, updatedAt: Date.now()'));
  assert.ok(storeCode.includes('phone, hasPhone: true, updatedAt: Date.now()'));
});

test('v311: lazy fallback solo precarga Registro (log) y versión f7c-v315 con roster-cache.js en sw.js', () => {
  const store = read('js/store.js');
  const app = read('js/app.js');
  const sw = read('sw.js');
  const rules = read('firestore.rules');

  assert.match(store, /_armLazyFallback\(\) \{[\s\S]*?this\.ensureData\('log'\);/);
  assert.ok(!store.includes("for (const kind of ['compensations', 'log', 'profile', 'expenses'])"));
  assert.ok(app.includes("if (r.name === 'profile' || r.name === 'match') app.store.ensureData('profile');"));
  assert.match(sw, /const VERSION = 'f7c-v315';/);
  assert.ok(sw.includes("'js/roster-cache.js'"));
  assert.match(app, /const APP_VERSION = 'f7c-v315';/);
  assert.ok(rules.includes('match /rosterDeletes/{rosterId}'));
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v315/, page);
  }
});
