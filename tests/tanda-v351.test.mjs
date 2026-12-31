// v351: sin detalle del día en la tarjeta; un pago ya guardado no se vuelve a repartir.
// Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as prices from '../js/prices.js';
import { paymentParts, splitKeptNew, buildReceiptParts } from '../js/payments.js';
import { planRows } from '../js/settle.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
function section(start, end) {
  const a = app.indexOf(start);
  assert.ok(a >= 0, start);
  const b = app.indexOf(end, a + start.length);
  assert.ok(b > a, end);
  return app.slice(a, b);
}
const P = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const matches = [
  { id: 'm19', date: '2027-01-03', time: '19:00', price: 5000 },
  { id: 'm20', date: '2027-01-03', time: '20:00', price: 5000 },
];
const paid = (n, extra = {}) => ({ paid: true, split: true, cash: 0, transfer: n, transferTo: 'Pablo', ...extra });
const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;

function setup({ special = false, saved = true, which = 1, extra = [{}, {}] } = {}) {
  const amounts = special ? [4000, 5000] : [4500, 4500];
  const players = matches.map((m, i) => ({
    id: 'p' + i, matchId: m.id, matchDate: m.date, name: 'Tomás Rivas', rosterId: 'r_tomas', waiting: false,
    addedBy: 'Pablo', ...(special && i === 0 ? { specialPrice: 4000 } : {}),
    ...(saved ? paid(amounts[i]) : { paid: false }), ...extra[i],
  }));
  const p = players[which];
  const m = matches[which];
  const parts = paymentParts(p);
  const field = (v = '') => ({ value: String(v) });
  const form = {
    cash: field(parts.cash || ''), transfer: field(parts.transfer || ''), pending: field(parts.pending || ''),
    fromCredit: field(parts.credit || ''), cashTo: field('Pablo'), transferTo: field('Pablo'), pendingTo: field('Pablo'),
  };
  const state = { special: prices.specialPriceOf(p) };
  const box = { hidden: true, innerHTML: '' };
  const free = { checked: false };
  const oldestBox = { checked: false }, splitBox = { checked: false };
  const effectivePlayer = () => ({ ...p, specialPrice: state.special });
  const ctx = {
    app: { players }, p, m, parts, form, oldestBox, splitBox, roundMoney,
    readMoney: (v) => ({ ok: true, amount: Number(v) || 0 }),
    effectivePlayer,
    effectivePromo: () => prices.promoForPlayer({
      player: effectivePlayer(), players: players.map((x) => x.id === p.id ? effectivePlayer() : x),
      matches, roster: [], prices: P,
    }),
    livePrices: () => P, matchPriceForPlayer: prices.matchPriceForPlayer,
    splitPaymentAcross: prices.splitPaymentAcross, specialPriceOf: prices.specialPriceOf,
    readSpecial: () => ({ ok: true, value: state.special }),
    $: (sel) => sel === '#pay-promo-split' ? box : sel === '#pay-free' ? free : null,
    olderDebts: () => [], planRows, paymentParts, splitKeptNew,
    sameCollector: (a, b) => a === b,
    receiptParts: (args) => buildReceiptParts(args, { uid: 'u', name: 'Pablo' }, (name) => ({ uid: 'u', name }), roundMoney),
    esc: String, formatARS: (n) => '$' + Number(n), fmtWhen: (match) => match.time,
  };
  vm.createContext(ctx);
  const start = app.indexOf('  // v351: al abrir un pago ya guardado');
  assert.ok(start >= 0);
  const end = app.indexOf('  // v300e: el saldo a favor de un sobrante', start);
  vm.runInContext(app.slice(start, end) + '\nglobalThis.api = { paymentPlan, paintPromoSplit, unchangedSavedPayment };', ctx);
  const submitStart = app.indexOf('  const paySubmit = async (e) => {');
  const sub = app.slice(app.indexOf('    const cash = readMoney(form.cash.value);', submitStart), app.indexOf('    const keepTransferParts =', submitStart));
  let closed = 0;
  ctx.leave = () => { closed++; };
  ctx.freeBox = free;
  const submit = vm.runInContext('(() => { ' + sub + '\nreturn "continue"; })', Object.assign(ctx, {}));
  return {
    players, p, form, state, ctx, oldestBox, splitBox,
    plan: () => Array.from(ctx.api.paymentPlan(), (r) => ({
      time: r.match.time,
      amount: roundMoney((r.applied?.used || []).reduce((s, x) => s + x.amount, 0) + (r.pendingTransfer || 0) + (r.fromCredit || 0)),
      extra: (r.applied?.credits || []).reduce((s, x) => s + x.amount, 0),
      pending: r.pendingTransfer || 0,
    })),
    preview: () => { ctx.api.paintPromoSplit(); return box.innerHTML; },
    unchanged: () => ctx.api.unchangedSavedPayment(),
    closed: () => closed,
    submit,
    set: (name, value) => { form[name].value = String(value); },
  };
}
const amounts = (env) => env.plan().map((r) => [r.time, r.amount]);

