// Tanda v312: arranque más ágil. Jugadores (roster) se carga después del primer dibujo de Próximos
// y el mantenimiento de fichas corre en segundo plano. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FirebaseStore, ROSTER_START_AFTER_MATCHES_MS, ROSTER_START_FALLBACK_MS, ROSTER_MAINTENANCE_DELAY_MS } from '../js/store.js';
import { saveRosterCache } from '../js/roster-cache.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PROJECT = 'mis-partidos-prueba';

function createMockIndexedDb() {
  const stores = new Map();
  return {
    open(name) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (!stores.has(name)) stores.set(name, new Map());
        const dbStores = stores.get(name);
        const db = {
          objectStoreNames: { contains: (s) => dbStores.has(s) },
          createObjectStore(s) { if (!dbStores.has(s)) dbStores.set(s, new Map()); return {}; },
          transaction(storeName) {
            const table = dbStores.get(storeName) || new Map();
            dbStores.set(storeName, table);
            const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
            const finish = (r, val) => queueMicrotask(() => { r.result = val; r.onsuccess?.(); tx.oncomplete?.(); });
            tx.objectStore = () => ({
              get(key) { const r = { result: undefined, onsuccess: null, onerror: null }; finish(r, table.has(key) ? structuredClone(table.get(key)) : undefined); return r; },
              put(val) { const r = { result: undefined, onsuccess: null, onerror: null }; table.set(val.key, structuredClone(val)); finish(r, val.key); return r; },
              delete(key) { const r = { result: undefined, onsuccess: null, onerror: null }; table.delete(key); finish(r, undefined); return r; },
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

function makeMockFs() {
  const calls = { getDocs: [], onSnapshot: [] };
  const listeners = [];
  const fs = {
    collection(_db, name) { return { _type: 'col', name }; },
    doc(_db, col, id) { return { _type: 'doc', col, id }; },
    where(field, op, val) { return { _type: 'where', field, op, val }; },
    orderBy(field, dir) { return { _type: 'orderBy', field, dir }; },
    limit(n) { return { _type: 'limit', n }; },
    query(col, ...clauses) { return { _type: 'query', col: col.name, clauses }; },
    deleteField() { return { _type: 'deleteField' }; },
    async getDocs(ref) { calls.getDocs.push(ref); return { docs: [] }; },
    onSnapshot(ref, a, b, c) {
      const onNext = typeof a === 'function' ? a : b;
      const onErr = typeof a === 'function' ? b : c;
      const colName = ref._type === 'query' ? ref.col : (ref.name || ref.col);
      calls.onSnapshot.push({ ref, colName });
      listeners.push({ ref, colName, onNext, onErr });
      return () => {};
    },
  };
  return { fs, calls, listeners };
}

function makeStore(idb = createMockIndexedDb()) {
  const mock = makeMockFs();
  const s = new FirebaseStore();
  s.actor = { uid: 'org_prueba', name: 'Organizador Prueba', role: 'admin' };
  s.fs = mock.fs;
  s.db = { app: { options: { projectId: PROJECT } } };
  s._rosterCacheIdb = idb;
  let rosterCalls = 0;
  const orig = s._listenRoster.bind(s);
  s._listenRoster = (...args) => { rosterCalls += 1; return orig(...args); };
  return { s, mock, idb, rosterCalls: () => rosterCalls };
}

function fireUpcoming(mock, { error = false } = {}) {
  const up = mock.listeners.find((l) => l.colName === 'matches');
  assert.ok(up, 'hay escucha de partidos');
  if (error) up.onErr(Object.assign(new Error('falló'), { code: 'unavailable' }));
  else up.onNext({ docs: [], docChanges: () => [], metadata: { fromCache: true, hasPendingWrites: false } });
}

async function warmCache(idb) {
  const now = Date.now();
  await saveRosterCache(PROJECT, {
    fullSyncAt: now,
    lastSyncMs: now,
    docs: {
      f1: { id: 'f1', name: 'Jugador Inventado Uno', updatedAt: now, holders: ['org_prueba'] },
      f2: { id: 'f2', name: 'Jugador Inventado Dos', updatedAt: now, holders: ['org_prueba'] },
    },
  }, { idb });
}

test('v312: constantes de diferimiento', () => {
  assert.equal(ROSTER_START_AFTER_MATCHES_MS, 120);
  assert.equal(ROSTER_START_FALLBACK_MS, 1200);
  assert.equal(ROSTER_MAINTENANCE_DELAY_MS, 1500);
  const s = new FirebaseStore();
  assert.equal(s._rosterStarted, false);
});

test('v312: _listen() no arranca Jugadores en el mismo instante; matchesReady lo arranca ~120 ms después', async () => {
  const { s, mock, idb, rosterCalls } = makeStore();
  await warmCache(idb);
  s._listen();
  assert.equal(rosterCalls(), 0, 'no se llama _listenRoster sincrónicamente en _listen');
  assert.equal(s._rosterStarted, false);
  assert.ok(s._rosterFallbackTimer, 'respaldo armado');
  await sleep(60);
  assert.equal(rosterCalls(), 0, 'sigue sin arrancar antes de matchesReady');

  fireUpcoming(mock);
  assert.equal(s.state.matchesReady, true);
  assert.equal(rosterCalls(), 0, 'no arranca sincrónicamente con matchesReady');
  await sleep(40);
  assert.equal(rosterCalls(), 0, 'todavía dentro de los ~120 ms');
  await sleep(160);
  assert.equal(rosterCalls(), 1, 'arranca tras el diferimiento');
  assert.equal(s._rosterStarted, true);
  await sleep(40);
  assert.equal(s.state.rosterReady, true);
  assert.equal(s.state.roster.length, 2, 'la caché tibia sigue usándose');
  assert.equal(mock.calls.getDocs.filter((r) => r.name === 'roster').length, 0, 'apertura tibia: 0 lecturas completas');
  assert.equal(s._rosterFallbackTimer, 0, 'el respaldo se cancela al arrancar');
  s._stop();
});

test('v312: si matchesReady nunca llega, el respaldo de 1200 ms arranca Jugadores', async () => {
  const { s, rosterCalls } = makeStore();
  s._listen();
  await sleep(ROSTER_START_FALLBACK_MS - 300);
  assert.equal(rosterCalls(), 0);
  await sleep(400);
  assert.equal(rosterCalls(), 1, 'respaldo');
  assert.equal(s._rosterStarted, true);
  s._stop();
});

test('v312: error al leer Próximos también programa el arranque diferido', async () => {
  const { s, mock, rosterCalls } = makeStore();
  s._listen();
  fireUpcoming(mock, { error: true });
  assert.equal(s.state.matchesReady, true);
  await sleep(ROSTER_START_AFTER_MATCHES_MS + 80);
  assert.equal(rosterCalls(), 1);
  s._stop();
});

test('v312: ensureData(\'roster\') arranca Jugadores al toque y es idempotente', async () => {
  const { s, mock, idb, rosterCalls } = makeStore();
  await warmCache(idb);
  s._listen();
  fireUpcoming(mock);
  s.ensureData('roster');
  assert.equal(rosterCalls(), 1, 'arranca inmediatamente');
  assert.equal(s._rosterStarted, true);
  assert.equal(s._rosterStartTimer, 0, 'cancela el diferido de matchesReady');
  assert.equal(s._rosterFallbackTimer, 0, 'cancela el respaldo');
  s.ensureData('roster');
  s.ensureData('roster');
  fireUpcoming(mock);
  await sleep(ROSTER_START_FALLBACK_MS + 100);
  assert.equal(rosterCalls(), 1, 'no vuelve a arrancar');
  await sleep(20);
  assert.equal(s.state.roster.length, 2);
  s._stop();
});

test('v312: ensureData(\'roster\') antes de escuchar queda anotado y arranca al escuchar', async () => {
  const { s, rosterCalls } = makeStore();
  s.ensureData('roster');
  assert.equal(rosterCalls(), 0);
  s._listen();
  assert.equal(rosterCalls(), 1, 'pantalla que necesita Jugadores: arranca sin diferir');
  s._stop();
});

test('v312: _stop() cancela los diferidos y reinicia _rosterStarted', async () => {
  const { s, mock, rosterCalls } = makeStore();
  s._listen();
  fireUpcoming(mock);
  assert.ok(s._rosterStartTimer);
  s._stop();
  assert.equal(s._rosterStartTimer, 0);
  assert.equal(s._rosterFallbackTimer, 0);
  assert.equal(s._rosterStarted, false);
  await sleep(ROSTER_START_FALLBACK_MS + 100);
  assert.equal(rosterCalls(), 0, 'nada arranca después de _stop');

  // Nueva escucha: vuelve a diferir desde cero.
  s._listen();
  assert.equal(rosterCalls(), 0);
  s.ensureData('roster');
  assert.equal(rosterCalls(), 1);
  s._stop();
  assert.equal(s._rosterStarted, false);
});

test('v312: _publishRoster no corre el mantenimiento sincrónicamente; corre tras 1,5 s y _stop lo cancela', async () => {
  const { s } = makeStore();
  s._listening = true;
  const hits = { migrate: 0, notes: 0, rehome: 0, mirrors: 0 };
  s._migrateContacts = () => { hits.migrate += 1; };
  s._claimLegacyNotes = async () => { hits.notes += 1; };
  s._rehomeOwnAfterMerge = async () => { hits.rehome += 1; };
  s._syncLinkMirrors = async () => { hits.mirrors += 1; };
  s._rosterMap = new Map([['f1', { id: 'f1', name: 'Jugador Inventado Uno' }]]);
  s._publishRoster();
  s._publishRoster();
  assert.deepEqual(hits, { migrate: 0, notes: 0, rehome: 0, mirrors: 0 });
  assert.equal(s.state.rosterReady, true);
  assert.ok(s._rosterMaintTimer);
  await sleep(ROSTER_MAINTENANCE_DELAY_MS + 150);
  assert.deepEqual(hits, { migrate: 1, notes: 1, rehome: 1, mirrors: 1 }, 'una sola corrida (debounce)');
  assert.equal(s._rosterMaintTimer, 0);

  s._publishRoster();
  assert.ok(s._rosterMaintTimer);
  s._stop();
  assert.equal(s._rosterMaintTimer, 0);
  await sleep(ROSTER_MAINTENANCE_DELAY_MS + 150);
  assert.deepEqual(hits, { migrate: 1, notes: 1, rehome: 1, mirrors: 1 }, '_stop cancela el mantenimiento');
});

test('v312: resyncRosterCache funciona con _rosterStarted en false y en true', async () => {
  const { s, idb, rosterCalls } = makeStore();
  await warmCache(idb);
  s._listen();
  assert.equal(s._rosterStarted, false);
  await s.resyncRosterCache();
  assert.equal(rosterCalls(), 1, 'resync arranca Jugadores aunque estuviera diferido');
  assert.equal(s._rosterStarted, true);
  assert.equal(s._rosterStartTimer, 0);
  assert.equal(s._rosterFallbackTimer, 0);
  await s.resyncRosterCache();
  assert.equal(rosterCalls(), 2);
  await sleep(ROSTER_START_FALLBACK_MS + 100);
  assert.equal(rosterCalls(), 2, 'los diferidos no lo vuelven a arrancar');
  s._stop();
});

test('v312: app.js pide Jugadores al toque en toda pantalla salvo Próximos y «a confirmar»; versión f7c-v322', () => {
  const app = read('js/app.js');
  const store = read('js/store.js');
  assert.ok(app.includes("if (r.name !== 'home' && r.name !== 'pending') app.store.ensureData('roster');"));
  assert.ok(!/void this\._listenRoster\(\);\n    watch\('roster-redirects'/.test(store), '_listen ya no llama _listenRoster directo');
  assert.match(read('sw.js'), /const VERSION = 'f7c-v322';/);
  assert.match(app, /const APP_VERSION = 'f7c-v322';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v322/, page);
    assert.ok(!read(page).includes('f7c-v311'), page);
  }
});
