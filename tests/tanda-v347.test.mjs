// v347: etiquetas de Promo especial y destildado desde el menú de pago. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as prices from '../js/prices.js';
import { amountOwed, organizerMatchDebt } from '../js/ledger.js';
import { paymentRecord, payBatchSnapshot } from '../js/payments.js';
import { dueRecord } from '../js/self-pay.js';
import { LocalStore, FirebaseStore } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const appSrc = read('js/app.js');
const P = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const matches = {
  m19: { date: '2027-01-03', time: '19:00', price: 5000, viewers: ['*'], adders: ['*'] },
  m20: { date: '2027-01-03', time: '20:00', price: 5000, viewers: ['*'], adders: ['*'] },
};

function section(start, end) {
  const a = appSrc.indexOf(start);
  assert.ok(a >= 0, start);
  const b = appSrc.indexOf(end, a + start.length);
  assert.ok(b >= 0, end);
  return appSrc.slice(a, b);
}

function paidFields(paid) {
  return paid ? { paid: true, split: true, cash: 1000, cashTo: 'Pablo' } : {};
}

function fixture(paid) {
  return {
    m: matches,
    p: {
      p19: { matchId: 'm19', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false,
        addedByUid: 'org1', addedBy: 'Pablo', viewers: ['*'], adders: ['*'],
        specialPrice: 2000, dueAmount: 2000, duePromo: 'Promo especial', ...paidFields(paid) },
      p20: { matchId: 'm20', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false,
        addedByUid: 'org1', addedBy: 'Pablo', viewers: ['*'], adders: ['*'],
        specialPrice: 3000, dueAmount: 3000, duePromo: 'Promo especial' },
    },
  };
}

function localStore(data) {
  const map = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
  const store = new LocalStore();
  store.actor = { uid: 'org1', name: 'Pablo', role: 'admin' };
  const db = store._load();
  db.settings = { prices: P };
  db.matches = structuredClone(data.m);
  db.players = structuredClone(data.p);
  store._save(db);
  return {
    store,
    rows: () => Object.entries(store._load().players).map(([id, p]) => ({ id, ...p })),
    restore: () => { globalThis.localStorage = prev; },
  };
}

function firebaseStore(data) {
  const db = { players: structuredClone(data.p), payBatches: {} };
  const store = Object.create(FirebaseStore.prototype);
  store.db = {};
  store.actor = { uid: 'org1', name: 'Pablo', role: 'admin' };
  store.state = {
    players: Object.entries(data.p).map(([id, p]) => ({ id, ...structuredClone(p) })),
    matches: Object.entries(data.m).map(([id, m]) => ({ id, ...m })),
    roster: [], prices: P, payBatches: [], venues: [],
  };
  const writes = [];
  const write = (ref, patch, merge = true) => {
    db[ref.col] ||= {};
    db[ref.col][ref.id] = merge ? { ...db[ref.col][ref.id], ...patch } : { ...patch };
    writes.push({ col: ref.col, id: ref.id, keys: Object.keys(patch) });
  };
  store.fs = {
    doc: (_, col, id) => ({ col, id }),
    updateDoc: async (ref, patch) => { write(ref, patch); store.state.players = Object.entries(db.players).map(([id, p]) => ({ id, ...p })); },
    writeBatch: () => {
      const ops = [];
      return {
        update: (ref, patch) => ops.push(() => write(ref, patch)),
        set: (ref, patch) => ops.push(() => write(ref, patch, false)),
        delete: (ref) => ops.push(() => { delete db[ref.col][ref.id]; }),
        commit: async () => {
          ops.forEach((op) => op());
          store.state.players = Object.entries(db.players).map(([id, p]) => ({ id, ...p }));
        },
      };
    },
  };
  store._appendLogs = async () => {};
  store._putPayBatches = (list) => { store.state.payBatches = list; };
  return {
    store, writes, db,
    rows: () => Object.entries(db.players).map(([id, p]) => ({ id, ...p })),
    restore() {},
  };
}

