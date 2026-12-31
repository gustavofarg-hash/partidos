// v353: las deudas anteriores se piden después del primer dibujo y la pantalla se actualiza sola.
// Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as prices from '../js/prices.js';
import { amountOwed, debtOwedTo, previousDebtIndex, previousDebtFor } from '../js/ledger.js';
import { numericDate, shortHour } from '../js/dates.js';
import { personKeys, sharePersonKey } from '../js/roster.js';
import { isFreePlay, settleOldestDebts, formatARS } from '../js/payments.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
function section(start, end) {
  const a = app.indexOf(start);
  assert.ok(a >= 0, start);
  const b = app.indexOf(end, a + start.length);
  assert.ok(b >= 0, end);
  return app.slice(a, b);
}
const P = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };

function setup({ today = 1, old = [{}], extras = [{}, {}], checked = true } = {}) {
  const matches = [];
  const players = [];
  const add = (id, date, time, extra = {}, other = {}) => {
    matches.push({ id: 'm' + id, date, time, price: 5000 });
    players.push({
      id, matchId: 'm' + id, matchDate: date, name: 'Tomás Rivas', rosterId: 'r_tomas',
      addedBy: 'Pablo', signedUpWithName: 'Pablo', waiting: false, paid: false, ...other, ...extra,
    });
  };
  old.forEach((x, i) => add('old' + i, '2026-12-' + String(27 + i), '20:00', x));
  for (let i = 0; i < today; i++) add('today' + i, '2026-12-31', String(19 + i) + ':00', extras[i] || {});
  add('stranger', '2026-12-26', '20:00', { name: 'Bruno Ledesma', rosterId: 'r_bruno' });
  const p = players.find((x) => x.id === 'today0');
  const m = matches.find((x) => x.id === p.matchId);
  const form = { cash: { value: '' }, transfer: { value: '' }, pending: { value: '' }, fromCredit: { value: '' } };
  const free = { checked: false };
  const state = { special: prices.specialPriceOf(p), guests: [] };
  const oldestBox = { checked };
  const splitBox = { checked: false };
  const effectivePlayer = () => ({ ...p, freePlay: free.checked, specialPrice: state.special });
  const ctx = {
    app: { players, roster: [], matches }, p, m, form, oldestBox, splitBox,
    $: (sel) => sel === '#pay-free' ? free : null,
    readMoney: (v) => ({ ok: true, amount: Number(v) || 0 }),
    roundMoney: (n) => Math.round((Number(n) || 0) * 100) / 100,
    guestsOf: () => state.guests, guestSplitDefault: () => 1234,
    livePrices: () => P, knownMatches: () => matches, rosterGate: () => ({}),
    actor: () => ({ uid: 'u', name: 'Pablo' }), compensatedDateSet: () => new Set(),
    amountOwed, debtOwedTo, personKeys, sharePersonKey, numericDate: String, shortHour: String,
    isFreePlay, specialPriceOf: prices.specialPriceOf, matchPriceForPlayer: prices.matchPriceForPlayer,
    effectivePlayer,
    effectivePlayers: () => players.map((x) => x.id === p.id ? effectivePlayer() : x),
  };
  ctx.effectivePromo = () => prices.promoForPlayer({ player: effectivePlayer(), players: ctx.effectivePlayers(), roster: [], matches, prices: P });
  vm.createContext(ctx);
  vm.runInContext(
    section('  const suggestedAmount = (input) => {', '  // v351: al abrir un pago ya guardado')
    + section('  const debtsOf = ', '  const oldestPlan = ')
    + '\nglobalThis.suggest = suggestedAmount;', ctx);
  return {
    ctx, form, free, state, oldestBox, splitBox, players, p,
    suggest: (name = 'transfer') => ctx.suggest(form[name]),
  };
}


