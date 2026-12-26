// Tanda v314: marcar como «a confirmar» desde el menú de tres puntitos, borrados entre organizadores,
// Guardar pago atómico, consulta pública compartida con playerVisible y conteo playerCount.
// Solo nombres inventados (cero PII).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore, groupCreditMoves } from '../js/store.js';
import { canMarkHold, isHoldPending, isPendingHold } from '../js/self-signup.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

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

function setup(ns) {
  const store = new LocalStore(ns);
  store.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
  const db = store._load();
  db.settings = { prices: { matchPrice: 8000 } };
  db.venues = { v1: { name: 'Cancha Norte' } };
  db.matches = { m1: { date: '2026-12-23', time: '19:00', venueId: 'v1', viewers: ['*'], adders: ['*'], playerCount: 3 } };
  const base = { matchId: 'm1', matchDate: '2026-12-23', addedByUid: 'org_a', signedUpWith: 'org_a', signedUpWithName: 'Organizador A' };
  db.players = {
    p1: { ...base, name: 'Lucas Inventado', rosterId: 'r1', waiting: false, paid: true, amount: 3000, cash: 3000, cashTo: 'Organizador A', method: 'efectivo' },
    p2: { ...base, name: 'Marina Inventada', rosterId: 'r2', waiting: false, tentative: true, tentativeAt: 1 },
    pw: { ...base, name: 'Tomás Inventado', rosterId: 'r3', waiting: true, waitOrder: 1, paid: true, amount: 2000, transfer: 2000, transferTo: 'Organizador A', method: 'transferencia' },
  };
  store._save(db);
  return store;
}

// ---------- Versión ----------
test('v314: la versión es f7c-v319 en sw, páginas y app', () => {
  for (const f of ['sw.js', 'index.html', 'c/index.html', 'confirmar.html', 'autoservicio/index.html', 'js/app.js']) {
    const s = read(f);
    assert.ok(s.includes('f7c-v319'), f + ' dice v314');
    assert.ok(!s.includes('f7c-v313'), f + ' no dice v313');
  }
});

// ---------- 1. Marcar como «a confirmar» ----------
test('v314: canMarkHold / isHoldPending distinguen titular, en espera, ya a confirmar y no juega', () => {
  assert.equal(canMarkHold({ waiting: false }), true);
  assert.equal(canMarkHold({ waiting: true }), true, 'también en lista de espera');
  assert.equal(canMarkHold({ tentative: true }), false, 'ya está a confirmar');
  assert.equal(canMarkHold({ noPlay: true }), false);
  assert.equal(canMarkHold(null), false);
  assert.equal(isHoldPending({ tentative: true, waiting: true }), true);
  assert.equal(isHoldPending({ tentative: true, waiting: false }), true);
  assert.equal(isPendingHold({ tentative: true, waiting: true }), false);
  assert.equal(isHoldPending({ tentative: true, noPlay: true }), false);
  assert.equal(isHoldPending({ waiting: true }), false);
});

test('v314: markHold pasa a titular a «a confirmar» conservando el pago y deja registro', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-hold-titular');
    assert.equal(await store.markHold('p1'), true);
    const p = store._load().players.p1;
    assert.equal(p.tentative, true);
    assert.ok(p.tentativeAt > 0);
    assert.equal(p.paid, true);
    assert.equal(p.cash, 3000, 'el pago parcial se mantiene');
    const log = Object.values(store._load().log || {}).find((l) => l.type === 'a confirmar' && l.matchId === 'm1');
    assert.ok(log, 'queda en el Registro');
    assert.equal(log.detail, 'Marcado como a confirmar');
    assert.equal(await store.markHold('p1'), false, 'si ya está a confirmar no hace nada');
  } finally { restore(); }
});

test('v314: markHold también marca a un jugador en lista de espera y queda pendiente', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-hold-espera');
    assert.equal(await store.markHold('pw'), true);
    const p = store._load().players.pw;
    assert.equal(p.tentative, true);
    assert.equal(p.waiting, true);
    assert.equal(p.transfer, 2000);
    assert.equal(isHoldPending(p), true);
    const log = Object.values(store._load().log || {}).find((l) => l.type === 'a confirmar');
    assert.equal(log.detail, 'Marcado como a confirmar (en lista de espera)');
  } finally { restore(); }
});

test('v314: el ✓ confirma a un «a confirmar» marcado después (titular) y el en espera se puede rechazar', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-hold-confirm');
    await store.markHold('p1');
    await store.clearTentative('p1');
    const p = store._load().players.p1;
    assert.notEqual(p.tentative, true);
    assert.equal(p.cash, 3000);
    await store.markHold('pw');
    await store.rejectSelf('pw');
    assert.equal(store._load().players.pw, undefined, 'la ❌ borra al en espera marcado como a confirmar');
  } finally { restore(); }
});

