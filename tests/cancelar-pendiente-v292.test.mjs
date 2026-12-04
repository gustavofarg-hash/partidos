// v292: cancelar un pago pendiente de confirmar (awaiting) desde la hoja de pago.
// Datos ficticios: los organizadores son Luis, Ana y Beto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { awaitingItemText, awaitingItems, awaitingText, awaitingWithout, canCancelAwaiting, cleanAwaiting } from '../js/payments.js';
import { createDemoStore } from '../js/store.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const LUIS = { uid: 'luisFicticioV292', name: 'Luis', role: 'organizer' };
const ANA = { uid: 'anaFicticiaV292', name: 'Ana', role: 'organizer' };
const BETO = { uid: 'betoFicticioV292', name: 'Beto', role: 'organizer' };

const item = (extra = {}) => ({ id: 'p1', kind: 'cash', amount: 5000, to: 'Ana', toUid: ANA.uid, at: 1, byUid: LUIS.uid, ...extra });

test('cleanAwaiting conserva byUid y sigue aceptando los pendientes viejos sin él', () => {
  const clean = cleanAwaiting([item(), item({ id: 'p2', byUid: undefined })]);
  assert.equal(clean[0].byUid, LUIS.uid);
  assert.equal('byUid' in clean[1], false);
  assert.equal(cleanAwaiting([item({ byUid: 'x'.repeat(300) })])[0].byUid.length, 128);
});

test('el texto del pendiente es el de siempre', () => {
  assert.equal(awaitingItemText(item()), 'Pendiente de confirmar: Efectivo $5.000 · Ana');
  assert.equal(awaitingText({ awaiting: [item()] }), 'Pendiente de confirmar: Efectivo $5.000 · Ana');
});

test('solo quien lo cargó puede cancelarlo; el destinatario no', () => {
  assert.equal(canCancelAwaiting(item(), LUIS.uid), true);
  assert.equal(canCancelAwaiting(item(), ANA.uid), false);
  assert.equal(canCancelAwaiting(item(), BETO.uid), false);
  assert.equal(canCancelAwaiting(item(), ''), false);
  // Pendiente viejo, sin byUid: cualquiera menos el destinatario.
  const legacy = item({ byUid: undefined });
  delete legacy.byUid;
  assert.equal(canCancelAwaiting(legacy, LUIS.uid), true);
  assert.equal(canCancelAwaiting(legacy, ANA.uid), false);
});

test('awaitingWithout saca solo ese pendiente y devuelve null si no queda ninguno', () => {
  const player = { awaiting: [item(), item({ id: 'p2', kind: 'transfer', amount: 2000 })] };
  assert.deepEqual(awaitingWithout(player, 'p1').map((row) => row.id), ['p2']);
  assert.equal(awaitingWithout({ awaiting: [item()] }, 'p1'), null);
  assert.deepEqual(awaitingWithout(player, 'otro').map((row) => row.id), ['p1', 'p2']);
});

function memStore(key) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = key;
  let last = null;
  store.listeners.add((view) => { last = view; });
  const view = () => { store._emit(); return last; };
  return { store, view };
}

test('cancelar el pendiente no toca el pago que cargó el otro organizador y desaparece para los dos', async () => {
  const { store, view } = memStore('f7c-v295-cancelar');
  store.setActor(LUIS);
  const matchId = await store.addMatch({ date: '2099-01-10', time: '21:00', capacity: 14, price: 5000 }, 'Luis');
  const id = await store.addPlayer({ id: matchId, date: '2099-01-10', capacity: 14 }, { name: 'Jugador Inventado' }, 'Luis');
  // Luis carga un efectivo para Ana: queda pendiente.
  await store.updatePlayer(id, { awaiting: cleanAwaiting([item({ id: 'pend1' })]) });
  assert.equal(awaitingItems(view().players.find((row) => row.id === id)).length, 1);
  // Ana no lo confirma: carga ella el cobro.
  store.setActor(ANA);
  await store.setPayment(id, { paid: true, split: true, cash: 5000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: 'Ana' }, 'Ana');
  const afterAna = view().players.find((row) => row.id === id);
  assert.equal(afterAna.paid, true);
  assert.equal(afterAna.cash, 5000);
  assert.equal(afterAna.cashTo, 'Ana');
  assert.equal(awaitingItems(afterAna).length, 1, 'el pendiente sigue ahí');
  // Luis lo cancela.
  store.setActor(LUIS);
  const current = view().players.find((row) => row.id === id);
  await store.updatePlayer(id, { awaiting: awaitingWithout(current, 'pend1') });
  for (const actor of [LUIS, ANA]) {
    store.setActor(actor);
    const row = view().players.find((p) => p.id === id);
    assert.equal(awaitingItems(row).length, 0);
    assert.equal(awaitingText(row), '');
    assert.equal(row.paid, true);
    assert.equal(row.cash, 5000);
    assert.equal(row.cashTo, 'Ana');
  }
});

test('la hoja de pago muestra los pendientes arriba, con ❌ solo para quien los cargó, y confirma antes de cancelar', () => {
  assert.match(sw, /const VERSION = 'f7c-v295c'/);
  assert.match(app, /const APP_VERSION = 'f7c-v295c'/);
  const from = app.indexOf('function awaitingSheetList');
  const list = app.slice(from, app.indexOf('function bindAwaitingCancel', from));
  assert.match(list, /canCancelAwaiting\(item, uid\)/);
  assert.match(list, /data-cancel-awaiting/);
  assert.match(list, /class="pay-pending-row"/);
  const cancel = app.slice(app.indexOf('async function cancelAwaiting'), app.indexOf('async function cancelAwaiting') + 2500);
  assert.match(cancel, /askConfirm\(`¿Cancelar este pago pendiente de confirmar\?/);
  // Solo toca awaiting: nada de setPayment ni de campos del pago.
  assert.match(cancel, /updatePlayer\(playerId, \{ awaiting: awaitingWithout\(current, itemId\) \}\)/);
  assert.equal(/setPayment|paymentRecord|adjustCredit/.test(cancel), false);
  // Arriba del resto de la hoja de pago.
  assert.match(app, /slot\.innerHTML = `\$\{awaitingWarningHtml\(fresh\)\}\$\{awaitingSheetList\(fresh\)\}\$\{recordedPaymentList/);
  // Los pendientes nuevos guardan quién los cargó.
  assert.match(app, /byUid: actor\(\)\.uid/);
});

test('las reglas aceptan byUid en cada pendiente, sin otra regla nueva', () => {
  assert.match(rules, /hasOnly\(\['id', 'kind', 'amount', 'to', 'toUid', 'at', 'byUid'\]\)/);
  assert.match(rules, /p\.get\('byUid', ''\)\.size\(\) <= 128/);
});