function delayed(sheetOpen = false, name = 'match') {
  const e = setup({ extras: [{}], checked: false });
  const { ctx } = e;
  const allPlayers = e.players.slice();
  const todayPlayer = e.p;
  const match = ctx.m;
  const frames = [], timers = [], requests = [];
  let current = { name, id: match.id };
  let card = '';
  const initialMatches = ctx.app.matches.slice();
  const store = {
    mode: 'firebase', _lazyWanted: new Set(),
    ensureData(kind) { if (!this._lazyWanted.has(kind)) requests.push(kind); this._lazyWanted.add(kind); },
  };
  const state = ctx.app;
  Object.assign(state, {
    matches: state.matches.filter(m => m.date >= '2026-12-31'),
    history: [], players: [todayPlayer], session: { user: { uid: 'u' } }, store, guestPlayer: false,
  });
  const oldestLine = { hidden: true };
  const preview = { hidden: true, innerHTML: '' };
  const hint = { textContent: '' };
  const oldFind = ctx.$;
  ctx.$ = sel => sel === '#slots' ? {} : sel === '#pay-form' ? (sheet.open ? e.form : null)
    : sel === '#pay-oldest-preview' ? preview : oldFind(sel);
  e.form.isConnected = true;
  e.form.querySelector = sel => sel === '#pay-credit-hint' ? hint : null;
  e.form.cashTo = { value: 'Pablo' };
  e.form.transferTo = { value: 'Pablo' };
  e.form.pendingTo = { value: 'Pablo' };
  const sheet = {
    open: sheetOpen, nodes: [],
    querySelector() { return this.open ? e.form : null; },
    querySelectorAll() { return this.nodes; },
  };
  const document = { activeElement: null };
  Object.assign(ctx, {
    sheet, document, oldestLine, paySaving: false, pendingRender: false, changed: true,
    route: () => current,
    knownMatches: () => [...state.matches, ...state.history],
    staffActor: () => ({ uid: 'u', name: 'Pablo' }),
    previousDebtIndex, previousDebtFor, settleOldestDebts, formatARS, numericDate, shortHour,
    esc: v => String(v), bothOn: () => false,
    creditBalance: () => 0, creditKeyFor: () => 'k', loggedInStaffName: () => 'Pablo',
    paintStatus() {}, paintSelect() {}, paintPrices() {},
    leftoverNotes() { return []; },
    paintGuestSplit() {}, paintPromoSplit() {}, paintOverpay() {},
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    setTimeout(fn) { timers.push({ fn, done: false }); return timers.length; },
    clearTimeout(id) { if (timers[id - 1]) timers[id - 1].done = true; },
    console,
  });
  const tail = section('    if (!changed) return;\n    if (sheet.open && app.refreshPaySheet) app.refreshPaySheet();\n    if (sheet.open && app.refreshSwapSheet)', '    fixOverflow();\n    armReminderTimer();\n  };');
  vm.runInContext([
    section('function routeNeedsDebtData(name) {', 'function addedPlayerRow(id) {'),
    app.slice(app.indexOf('function previousDebtIndexFor(match) {'), app.indexOf('function playerPanelPieces(')),
    section('  app.refreshPaySheet = () => {', '  const caretAtEnd = '),
    section('  const oldestPlan = ', '  // v320: «Cancelar primero las deudas más viejas»'),
    'const refreshPayHints = () => { paintGuestSplit(); paintOldest(); paintPromoSplit(); paintOverpay(); };',
    section('  // v353: si las deudas anteriores llegan con la hoja de pago abierta', "  const freeBox = $('#pay-free');"),
    'function render() { setCard(previousDebtCardHtml(p, previousDebtIndexFor(m))); scheduleDeferredDebtData(route()); }',
    'function changedData() {\n' + tail + '\n}',
    'globalThis.api = { render, changedData, schedule: scheduleDeferredDebtData };',
  ].join('\n'), Object.assign(ctx, { setCard(v) { card = v; } }));
  return {
    ...e, state, store, requests, oldestLine, preview, sheet, document, card: () => card,
    setRoute(n) { current = { name: n, id: match.id }; },
    render: () => ctx.api.render(),
    paint() {
      for (let i = 0; i < 2; i++) for (const f of frames.splice(0)) f();
      for (const t of timers.splice(1)) if (!t.done) { t.done = true; t.fn(); }
      for (const f of frames.splice(0)) f();
    },
    fallback() { for (const t of timers.splice(0)) if (!t.done) { t.done = true; t.fn(); } },
    deliver() {
      state.history = initialMatches.filter(m => m.date < '2026-12-31');
      state.players = allPlayers;
      ctx.api.changedData();
    },
  };
}

