// v296 (tanda 6): CDA-42 estado de pago en el Autoservicio, CDA-43 notificaciones, CDA-44 «cobró X»
// en color por organizador, CDA-45 partidos que se pisan, CDA-46 «transf. después» en Próximos.
// Nombres inventados: organizadores Ana (admin), Bruno y Carla; jugadores Tomás y Rita.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { firstEligibleWaiting, matchesOverlap, overlapConflict, OVERLAP_ORGANIZER_TEXT, OVERLAP_SELF_TEXT } from '../js/overlap.js';
import { promoForPlayer } from '../js/prices.js';
import { paymentCollectorLines } from '../js/payments.js';
import { orgColorFor, orgColorMap, orgColorRecord } from '../js/org-colors.js';
import { dueRecord, duePatches, selfPayLines } from '../js/self-pay.js';
import { linkPath, nextNotifyState, notifyChecked, playerTokenRecord, readNotifyState, writeNotifyState } from '../js/player-notify.js';
import { createDemoStore, newMatchPingIds } from '../js/store.js';

const require = createRequire(import.meta.url);
const logic = require('../functions/logic.js');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const fnIndex = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');

const PRICES = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const K1 = 'a'.repeat(64);
const K2 = 'b'.repeat(64);
const mt = (id, time, extra = {}) => ({ id, date: '2099-03-02', time, capacity: 14, price: 5000, createdByUid: 'anaUid', adders: ['*'], ...extra });
const row = (id, matchId, extra = {}) => ({ id, matchId, name: 'Tomás Ejemplo', phoneKey: K1, hasPhone: true, waiting: false, ...extra });

test('CDA-45: se pisan a menos de una hora el mismo día; 18 y 19 no', () => {
  assert.equal(matchesOverlap(mt('a', '18:00'), mt('b', '18:00')), true);
  assert.equal(matchesOverlap(mt('a', '18:00'), mt('b', '18:30')), true);
  assert.equal(matchesOverlap(mt('a', '18:00'), mt('b', '19:00')), false);
  assert.equal(matchesOverlap(mt('a', '18:00'), mt('b', '18:00', { date: '2099-03-03' })), false);
  assert.equal(matchesOverlap(mt('a', '18:00'), mt('b', '18:00', { cancelled: true })), false);
  assert.equal(matchesOverlap(mt('a', '18:00'), mt('a', '18:00')), false);
});

test('CDA-45: titular en otro partido a esa hora bloquea; espera y nombre suelto no', () => {
  const matches = [mt('a', '18:00', { createdByUid: 'brunoUid' }), mt('b', '18:30'), mt('c', '19:00')];
  const players = [row('p1', 'a')];
  assert.ok(overlapConflict({ person: { name: 'Tomás Ejemplo', phoneKey: K1 }, match: matches[1], players, matches }));
  assert.equal(overlapConflict({ person: { name: 'Tomás Ejemplo', phoneKey: K1 }, match: matches[2], players, matches }), null);
  assert.equal(overlapConflict({ person: { name: 'Otro Jugador', phoneKey: K2 }, match: matches[1], players, matches }), null);
  assert.equal(overlapConflict({ person: { name: 'Tomás Ejemplo', phoneKey: K1 }, match: matches[1], players: [row('p1', 'a', { waiting: true })], matches }), null);
  // Sin teléfono ni ficha (solo el nombre) no se bloquea: pueden ser dos personas.
  assert.equal(overlapConflict({ person: { name: 'Tomás Ejemplo' }, match: matches[1], players: [row('p1', 'a', { phoneKey: '', hasPhone: false })], matches }), null);
  // Por ficha también.
  assert.ok(overlapConflict({ person: { name: 'Tomás', rosterId: 'RosterTomas00000001' }, match: matches[1], players: [row('p1', 'a', { phoneKey: '', hasPhone: false, rosterId: 'RosterTomas00000001' })], matches }));
  assert.equal(OVERLAP_SELF_TEXT, 'Ya estás anotado en otro partido a esa hora');
  assert.equal(OVERLAP_ORGANIZER_TEXT, 'Ya está anotado en otro partido a esa hora');
});