for (const special of [true, false]) {
  const name = special ? 'Promo especial' : 'Promo 2 partidos';
  const expected = special ? [4000, 5000] : [4500, 4500];
  const shown = (values) => values.map((v, i) => '<li><span>' + matches[i].time + '</span><b>$' + v + '</b></li>').join('');

  test('v351 ' + name + ': un pago nuevo se reparte como antes', () => {
    for (const which of [0, 1]) {
      const env = setup({ special, saved: false, which });
      env.set('transfer', 9000);
      assert.deepEqual(amounts(env), [['19:00', expected[0]], ['20:00', expected[1]]]);
      const html = env.preview();
      assert.ok(html.includes(shown(expected)), html);
      if (special) {
        assert.match(html, /Se reparte entre estos partidos\./);
        assert.doesNotMatch(html, /partes iguales|El peso que sobra/);
      } else assert.match(html, /Se reparte en partes iguales entre estos partidos\./);
      assert.equal(env.unchanged(), false);
      assert.equal(env.submit(), 'continue');
    }
  });

  test('v351 ' + name + ': abrir un pago guardado muestra lo guardado y Guardar sin cambios no escribe', () => {
    for (const which of [0, 1]) {
      const env = setup({ special, saved: true, which });
      const before = structuredClone(env.players);
      assert.equal(env.unchanged(), true);
      assert.deepEqual(amounts(env), [[matches[which].time, expected[which]]]);
      const html = env.preview();
      assert.match(html, /Pagos guardados de este día/);
      assert.ok(html.includes(shown(expected)), html);
      env.submit();
      assert.equal(env.closed(), 1);
      assert.deepEqual(env.players, before);
    }
  });

  test('v351 ' + name + ': corregir el pago o quién lo cobró cambia solo este partido', () => {
    for (const which of [0, 1]) {
      const env = setup({ special, saved: true, which });
      env.form.transferTo.value = 'Rita';
      assert.equal(env.unchanged(), false);
      assert.deepEqual(amounts(env), [[matches[which].time, expected[which]]]);
      assert.match(env.preview(), /Este cambio se guarda solo en este partido/);

      env.set('transfer', 3000);
      assert.deepEqual(amounts(env), [[matches[which].time, 3000]]);
      assert.equal(env.submit(), 'continue');

      env.set('transfer', 9000);
      assert.deepEqual(amounts(env), [['19:00', expected[0]], ['20:00', expected[1]]]);
    }
  });

  test('v351 ' + name + ': Transfiere después guardado tampoco se vuelve a repartir', () => {
    const pending = { paid: false, split: true, cash: 0, transfer: 0, pendingTransfer: 2000, pendingTo: 'Pablo' };
    const env = setup({ special, saved: true, which: 1, extra: [{}, pending] });
    assert.equal(env.unchanged(), true);
    assert.deepEqual(env.plan().map((r) => [r.time, r.pending]), [['20:00', 2000]]);
    assert.ok(env.preview().includes(shown([expected[0], 2000])));
  });
}

test('v351: cambiar la Promo especial sin tocar el pago sí guarda el cambio', () => {
  const env = setup({ special: true, saved: true, which: 0 });
  env.state.special = 3500;
  assert.equal(env.unchanged(), false);
  assert.equal(env.submit(), 'continue');
  assert.deepEqual(env.plan().map((r) => [r.time, r.amount, r.extra]), [['19:00', 3500, 500]]);
});

test('v351: un partido solo conserva su pago', () => {
  const env = setup({ special: false, saved: true, which: 0 });
  env.players.pop();
  env.ctx.effectivePromo = () => null;
  assert.equal(env.unchanged(), false);
  assert.deepEqual(amounts(env), [['19:00', 4500]]);
});

test('v351: el reparto impar de precios iguales conserva su aviso', () => {
  const env = setup({ special: false, saved: false, which: 0 });
  env.set('transfer', 7001);
  assert.deepEqual(amounts(env), [['19:00', 3501], ['20:00', 3500]]);
  assert.match(env.preview(), /Se reparte en partes iguales entre estos partidos\..*El peso que sobra queda en el primer partido\./);
});

test('v351: no queda el detalle del día en ninguna parte de la app ni de Autoservicio', () => {
  for (const file of ['js/app.js', 'styles.css', 'js/self-pay.js', 'autoservicio/index.html', 'index.html']) {
    assert.doesNotMatch(read(file), /specialSlotExtra|special-breakdown|special-full/, file);
  }
  const render = app.slice(app.indexOf('function renderMatch(id) {'), app.indexOf('function ', app.indexOf('function renderMatch(id) {') + 10));
  assert.match(render, /payMarkup\(p\)\}\s*\$\{promoBadge\(p\)\}\s*<\/div>/);
});

test('v351: versión', () => {
  assert.match(read('sw.js'), /f7c-v351/);
  assert.match(app, /APP_VERSION = 'f7c-v351'/);
});
