// v346: botones danger legibles en tema claro (incluso con el teléfono en oscuro) y «Promo especial».
// Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as pricesMod from '../js/prices.js';
import { amountOwed, organizerMatchDebt, playerDebt } from '../js/ledger.js';
import { dueRecord, selfPayLines } from '../js/self-pay.js';
import { paymentRecord } from '../js/payments.js';
import { monthPlayedStats } from '../js/profile.js';
import { playerOrganizerMonthDetails } from '../js/stats.js';
import { LocalStore } from '../js/store.js';

const {
  promoForPlayer, allocateGuestPromo, guestPromoCap,
  promoRefundAfterFree, promoSettleLeaving,
  specialPriceOf, hasSpecialPromo, matchPriceForPlayer,
} = pricesMod;

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');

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

test('v346: versión y regla CSS de botones danger en tema claro', () => {
  assert.match(read('sw.js'), /f7c-v350/);
  assert.match(app, /APP_VERSION = 'f7c-v350'/);
  assert.match(css, /html:root:not\(\.dark\) \.btn\.danger:not\(\.solid\)\s*\{[^}]*background:\s*#fff6f6;[^}]*color:\s*var\(--danger\)/);
  assert.match(css, /--special:\s*#ff8a00;/);
});

test('v346: Promo especial en un solo partido cambia el precio debido, deuda y Autoservicio', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const m1 = { id: 'm1', date: '2027-01-03', time: '19:00', price: 5000, viewers: ['*'], adders: ['*'] };
  const p = { id: 'p1', matchId: 'm1', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, specialPrice: 2000, addedByUid: 'org1', addedBy: 'Pablo' };
  assert.equal(specialPriceOf(p), 2000);
  assert.equal(hasSpecialPromo(p), true);
  assert.equal(matchPriceForPlayer(p, m1, prices), 2000);

  const promo = promoForPlayer({ player: p, players: [p], matches: [m1], prices });
  assert.equal(promo.special, true);
  assert.equal(promo.ownSpecial, true);
  assert.equal(promo.share, 2000);
  assert.equal(promo.total, 2000);
  assert.equal(promo.label, 'Promo especial · $2.000');

  assert.equal(amountOwed(p, { players: [p], matches: [m1], prices }), 2000);
  const debt = organizerMatchDebt({ match: m1, players: [p], matches: [m1], prices, organizer: { uid: 'org1', name: 'Pablo' } });
  assert.equal(debt.total, 2000);

  const due = dueRecord({ player: p, players: [p], matches: [m1], prices });
  assert.deepEqual(due, { dueAmount: 2000, duePromo: 'Promo especial' });

  // Autoservicio: con Pendiente de pago y Promo -> monto + cartel naranja
  const withBoth = selfPayLines({ ...p, ...due }, m1, { pending: true, promo: true });
  assert.equal(withBoth.length, 2);
  assert.equal(withBoth[0].text, 'Pendiente de pago $2.000');
  assert.equal(withBoth[1].cls, 'promo special-self');
  assert.equal(withBoth[1].text, 'Promo especial');

  // Autoservicio: solo Pendiente de pago (sin Promo) -> monto sin cartel
  const onlyPending = selfPayLines({ ...p, ...due }, m1, { pending: true, promo: false });
  assert.equal(onlyPending.length, 1);
  assert.equal(onlyPending[0].text, 'Pendiente de pago $2.000');
});

test('v346: dos partidos el mismo día con Promo especial: anula la promo normal y suma cada partido', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const m19 = { id: 'm19', date: '2027-01-03', time: '19:00', price: 5000, viewers: ['*'], adders: ['*'] };
  const m20 = { id: 'm20', date: '2027-01-03', time: '20:00', price: 5000, viewers: ['*'], adders: ['*'] };

  // Caso A: uno con Promo especial ($2.000) y el otro sin ($5.000) -> $7.000 total (no $9.000 ni $4.500)
  const p19 = { id: 'p19', matchId: 'm19', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, specialPrice: 2000 };
  const p20 = { id: 'p20', matchId: 'm20', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false };
  const players = [p19, p20];
  const pr19 = promoForPlayer({ player: p19, players, matches: [m19, m20], prices });
  const pr20 = promoForPlayer({ player: p20, players, matches: [m19, m20], prices });
  assert.equal(pr19.special, true);
  assert.equal(pr19.ownSpecial, true);
  assert.equal(pr19.share, 2000);
  assert.equal(pr19.total, 7000);
  assert.deepEqual(pr19.shares, [2000, 5000]);

  assert.equal(pr20.special, true);
  assert.equal(pr20.ownSpecial, false);
  assert.equal(pr20.share, 5000);
  assert.equal(pr20.total, 7000);
  assert.equal(amountOwed(p19, { players, matches: [m19, m20], prices }), 2000);
  assert.equal(amountOwed(p20, { players, matches: [m19, m20], prices }), 5000);
  assert.deepEqual(dueRecord({ player: p20, players, matches: [m19, m20], prices }), { dueAmount: 5000, duePromo: '' });

  // Caso B: ambos con Promo especial ($2.000 y $3.000) -> $5.000 total
  const p20s = { ...p20, specialPrice: 3000 };
  const playersB = [p19, p20s];
  const prB = promoForPlayer({ player: p20s, players: playersB, matches: [m19, m20], prices });
  assert.equal(prB.total, 5000);
  assert.deepEqual(prB.shares, [2000, 3000]);
  assert.equal(amountOwed(p20s, { players: playersB, matches: [m19, m20], prices }), 3000);

  // Al quitar Promo especial, vuelve la promo normal 2x9000 ($4.500 c/u)
  const p19n = { ...p19, specialPrice: null };
  const prN = promoForPlayer({ player: p19n, players: [p19n, p20], matches: [m19, m20], prices });
  assert.equal(prN.special, false);
  assert.equal(prN.share, 4500);
  assert.equal(prN.total, 9000);
});

