// v323: 7 puntos de tanda:
// 1. Cerrar sesión limpia hash de partido; ensureMatch denied/hidden redirige a Próximos; RULES_MSG solo para admin.
// 2. Transfiere después + Dividir entre él y sus invitados (+ Cancelar primero deudas viejas) + marcar cobrada paga a todos.
// 3. Número de cancha con stepper - N + (0 = vacío / sin asignar).
// 4. Botón «⇄ Intercambiar jugadores».
// 5. Botón «Filtros» fijo arriba en Registro con Desde, Hasta y Ver, sin rango de fechas por defecto.
// 6. Ventana Intercambiar jugadores a pantalla completa en landscape.
// 7. Pantalla Equipos a pantalla completa en landscape con tanteador arriba de todo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanCourt, courtLabel, courtMark } from '../js/venues.js';
import { LocalStore } from '../js/store.js';
import { allocateGuestPromo } from '../js/prices.js';
import { payBatchPendingPeers, payBatchSnapshot, receivePendingTransfer, settleOldestDebts } from '../js/payments.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const storeSrc = read('js/store.js');

function between(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, 'falta ' + start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(b > a, 'falta ' + end);
  return src.slice(a, b);
}

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

// ---------- 1. Cerrar sesión, acceso denegado y texto técnico solo para admin ----------
test('v323 ítem 1: cerrar sesión limpia hash #/partido/... a #/ y limpia sessionStorage', () => {
  const logoutBlock = between(app, "$('#set-logout').onclick = () => {", '};');
  assert.ok(logoutBlock.includes('partido\\/'), 'limpia hash de partido');
  assert.ok(logoutBlock.includes("history.replaceState(null, '', `${location.pathname}${location.search}#/`)"));
  assert.ok(logoutBlock.includes("sessionStorage.removeItem('f7c-session')"));
});

test('v323 ítem 1: ensureMatch denied/hidden redirige a #/ y RULES_MSG queda solo para isAdminUser()', () => {
  const rm = between(app, 'function renderMatch(id) {', 'if (pastRosterPending(m))');
  assert.ok(rm.includes('esc(isAdminUser() ? RULES_MSG : DB_GENERIC)'), 'el candado no muestra RULES_MSG a no-admins');
  assert.ok(!rm.includes('${esc(RULES_MSG)}'), 'no queda RULES_MSG sin filtrar por admin');
  assert.ok(rm.includes("result === 'denied' || result === 'hidden'"), 'redirige en denied y hidden');
  assert.ok(rm.includes("history.replaceState(null, '', `${location.pathname}${location.search}#/`)"));
});

// ---------- 2. Transfiere después + Dividir + Deudas viejas + Cobrar ----------
test('v323 ítem 2: suggestedAmount propone guestSplitDefault también para Transfiere después (form.pending)', () => {
  const sug = between(app, 'const suggestedAmount = (input) => {', 'const paintPromoSplit = () => {');
  assert.ok(sug.includes('input === form.cash || input === form.transfer || input === form.pending'));
  assert.ok(sug.includes('return guestSplitDefault(input);'));
});

