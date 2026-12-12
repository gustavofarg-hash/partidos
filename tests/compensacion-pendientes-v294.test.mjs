// v294: la compensación no cuenta los pagos pendientes de confirmar (`awaiting`) hasta que el otro
// organizador los confirma. «Transfiere después» sigue contando. Nombres inventados: Ana y Bruno.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { awaitingByOrganizer, compensationFingerprint, dayCompensation, matchCompensation, playerNeedsPayState } from '../js/compensate.js';
import { awaitingWarningText, foreignAwaitingAuthors } from '../js/payments.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const stats = readFileSync(new URL('../js/stats.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const staff = [{ uid: 'ana', name: 'Ana', active: true }, { uid: 'bru', name: 'Bruno', active: true }];
const match = (id, extra = {}) => ({ id, date: '2099-03-05', time: '19:00', adders: ['*'], splitMode: 'equal', price: 5000, ...extra });
const player = (id, matchId, extra = {}) => ({ id, matchId, name: `Jugador ${id}`, waiting: false, signedUpWith: 'ana', signedUpWithName: 'Ana', ...extra });
const cash = (to, amount = 5000) => ({ paid: true, split: true, cash: amount, cashTo: to, transfer: 0, fromCredit: 0 });
const pend = (to, toUid, amount = 5000, kind = 'cash', extra = {}) => ({ id: `${to}-${kind}`, kind, amount, to, toUid, byUid: 'ana', at: 1, ...extra });
const rowOf = (day, uid) => day.rows.find((row) => row.uid === uid);

test('un pendiente de confirmar no suma: el caso de las 2 cargas sobre el mismo jugador', () => {
  const m = match('m1');
  // Ana carga 5.000 en efectivo para Bruno (pendiente). Bruno carga su propio efectivo de 5.000. Más 3 jugadores de Ana pagaron a Ana.
  const players = [
    player('c', 'm1', { ...cash('Bruno'), awaiting: [pend('Bruno', 'bru')] }),
    player('x', 'm1', cash('Ana', 20000)), player('y', 'm1', cash('Ana', 10000)), player('z', 'm1', cash('Ana', 5000)),
  ];
  const day = dayCompensation([m], players, staff);
  assert.equal(day.missing.length, 0);
  assert.equal(rowOf(day, 'bru').collected, 5000, 'solo lo que Bruno cobró de verdad');
  assert.equal(rowOf(day, 'ana').collected, 35000);
  // Total 40.000, no 45.000: a cada uno le corresponden 20.000.
  assert.equal(rowOf(day, 'ana').entitled, 20000);
  assert.equal(rowOf(day, 'bru').entitled, 20000);
  assert.equal(day.transfers[0].amount, 15000);
  assert.equal(matchCompensation(m, players, staff).total, 40000);
  // La nota separada sí lo lista.
  assert.deepEqual(day.awaiting.map((row) => [row.name, row.total, row.items.length]), [['Bruno', 5000, 1]]);
});

test('quien tiene solo un pendiente «falta cargar el pago» y frena la compensación', () => {
  const only = player('p', 'm1', { awaiting: [pend('Bruno', 'bru', 8000, 'transfer')] });
  assert.equal(playerNeedsPayState(only), true);
  const day = dayCompensation([match('m1')], [only, player('q', 'm1', cash('Ana'))], staff);
  assert.equal(day.missing.length, 1);
  assert.deepEqual(day.missing[0].awaitingBy, ['Bruno']);
  assert.equal(day.transfers.length, 0);
  assert.equal(rowOf(day, 'bru')?.collected ?? 0, 0);
  // Sin pendiente y sin pago es lo mismo que antes.
  const none = player('n', 'm1');
  assert.equal(playerNeedsPayState(none), true);
  assert.equal(dayCompensation([match('m1')], [none], staff).missing[0].awaitingBy, undefined);
});