test('v346: allocateGuestPromo, promoRefundAfterFree, promoSettleLeaving y Juega gratis limpian specialPrice', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const m19 = { id: 'm19', date: '2027-01-03', time: '19:00', price: 5000 };
  const m20 = { id: 'm20', date: '2027-01-03', time: '20:00', price: 5000 };
  const host19 = { id: 'h19', matchId: 'm19', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, specialPrice: 2000 };
  const host20 = { id: 'h20', matchId: 'm20', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false };
  const guest19 = { id: 'g19', matchId: 'm19', matchDate: '2027-01-03', name: 'Bruno Arce', invitedBy: 'h19', waiting: false, specialPrice: 3000 };

  assert.equal(guestPromoCap({ person: host19, players: [host19, host20, guest19], matches: [m19, m20], prices }).cap, 7000);
  const split = allocateGuestPromo({
    people: [host19, guest19],
    players: [host19, host20, guest19],
    matches: [m19, m20],
    prices,
    cash: 10000,
  });
  assert.equal(split.left, 0);
  assert.equal(split.rows[0].matches[0].cash, 2000);
  assert.equal(split.rows[0].matches[1].cash, 5000);
  assert.equal(split.rows[1].matches[0].cash, 3000);

  // Juega gratis (paymentRecord) marca freePlay: true (el store limpia specialPrice aparte)
  const fp = paymentRecord({ freePlay: true, paid: true, split: true }, 'Pablo');
  assert.equal(fp.ok, true);
  assert.equal(fp.patch.freePlay, true);

  // Cancelar m20 cuando h19 tiene promo especial $2.000 y ya pagó $7.000 -> sobran $5.000 a crédito
  const paidH19 = { ...host19, paid: true, cash: 2000, cashTo: 'Pablo' };
  const paidH20 = { ...host20, paid: true, cash: 5000, cashTo: 'Pablo' };
  const settled = promoSettleLeaving({ player: paidH20, players: [paidH19, paidH20], matches: [m19, m20], prices, matchId: 'm20' });
  assert.equal(settled.newDue, 2000);
  assert.deepEqual(settled.credits, [{ name: 'Pablo', amount: 5000 }]);

  // Marcar m20 gratis cuando h19 tiene promo especial $2.000 -> sobran $5.000 a crédito
  const ref = promoRefundAfterFree({ player: paidH20, players: [paidH19, paidH20], matches: [m19, m20], prices });
  assert.equal(ref.newDue, 2000);
  assert.deepEqual(ref.credits, [{ name: 'Pablo', amount: 5000 }]);
});