test('v314: si el «a confirmar» pagado no confirma, la ❌ deja lo pagado como saldo a favor (una sola vez)', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-hold-credito');
    await store.markHold('p1');
    const match = { id: 'm1', date: '2026-12-23', time: '19:00' };
    const creditInput = { personKey: 'r:r1', organizerUid: 'org_a', organizerName: 'Organizador A', name: 'Lucas Inventado', rosterId: 'r1', delta: 3000, reason: 'Rechazo de a confirmar (pago a crédito)', match };
    await store.rejectSelf('p1', { logOnly: true });
    assert.ok(store._load().players.p1, 'logOnly no borra');
    assert.ok(Object.values(store._load().log || {}).some((l) => l.type === 'rechazó'), 'queda el «rechazó» en el Registro');
    const first = await store.suspendRemoveWithCredit('p1', { match, creditInput, who: 'Organizador A' });
    assert.equal(first.removed, true);
    assert.equal(first.credited, 3000);
    assert.equal(store._load().players.p1, undefined);
    const credits = Object.values(store._load().credits || {});
    assert.equal(credits.length, 1);
    assert.equal(credits[0].amount, 3000);
    const second = await store.suspendRemoveWithCredit('p1', { match, creditInput, who: 'Organizador A' });
    assert.equal(second.removed, false, 'idempotente');
    assert.equal(Object.values(store._load().credits || {})[0].amount, 3000, 'nunca acredita dos veces');
  } finally { restore(); }
});

test('v314: el menú de tres puntitos ofrece «Marcar como a confirmar» y la ❌ acredita lo pagado', () => {
  const app = read('js/app.js');
  // v315: el botón pasó al menú principal del jugador, entre «Ver perfil» y «Confirmar lugar».
  assert.ok(!app.includes("{ key: 'mark-hold'"));
  const profileAt = app.indexOf('<button class="btn" id="pm-profile">Ver perfil</button>');
  const holdAt = app.indexOf('<button class="btn" id="pm-mark-hold">Marcar como a confirmar</button>');
  const spotAt = app.indexOf('id="pm-confirm-spot">Confirmar lugar');
  assert.ok(profileAt > 0 && holdAt > profileAt && spotAt > holdAt);
  assert.ok(app.includes('canAnnotate && canMarkHold(p) && !isForeignPendingSignup(p, actor().uid)'));
  assert.ok(app.includes("$('#pm-mark-hold')"));
  assert.match(app, /waiting rows|confirmTag\(p, \{ buttons: !readOnly \}\)/);
  const rej = app.slice(app.indexOf('async function rejectPendingSpot'), app.indexOf('function rejectCreditInput'));
  assert.ok(rej.includes('rejectSelf(player.id, { logOnly: true })'));
  assert.ok(rej.includes('suspendRemoveWithCredit(player.id'));
});

// ---------- 2. Borrados entre organizadores ----------
test('v314: reglas de borrado de jugadores, roster, contactos y confirmaciones', () => {
  const rules = read('firestore.rules');
  const players = rules.slice(rules.indexOf('match /players/{playerId} {'));
  const del = players.slice(players.indexOf('allow delete: if !foreignPendingSignup()'));
  const delRule = del.slice(0, del.indexOf(';') + 1);
  assert.ok(delRule.trim().startsWith('allow delete: if !foreignPendingSignup()'));
  assert.ok(delRule.includes('isAdmin()'));
  assert.ok(delRule.includes('isPlayerCreator()'), 'quien lo anotó puede borrarlo');
  const roster = rules.slice(rules.indexOf('match /roster/{rosterId} {'));
  assert.ok(!roster.includes('allow list, delete: if isActiveStaff();'), 'la ficha ya no la borra cualquier organizador');
  const rdel = roster.slice(roster.indexOf('allow delete:'), roster.indexOf(';', roster.indexOf('allow delete:')));
  assert.ok(rdel.includes('isAdmin()') && rdel.includes("holders'") && rdel.includes('isRosterCreator()'));
  const contacts = rules.slice(rules.indexOf('match /rosterContacts/{rosterId}'));
  assert.ok(contacts.slice(0, 9000).includes('!existsAfter(rosterPath(rosterId))'), 'los contactos se borran con la ficha o por su dueño');
  const conf = rules.slice(rules.indexOf('match /confirmations/{token}'));
  assert.ok(conf.slice(0, 3000).includes('allow delete: if isAdmin()'));
});

// ---------- 3. Guardar pago atómico ----------
test('v314: commitPaySave guarda saldos, pagos y payBatches juntos', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-paysave');
    const res = await store.commitPaySave({
      moves: [{ personKey: 'r:r1', organizerUid: 'org_a', organizerName: 'Organizador A', name: 'Lucas Inventado', delta: 1500, reason: 'Sobrante de pago a crédito' }],
      writes: [{ id: 'p2', kind: 'payment', input: { paid: true, cash: 8000, cashTo: 'Organizador A' } }, { id: 'pw', kind: 'awaiting', awaiting: [{ amount: 500 }] }],
      batch: { payments: [{ playerId: 'p2' }], credits: [] },
      who: 'Organizador A',
    });
    const db = store._load();
    assert.equal(Object.values(db.credits)[0].amount, 1500);
    assert.equal(Object.keys(db.creditHistory || {}).length, 1);
    assert.equal(db.players.p2.cash, 8000);
    assert.deepEqual(db.players.pw.awaiting, [{ amount: 500 }]);
    assert.ok(res.batchId && db.payBatches[res.batchId], 'queda el recuerdo payBatches');
  } finally { restore(); }
});