async function submitUnticked(env, id, { cash = 0, otherEntries = false } = {}) {
  const rows = env.rows();
  const p = rows.find((r) => r.id === id);
  const errs = { textContent: '' };
  const app = { store: env.store, players: rows, roster: [], matches: Object.entries(matches).map(([k, m]) => ({ id: k, ...m })), who: 'Pablo' };
  const jobs = [];
  const money = (v) => ({ value: String(v ?? '') });
  const form = { cash: money(cash), transfer: money(0), pending: money(0), fromCredit: money(0), cashTo: money('Pablo'), transferTo: money(''), pendingTo: money(''), creditTo: null };
  const ctx = {
    app, p, form, console,
    paymentRecord, payBatchSnapshot,
    specialPriceOf: prices.specialPriceOf,
    specialBox: { checked: false }, specialInput: { value: '' },
    parsePriceInput: prices.parsePriceInput,
    readMoney: (v) => ({ ok: true, amount: Number(v) || 0 }),
    parts: { transfer: 0 }, awaitingItems: () => [],
    knownMatches: () => app.matches,
    delta: 0, creditDelta: () => 0,
    roundMoney: (n) => Math.round(Number(n) * 100) / 100,
    loggedInStaffName: () => 'Pablo', unchangedSavedPayment: () => false,
  };
  const placeholder = (sel) => { assert.equal(sel, '#pay-err'); return errs; };
  Object.defineProperty(ctx, '$', { value: placeholder });
  ctx.run = (job) => { jobs.push(Promise.resolve(job)); return job; };
  ctx.leave = (job) => job;
  const save = section('/** Un Guardar: los pagos y el saldo', '/** uid y nombre canónico');
  const reader = section('  const readSpecial = () => {', '  const draftSpecialValue = () => {');
  const submit = section('  const paySubmit = async (e) => {', '    if (bothOn()) {');
  const body = submit.slice(submit.indexOf('    const cash = readMoney(form.cash.value);'));
  vm.createContext(ctx);
  const fn = vm.runInContext(save + '\n' + reader + '\n(async (entries, p) => {\n' + body + '\nreturn finishPay(entries, [], "ok");\n})', ctx);
  const target = otherEntries ? rows.find((r) => r.id !== id) : p;
  const entries = cash > 0 ? [{ id: target.id, input: { paid: true, split: true, freePlay: false, cash, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: 'Pablo' } }] : [];
  await fn(entries, p);
  await Promise.all(jobs);
  assert.equal(errs.textContent, '');
}

for (const kind of ['local', 'firebase']) {
  for (const cash of [0, 1000]) {
    test('v347: destildar Promo especial y Guardar borra specialPrice (' + kind + ', pago ' + cash + ')', async () => {
      const data = fixture(cash > 0);
      const env = kind === 'local' ? localStore(data) : firebaseStore(data);
      try {
        await submitUnticked(env, 'p19', { cash });
        let rows = env.rows();
        assert.equal(rows.find((r) => r.id === 'p19').specialPrice, null);
        assert.equal(rows.find((r) => r.id === 'p19').dueAmount, 5000);
        assert.equal(rows.find((r) => r.id === 'p19').duePromo, '');
        assert.equal(rows.find((r) => r.id === 'p20').specialPrice, 3000);

        await submitUnticked(env, 'p20');
        rows = env.rows();
        const ms = Object.entries(matches).map(([id, m]) => ({ id, ...m }));
        for (const r of rows) {
          assert.equal(r.specialPrice, null);
          const promo = prices.promoForPlayer({ player: r, players: rows, matches: ms, prices: P });
          assert.ok(!promo.special);
          assert.equal(promo.total, 9000);
          assert.equal(promo.share, 4500);
          assert.deepEqual(dueRecord({ player: r, players: rows, matches: ms, prices: P }), { dueAmount: r.dueAmount, duePromo: r.duePromo });
          assert.equal(r.dueAmount, 4500);
          assert.equal(r.duePromo, 'Promo 2x9000');
        }
        const first = rows.find((r) => r.id === 'p19');
        if (cash) assert.equal(first.cash, cash);
        assert.equal(amountOwed(first, { players: rows, matches: ms, prices: P }), 4500 - cash);
        const debt = organizerMatchDebt({ match: ms[0], players: rows, matches: ms, prices: P, organizer: { uid: 'org1', name: 'Pablo' } });
        assert.equal(debt.total, 4500 - cash);
      } finally { env.restore(); }
    });
  }
}