test('v353: el primer dibujo no espera las deudas anteriores; se piden una sola vez después', () => {
  for (const name of ['match', 'roster']) {
    const e = delayed(false, name);
    e.render(); e.render();
    assert.deepEqual(e.requests, [], name + ': todavía no pide nada');
    e.paint();
    assert.deepEqual(e.requests, ['history']);
    e.render(); e.fallback();
    assert.deepEqual(e.requests, ['history']);
  }
  assert.match(section('function render() {', 'function routeNeedsDebtData(name) {'), /else renderHome[\s\S]*scheduleDeferredDebtData\(r\);/);
});

test('v353: si la página pasa a segundo plano, la carga igual arranca con el respaldo', () => {
  const e = delayed();
  e.render();
  e.fallback();
  assert.deepEqual(e.requests, ['history']);
});

test('v353: Próximos conserva su arranque y los invitados no piden el historial', () => {
  const home = delayed(false, 'home');
  home.render(); home.paint(); home.fallback();
  assert.deepEqual(home.requests, []);
  const guest = delayed();
  guest.state.guestPlayer = true;
  guest.render(); guest.paint(); guest.fallback();
  assert.deepEqual(guest.requests, []);
  const left = delayed();
  left.render();
  left.setRoute('home');
  left.paint(); left.fallback();
  assert.deepEqual(left.requests, []);
  left.setRoute('match');
  left.render(); left.paint();
  assert.deepEqual(left.requests, ['history']);
});

test('v353: si los datos llegan después, la tarjeta muestra la deuda sin recargar', () => {
  const e = delayed();
  e.render();
  assert.equal(e.card(), '');
  e.paint();
  e.deliver();
  assert.match(e.card(), /Debe en total: \$5\.000/);
  assert.match(e.card(), /27\/12\/2026 · 20hs · \$5\.000/);
});

test('v353: la hoja de pago abierta muestra la casilla y conserva lo escrito', () => {
  const e = delayed(true);
  e.render(); e.paint();
  assert.equal(e.oldestLine.hidden, true);
  e.form.cash.value = '1200';
  e.form.transfer.value = '800';
  e.form.fromCredit.value = '300';
  e.document.activeElement = e.form.transfer;
  e.deliver();
  assert.equal(e.oldestLine.hidden, false);
  assert.equal(e.oldestBox.checked, false);
  assert.equal(e.form.cash.value, '1200');
  assert.equal(e.form.transfer.value, '800');
  assert.equal(e.form.fromCredit.value, '300');
  assert.equal(e.document.activeElement, e.form.transfer);
  assert.equal(e.ctx.pendingRender, true);
  e.oldestBox.checked = true;
  assert.equal(e.suggest(), 10000 - 1200 - 300);
  e.state.players = [...e.state.players];
  e.ctx.api.changedData();
  assert.equal(e.oldestBox.checked, true);
  assert.equal(e.preview.hidden, false);
  assert.match(e.preview.innerHTML, /27\/12\/2026/);
  assert.equal(e.form.cash.value, '1200');
});

test('v353: el menú del jugador y el formulario de crédito abiertos también se actualizan', () => {
  const e = delayed(true);
  let calls = 0;
  e.sheet.nodes = [{ refreshDebtData() { calls++; } }, { refreshDebtData() { calls++; } }];
  e.deliver();
  assert.equal(calls, 2);
});

test('v353: versión', () => {
  assert.ok(app.includes("const APP_VERSION = 'f7c-v353';"));
  assert.ok(read('sw.js').includes('f7c-v353'));
});
