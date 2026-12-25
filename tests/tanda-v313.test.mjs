// Tanda v313: optimización de arranque/lecturas (Historial diferido, ventana inicial
// de jugadores/confirmaciones desde hoy, memoización de playersSeenBy, precarga en sw.js)
// y baja automática de otros partidos del mismo día al subir de lista de espera.
// Solo nombres inventados (cero PII).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FirebaseStore, LocalStore } from '../js/store.js';
import { recentCutoff } from '../js/usage.js';
import { todayISO } from '../js/dates.js';
import { playersSeenBy } from '../js/roster.js';
import { firstEligibleWaiting, overlapConflict } from '../js/overlap.js';
import {
  AUTO_DROP_TITLE,
  autoDropCandidates,
  autoDropStatusLabel,
  planAutoDropPayment,
  resolveAutoDropTargets,
  toggleAutoDropId,
} from '../js/auto-drop.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

function makeFirebaseStore() {
  const mock = makeMockFs();
  const s = new FirebaseStore();
  s.actor = { uid: 'org_uno', name: 'Organizador Uno', role: 'admin' };
  s.fs = mock.fs;
  s.db = { app: { options: { projectId: 'mis-partidos-prueba' } } };
  return { s, mock };
}

function installMemoryLocalStorage() {
  const map = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
  return () => { globalThis.localStorage = prev; };
}

// ---------- 1 & 2. Historial diferido + ventana inicial desde hoy ----------

test('v313: al abrir Próximos no arranca Historial y players/confirmations arrancan desde hoy', async () => {
  const { s, mock } = makeFirebaseStore();
  const today = todayISO();
  s._listen();
  await sleep(15);

  const matchCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'matches');
  assert.equal(matchCalls.length, 1, 'solo se escucha Próximos al arrancar');
  const matchDateClause = matchCalls[0].ref.clauses.find((c) => c._type === 'where' && c.field === 'date');
  assert.equal(matchDateClause.op, '>=');
  assert.equal(matchDateClause.val, today);
  assert.equal(s._historyStarted, false);

  const playerCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'players');
  assert.equal(playerCalls.length, 1);
  const playerCutoff = playerCalls[0].ref.clauses.find((c) => c._type === 'where' && c.field === 'matchDate');
  assert.equal(playerCutoff.op, '>=');
  assert.equal(playerCutoff.val, today, 'players arranca desde hoy, no 120 días atrás');

  const confCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'confirmations');
  assert.equal(confCalls.length, 1);
  const confCutoff = confCalls[0].ref.clauses.find((c) => c._type === 'where' && c.field === 'date');
  assert.equal(confCutoff.op, '>=');
  assert.equal(confCutoff.val, today, 'confirmations arranca desde hoy, no 120 días atrás');

  s._stop();
});

test('v313: ensureData("history") arranca Historial (idempotente) y ensancha ventana a 120 días', async () => {
  const { s, mock } = makeFirebaseStore();
  const today = todayISO();
  const wide = recentCutoff(today);
  s._listen();
  await sleep(15);

  s.ensureData('history');
  s.ensureData('history');

  assert.equal(s._historyStarted, true);
  assert.equal(s._datedCutoff, wide);

  const matchCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'matches');
  assert.equal(matchCalls.length, 2, 'se sumó exactamente una escucha de Historial');
  const histClause = matchCalls[1].ref.clauses.find((c) => c._type === 'where' && c.field === 'date');
  assert.equal(histClause.op, '<');

  const playerCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'players');
  const lastPlayerCutoff = playerCalls[playerCalls.length - 1].ref.clauses.find((c) => c._type === 'where' && c.field === 'matchDate');
  assert.equal(lastPlayerCutoff.val, wide);

  const confCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'confirmations');
  const lastConfCutoff = confCalls[confCalls.length - 1].ref.clauses.find((c) => c._type === 'where' && c.field === 'date');
  assert.equal(lastConfCutoff.val, wide);

  s._stop();
});

test('v313: ensureData("history") antes de _listen() arranca con Historial y ventana de 120 días', async () => {
  const { s, mock } = makeFirebaseStore();
  const wide = recentCutoff(todayISO());
  s.ensureData('history');
  s._listen();
  await sleep(15);

  assert.equal(s._historyStarted, true);
  assert.equal(s._datedCutoff, wide);
  const matchCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'matches');
  assert.equal(matchCalls.length, 2);

  s._stop();
});