test('CDA-45: la promo nunca junta dos partidos que se pisan', () => {
  const matches = [mt('a', '18:00'), mt('b', '18:30'), mt('c', '19:00')];
  const pair = [row('p1', 'a'), row('p2', 'b')];
  assert.equal(promoForPlayer({ player: pair[0], players: pair, matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: pair[1], players: pair, matches, prices: PRICES }), null);
  const three = [row('p1', 'a'), row('p2', 'b'), row('p3', 'c')];
  const a = promoForPlayer({ player: three[0], players: three, matches, prices: PRICES });
  assert.equal(a.count, 2);
  assert.deepEqual(a.rows.map((item) => item.match.id), ['a', 'c']);
  assert.equal(promoForPlayer({ player: three[1], players: three, matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: three[2], players: three, matches, prices: PRICES }).share, 4500);
});

function memStore(key) {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const store = createDemoStore();
  store.key = key;
  return store;
}

test('CDA-45 (demo): el organizador no puede anotarlo a la misma hora; en espera sí', async () => {
  const store = memStore('f7c-v296-pisa');
  store.setActor({ uid: 'anaUid', name: 'Ana', role: 'admin' });
  const m18 = await store.addMatch({ date: '2099-03-02', time: '18:00', capacity: 14, price: 5000 }, 'Ana');
  const m1830 = await store.addMatch({ date: '2099-03-02', time: '18:30', capacity: 14, price: 5000 }, 'Ana');
  const m19 = await store.addMatch({ date: '2099-03-02', time: '19:00', capacity: 14, price: 5000 }, 'Ana');
  const rosterId = await store.addRoster({ name: 'Tomás Ejemplo', phone: '+5491155550001' }, 'Ana');
  const ficha = JSON.parse(localStorage.getItem(store.key)).roster[rosterId];
  const person = { name: 'Tomás Ejemplo', rosterId, phoneKey: ficha.phoneKey, hasPhone: true };
  await store.addPlayer({ id: m18, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  await assert.rejects(
    store.addPlayer({ id: m1830, date: '2099-03-02', capacity: 14 }, person, 'Ana'),
    (error) => error.code === 'overlap' && error.message === OVERLAP_ORGANIZER_TEXT,
  );
  const waitId = await store.addPlayer({ id: m1830, date: '2099-03-02', capacity: 14 }, person, 'Ana', { waiting: true });
  assert.ok(waitId);
  const ok19 = await store.addPlayer({ id: m19, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  assert.ok(ok19);
});


test('CDA-45: de la espera no sube quien ya es titular a esa hora; sube el siguiente', async () => {
  const matches = [mt('a', '18:00'), mt('b', '18:30')];
  const waiting = [
    row('tomasWait', 'b', { waiting: true, waitOrder: 1 }),
    row('ritaWait', 'b', { name: 'Rita Muestra', phoneKey: K2, hasPhone: true, waiting: true, waitOrder: 2 }),
  ];
  const players = [row('tomas18', 'a'), ...waiting];
  assert.equal(firstEligibleWaiting({ match: matches[1], waiting, players, matches }).id, 'ritaWait');
  // Sin choque, el primero sigue siendo el primero.
  assert.equal(firstEligibleWaiting({ match: matches[1], waiting, players: waiting, matches }).id, 'tomasWait');

  const store = memStore('f7c-v296-espera-pisa');
  store.setActor({ uid: 'anaUid', name: 'Ana', role: 'admin' });
  const m18 = await store.addMatch({ date: '2099-03-02', time: '18:00', capacity: 14, price: 5000 }, 'Ana');
  const m1830 = await store.addMatch({ date: '2099-03-02', time: '18:30', capacity: 2, price: 5000 }, 'Ana');
  const tomasId = await store.addRoster({ name: 'Tomás Ejemplo', phone: '+5491155550001' }, 'Ana');
  const ritaId = await store.addRoster({ name: 'Rita Muestra', phone: '+5491155550002' }, 'Ana');
  const db0 = JSON.parse(localStorage.getItem(store.key));
  const tomas = { name: 'Tomás Ejemplo', rosterId: tomasId, phoneKey: db0.roster[tomasId].phoneKey, hasPhone: true };
  const rita = { name: 'Rita Muestra', rosterId: ritaId, phoneKey: db0.roster[ritaId].phoneKey, hasPhone: true };
  await store.addPlayer({ id: m18, date: '2099-03-02', capacity: 14 }, tomas, 'Ana');
  const waitTomas = await store.addPlayer({ id: m1830, date: '2099-03-02', capacity: 2 }, tomas, 'Ana', { waiting: true });
  const waitRita = await store.addPlayer({ id: m1830, date: '2099-03-02', capacity: 2 }, rita, 'Ana', { waiting: true });
  await assert.rejects(
    store.promoteFromWaiting(waitTomas),
    (error) => error.code === 'overlap' && error.message === OVERLAP_ORGANIZER_TEXT,
  );
  let db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[waitTomas].waiting, true);
  await store.promoteFromWaiting(waitRita);
  db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[waitRita].waiting, false);
  assert.equal(db.players[waitTomas].waiting, true);
});

test('CDA-42: al bajarse se recalcula lo que debe en sus otros partidos del día', async () => {
  const store = memStore('f7c-v296-baja-debe');
  store.setActor({ uid: 'anaUid', name: 'Ana', role: 'admin' });
  await store.setPrices(PRICES);
  const m18 = await store.addMatch({ date: '2099-03-02', time: '18:00', capacity: 14, price: 5000 }, 'Ana');
  const m19 = await store.addMatch({ date: '2099-03-02', time: '19:00', capacity: 14, price: 5000 }, 'Ana');
  const person = { name: 'Rita Muestra', phoneKey: K2, hasPhone: true };
  const p18 = await store.addPlayer({ id: m18, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  const p19 = await store.addPlayer({ id: m19, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  let db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[p18].dueAmount, 4500);
  assert.equal(db.players[p19].duePromo, 'Promo 2x9000');
  await store.deletePlayer(p19);
  db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[p19], undefined);
  assert.equal(db.players[p18].dueAmount, 5000);
  assert.equal(db.players[p18].duePromo, '');
  const p19b = await store.addPlayer({ id: m19, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[p18].dueAmount, 4500);
  await store.moveToWaiting(p19b, 1);
  db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[p18].dueAmount, 5000);
  assert.equal(db.players[p18].duePromo, '');
});

test('CDA-42: dueRecord y la promo «Promo 2x9000»; al anotar el segundo se recalculan los dos', async () => {
  const matches = [mt('a', '18:00'), mt('c', '19:00')];
  const one = [row('p1', 'a')];
  assert.deepEqual(dueRecord({ player: one[0], players: one, matches, prices: PRICES }), { dueAmount: 5000, duePromo: '' });
  const two = [row('p1', 'a'), row('p3', 'c')];
  assert.deepEqual(dueRecord({ player: two[0], players: two, matches, prices: PRICES }), { dueAmount: 4500, duePromo: 'Promo 2x9000' });
  assert.deepEqual(duePatches({ player: two[1], players: two, matches, prices: PRICES }).map((item) => item.id).sort(), ['p1', 'p3']);
  // Pendiente del Autoservicio: no se guarda nada todavía.
  const pend = [row('p1', 'a', { selfSignup: true, tentative: true })];
  assert.deepEqual(duePatches({ player: pend[0], players: pend, matches, prices: PRICES }), []);

  const store = memStore('f7c-v296-debe');
  store.setActor({ uid: 'anaUid', name: 'Ana', role: 'admin' });
  await store.setPrices(PRICES);
  const m18 = await store.addMatch({ date: '2099-03-02', time: '18:00', capacity: 14, price: 5000 }, 'Ana');
  const m19 = await store.addMatch({ date: '2099-03-02', time: '19:00', capacity: 14, price: 5000 }, 'Ana');
  const person = { name: 'Rita Muestra', phoneKey: K2, hasPhone: true };
  const p18 = await store.addPlayer({ id: m18, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  let db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[p18].dueAmount, 5000);
  assert.equal(db.players[p18].duePromo, '');
  const p19 = await store.addPlayer({ id: m19, date: '2099-03-02', capacity: 14 }, person, 'Ana');
  db = JSON.parse(localStorage.getItem(store.key));
  assert.equal(db.players[p18].dueAmount, 4500);
  assert.equal(db.players[p19].dueAmount, 4500);
  assert.equal(db.players[p19].duePromo, 'Promo 2x9000');
});

test('CDA-42: los renglones del Autoservicio', () => {
  const m = mt('a', '18:00');
  const lines = (extra) => selfPayLines(row('p', 'a', extra), m).map((item) => `${item.cls}:${item.text}`);
  assert.deepEqual(lines({ dueAmount: 5000 }), ['due:Pendiente de pago $5.000']);
  assert.deepEqual(lines({ dueAmount: 4500, duePromo: 'Promo 2x9000' }), ['due:Pendiente de pago $4.500', 'promo:Promo 2x9000']);
  // Transfiere después todavía se debe.
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, cash: 0, transfer: 0, pendingTransfer: 5000 }), ['due:Pendiente de pago $5.000']);
  assert.deepEqual(lines({ dueAmount: 5000, awaiting: [{ id: 'x', amount: 5000, to: 'Ana', kind: 'cash' }] }), ['process:Pago en proceso...']);
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, amount: 5000, method: 'efectivo' }), ['paid:Pagado']);
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, cash: 2000, transfer: 0, pendingTransfer: 3000 }), ['partial:Pagó $2.000', 'due:Faltan pagar $3.000']);
  // Sin monto guardado (filas de antes): el precio del partido.
  assert.deepEqual(lines({}), ['due:Pendiente de pago $5.000']);
  // Pendiente de confirmar o en espera: nada.
  assert.deepEqual(lines({ selfSignup: true, tentative: true }), []);
  assert.deepEqual(lines({ waiting: true }), []);
  const section = app.slice(app.indexOf('function selfSignupSection'), app.indexOf('function organizerDropPhone'));
  assert.match(section, /status === 'confirmed' && player/);
  assert.match(section, /class="self-pay \$\{esc\(line\.cls\)\}"/);
  assert.match(css, /#self-list \.self-pay\.due \{ color: var\(--danger\); \}/);
  assert.match(css, /#self-list \.self-pay\.paid \{ color: var\(--green\); \}/);
  assert.match(css, /#self-list \.self-pay\.process \{ color: var\(--warn-text\); \}/);
  assert.match(css, /#self-list \.self-pay\.promo \{[^}]*color: #8a5600; background: none;/);
  assert.match(css, /html\.dark #self-list \.self-pay\.promo \{ color: var\(--promo-ink\); \}/);
  assert.doesNotMatch(css, /#self-list \.self-pay\.promo \{[^}]*border-radius: 99px/);
});

test('CDA-44 (v297): un renglón por pago, sin «Pagó $X» arriba', () => {
  assert.equal(paymentCollectorLines({ paid: false }), null);
  assert.deepEqual(paymentCollectorLines({ paid: true, amount: 5000, cash: 4000, transfer: 1000, cashTo: 'Ana', transferTo: 'Bruno' }), {
    lines: [{ name: 'Ana', kind: 'cash', text: 'Efectivo $4.000 a Ana' }, { name: 'Bruno', kind: 'transfer', text: 'Transfirió $1.000 a Bruno' }],
  });
  assert.deepEqual(paymentCollectorLines({ paid: true, amount: 5000, cash: 4000, transfer: 1000, cashTo: 'Ana', transferTo: 'Ana' }).lines.map((l) => l.text),
    ['Efectivo $4.000 a Ana', 'Transfirió $1.000 a Ana']);
});

test('CDA-44: colores estables; el admin celeste; el admin los cambia', () => {
  const users = [
    { uid: 'carlaUid', name: 'Carla', role: 'organizer', createdAt: 30 },
    { uid: 'anaUid', name: 'Ana', role: 'admin', createdAt: 10 },
    { uid: 'brunoUid', name: 'Bruno', role: 'organizer', createdAt: 20 },
  ];
  assert.deepEqual(orgColorMap(users), { anaUid: 'celeste', brunoUid: 'violeta', carlaUid: 'turquesa' });
  // Uno nuevo no le cambia el color a nadie.
  assert.deepEqual(orgColorMap([...users, { uid: 'diegoUid', name: 'Diego', role: 'organizer', createdAt: 40 }]).brunoUid, 'violeta');
  // v297: lo guardado manda; a quien no tiene (o tiene uno inválido) le toca el primero libre.
  assert.deepEqual(orgColorMap(users, { byUid: { brunoUid: 'rosa', nadie: 'verde', carlaUid: 'rojo' } }), { anaUid: 'celeste', brunoUid: 'rosa', carlaUid: 'violeta' });
  assert.equal(orgColorFor('Bruno', users, orgColorMap(users)), 'violeta');
  assert.equal(orgColorFor('Desconocido', users, orgColorMap(users)), '');
  assert.deepEqual(orgColorRecord({ brunoUid: 'verde', x: 'rosa', carlaUid: 'nada' }, users), { byUid: { brunoUid: 'verde' } });
  const pay = app.slice(app.indexOf('function payMarkup'), app.indexOf('function promoOf'));
  assert.doesNotMatch(pay, /collected\.head/);
  // v298: el color va solo en el nombre (orgTextHtml → orgNameHtml → orgColorFor).
  assert.match(pay, /orgTextHtml\(item\.text, \[\{ name: item\.name \}\]\)/);
  assert.match(app, /orgColorFor\(clean, app\.users, colors\)/);
  assert.doesNotMatch(app, /orgColorFormHtml/);
  assert.match(css, /\.org-c-celeste \{ color: var\(--green\) !important; \}/);
});

test('CDA-46: «transf. después» antes del monto, en ámbar, y el nombre largo con «…»', () => {
  const box = app.slice(app.indexOf('function oweBox'), app.indexOf('function matchCard'));
  assert.match(box, /paymentParts\(player\)\.pending > 0 \? '<i class="owe-mark">transf\. después<\/i>'/);
  assert.match(box, /<span class="owe-name">.*<\/span>\$\{later\}<b>/);
  assert.match(css, /\.owe-list \.owe-name \{ flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
  assert.match(css, /\.owe-list \.owe-mark \{[^}]*color: var\(--warn-text\); background: var\(--warn-bg\)/);
});

test('CDA-43: el estado del celular: tildar suma el organizador del link; destildar apaga todo', () => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  const R = 'RosterTomas00000001';
  let st = readNotifyState(storage, R);
  assert.equal(notifyChecked(st, 'anaUid'), false);
  st = nextNotifyState(st, { on: true, orgUid: 'anaUid', path: `#/jugador/${R}/tokenAna/k1` });
  st = { ...st, token: 'T'.repeat(30) };
  writeNotifyState(storage, R, st);
  st = readNotifyState(storage, R);
  assert.equal(notifyChecked(st, 'anaUid'), true);
  assert.equal(notifyChecked(st, 'brunoUid'), false);
  st = nextNotifyState(st, { on: true, orgUid: 'brunoUid', path: 'javascript:alert(1)' });
  assert.deepEqual(st.orgs, ['anaUid', 'brunoUid']);
  assert.deepEqual(Object.keys(st.links), ['anaUid']);
  const rec = playerTokenRecord(R, st.token, st, 5);
  assert.deepEqual(rec, { rosterId: R, token: st.token, updatedAt: 5, enabled: true, orgs: ['anaUid', 'brunoUid'], links: { anaUid: `#/jugador/${R}/tokenAna/k1` } });
  const off = nextNotifyState(st, { on: false });
  assert.deepEqual(playerTokenRecord(R, off.token, off, 6), { rosterId: R, token: st.token, updatedAt: 6, enabled: false, orgs: [], links: {} });
  assert.equal(linkPath('#/jugador/abc/def'), '#/jugador/abc/def');
  assert.equal(linkPath('#/partido/x'), '');
  // La UI: checkbox debajo de la lista, sin el botón viejo.
  assert.match(app, /<span>Activar notificaciones<\/span>/);
  assert.match(app, /!playerPushAvailable\(\) && !isTrialPage\(\)/);
  assert.match(app, /En esta copia de prueba el aviso no llega al celular\./);
  assert.doesNotMatch(app, /Avisarme cuando me confirmen/);
  assert.match(app, /\$\{list \|\| '<p class="empty-wait" id="self-empty">No hay partidos próximos\.<\/p>'\}\n      \$\{playerPushHtml\(person\)\}/);
});

test('CDA-43: el ping de partidos nuevos (visibles, desde hoy) y el texto del aviso', () => {
  const today = '2099-03-01';
  assert.deepEqual(newMatchPingIds([mt('a', '18:00'), mt('b', '19:00', { playerVisible: false }), mt('c', '20:00', { cancelled: true }), mt('d', '20:00', { date: '2099-02-01' })], today), ['a']);
  assert.equal(logic.newMatchesBody([{ id: 'x', date: '2026-12-12', time: '20:00' }]), 'Nuevo partido: sábado 12/12 20:00. Anotate en Autoservicio');
  assert.equal(logic.newMatchesBody([1, 2, 3].map((n) => ({ id: `x${n}`, date: '2026-12-12', time: `1${n}:00` }))), 'Nuevos partidos: 3 el sábado 12/12');
  assert.equal(logic.newMatchesBody([{ id: 'a', date: '2026-12-12', time: '20:00' }, { id: 'b', date: '2026-12-13', time: '20:00' }]), 'Nuevos partidos: 1 el sábado 12/12 y 1 el domingo 13/12');
  const now = Date.parse('2026-12-07T12:00:00-03:00');
  const ms = [
    { id: 'a', date: '2026-12-12', time: '20:00', createdByUid: 'anaUid', adders: ['anaUid', 'brunoUid'] },
    { id: 'b', date: '2026-12-12', time: '21:00', createdByUid: 'brunoUid', adders: ['brunoUid'] },
    { id: 'h', date: '2026-12-12', time: '22:00', createdByUid: 'anaUid', adders: ['anaUid'], playerVisible: false },
  ];
  const T = 'T'.repeat(30);
  const docs = [
    // Suscripto en los dos links desde el mismo celular: un solo aviso, el compartido una vez.
    { rosterId: 'R1', token: T, enabled: true, orgs: ['anaUid', 'brunoUid'], links: { anaUid: '#/jugador/R1/tokA', brunoUid: '#/jugador/R1/tokB' } },
    { rosterId: 'R2', token: T, enabled: true, orgs: ['anaUid'], links: {} },
    { rosterId: 'R3', token: 'U'.repeat(30), enabled: false, orgs: ['anaUid'] },
    { rosterId: 'R4', token: 'V'.repeat(30), orgs: ['anaUid'] },
    { rosterId: 'R5', token: 'W'.repeat(30), enabled: true, orgs: ['carlaUid'] },
  ];
  const out = logic.newMatchTargets(ms, docs, now);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].matches.map((m) => m.id), ['a', 'b']);
  assert.equal(out[0].path, '#/jugador/R1/tokA');
  assert.equal(logic.newMatchesCopy(out[0].matches, out[0].path, 'mis-partidos-prueba').url, 'https://gustavofarg-hash.github.io/partidos/prueba/#/jugador/R1/tokA');
  // Partido de '*': todos los organizadores participan.
  assert.equal(logic.newMatchTargets([{ id: 'o', date: '2026-12-12', time: '20:00', createdByUid: 'brunoUid', adders: ['*'] }], [docs[4]], now).length, 1);
  assert.match(fnIndex, /exports\.notifyNewMatches = onDocumentCreated\(/);
  assert.match(fnIndex, /if \(token && doc\.data\(\)\?\.enabled !== false\) tokens\.push/);
});

test('versión f7c-v300c y módulos nuevos en el precache', () => {
  assert.match(sw, /const VERSION = 'f7c-v300c';/);
  assert.match(app, /const APP_VERSION = 'f7c-v300c';/);
  for (const file of ['js/match-time.js', 'js/overlap.js', 'js/org-colors.js', 'js/self-pay.js', 'js/player-notify.js']) assert.ok(sw.includes(`'${file}'`), file);
});
