// v352: con «Cancelar primero las deudas más viejas», tocar un monto vacío propone todo lo que se debe.
// Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as prices from '../js/prices.js';
import { amountOwed, debtOwedTo } from '../js/ledger.js';
import { personKeys, sharePersonKey } from '../js/roster.js';
import { isFreePlay } from '../js/payments.js';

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

test('v352: deuda vieja más el partido de hoy, en los tres campos', () => {
  const e = setup();
  for (const f of ['cash', 'transfer', 'pending']) assert.equal(e.suggest(f), 10000, f);
  const two = setup({ old: [{}, { paid: true, split: true, cash: 2000 }] });
  assert.equal(two.suggest(), 13000);
});

test('v352: deuda vieja más dos partidos del mismo día con promo', () => {
  assert.equal(setup({ today: 2 }).suggest(), 14000);
  assert.equal(setup({ today: 3 }).suggest(), 17000);
});

test('v352: respeta la Promo especial guardada y la que se está editando', () => {
  assert.equal(setup({ extras: [{ specialPrice: 3000 }] }).suggest(), 8000);
  const e = setup({ today: 2, extras: [{ specialPrice: 4000 }, {}] });
  assert.equal(e.suggest(), 14000);
  e.state.special = 2000;
  assert.equal(e.suggest(), 12000);
  e.state.special = 0;
  assert.equal(e.suggest(), 10000);
  const draft = setup();
  draft.state.special = 3500;
  assert.equal(draft.suggest(), 8500);
});

test('v352: descuenta lo escrito en otros campos, incluido el crédito', () => {
  const e = setup();
  e.form.cash.value = '3000';
  assert.equal(e.suggest('transfer'), 7000);
  e.form.fromCredit.value = '1500';
  assert.equal(e.suggest('transfer'), 5500);
  assert.equal(e.suggest('pending'), 5500);
  e.form.pending.value = '5500';
  assert.equal(e.suggest('transfer'), null);
});

test('v352: no suma partidos pagos ni de otro jugador; respeta pagos parciales y Juega gratis', () => {
  const paid = { paid: true, split: true, transfer: 4500, transferTo: 'Pablo' };
  assert.equal(setup({ today: 2, extras: [{}, paid] }).suggest(), 9500);
  const partial = { paid: true, split: true, cash: 1000, cashTo: 'Pablo' };
  assert.equal(setup({ extras: [partial] }).suggest(), 9000);
  assert.equal(setup({ today: 2, old: [{}, {}], extras: [{}, { freePlay: true, paid: true }] }).suggest(), 15000);
  const e = setup();
  e.free.checked = true;
  for (const f of ['cash', 'transfer', 'pending']) assert.equal(e.suggest(f), null);
});

test('v352: sin tildar conserva el monto sugerido de siempre', () => {
  const e = setup({ checked: false });
  assert.equal(e.suggest(), 5000);
  e.form.cash.value = '2000';
  assert.equal(e.suggest(), 5000);
  assert.equal(setup({ checked: false, today: 2 }).suggest(), 9000);
  assert.equal(setup({ checked: false, today: 2, extras: [{ specialPrice: 3000 }] }).suggest(), 8000);
  e.splitBox.checked = true; e.state.guests = ['g'];
  assert.equal(e.suggest(), 1234);
  e.oldestBox.checked = true;
  assert.equal(e.suggest(), 1234);
});

test('v352: el guardado sin cambios de v351 sigue cortando antes de escribir', () => {
  const submit = section('  const paySubmit = async (e) => {', '    const keepTransferParts =');
  assert.match(submit, /if \(unchangedSavedPayment\(\)\) \{\s*leave\(Promise\.resolve\(\)\);\s*return;\s*\}/);
});

test('v352: versión', () => {
  assert.match(read('sw.js'), /f7c-v353/);
  assert.match(app, /APP_VERSION = 'f7c-v353'/);
});
