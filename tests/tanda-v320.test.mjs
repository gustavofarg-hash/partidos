// Tanda v320: en el Pago se pueden tildar juntos «Cancelar primero las deudas más viejas» y
// «Dividir el pago entre él y sus invitados», y se pueden mover/intercambiar jugadores entre
// dos partidos simultáneos. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('versión f7c-v322', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v322'/);
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v322'/);
});

test('ítem 1: los dos checkboxes del Pago ya no se destildan entre sí y hay plan combinado', () => {
  const app = read('js/app.js');
  assert.doesNotMatch(app, /if \(splitBox\.checked && oldestBox\) oldestBox\.checked = false/);
  assert.doesNotMatch(app, /if \(oldestBox\.checked && splitBox\) splitBox\.checked = false/);
  assert.match(app, /const combinedPlan = /);
  assert.match(app, /if \(bothOn\(\)\) \{\n\s+const both = combinedPlan\(\)/);
  assert.match(app, /1\. Primero las deudas más viejas/);
  assert.match(app, /2\. Después, lo que queda se divide/);
});

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('ítem 2: mover e intercambiar conserva el pago y solo cambia el partido', async () => {
  memoryStorage();
  const store = new LocalStore();
  await store.init();
  const db = () => JSON.parse(localStorage.getItem('f7c-demo-db') || '{}');
  const playersNow = () => Object.entries(db().players || {}).map(([id, p]) => ({ id, ...p }));
  assert.equal(typeof store.movePlayersBetweenMatches, 'function');
  const a = await store.addMatch({ date: '2099-11-05', time: '18:30', court: '1', capacity: 10 }, 'Org');
  const b = await store.addMatch({ date: '2099-11-05', time: '18:30', court: '2', capacity: 10 }, 'Org');
  const c = await store.addMatch({ date: '2099-11-05', time: '20:00', court: '1', capacity: 10 }, 'Org');
  const find = (id) => ({ id, ...db().matches[id] });
  const pa = await store.addPlayer(find(a), { name: 'Santi Prueba' }, 'Org');
  const pb = await store.addPlayer(find(b), { name: 'Rami Prueba' }, 'Org');
  const pc = await store.addPlayer(find(c), { name: 'Otro Prueba' }, 'Org');
  await store.setPayment(pa, { paid: true, split: true, freePlay: false, cash: 0, transfer: 5000, pendingTransfer: 0, fromCredit: 0, transferTo: 'Org' }, 'Org');
  await store.movePlayersBetweenMatches([{ id: pa, to: b }, { id: pb, to: a }], 'Org');
  const players = playersNow();
  const santi = players.find((p) => p.id === pa);
  const rami = players.find((p) => p.id === pb);
  assert.equal(santi.matchId, b);
  assert.equal(rami.matchId, a);
  assert.equal(santi.transfer, 5000);
  assert.equal(santi.paid, true);
  await assert.rejects(() => store.movePlayersBetweenMatches([{ id: pc, to: a }], 'Org'), /mismo día/);
});

test('ítem 2: botón debajo de recordatorios y sin «Limpiar»', () => {
  const app = read('js/app.js');
  const remind = app.indexOf('id="btn-remind">Enviar recordatorios');
  const swap = app.indexOf('id="btn-swap">Mover jugadores a otro partido');
  assert.ok(remind > 0 && swap > remind, 'el botón va debajo de Enviar recordatorios');
  assert.match(app, /'Pasar →'/);
  assert.match(app, /'← Pasar'/);
  assert.match(app, /Intercambiar \(\$\{l\} ↔ \$\{r\}\)/);
  const ui = app.slice(app.indexOf('function openSwapSheet'), app.indexOf("const sheet = $('#sheet');"));
  assert.doesNotMatch(ui, /Limpiar/);
});