test('v323 ítem 2: Transfiere después con dividir + deudas viejas reparte pendiente y al marcar cobrada paga a todos', async () => {
  memoryStorage();
  const s = new LocalStore();
  s.actor = { uid: 'uid-org-1', name: 'OrgUno' };
  let snap = null;
  s.subscribe((st) => { snap = st; });
  const oldM = await s.addMatch({ date: '2026-10-01', time: '21:00', price: 5000, perTeam: 7, capacity: 14, venueName: 'Sede A' }, 'OrgUno');
  const curM = await s.addMatch({ date: '2026-10-15', time: '21:00', price: 5000, perTeam: 7, capacity: 14, venueName: 'Sede A' }, 'OrgUno');
  const oldMatchId = typeof oldM === 'string' ? oldM : oldM.id;
  const curMatchId = typeof curM === 'string' ? curM : curM.id;
  const oldMatchObj = snap.matches.find((m) => m.id === oldMatchId);
  const curMatchObj = snap.matches.find((m) => m.id === curMatchId);
  const oldHostId = await s.addPlayer(oldMatchObj, { name: 'Anfitrion Demo', phone: '1155550001' }, 'OrgUno');
  const hostId = await s.addPlayer(curMatchObj, { name: 'Anfitrion Demo', phone: '1155550001' }, 'OrgUno');
  const g1Id = await s.addPlayer(curMatchObj, { name: 'Invitado Uno', invitedBy: hostId }, 'OrgUno');
  const g2Id = await s.addPlayer(curMatchObj, { name: 'Invitado Dos', invitedBy: hostId }, 'OrgUno');

  const state = snap;
  const oldHost = state.players.find((p) => p.id === oldHostId);
  const host = state.players.find((p) => p.id === hostId);
  const g1 = state.players.find((p) => p.id === g1Id);
  const g2 = state.players.find((p) => p.id === g2Id);

  // Deuda vieja (5000) + anfitrión (5000) + 2 invitados (10000) = 20000 en Transfiere después
  const oldPlan = settleOldestDebts({
    cash: 0, transfer: 0, pending: 20000, credit: 0,
    debts: [{ id: oldHost.id, player: oldHost, owed: 5000, label: '2026-10-01' }],
  });
  assert.equal(oldPlan.rows.length, 1);
  assert.equal(oldPlan.rows[0].pending, 5000);
  assert.equal(oldPlan.pendingLeft, 15000);

  const splitPlan = allocateGuestPromo({
    people: [host, g1, g2],
    players: state.players,
    roster: state.roster,
    matches: state.matches,
    prices: state.prices,
    cash: 0, transfer: 0, pending: oldPlan.pendingLeft, credit: 0,
  });
  assert.equal(splitPlan.rows.length, 3);
  for (const row of splitPlan.rows) assert.equal(row.pending, 5000);
  assert.equal(splitPlan.pendingLeft, 0);

  // Guardar los 4 pendientes en un mismo payBatch
  const allTargets = [oldHost, host, g1, g2];
  const beforeSnaps = new Map(allTargets.map((pl) => [pl.id, payBatchSnapshot(pl)]));
  for (const pl of allTargets) {
    await s.setPayment(pl.id, { paid: true, split: true, freePlay: false, cash: 0, transfer: 0, pendingTransfer: 5000, fromCredit: 0, pendingTo: 'OrgUno' }, 'OrgUno');
  }
  const afterState = snap;
  const batchPayments = allTargets.map((pl) => ({
    playerId: pl.id,
    before: beforeSnaps.get(pl.id),
    after: payBatchSnapshot(afterState.players.find((x) => x.id === pl.id)),
  }));
  await s.savePayBatch({ payments: batchPayments, credits: [] });

  const withBatch = snap;
  const batch = withBatch.payBatches[0];
  const peers = payBatchPendingPeers(withBatch.players, batch);
  assert.equal(peers.length, 4, 'el lote enlaza deuda vieja + anfitrión + 2 invitados');

  // Al marcar la transferencia como cobrada, todos pasan a pagos
  for (const row of peers) {
    const rec = receivePendingTransfer(row.player, 'OrgUno');
    assert.equal(rec.ok, true);
    await s.markTransferReceived(row.player.id, 'OrgUno');
  }
  const finalPlayers = snap.players;
  for (const id of [oldHostId, hostId, g1Id, g2Id]) {
    const pl = finalPlayers.find((x) => x.id === id);
    assert.equal(pl.paid, true, 'quedó pago: ' + id);
    assert.equal(pl.transfer, 5000);
    assert.equal(pl.pendingTransfer || 0, 0);
  }
});