test('lo que sí suma, como antes: efectivo, transferencia, crédito y «Transfiere después»', () => {
  const m = match('m1');
  const later = { paid: false, split: true, cash: 0, transfer: 0, fromCredit: 0, pendingTransfer: 5000, pendingTo: 'Ana' };
  const laterOther = { paid: false, split: true, cash: 0, transfer: 0, fromCredit: 0, pendingTransfer: 5000, pendingTo: 'Bruno' };
  const credit = { paid: true, split: true, cash: 0, transfer: 0, fromCredit: 5000, creditTo: 'Ana' };
  const transfer = { paid: true, split: true, cash: 0, transfer: 5000, transferTo: 'Bruno', fromCredit: 0 };
  for (const [label, extra, who] of [['a mí', later, 'ana'], ['al otro organizador', laterOther, 'bru'], ['crédito', credit, 'ana'], ['transferencia', transfer, 'bru']]) {
    const p = player('p', 'm1', extra);
    assert.equal(playerNeedsPayState(p), false, label);
    const day = dayCompensation([m], [p], staff);
    assert.equal(rowOf(day, who).collected, 5000, label);
    assert.equal(day.awaiting.length, 0, label);
  }
  // Un «Transfiere después» a mí, junto a un pendiente del otro: solo suma el primero.
  const mixed = dayCompensation([m], [player('p', 'm1', { ...later, awaiting: [pend('Bruno', 'bru', 3000)] })], staff);
  assert.equal(rowOf(mixed, 'ana').collected, 5000);
  assert.equal(rowOf(mixed, 'bru').collected, 0);
  assert.equal(mixed.awaiting[0].total, 3000);
});

test('el tipo crédito pendiente tampoco suma; al confirmarlo (pasa a crédito cobrado) sí', () => {
  const m = match('m1');
  const held = player('p', 'm1', { ...cash('Ana', 5000), awaiting: [pend('Bruno', 'bru', 4000, 'credit')] });
  assert.equal(rowOf(dayCompensation([m], [held], staff), 'bru')?.collected ?? 0, 0);
  const confirmed = player('p', 'm1', { ...cash('Ana', 5000), paid: true, split: true, fromCredit: 4000, creditTo: 'Bruno', awaiting: null });
  const day = dayCompensation([m], [confirmed], staff);
  assert.equal(rowOf(day, 'bru').collected, 4000);
  assert.equal(day.awaiting.length, 0);
});

test('al confirmar, el efectivo pendiente pasa a cobrado y suma; al rechazar o cancelar, nada', () => {
  const m = match('m1');
  const base = { paid: false, split: true, cash: 0, transfer: 0, fromCredit: 0 };
  const waiting = player('p', 'm1', { ...base, awaiting: [pend('Bruno', 'bru')] });
  assert.equal(dayCompensation([m], [waiting], staff).missing.length, 1);
  const confirmed = player('p', 'm1', { ...cash('Bruno'), awaiting: null });
  const ok = dayCompensation([m], [confirmed], staff);
  assert.equal(rowOf(ok, 'bru').collected, 5000);
  const rejected = player('p', 'm1', { ...base, awaiting: null });
  assert.equal(dayCompensation([m], [rejected], staff).missing.length, 1, 'vuelve a faltar el pago');
});

test('modo «cada uno lo que anotó»: el pendiente tampoco le suma al que anotó', () => {
  const m = match('m1', { splitMode: 'signed' });
  const p = [player('a', 'm1', { ...cash('Bruno'), awaiting: [pend('Bruno', 'bru')] })];
  const day = dayCompensation([m], p, staff);
  assert.equal(rowOf(day, 'ana').entitled, 5000);
  assert.equal(rowOf(day, 'bru').collected, 5000);
});

test('awaitingByOrganizer agrupa por quien confirma, con jugador, partido, tipo y monto; ignora espera y juega gratis', () => {
  const m = match('m1');
  const players = [
    player('a', 'm1', { awaiting: [pend('Bruno', 'bru', 5000), pend('Bruno', 'bru', 2000, 'transfer', { id: 't' })] }),
    player('b', 'm1', { awaiting: [pend('Ana', 'ana', 1000, 'cash', { byUid: 'bru' })] }),
    player('w', 'm1', { waiting: true, awaiting: [pend('Bruno', 'bru', 9999)] }),
    player('f', 'm1', { freePlay: true, awaiting: [pend('Bruno', 'bru', 9999)] }),
  ];
  const rows = awaitingByOrganizer(m, players, staff);
  assert.deepEqual(rows.map((row) => [row.name, row.total]), [['Bruno', 7000], ['Ana', 1000]]);
  assert.deepEqual(rows[0].items.map((item) => [item.playerId, item.kind, item.amount, item.matchId]), [['a', 'cash', 5000, 'm1'], ['a', 'transfer', 2000, 'm1']]);
  // En el día, junto con la fecha y la hora de cada partido.
  const day = dayCompensation([m, match('m2', { time: '20:00' })], [...players, player('c', 'm2', { awaiting: [pend('Bruno', 'bru', 1500)] })], staff);
  const bruno = day.awaiting.find((row) => row.uid === 'bru');
  assert.equal(bruno.total, 8500);
  assert.deepEqual(bruno.items.map((item) => item.time), ['19:00', '19:00', '20:00']);
});