test('v347: destildar guarda aunque el pago se aplique a otro partido', async () => {
  const env = firebaseStore(fixture(false));
  await submitUnticked(env, 'p19', { cash: 1000, otherEntries: true });
  const rows = env.rows();
  assert.equal(rows.find((r) => r.id === 'p19').specialPrice, null);
  assert.equal(rows.find((r) => r.id === 'p20').specialPrice, 3000);
});

function renderContext(env) {
  const players = env.rows();
  const ms = Object.entries(matches).map(([id, m]) => ({ id, ...m }));
  const app = { players, roster: [], matches: ms, oweOpen: new Set(['m19']) };
  const esc = (v) => String(v ?? '');
  const ctx = {
    app, prices, organizerMatchDebt,
    actor: () => ({ uid: 'org1', name: 'Pablo' }),
    knownMatches: () => ms, livePrices: () => P, rosterGate: () => ({}),
    oweRowsOrdered: (rows) => rows,
    oweName: (p) => p.name, suspendedName: (_, n) => n, suspendedClass: () => '',
    paymentParts: () => ({ pending: 0 }), esc, formatARS: (n) => '$' + n,
    promoOf: (p) => prices.promoForPlayer({ player: p, players, matches: ms, roster: [], prices: P }),
    weekdayOf: () => 0, capOf: (m) => m.capacity || 14, playersOf: (id) => players.filter((p) => p.matchId === id),
    waitingOf: () => [], relativeLabel: () => 'Hoy', shortHour: (t) => t, clockTime: (t) => t,
    priceOfMatch: () => 5000, courtMark: () => '', matchOrganizersLineHtml: () => '',
    DIAS_CORTOS: [], MESES_CORTOS: [], placeOf: () => 'Cancha ficticia', weekdayDate: (d) => d,
    hasSpecialPromo: prices.hasSpecialPromo, specialPriceOf: prices.specialPriceOf,
    isFreePlay: () => false, givenName: (p) => p.name, shownName: (p) => p.name,
  };
  vm.createContext(ctx);
  return ctx;
}

test('v347: la lista de partidos no muestra Promo especial; la ficha y Caja la conservan', () => {
  const env = firebaseStore(fixture(false));
  let ctx = renderContext(env);
  vm.runInContext(
    (appSrc.includes('function matchSpecialTagsHtml(m) {') ? section('function matchSpecialTagsHtml(m) {', 'function sortedMatches()') : '')
    + section('function oweBox(m) {', '/** v253: el «Cargando…»')
    + section('function promoBadgeHtml(promo) {', 'function sortedMatches()').replace(appSrc.includes('function matchSpecialTagsHtml(m) {') ? section('function matchSpecialTagsHtml(m) {', 'function sortedMatches()') : '', ''),
    ctx);
  const card = ctx.matchCard(env.store.state.matches[0], { fullDate: false });
  // v349: «Faltan pagar (que anoté yo)» vuelve a mostrar la Promo especial debajo del nombre.
  const listPart = card.slice(0, card.indexOf('owe-box'));
  assert.doesNotMatch(listPart, /Promo especial|special-badge/);
  assert.match(card, /Faltan pagar/);
  assert.match(card, /2000/);
  assert.match(card.slice(card.indexOf('owe-box')), /owe-detail"><span class="promo-badge special-badge">Promo especial · \$/);

  const p = ctx.app.players[0];
  assert.match(ctx.promoBadge(p), /Promo especial/);
  assert.match(ctx.promoBadgeHtml(ctx.promoOf(p)), /special-badge/);
  const lines = appSrc.split(String.fromCharCode(10)).filter((l) => l.includes('played-promo'));
  assert.equal(lines.length, 2);
  for (const l of lines) assert.match(l, /special-badge/);

  for (const r of Object.values(env.db.players)) r.specialPrice = null;
  ctx = renderContext(env);
  vm.runInContext(section('function oweBox(m) {', '/** v253: el «Cargando…»'), ctx);
  const normal = ctx.oweBox(env.store.state.matches[0]);
  assert.match(normal, /Promo 2 partidos por/);
  assert.doesNotMatch(normal, /special-badge/);
});

test('v347: versión', () => {
  assert.match(read('sw.js'), /f7c-v351/);
  assert.match(appSrc, /APP_VERSION = 'f7c-v351'/);
});
