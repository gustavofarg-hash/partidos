// v295: la promo 2x9000 del día reconoce a la misma persona aunque una de sus filas no tenga
// teléfono (Autoservicio) y la otra sí (anotado a mano). Nombres y datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allocateGuestPromo, guestPromoCap, playerPromoKey, promoForPlayer, sameDayTitulars } from '../js/prices.js';
import { amountOwed } from '../js/ledger.js';
import { fichaPhonePatch, personKey } from '../js/roster.js';
import { createDemoStore } from '../js/store.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const ANA = 'anaUidFicticia123';
const BRUNO = 'brunoUidFicticio12';
const K1 = 'a'.repeat(64);
const K2 = 'b'.repeat(64);
const PRICES = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const DAY = '2099-03-02';
const m = (id, time, by, extra = {}) => ({ id, date: DAY, time, capacity: 14, createdByUid: by, viewers: ['*'], adders: ['*'], ...extra });
const FICHA = { id: 'RosterTomasAbcdef0001', name: 'Tomás Ejemplo', phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA };
// Fila del Autoservicio: sin teléfono. Fila a mano: con el hash.
const auto = (id, matchId, extra = {}) => ({ id, matchId, matchDate: DAY, name: 'Tomás Ejemplo', rosterId: FICHA.id, selfSignup: true, phoneKey: '', hasPhone: false, phoneOwnerUid: '', ...extra });
const hand = (id, matchId, extra = {}) => ({ id, matchId, matchDate: DAY, name: 'Tomás Ejemplo', rosterId: FICHA.id, phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA, ...extra });
const share = (player, players, matches, roster) => promoForPlayer({ player, players, matches, prices: PRICES, roster })?.share ?? null;

test('Autoservicio sin teléfono + anotado a mano con teléfono (misma ficha): promo 4500 en cada partido', () => {
  const matches = [m('m18', '18:00', ANA), m('m19', '19:00', BRUNO)];
  const players = [auto('p18', 'm18'), hand('p19', 'm19')];
  for (const roster of [undefined, [], [FICHA]]) {
    assert.equal(share(players[0], players, matches, roster), 4500);
    assert.equal(share(players[1], players, matches, roster), 4500);
  }
  assert.equal(promoForPlayer({ player: players[0], players, matches, prices: PRICES }).label, 'Promo 2 partidos por $9.000');
  assert.equal(amountOwed(players[0], { players, matches, prices: PRICES }), 4500);
  assert.equal(amountOwed(players[1], { players, matches, prices: PRICES, roster: [FICHA] }), 4500);
});

test('el orden de la identidad: teléfono de la fila > teléfono de la ficha > ficha > nombre', () => {
  const rowPhone = hand('a', 'm19');
  const noPhone = auto('b', 'm18');
  // 1. teléfono de la fila
  assert.equal(playerPromoKey(rowPhone, [rowPhone], [{ ...FICHA, phoneKey: K2 }]), `p:${K1}`);
  // 2. sin teléfono en la fila: el de la ficha (lista del plantel)
  assert.equal(playerPromoKey(noPhone, [noPhone], [FICHA]), `p:${K1}`);
  // 2b. sin plantel a mano: el de otra fila con la misma ficha
  assert.equal(playerPromoKey(noPhone, [noPhone, rowPhone]), `p:${K1}`);
  // 3. ficha sin teléfono: el id de la ficha
  assert.equal(playerPromoKey(noPhone, [noPhone], [{ id: FICHA.id, name: 'Tomás Ejemplo' }]), `r:${FICHA.id}`);
  assert.equal(playerPromoKey(noPhone, [noPhone]), `r:${FICHA.id}`);
  // 4. nada de lo anterior: el nombre
  assert.equal(playerPromoKey({ id: 'x', name: 'Solo Nombre' }, []), 'n:solo nombre');
  // personKey (créditos, deudas) no cambió
  assert.equal(personKey(noPhone, [noPhone, rowPhone]), `r:${FICHA.id}`);
  assert.equal(personKey(rowPhone, [rowPhone]), `p:${K1}`);
});

test('partidos de dos organizadores abiertos (adders *): hay promo, sin importar quién creó cada uno ni cómo se anotó', () => {
  const matches = [m('m18', '18:00', ANA), m('m19', '19:00', BRUNO)];
  for (const [a, b] of [[hand('p1', 'm18'), hand('p2', 'm19')], [auto('p1', 'm18'), auto('p2', 'm19')], [hand('p1', 'm18'), auto('p2', 'm19')]]) {
    const players = [a, b];
    assert.equal(share(a, players, matches), 4500);
    assert.equal(share(b, players, matches), 4500);
  }
  // Anotado con organizadores distintos: igual.
  const players = [hand('p1', 'm18', { addedByUid: ANA, signedUpWith: ANA }), hand('p2', 'm19', { addedByUid: BRUNO, signedUpWith: BRUNO })];
  assert.equal(share(players[0], players, matches), 4500);
});

