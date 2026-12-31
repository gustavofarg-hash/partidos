// v331: orientación libre en la app instalada, «Mover jugadores a otro partido» y aviso marrón «Autoservicio».
// Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import { moveDestinationMatches, planMoveToOtherMatch, freeSpotsOf, MOVE_NO_SPOTS_TEXT } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('v331: versión', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v346'/);
  assert.match(app, /const APP_VERSION = 'f7c-v346'/);
});

test('v331 ítem 1: la app instalada puede girar (orientation any) y nada fuerza vertical', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.orientation, 'any');
  assert.doesNotMatch(read('manifest.webmanifest'), /portrait/);
  assert.doesNotMatch(app, /orientation\.lock/);
});

const NOW = Date.parse('2026-12-28T12:00:00-03:00');
const org = (id, date, time, extra = {}) => ({ id, date, time, startsAt: Date.parse(`${date}T${time}:00-03:00`), viewers: ['*'], adders: ['*'], capacity: 14, ...extra });

test('v331 ítem 2: destinos = partidos de Próximos (hoy a hoy+7), sin el origen, sin cancelados, donde organizo', () => {
  const matches = [
    org('origen', '2026-12-28', '19:00'),
    org('hoy-otro', '2026-12-28', '21:00'),
    org('limite', '2027-01-04', '20:00'),
    org('mas-adelante', '2027-01-05', '20:00'),
    org('pasado', '2026-12-27', '20:00'),
    org('cancelado', '2026-12-30', '20:00', { cancelled: true }),
    org('ajeno', '2026-12-31', '20:00', { viewers: ['otro'], adders: ['otro'], createdByUid: 'otro' }),
    org('compartido', '2027-01-02', '20:00', { viewers: ['yo', 'otro'], adders: ['yo', 'otro'], createdByUid: 'otro' }),
  ];
  const ids = moveDestinationMatches({ originId: 'origen', matches, uid: 'yo', now: NOW }).map((m) => m.id);
  assert.deepEqual(ids, ['hoy-otro', 'compartido', 'limite']);
});

const P = (id, matchId, name, extra = {}) => ({ id, matchId, name, ...extra });

test('v331 ítem 2: lugares libres, la espera entra como titular y cuenta; sin lugares no se mueve nada', () => {
  const matches = [org('a', '2026-12-28', '19:00', { capacity: 3 }), org('b', '2026-12-30', '20:00', { capacity: 3 })];
  const players = [
    P('p1', 'a', 'Jugador Uno'),
    P('p2', 'a', 'Jugador Dos', { waiting: true, waitOrder: 1 }),
    P('d1', 'b', 'Destino Uno'),
    P('d2', 'b', 'Destino Dos'),
  ];
  assert.equal(freeSpotsOf(matches[1], players), 1);
  const one = planMoveToOtherMatch({ fromId: 'a', toId: 'b', ids: ['p2'], players, matches });
  assert.equal(one.moving.length, 1);
  assert.equal(one.moving[0].wasWaiting, true);
  assert.throws(
    () => planMoveToOtherMatch({ fromId: 'a', toId: 'b', ids: ['p1', 'p2'], players, matches }),
    (err) => err.code === 'no-spots' && err.message === MOVE_NO_SPOTS_TEXT,
  );
});

test('v331 ítem 2: quien ya está en el destino se saltea y se informa; el resto se mueve', () => {
  const matches = [org('a', '2026-12-28', '19:00'), org('b', '2026-12-30', '20:00')];
  const players = [
    P('p1', 'a', 'Jugador Uno', { rosterId: 'r1' }),
    P('p2', 'a', 'Jugador Dos', { rosterId: 'r2' }),
    P('p3', 'a', 'Jugador Tres', { rosterId: 'r3' }),
    P('d1', 'b', 'Jugador Dos', { rosterId: 'r2', waiting: true }),
  ];
  const plan = planMoveToOtherMatch({ fromId: 'a', toId: 'b', ids: ['p1', 'p2', 'p3'], players, matches });
  assert.deepEqual(plan.moving.map((mv) => mv.id), ['p1', 'p3']);
  assert.deepEqual(plan.skipped.map((s) => s.name), ['Jugador Dos']);
});