test('v346: LocalStore.setSpecialPrice guarda solo en esa fila y refresca dueAmount/duePromo del día', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = new LocalStore();
    store.actor = { uid: 'org1', name: 'Pablo', role: 'admin' };
    const db = store._load();
    db.settings = { prices: { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 } };
    db.matches = {
      m19: { date: '2027-01-03', time: '19:00', price: 5000, viewers: ['*'], adders: ['*'] },
      m20: { date: '2027-01-03', time: '20:00', price: 5000, viewers: ['*'], adders: ['*'] },
    };
    db.players = {
      p19: { matchId: 'm19', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, dueAmount: 4500, duePromo: 'Promo 2x9000' },
      p20: { matchId: 'm20', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, dueAmount: 4500, duePromo: 'Promo 2x9000' },
    };
    store._save(db);

    await store.setSpecialPrice('p19', 2000, 'Pablo');
    const after = store._load();
    assert.equal(after.players.p19.specialPrice, 2000);
    assert.equal(after.players.p20.specialPrice, undefined);
    assert.equal(after.players.p19.dueAmount, 2000);
    assert.equal(after.players.p19.duePromo, 'Promo especial');
    assert.equal(after.players.p20.dueAmount, 5000);
    assert.equal(after.players.p20.duePromo, '');

    await store.setSpecialPrice('p19', null, 'Pablo');
    const back = store._load();
    assert.equal(back.players.p19.specialPrice, null);
    assert.equal(back.players.p19.dueAmount, 4500);
    assert.equal(back.players.p19.duePromo, 'Promo 2x9000');
    assert.equal(back.players.p20.dueAmount, 4500);
    assert.equal(back.players.p20.duePromo, 'Promo 2x9000');
  } finally {
    restore();
  }
});

test('v346: perfil y Caja > Jugador muestran el precio y la etiqueta de Promo especial', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const now = new Date('2026-12-30T20:00:00-03:00').getTime();
  const m = { id: 'm1', date: '2026-12-28', time: '19:00', price: 5000, createdByUid: 'org1', adders: ['org1'], viewers: ['*'] };
  const p = { id: 'p1', matchId: 'm1', matchDate: '2026-12-28', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, specialPrice: 2000, addedByUid: 'org1', addedBy: 'Pablo' };
  const person = { id: 'r_dante', name: 'Dante Ferreyra' };
  const staff = [{ uid: 'org1', name: 'Pablo' }];

  const mp = monthPlayedStats({ rosterId: 'r_dante', name: 'Dante Ferreyra', players: [p], matches: [m], prices, staff, now });
  assert.equal(mp.totalAmount, 2000);
  assert.equal(mp.rows[0].promo, 'Promo especial · $2.000');
  assert.equal(mp.rows[0].specialPromo, true);

  const det = playerOrganizerMonthDetails({ person, players: [p], matches: [m], prices, staff, who: { uid: 'org1', name: 'Pablo' }, month: '2026-12', now });
  assert.equal(det.length, 1);
  assert.equal(det[0].amount, 2000);
  assert.equal(det[0].promo, 'Promo especial · $2.000');
  assert.equal(det[0].specialPromo, true);
});