test('v313: syncDay no arranca Historial si todavía no se pidió', async () => {
  const { s, mock } = makeFirebaseStore();
  s._listen();
  await sleep(15);
  s._queryDay = '2020-01-01';
  s.syncDay(Date.now());
  assert.equal(s._historyStarted, false);
  const histCalls = mock.calls.onSnapshot.filter((c) => c.colName === 'matches' && c.ref.clauses.some((cl) => cl._type === 'where' && cl.op === '<'));
  assert.equal(histCalls.length, 0);
  s._stop();
});

// ---------- 3. Memoización de playersSeenBy ----------

test('v313: playersSeenBy conserva la misma referencia cuando no cambia nada', () => {
  const players = [
    { id: 'p1', name: 'Lucas Pérez', shortName: 'Lu', rosterId: 'r1' },
    { id: 'p2', name: 'Sofía Ramos', shortName: '', rosterId: 'r2' },
  ];
  const roster = [
    { id: 'r1', name: 'Lucas Pérez', shortName: 'Lucho', ownView: true },
    { id: 'r2', name: 'Sofía Ramos', shortName: '', ownView: true },
  ];

  const first = playersSeenBy(players, roster);
  const second = playersSeenBy(players, roster);
  assert.equal(first, second, 'mismas referencias -> devuelve el mismo array');
  assert.equal(first[0].shortName, 'Lucho');

  // Nueva referencia de roster con un cambio en otra ficha irrelevante -> misma referencia de resultado.
  const rosterOtherEdit = [
    ...roster,
    { id: 'r99', name: 'Pedro Gómez', shortName: 'Pepe', ownView: true },
  ];
  const third = playersSeenBy(players, rosterOtherEdit);
  assert.equal(third, first, 'edición ajena en roster -> no crea array nuevo');

  // Si ningún jugador cambia respecto de players, devuelve el mismo array players.
  const untouchedPlayers = [{ id: 'p3', name: 'Ana Torres', shortName: '', rosterId: 'r3' }];
  assert.equal(playersSeenBy(untouchedPlayers, roster), untouchedPlayers);

  // Si el apodo sí cambia, devuelve un array nuevo con el apodo actualizado.
  const rosterRenamed = [
    { id: 'r1', name: 'Lucas Pérez', shortName: 'Lucas P', ownView: true },
    { id: 'r2', name: 'Sofía Ramos', shortName: '', ownView: true },
  ];
  const fourth = playersSeenBy(players, rosterRenamed);
  assert.notEqual(fourth, first);
  assert.equal(fourth[0].shortName, 'Lucas P');
});

// ---------- 4. Precarga en sw.js y versión f7c-v318 ----------

test('v313: sw.js SHELL incluye los 8 módulos faltantes y js/auto-drop.js, y versión f7c-v318', () => {
  const sw = read('sw.js');
  const app = read('js/app.js');
  assert.match(sw, /const VERSION = 'f7c-v318';/);
  assert.match(app, /const APP_VERSION = 'f7c-v318';/);
  const required = [
    'js/usage.js',
    'js/regulars.js',
    'js/roster-load.js',
    'js/expenses.js',
    'js/settle.js',
    'js/share.js',
    'js/confirm-notice.js',
    'js/phone-guard.js',
    'js/auto-drop.js',
  ];
  for (const mod of required) {
    assert.ok(sw.includes(`'${mod}'`), `sw.js SHELL debe incluir ${mod}`);
    assert.ok(existsSync(new URL('../' + mod, import.meta.url)), `${mod} debe existir`);
  }
});

// ---------- 5. Baja automática al subir de lista de espera ----------