test('v331 ítem 2: guardar el movimiento conserva todo y solo cambia el partido', async () => {
  memoryStorage();
  const store = new LocalStore();
  await store.init();
  const db = () => JSON.parse(localStorage.getItem('f7c-demo-db') || '{}');
  const find = (id) => ({ id, ...db().matches[id] });
  const a = await store.addMatch({ date: '2099-11-05', time: '19:00', capacity: 4 }, 'Org');
  const b = await store.addMatch({ date: '2099-11-07', time: '21:00', capacity: 4 }, 'Org');
  const host = await store.addPlayer(find(a), { name: 'Anfitrion Prueba' }, 'Org');
  const guest = await store.addPlayer(find(a), { name: 'Invitado Prueba', invitedBy: host, invitedByName: 'Anfitrion Prueba' }, 'Org');
  const stay = await store.addPlayer(find(a), { name: 'Queda Prueba' }, 'Org');
  const wait = await store.addPlayer(find(a), { name: 'Espera Prueba' }, 'Org', { waiting: true });
  await store.setPayment(host, { paid: true, split: true, freePlay: false, cash: 0, transfer: 5000, pendingTransfer: 0, fromCredit: 0, transferTo: 'Org' }, 'Org');
  await store.setTeams(a, { bib: [host, stay], plain: [guest] }, 'Org');
  await store.setTeams(b, { bib: [], plain: [] }, 'Org');
  const before = { ...db().players[host] };
  const result = await store.movePlayersToOtherMatch(a, b, [host, guest, wait], 'Org');
  assert.equal(result.moved.length, 3);
  assert.deepEqual(result.skipped, []);
  const after = db().players;
  assert.equal(after[host].matchId, b);
  assert.equal(after[host].matchDate, '2099-11-07');
  assert.equal(after[host].transfer, 5000);
  assert.equal(after[host].paid, true);
  assert.equal(after[host].transferTo, 'Org');
  for (const key of Object.keys(before)) {
    if (['matchId', 'matchDate', 'updatedAt', 'updatedBy', 'viewers', 'adders', 'shareToken'].includes(key)) continue; // v332: la visibilidad pasa a ser la del destino
    assert.deepEqual(after[host][key], before[key], `campo ${key} igual`);
  }
  assert.equal(after[guest].matchId, b);
  assert.equal(after[guest].invitedBy, host);
  assert.equal(after[wait].matchId, b);
  assert.equal(after[wait].waiting, false, 'el de la espera entra como titular');
  assert.equal(after[stay].matchId, a);
  const teamsA = db().matches[a].teams;
  assert.ok(!teamsA.bib.includes(host) && !teamsA.plain.includes(guest), 'salen de los equipos del origen');
  assert.ok(teamsA.bib.includes(stay));
  const teamsB = db().matches[b].teams;
  assert.ok(![...(teamsB.bib || []), ...(teamsB.plain || [])].some((id) => [host, guest, wait].includes(id)), 'llegan sin equipo');
});

test('v331 ítem 2: saltear repetidos al guardar', async () => {
  memoryStorage();
  const store = new LocalStore();
  await store.init();
  const db = () => JSON.parse(localStorage.getItem('f7c-demo-db') || '{}');
  const find = (id) => ({ id, ...db().matches[id] });
  const a = await store.addMatch({ date: '2099-11-05', time: '19:00', capacity: 6 }, 'Org');
  const b = await store.addMatch({ date: '2099-11-06', time: '20:00', capacity: 6 }, 'Org');
  const uno = await store.addPlayer(find(a), { name: 'Repetido Prueba' }, 'Org');
  const dos = await store.addPlayer(find(a), { name: 'Nuevo Prueba' }, 'Org');
  await store.addPlayer(find(b), { name: 'Repetido Prueba' }, 'Org');
  const result = await store.movePlayersToOtherMatch(a, b, [uno, dos], 'Org');
  assert.deepEqual(result.moved.map((r) => r.id), [dos]);
  assert.deepEqual(result.skipped.map((r) => r.name), ['Repetido Prueba']);
  assert.equal(db().players[uno].matchId, a);
  assert.equal(db().players[dos].matchId, b);
});

test('v331 ítem 2: pantalla: botón, selección, invitados, confirmación y promoción', () => {
  const swap = app.indexOf('id="btn-swap">⇄ Intercambiar jugadores');
  const move = app.indexOf('id="btn-move-other">Mover jugadores a otro partido');
  assert.ok(swap > 0 && move > swap, 'el botón nuevo va en el mismo lugar, debajo del de intercambiar');
  assert.match(app, /!readOnly && !m\.cancelled && moveDestinationsFor\(m\)\.length/);
  assert.match(app, /Seleccionar todos/);
  assert.match(app, /En lista de espera/);
  assert.match(app, /jugadores seleccionados/);
  assert.match(app, /function toggleMovePick\(selected, matchId, id, on\)/);
  assert.match(app, /for \(const guest of moveGuestsOf\(matchId, id\)\) selected\.add\(guest\.id\);/);
  assert.match(app, /else selected\.delete\(id\);/);
  assert.match(app, /¿Mover \$\{n\} \$\{n === 1 \? 'jugador' : 'jugadores'\} del \$\{moveWhen\(m\)\} al \$\{moveWhen\(target\)\}\?/);
  assert.match(app, /id="move-confirm-yes">Confirmar/);
  assert.match(app, /id="move-confirm-no">Cancelar/);
  assert.match(app, /¿Subir a \$\{top\.name\}, el primero de la lista de espera\?/);
  assert.match(app, /lugares libres/);
});

test('v331 ítem 3: el aviso marrón dice «Autoservicio» y tiene la × común arriba a la derecha', () => {
  const block = app.slice(app.indexOf('function pendingSignupBlock()'), app.indexOf('let pushArmStarted'));
  assert.match(block, /<h2 class="section">Autoservicio<\/h2>/);
  assert.doesNotMatch(block, /Jugadores a confirmar/);
  assert.doesNotMatch(block, /❎/);
  assert.match(block, /class="remind-x pending-x" data-dismiss-waits/);
  assert.match(block, />×<\/button>/);
  const css = read('styles.css');
  assert.match(css, /#jugadores-a-confirmar \{ position: relative; \}/);
});

test('v331: firestore.rules y firestore.indexes.json sin cambios de esta tanda', () => {
  assert.ok(!read('firestore.rules').includes('v331'));
  assert.ok(!read('firestore.indexes.json').includes('v331'));
});