test('v314: si un pago es inválido, commitPaySave no deja nada a medias', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-paysave-fail');
    const before = JSON.stringify(store._load());
    await assert.rejects(store.commitPaySave({
      moves: [{ personKey: 'r:r1', organizerUid: 'org_a', delta: 1500 }],
      writes: [{ id: 'p2', kind: 'payment', input: { paid: true, cash: 8000, cashTo: 'Organizador A' } }, { id: 'p1', kind: 'payment', input: { paid: 'raro', cash: 'x', method: '??' } }],
      batch: { payments: [{ playerId: 'p2' }], credits: [] },
      who: 'Organizador A',
    }));
    assert.equal(JSON.stringify(store._load()), before, 'saldos, pagos y payBatches quedan como antes');
  } finally { restore(); }
});

test('v314: groupCreditMoves junta movimientos del mismo jugador y organizador', () => {
  const g = groupCreditMoves([
    { personKey: 'r:r1', organizerUid: 'org_a', delta: 1000 },
    { personKey: 'r:r1', organizerUid: 'org_a', delta: -400 },
    { personKey: 'r:r2', organizerUid: 'org_a', delta: 50 },
  ], 'Organizador A');
  assert.equal(g.length, 2);
  assert.equal(g[0].delta, 600);
  assert.throws(() => groupCreditMoves([{ personKey: '', organizerUid: 'org_a', delta: 1 }]));
  const app = read('js/app.js');
  assert.ok(app.includes("if (typeof app.store?.commitPaySave === 'function') return applyPaySaveAtomic(entries, moves);"));
  const fb = read('js/store.js');
  const i = fb.lastIndexOf('async commitPaySave(');
  const body = fb.slice(i, i + 4000);
  assert.ok(body.includes('writeBatch'), 'Firebase usa writeBatch');
});

// ---------- 4. Consulta pública compartida ----------
test('v314: la consulta pública de partidos compartidos exige playerVisible == true (reglas, ficha e índice)', () => {
  const rules = read('firestore.rules');
  assert.ok(rules.includes("allow list: if resource.data.viewers.hasAny(['*']) && resource.data.playerVisible == true;"));
  assert.ok(rules.includes("allow get: if resource.data.viewers.hasAny(['*']) && resource.data.get('playerVisible', true) != false;"));
  const profile = read('js/profile.js');
  const hits = profile.match(/field: 'playerVisible', op: '==', value: true/g) || [];
  assert.ok(hits.length >= 2, 'la ficha fija playerVisible en la consulta abierta y en la del enlace');
  const idx = JSON.parse(read('firestore.indexes.json'));
  const ok = idx.indexes.some((ix) => ix.collectionGroup === 'matches'
    && ix.fields.some((f) => f.fieldPath === 'viewers' && f.arrayConfig === 'CONTAINS')
    && ix.fields.some((f) => f.fieldPath === 'playerVisible'));
  assert.ok(ok, 'índice matches viewers + playerVisible');
});

// ---------- 5. playerCount ----------
test('v314: alta, baja y otras acciones mantienen playerCount exacto', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = setup('test-v314-count');
    const count = async () => Object.values(store._load().players).filter((p) => p.matchId === 'm1').length;
    const start = await count();
    const match = { id: 'm1', date: '2026-12-23', time: '19:00', capacity: 14 };
    const id = await store.addPlayer(match, { name: 'Sofía Inventada', rosterId: 'r4' }, 'Organizador A');
    assert.equal(await count(), start + 1);
    await store.markHold(id);
    assert.equal(await count(), start + 1, 'marcar a confirmar no cambia la cantidad');
    await store.deletePlayer(id);
    assert.equal(await count(), start);
    await store.promoteFromWaiting('pw');
    assert.equal(await count(), start, 'subir de la espera no cambia la cantidad');
  } finally { restore(); }
});

test('v314: en Firebase el alta y la baja del organizador escriben playerCount junto con el jugador', () => {
  const fb = read('js/store.js');
  const add = fb.slice(fb.lastIndexOf('async addPlayer(match, data, who, opts = {})'));
  assert.ok(add.slice(0, 12000).includes("batch.update(doc(this.db, 'matches', match.id), { playerCount: increment(1)"), 'el alta suma en el mismo lote');
  const del = fb.slice(fb.lastIndexOf('async deletePlayer('));
  assert.ok(del.slice(0, 6000).includes('runTransaction'), 'la baja resta en la misma transacción');
});