test('v313: autoDropCandidates filtra por mismo día, propios + Autoservicio propio, y etiquetas', () => {
  const actor = { uid: 'org_a', name: 'Organizador A' };
  const venues = [
    { id: 'v1', name: 'Cancha Norte' },
    { id: 'v2', name: 'Cancha Sur' },
  ];
  const matches = [
    { id: 'm_wait', date: '2026-12-22', time: '21:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
    { id: 'm_tit', date: '2026-12-22', time: '19:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
    { id: 'm_esp', date: '2026-12-22', time: '20:00', venueId: 'v2', viewers: ['*'], adders: ['*'] },
    { id: 'm_conf', date: '2026-12-22', time: '22:00', venueId: 'v2', viewers: ['*'], adders: ['*'] },
    { id: 'm_other_org', date: '2026-12-22', time: '18:00', venueId: 'v1', viewers: ['*'], adders: ['org_b'], createdByUid: 'org_b' },
    { id: 'm_other_day', date: '2026-12-23', time: '19:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
  ];
  const waitPlayer = { id: 'pw', matchId: 'm_wait', name: 'Lucas Pérez', rosterId: 'r1', waiting: true, addedByUid: 'org_a' };
  const players = [
    waitPlayer,
    // Manual propio como titular
    { id: 'p_tit', matchId: 'm_tit', name: 'Lucas Pérez', rosterId: 'r1', waiting: false, addedByUid: 'org_a' },
    // Autoservicio con link propio en lista de espera
    { id: 'p_esp', matchId: 'm_esp', name: 'Lucas Pérez', rosterId: 'r1', waiting: true, selfSignup: true, signedUpWith: 'org_a' },
    // Autoservicio con link propio a confirmar
    { id: 'p_conf', matchId: 'm_conf', name: 'Lucas Pérez', rosterId: 'r1', waiting: false, tentative: true, selfSignup: true, signedUpWith: 'org_a' },
    // Autoservicio con link de OTRO organizador (NO entra)
    { id: 'p_foreign_self', matchId: 'm_tit', name: 'Lucas Pérez', rosterId: 'r1', waiting: false, selfSignup: true, signedUpWith: 'org_b' },
    // Partido de otro organizador donde no puedo editar (NO entra)
    { id: 'p_other_org', matchId: 'm_other_org', name: 'Lucas Pérez', rosterId: 'r1', waiting: false, addedByUid: 'org_a' },
    // Otro día (NO entra)
    { id: 'p_other_day', matchId: 'm_other_day', name: 'Lucas Pérez', rosterId: 'r1', waiting: false, addedByUid: 'org_a' },
    // No jugó pero pagó (NO entra)
    { id: 'p_noplay', matchId: 'm_esp', name: 'Lucas Pérez', rosterId: 'r1', noPlay: true, addedByUid: 'org_a' },
  ];

  const cands = autoDropCandidates({ waitPlayer, match: matches[0], players, matches, roster: [], actor, venues });
  assert.equal(cands.length, 3);
  assert.deepEqual(cands.map((c) => c.playerId), ['p_tit', 'p_esp', 'p_conf']);
  assert.equal(cands[0].label, '19:00 · Cancha Norte (titular)');
  assert.equal(cands[1].label, '20:00 · Cancha Sur (en espera)');
  assert.equal(cands[2].label, '22:00 · Cancha Sur (a confirmar)');
  assert.ok(cands.every((c) => c.checked === false), 'arrancan destildados por defecto');

  const next = toggleAutoDropId(waitPlayer.autoDropPlayerIds, 'p_tit', true);
  assert.deepEqual(next, ['p_tit']);
  assert.equal(toggleAutoDropId(next, 'p_tit', false), null);
  assert.equal(autoDropStatusLabel({ selfPending: true }), '(a confirmar)');
});

test('v313: overlapConflict y firstEligibleWaiting permiten subir si el partido que se pisa está marcado para baja automática', () => {
  const m1 = { id: 'm1', date: '2026-12-22', time: '20:00' };
  const m2 = { id: 'm2', date: '2026-12-22', time: '20:30' };
  const titularInM1 = { id: 'p1', matchId: 'm1', name: 'Lucas Pérez', rosterId: 'r1', waiting: false };
  const waitUnchecked = { id: 'pw', matchId: 'm2', name: 'Lucas Pérez', rosterId: 'r1', waiting: true, waitOrder: 1 };
  const waitChecked = { ...waitUnchecked, autoDropPlayerIds: ['p1'] };

  assert.ok(overlapConflict({ person: waitUnchecked, match: m2, players: [titularInM1, waitUnchecked], matches: [m1, m2] }));
  assert.equal(firstEligibleWaiting({ match: m2, waiting: [waitUnchecked], players: [titularInM1, waitUnchecked], matches: [m1, m2] }), null);

  assert.equal(overlapConflict({ person: waitChecked, match: m2, players: [titularInM1, waitChecked], matches: [m1, m2], ignorePlayerIds: waitChecked.autoDropPlayerIds }), null);
  assert.equal(firstEligibleWaiting({ match: m2, waiting: [waitChecked], players: [titularInM1, waitChecked], matches: [m1, m2] })?.id, 'pw');
});

test('v313: promoteFromWaiting baja automáticamente sin quitar puntos, asienta en Registro y traslada pago exacto', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = new LocalStore('test-v313-exact');
    store.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
    const db = store._load();
    db.settings = { prices: { matchPrice: 8000 } };
    db.venues = { v1: { name: 'Cancha Norte' } };
    db.matches = {
      m1: { date: '2026-12-22', time: '19:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
      m2: { date: '2026-12-22', time: '20:30', venueId: 'v1', viewers: ['*'], adders: ['*'] },
    };
    db.players = {
      p1: { matchId: 'm1', matchDate: '2026-12-22', name: 'Lucas Pérez', rosterId: 'r1', waiting: false, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', paid: true, amount: 8000, cash: 8000, cashTo: 'Organizador A', method: 'efectivo' },
      pw: { matchId: 'm2', matchDate: '2026-12-22', name: 'Lucas Pérez', rosterId: 'r1', waiting: true, waitOrder: 1, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', autoDropPlayerIds: ['p1'] },
    };
    store._save(db);

    const res = await store.promoteFromWaiting('pw');
    assert.deepEqual(res.dropped, ['p1']);
    assert.equal(res.transferred, 8000);
    assert.equal(res.credited, 0);

    const after = store._load();
    assert.equal(after.players.p1, undefined, 'p1 fue dado de baja automáticamente');
    assert.equal(after.players.pw.waiting, false);
    assert.equal(after.players.pw.autoDropPlayerIds, null);
    assert.equal(after.players.pw.paid, true);
    assert.equal(after.players.pw.amount, 8000);
    assert.equal(Object.keys(after.behavior || {}).length, 0, 'no quita puntos de comportamiento');

    const logs = Object.values(after.log || {});
    const dropLog = logs.find((l) => l.type === 'baja' && l.matchId === 'm1');
    assert.ok(dropLog, 'queda asentado en el Registro del partido del que se bajó');
    assert.match(dropLog.detail, /Baja automática al subir a 20:30/);
  } finally {
    restore();
  }
});

test('v313: pago menor traslada monto exacto (pago parcial) y pago mayor/múltiple pasa excedente a crédito + creditHistory', async () => {
  const restore = installMemoryLocalStorage();
  try {
    // Caso A: pago parcial ($5.000 -> partido de $8.000)
    const storeA = new LocalStore('test-v313-partial');
    storeA.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
    const dbA = storeA._load();
    dbA.settings = { prices: { matchPrice: 8000 } };
    dbA.matches = {
      m1: { date: '2026-12-22', time: '18:00', viewers: ['*'], adders: ['*'] },
      m2: { date: '2026-12-22', time: '21:00', viewers: ['*'], adders: ['*'] },
    };
    dbA.players = {
      p1: { matchId: 'm1', matchDate: '2026-12-22', name: 'Sofía Ramos', rosterId: 'r2', waiting: false, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', paid: true, amount: 5000, transfer: 5000, transferTo: 'Organizador A', method: 'transferencia' },
      pw: { matchId: 'm2', matchDate: '2026-12-22', name: 'Sofía Ramos', rosterId: 'r2', waiting: true, waitOrder: 1, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', autoDropPlayerIds: ['p1'] },
    };
    storeA._save(dbA);

    const resA = await storeA.promoteFromWaiting('pw');
    assert.equal(resA.transferred, 5000);
    assert.equal(resA.credited, 0);
    const afterA = storeA._load();
    assert.equal(afterA.players.pw.paid, true);
    assert.equal(afterA.players.pw.amount, 5000);
    assert.equal(Object.keys(afterA.credits || {}).length, 0);

    // Caso B: dos partidos pagos ($8.000 + $8.000 = $16.000 -> partido de $8.000 => $8.000 aplicados + $8.000 crédito)
    const storeB = new LocalStore('test-v313-surplus');
    storeB.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
    const dbB = storeB._load();
    dbB.settings = { prices: { matchPrice: 8000 } };
    dbB.venues = { v1: { name: 'Cancha Sur' } };
    dbB.matches = {
      m1: { date: '2026-12-22', time: '18:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
      m2: { date: '2026-12-22', time: '19:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
      m3: { date: '2026-12-22', time: '21:00', venueId: 'v1', viewers: ['*'], adders: ['*'] },
    };
    dbB.players = {
      p1: { matchId: 'm1', matchDate: '2026-12-22', name: 'Diego Silva', rosterId: 'r3', waiting: false, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', paid: true, amount: 8000, cash: 8000, cashTo: 'Organizador A', method: 'efectivo' },
      p2: { matchId: 'm2', matchDate: '2026-12-22', name: 'Diego Silva', rosterId: 'r3', waiting: false, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', paid: true, amount: 8000, transfer: 8000, transferTo: 'Organizador A', method: 'transferencia' },
      pw: { matchId: 'm3', matchDate: '2026-12-22', name: 'Diego Silva', rosterId: 'r3', waiting: true, waitOrder: 1, addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A', autoDropPlayerIds: ['p1', 'p2'] },
    };
    storeB._save(dbB);

    const resB = await storeB.promoteFromWaiting('pw');
    assert.equal(resB.dropped.length, 2);
    assert.equal(resB.transferred, 8000);
    assert.equal(resB.credited, 8000);
    const afterB = storeB._load();
    assert.equal(afterB.players.p1, undefined);
    assert.equal(afterB.players.p2, undefined);
    assert.equal(afterB.players.pw.amount, 8000);
    const creditRows = Object.values(afterB.credits || {});
    assert.equal(creditRows.length, 1);
    assert.equal(creditRows[0].amount, 8000);
    const histRows = Object.values(afterB.creditHistory || {});
    assert.equal(histRows.length, 1);
    assert.equal(histRows[0].delta, 8000);
    assert.match(histRows[0].reason, /Sobrante por baja automática al subir a 21:00/);
  } finally {
    restore();
  }
});

test('v313: si un partido marcado ya fue borrado antes de subir, se omite sin fallar', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = new LocalStore('test-v313-missing');
    store.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
    const db = store._load();
    db.matches = {
      m2: { date: '2026-12-22', time: '21:00', viewers: ['*'], adders: ['*'] },
    };
    db.players = {
      pw: { matchId: 'm2', matchDate: '2026-12-22', name: 'Ana Torres', rosterId: 'r4', waiting: true, waitOrder: 1, addedByUid: 'org_a', autoDropPlayerIds: ['p_borrado'] },
    };
    store._save(db);

    const res = await store.promoteFromWaiting('pw');
    assert.deepEqual(res.dropped, []);
    assert.equal(store._load().players.pw.waiting, false);
    assert.equal(store._load().players.pw.autoDropPlayerIds, null);
    assert.deepEqual(resolveAutoDropTargets(db.players.pw, [], []), []);
  } finally {
    restore();
  }
});

test('v313: app.js muestra la caja arriba de «Subir al partido» y conecta ensureData("history")', () => {
  const app = read('js/app.js');
  assert.equal(AUTO_DROP_TITLE, 'Al subirlo al partido bajarlo automáticamente de estos partidos');
  const idxBox = app.indexOf('autoDropMarkup(m, p)');
  const idxPromote = app.indexOf('Subir al partido</button>');
  assert.ok(idxBox > 0 && idxPromote > idxBox, 'autoDropMarkup aparece arriba del botón Subir al partido');
  assert.ok(app.includes("app.store.ensureData('history')"));
  assert.ok(app.includes('app.store.setAutoDropTargets('));
  // Verifica que planAutoDropPayment sin pagos devuelve todo en cero.
  const emptyPlan = planAutoDropPayment({ promotedPlayer: { id: 'pw' }, promotedMatch: { id: 'm2' }, droppedTargets: [{ player: { id: 'p1', paid: false }, match: { id: 'm1' } }] });
  assert.equal(emptyPlan.totalPaid, 0);
  assert.equal(emptyPlan.paymentInput, null);
  assert.equal(emptyPlan.creditPlan, null);
});
