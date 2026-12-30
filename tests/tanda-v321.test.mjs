// v321: después de pasar o intercambiar jugadores entre partidos simultáneos, la pantalla de intercambio
// muestra al instante cómo quedaron las dos columnas (también con Firebase, sin esperar al listener).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FirebaseStore } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('versión f7c-v345', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v345'/);
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v345'/);
});

test('la hoja de intercambio se redibuja cuando cambian los jugadores con la hoja abierta', () => {
  const app = read('js/app.js');
  assert.match(app, /app\.refreshSwapSheet = \(\) => \{ if \(\$\('#swap-sheet'\)\) repaint\(\); \}/);
  assert.match(app, /if \(sheet\.open && app\.refreshSwapSheet\) app\.refreshSwapSheet\(\);/);
});

test('Firebase: tras la transacción se actualizan en memoria los jugadores de los dos partidos', () => {
  const store = new FirebaseStore();
  const A = { id: 'A', date: '2099-11-05', time: '18:30', playerCount: 2, teams: { bib: ['p1'], plain: [] } };
  const B = { id: 'B', date: '2099-11-05', time: '18:30', playerCount: 2 };
  const p1 = { id: 'p1', matchId: 'A', matchDate: '2099-11-05', name: 'Santi Prueba', transfer: 5000 };
  const p2 = { id: 'p2', matchId: 'A', matchDate: '2099-11-05', name: 'Mati Prueba' };
  const p3 = { id: 'p3', matchId: 'B', matchDate: '2099-11-05', name: 'Rami Prueba' };
  const p4 = { id: 'p4', matchId: 'B', matchDate: '2099-11-05', name: 'Javi Prueba' };
  store._buckets = {
    players: { narrow: [p1, p2, p3, p4], broad: [], roster: [{ ...p1 }, { ...p3 }] },
    matches: { upcoming: [A, B] },
  };
  store._rosterParts = { players: { 'page:0': { ids: ['A', 'B'], star: [{ ...p1 }], mine: [{ ...p3 }] } } };
  store.state = { players: [], matches: [] };
  let emitted = 0;
  store.listeners = new Set([() => { emitted += 1; }]);
  store._emit = () => { emitted += 1; };
  const moved = [
    { id: 'p1', player: p1, from: A, to: B },
    { id: 'p3', player: p3, from: B, to: A },
  ];
  store._applyMovedPlayersLocally({ moved, matchIds: ['A', 'B'], now: 123 });
  const byId = new Map(store.state.players.map((p) => [p.id, p]));
  assert.equal(byId.get('p1').matchId, 'B');
  assert.equal(byId.get('p3').matchId, 'A');
  assert.equal(byId.get('p1').transfer, 5000);
  assert.equal(byId.get('p2').matchId, 'A');
  assert.equal(store._buckets.players.roster.find((p) => p.id === 'p1').matchId, 'B');
  // v333: los dos partidos son compartidos, así que el jugador queda en la parte pública.
  assert.deepEqual(store._rosterParts.players['page:0'].mine, []);
  assert.equal(store._rosterParts.players['page:0'].star.find((p) => p.id === 'p3').matchId, 'A');
  const mA = store.state.matches.find((m) => m.id === 'A');
  assert.deepEqual(mA.teams.bib, []);
  assert.ok(emitted > 0);
  assert.match(read('js/store.js'), /if \(applied\) this\._applyMovedPlayersLocally\(applied\);/);
});

test('el monto propuesto con un tap recalcula los resúmenes de deudas viejas y de invitados', () => {
  assert.match(read('js/app.js'), /const refreshPayHints = \(\) => \{ paintGuestSplit\(\); paintOldest\(\); paintPromoSplit\(\); paintOverpay\(\); \};/);
});