// ---------- 3. Stepper - N + de número de cancha ----------
test('v323 ítem 3: stepper - N + para número de cancha y 0 = vacío / sin asignar', () => {
  const mf = between(app, 'function openMatchForm(m) {', '\nfunction ');
  assert.ok(mf.includes('id="match-court-stepper"'));
  assert.ok(mf.includes('id="match-court-dec"'));
  assert.ok(mf.includes('id="match-court-val"'));
  assert.ok(mf.includes('id="match-court-inc"'));
  assert.ok(mf.includes('type="hidden" name="court" id="match-court-input"'));
  assert.equal(cleanCourt('0'), '');
  assert.equal(cleanCourt('Cancha 0'), '');
  assert.equal(cleanCourt('3'), '3');
  assert.equal(courtLabel({ court: '0' }), '');
  assert.equal(courtLabel({ court: 'Cancha 0' }), '');
  assert.equal(courtMark({ court: '0' }), '');
  assert.equal(courtLabel({ court: '4' }), 'Cancha 4');
});

// ---------- 4. Botón ⇄ Intercambiar jugadores ----------
test('v323 ítem 4: botón renombrado a «⇄ Intercambiar jugadores»', () => {
  assert.ok(app.includes('id="btn-swap">⇄ Intercambiar jugadores</button>'));
  // v331: «Mover jugadores a otro partido» vuelve como botón nuevo (otra fecha/hora); el de simultáneos sigue siendo «⇄ Intercambiar jugadores».
  assert.ok(!app.includes('id="btn-swap">Mover jugadores a otro partido'));
});

// ---------- 5. Filtros fijo arriba en Registro sin fechas por defecto ----------
test('v323 ítem 5: Registro tiene botón Filtros fijo arriba y arranca sin rango de fechas por defecto', () => {
  const reg = between(app, 'function renderRegistro(r) {', 'function logOlderDone(section) {');
  assert.ok(reg.includes("if (!app.logRange) app.logRange = { from: '', to: '' };"), 'sin rango por defecto');
  assert.ok(reg.includes('id="log-stick"'), 'barra fija arriba');
  assert.ok(reg.includes('id="log-filters-open"'), 'botón Filtros');
  assert.ok(reg.includes('id="log-from"') && reg.includes('id="log-to"') && reg.includes('id="log-apply">Ver</button>'));

  memoryStorage();
  const s = new LocalStore();
  assert.deepEqual(s._logRange, { from: '', to: '' });
  s.setLogRange({ from: '2026-10-01', to: '' });
  assert.deepEqual(s._logRange, { from: '2026-10-01', to: '' });
  s.setLogRange({ from: '', to: '' });
  assert.deepEqual(s._logRange, { from: '', to: '' });
  assert.ok(storeSrc.includes("this._logRange = { from: '', to: '' };"));
});

// ---------- 6 y 7. Modo landscape pantalla completa para Intercambiar y Equipos ----------
test('v323 ítems 6 y 7: CSS landscape a pantalla completa para Intercambiar jugadores y Equipos con tanteador arriba', () => {
  assert.ok(css.includes('@media (orientation: landscape) and (max-height: 560px)'));
  assert.ok(css.includes('dialog.sheet.sheet-swap-full'));
  assert.ok(css.includes('dialog.sheet:has(#swap-sheet)'));
  assert.ok(css.includes('html.view-teams .topstack'));
  assert.ok(css.includes('html.view-teams .detail-head'));
  assert.ok(css.includes('html.view-teams .scoreboard'));
  assert.ok(app.includes("document.documentElement.classList.toggle('view-teams', r.name === 'teams');"));
  assert.ok(app.includes(`sheet.classList.toggle('sheet-swap-full', html.includes('id="swap-sheet"'));`));
});

// ---------- Versión f7c-v337 ----------
test('v323: versión f7c-v337 en sw.js, js/app.js y HTMLs', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v337';/);
  assert.match(app, /const APP_VERSION = 'f7c-v337';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v337/, page);
  }
});