test('aviso al cargar un pago: nombra al otro organizador que ya cargó un pendiente; solo aviso', () => {
  const p = { awaiting: [pend('Bruno', 'bru', 5000, 'cash', { byUid: 'ana' })] };
  assert.deepEqual(foreignAwaitingAuthors(p, 'bru', staff), ['Ana']);
  assert.deepEqual(foreignAwaitingAuthors(p, 'ana', staff), [], 'quien lo cargó no ve el aviso');
  assert.equal(awaitingWarningText(['Ana']), 'Ana ya cargó un pago pendiente de confirmar para este jugador.');
  assert.equal(awaitingWarningText(['Ana', 'Bruno']), 'Ana y Bruno ya cargaron un pago pendiente de confirmar para este jugador.');
  assert.equal(awaitingWarningText([]), '');
  // Pendiente viejo sin byUid: lo ve el destinatario (no pudo cargarlo él), con nombre genérico.
  const old = { awaiting: [{ id: 'o', kind: 'cash', amount: 5000, to: 'Bruno', toUid: 'bru' }] };
  assert.deepEqual(foreignAwaitingAuthors(old, 'bru', staff), ['Otro organizador']);
  assert.deepEqual(foreignAwaitingAuthors(old, 'ana', staff), []);
  // Autor que ya no está en la lista de organizadores.
  assert.deepEqual(foreignAwaitingAuthors({ awaiting: [pend('Bruno', 'bru', 5000, 'cash', { byUid: 'zzz' })] }, 'bru', staff), ['Otro organizador']);
  assert.deepEqual(foreignAwaitingAuthors({}, 'bru', staff), []);
});

test('la app: nota por organizador en la compensación, aviso en la hoja de pago y textos exactos', () => {
  assert.match(app, /function compensationAwaitingHtml\(calc\)/);
  assert.match(app, /Hay \$\{esc\(formatARS\(group\.total\)\)\} pendientes de confirmar por \$\{esc\(group\.name\)\} \(no incluidos\)/);
  assert.match(app, /data-comp-awaiting=/);
  // La nota va en el detalle (con y sin faltantes) y en la hoja que frena el cálculo.
  assert.equal((app.match(/\$\{compensationAwaitingHtml\(calc\)\}/g) || []).length, 3);
  assert.match(app, /Un pago pendiente de confirmar todavía no cuenta\./);
  assert.match(app, / · pendiente de confirmar por /);
  // El aviso se arma antes de guardar (al abrir la hoja) y no bloquea: no toca el submit.
  assert.match(app, /\$\{awaitingWarningHtml\(fresh\)\}\$\{awaitingSheetList\(fresh\)\}/);
  assert.match(app, /id="pay-awaiting-warn" role="status"/);
  const warnFn = app.slice(app.indexOf('function awaitingWarningHtml'), app.indexOf('function awaitingSheetList'));
  assert.doesNotMatch(warnFn, /disabled|preventDefault|return false/);
});

test('Estadísticas sigue a matchCompensation y a playerNeedsPayState (sin tocar stats.js)', () => {
  assert.match(stats, /matchCompensation\(match, players, staff\)\.total/);
  assert.match(stats, /playerNeedsPayState\(player\)/);
});

test('la huella del cálculo no cambia por un pendiente (no cuenta) pero sí al confirmarlo (pasa a cobrado)', () => {
  const m = match('m1');
  const base = { paid: false, split: true, cash: 0, transfer: 0, fromCredit: 0 };
  const a = [player('p', 'm1', { ...base })];
  const b = [player('p', 'm1', { ...base, awaiting: [pend('Bruno', 'bru')] })];
  const c = [player('p', 'm1', { ...cash('Bruno') })];
  assert.equal(compensationFingerprint([m], a, staff), compensationFingerprint([m], b, staff));
  assert.notEqual(compensationFingerprint([m], b, staff), compensationFingerprint([m], c, staff));
});

test('versión f7c-v300e sin CACHE_REV; reglas sin cambios para esto', () => {
  assert.match(sw, /const VERSION = 'f7c-v300e';/);
  assert.doesNotMatch(sw, /CACHE_REV/);
  assert.doesNotMatch(rules, /v294/);
  assert.match(app, /const APP_VERSION = 'f7c-v300e';/);
});