test('Solo de un organizador + Solo del otro: no hay promo, 5000 en cada uno', () => {
  const matches = [m('m18', '18:00', ANA, { viewers: [ANA], adders: [ANA] }), m('m19', '19:00', BRUNO, { viewers: [BRUNO], adders: [BRUNO] })];
  const players = [hand('p18', 'm18'), hand('p19', 'm19')];
  assert.equal(promoForPlayer({ player: players[0], players, matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
  assert.equal(amountOwed(players[0], { players, matches, prices: PRICES }), 5000);
  assert.equal(amountOwed(players[1], { players, matches, prices: PRICES }), 5000);
  assert.deepEqual(sameDayTitulars({ player: players[0], players, matches }).map((row) => row.match.id), ['m18']);
  // También con una fila del Autoservicio.
  const mixed = [auto('p18', 'm18'), hand('p19', 'm19')];
  assert.equal(promoForPlayer({ player: mixed[0], players: mixed, matches, prices: PRICES }), null);
  // El tope al repartir un pago es el precio suelto de cada partido.
  assert.equal(guestPromoCap({ person: players[0], players, matches, prices: PRICES }).cap, 5000);
  const split = allocateGuestPromo({ people: [players[0]], players, matches, prices: PRICES, cash: 9000 });
  assert.equal(split.rows[0].cap, 5000);
});

test('Solo + Solo del MISMO organizador, o Solo + compartido: la promo sigue', () => {
  const soloA = (id, time) => m(id, time, ANA, { viewers: [ANA], adders: [ANA] });
  let matches = [soloA('m18', '18:00'), soloA('m19', '19:00')];
  let players = [hand('p18', 'm18'), hand('p19', 'm19')];
  assert.equal(share(players[0], players, matches), 4500);
  matches = [soloA('m18', '18:00'), m('m19', '19:00', BRUNO)];
  assert.equal(share(players[0], players, matches), 4500);
  assert.equal(share(players[1], players, matches), 4500);
  // «Solo» con más gente que el creador ya no es Solo.
  matches = [m('m18', '18:00', ANA, { viewers: [ANA, BRUNO], adders: [ANA] }), m('m19', '19:00', BRUNO, { viewers: [BRUNO], adders: [BRUNO] })];
  assert.equal(share(players[0], players, matches), 4500);
});

test('tres o más partidos (v295c): si hay un compartido, todos se juntan (también los dos Solo)', () => {
  const three = [
    m('m17', '17:00', ANA, { viewers: [ANA], adders: [ANA] }),
    m('m18', '18:00', BRUNO, { viewers: [BRUNO], adders: [BRUNO] }),
    m('m19', '19:00', BRUNO),
  ];
  const p3 = ['m17', 'm18', 'm19'].map((id) => hand(`p-${id}`, id));
  for (const row of p3) {
    assert.equal(promoForPlayer({ player: row, players: p3, matches: three, prices: PRICES }).label, 'Promo 3 partidos por $12.000');
    assert.equal(share(row, p3, three), 4000);
  }
  const four = three.concat([m('m20', '20:00', ANA)]);
  const p4 = ['m17', 'm18', 'm19', 'm20'].map((id) => hand(`p-${id}`, id));
  // Promo 3 + un partido: 12.000 + 5.000 = 17.000, 4.250 cada uno.
  for (const row of p4) assert.equal(share(row, p4, four), 4250);
});

test('los casos sin promo de siempre siguen igual', () => {
  const matches = [m('m18', '18:00', ANA), m('m19', '19:00', BRUNO), m('m20', '20:00', ANA, { cancelled: true })];
  const other = { ...FICHA, id: 'RosterOtroAbcdefg0002', name: 'Otra Persona', phoneKey: K2 };
  const A = auto('p18', 'm18');
  // Otra persona con otra ficha y otro teléfono.
  const B = hand('p19', 'm19', { rosterId: other.id, phoneKey: K2, name: 'Otra Persona' });
  assert.equal(promoForPlayer({ player: A, players: [A, B], matches, prices: PRICES, roster: [FICHA, other] }), null);
  // Misma ficha pero en espera, juega gratis o el otro partido cancelado.
  assert.equal(promoForPlayer({ player: A, players: [A, hand('p19', 'm19', { waiting: true })], matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: A, players: [A, hand('p19', 'm19', { freePlay: true })], matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: A, players: [A, hand('p20', 'm20')], matches, prices: PRICES }), null);
  // Distinto día.
  const later = [m('m18', '18:00', ANA), { ...m('m19', '19:00', BRUNO), date: '2099-03-03' }];
  assert.equal(promoForPlayer({ player: A, players: [A, hand('p19', 'm19', { matchDate: '2099-03-03' })], matches: later, prices: PRICES }), null);
  // Un solo partido.
  assert.equal(promoForPlayer({ player: A, players: [A], matches, prices: PRICES }), null);
  // Dos personas sin ficha ni teléfono con el mismo nombre de distinto anfitrión (invitados) no se juntan.
  const g1 = { id: 'g1', matchId: 'm18', matchDate: DAY, name: 'Invitado 1', invitedBy: 'hostA' };
  const g2 = { id: 'g2', matchId: 'm19', matchDate: DAY, name: 'Invitado 1', invitedBy: 'hostB' };
  assert.equal(promoForPlayer({ player: g1, players: [g1, g2], matches, prices: PRICES }), null);
  // Dos filas con el mismo nombre y sin ficha ni teléfono siguen juntándose por nombre (como antes).
  const n1 = { id: 'n1', matchId: 'm18', matchDate: DAY, name: 'Juan Prueba' };
  const n2 = { id: 'n2', matchId: 'm19', matchDate: DAY, name: 'Juan Prueba' };
  assert.equal(share(n1, [n1, n2], matches), 4500);
  // Tres partidos del mismo día con el mismo teléfono: promo de 3 sin cambios.
  const tres = [m('m18', '18:00', ANA), m('m19', '19:00', BRUNO), m('m21', '21:00', ANA)];
  const rows = ['m18', 'm19', 'm21'].map((id, i) => (i ? hand(`q${id}`, id) : auto(`q${id}`, id)));
  assert.equal(promoForPlayer({ player: rows[0], players: rows, matches: tres, prices: PRICES }).label, 'Promo 3 partidos por $12.000');
});

test('fichaPhonePatch: copia hash y dueño de la ficha, nunca el número, y solo si la fila no tiene teléfono', () => {
  assert.deepEqual(fichaPhonePatch(auto('p', 'm'), FICHA), { phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA });
  assert.deepEqual(fichaPhonePatch(auto('p', 'm'), { ...FICHA, phoneOwnerUid: undefined, createdByUid: BRUNO }), { phoneKey: K1, hasPhone: true, phoneOwnerUid: BRUNO });
  assert.deepEqual(fichaPhonePatch(hand('p', 'm'), { ...FICHA, phoneKey: K2 }), {});
  assert.deepEqual(fichaPhonePatch(auto('p', 'm'), { id: 'x', name: 'Sin teléfono' }), {});
  assert.deepEqual(fichaPhonePatch(auto('p', 'm'), { ...FICHA, phoneKey: 'no-es-un-hash' }), {});
  assert.deepEqual(fichaPhonePatch(auto('p', 'm'), null), {});
  assert.deepEqual(fichaPhonePatch(null, FICHA), {});
  for (const key of Object.keys(fichaPhonePatch(auto('p', 'm'), { ...FICHA, phone: '+5491100000000' }))) assert.notEqual(key, 'phone');
});

test('confirmSelf (demo): la fila confirmada del Autoservicio queda con la identidad de la ficha', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const demo = createDemoStore();
  demo.key = 'f7c-v295-confirmar-ficha';
  demo.setActor({ uid: ANA, name: 'Ana', role: 'organizer' });
  const matchId = await demo.addMatch({ date: '2099-03-02', time: '18:00', capacity: 14, price: 5000 }, 'Ana');
  const rosterId = await demo.addRoster({ name: 'Tomás Ejemplo', phone: '+5491155550001' }, 'Ana');
  const db = JSON.parse(globalThis.localStorage.getItem(demo.key));
  const ficha = db.roster[rosterId];
  assert.match(String(ficha.phoneKey), /^[0-9a-f]{64}$/);
  db.players ||= {};
  db.players.pend1 = { matchId, matchDate: '2099-03-02', name: 'Tomás Ejemplo', rosterId, selfSignup: true, tentative: true, tentativeAt: 1, addedByUid: ANA, addedBy: 'Ana', phone: '', hasPhone: false, phoneKey: '', phoneOwnerUid: '', createdAt: 1 };
  globalThis.localStorage.setItem(demo.key, JSON.stringify(db));
  await demo.confirmSelf('pend1');
  const row = JSON.parse(globalThis.localStorage.getItem(demo.key)).players.pend1;
  assert.equal(row.tentative, null);
  assert.equal(row.phoneKey, ficha.phoneKey);
  assert.equal(row.hasPhone, true);
  assert.equal(row.phoneOwnerUid, ficha.phoneOwnerUid || ficha.createdByUid || '');
  assert.equal(row.phone || '', '');
});

test('código: confirmSelf copia la ficha solo si quien confirma anotó la fila; las reglas no cambian', () => {
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  assert.match(store, /const mine = !!this\.actor\?\.uid && this\.actor\.uid === player\.addedByUid;/);
  assert.match(store, /fichaPhonePatch\(player, opts\.ficha\)/);
  assert.match(app, /playerPromoKey\(item, app\.players, app\.roster\)/);
  // playerPhoneMetaSame || isPlayerCreator: el que anotó la fila ya podía cambiar el teléfono.
  assert.match(rules, /\(playerPhoneMetaSame\(\) \|\| isPlayerCreator\(\) \|\| legacyPhoneMoveOk\(\)\)/);
});

test('versión f7c-v295c sin CACHE_REV', () => {
  assert.match(sw, /const VERSION = 'f7c-v295c';/);
  assert.doesNotMatch(sw, /CACHE_REV/);
  assert.match(app, /const APP_VERSION = 'f7c-v295c';/);
});
