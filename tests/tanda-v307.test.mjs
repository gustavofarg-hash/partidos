import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDemoStore, DEMO_STORAGE_KEY, resolveFreeMatchId } from '../js/store.js';
import {
  CREDIT_HISTORY_PAGE,
  creditHistoryEntry,
  formatCreditHistoryAmount,
  formatCreditHistoryDate,
  paidAmountToCredit,
} from '../js/credit.js';
import { attendanceMessage, cancelMessage, promotionMessage, reminderMessage } from '../js/reminders.js';
import { teamsMessage } from '../js/teams.js';
import { matchEditDetail } from '../js/log.js';

const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

function memStore(actor = { uid: 'org-alfa', name: 'Org Alfa', role: 'organizer' }) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = DEMO_STORAGE_KEY + '-v307-' + Math.random().toString(36).slice(2);
  store.setActor(actor);
  return { store, load: () => JSON.parse(mem.get(store.key)) };
}

test('v307 Punto 1: resolveFreeMatchId salta ids ocupados en servidor o con permission-denied', async () => {
  const hiddenOnServer = new Set(['2026-12-26_2100', '2026-12-26_2100-2']);
  const id = await resolveFreeMatchId('2026-12-26', '21:00', new Set(), async (cand) => hiddenOnServer.has(cand));
  assert.equal(id, '2026-12-26_2100-3');

  const localTaken = new Set(['2026-12-27_1900']);
  const id2 = await resolveFreeMatchId('2026-12-27', '19:00', localTaken, async () => false);
  assert.equal(id2, '2026-12-27_1900-2');

  const freeId = await resolveFreeMatchId('2026-12-28', '20:00', new Set(), async () => false);
  assert.equal(freeId, '2026-12-28_2000');
});

test('v307 Punto 1: store.js usa getDocFromServer/getDoc y firestore.rules permite get cuando resource == null', () => {
  const storeSrc = read('js/store.js');
  assert.ok(storeSrc.includes('async _probeMatchIdTaken(id)'));
  assert.ok(storeSrc.includes('getDocFromServer'));
  assert.ok(storeSrc.includes("error?.code === 'permission-denied'"));
  const rulesSrc = read('firestore.rules');
  assert.ok(rulesSrc.includes('allow get: if isActiveStaff() && resource == null;'));
});

test('v307 Punto 2: toConfirm se guarda y actualiza en el store y aparece en matchEditDetail', async () => {
  const prevStorage = globalThis.localStorage;
  try {
    const { store, load } = memStore();
    const id = await store.addMatch({ date: '2026-12-26', time: '21:00', toConfirm: true }, 'Org Alfa');
    assert.equal(load().matches[id].toConfirm, true);

    await store.updateMatch(id, { toConfirm: false }, 'Org Alfa');
    assert.equal(load().matches[id].toConfirm, false);

    assert.match(matchEditDetail({ date: '2026-12-26', time: '21:00', toConfirm: false }, { date: '2026-12-26', time: '21:00', toConfirm: true }), /A confirmar/);
    assert.match(matchEditDetail({ date: '2026-12-26', time: '21:00', toConfirm: true }, { date: '2026-12-26', time: '21:00', toConfirm: false }), /Confirmado/);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('v307 Punto 2: mensajes de WhatsApp incluyen (partido a confirmar) solo cuando toConfirm es true', () => {
  const player = { name: 'Leo Prueba' };
  const pendingMatch = { date: '2026-12-26', time: '21:00', venueName: 'Sede Norte', perTeam: 7, capacity: 14, toConfirm: true };
  const normalMatch = { ...pendingMatch, toConfirm: false };

  const attYes = attendanceMessage({ player, when: 'mañana', time: '21:00', confirmUrl: 'https://demo.local/c', toConfirm: true });
  const attNo = attendanceMessage({ player, when: 'mañana', time: '21:00', confirmUrl: 'https://demo.local/c', toConfirm: false });
  assert.ok(attYes.includes('(partido a confirmar)'));
  assert.ok(!attNo.includes('(partido a confirmar)'));

  const remYes = reminderMessage({ player, match: pendingMatch, confirmUrl: 'https://demo.local/c', now: Date.parse('2026-12-25T15:00:00-03:00') });
  const remNo = reminderMessage({ player, match: normalMatch, confirmUrl: 'https://demo.local/c', now: Date.parse('2026-12-25T15:00:00-03:00') });
  assert.ok(remYes.includes('(partido a confirmar)'));
  assert.ok(!remNo.includes('(partido a confirmar)'));

  const promoYes = promotionMessage({ player, match: pendingMatch, venue: 'Sede Norte', confirmUrl: 'https://demo.local/c' });
  const promoNo = promotionMessage({ player, match: normalMatch, venue: 'Sede Norte', confirmUrl: 'https://demo.local/c' });
  // v315: el aviso de subida desde la espera es corto y ya no lleva «(partido a confirmar)».
  assert.ok(!promoYes.includes('(partido a confirmar)'));
  assert.ok(!promoNo.includes('(partido a confirmar)'));

  const cancelYes = cancelMessage({ player, match: pendingMatch, venue: 'Sede Norte' });
  const cancelNo = cancelMessage({ player, match: normalMatch, venue: 'Sede Norte' });
  assert.ok(cancelYes.includes('(partido a confirmar)'));
  assert.ok(!cancelNo.includes('(partido a confirmar)'));

  const teamsYes = teamsMessage({ when: 'Sáb 26/12 · 21:00 hs', venue: 'Sede Norte', toConfirm: true });
  const teamsNo = teamsMessage({ when: 'Sáb 26/12 · 21:00 hs', venue: 'Sede Norte', toConfirm: false });
  assert.ok(teamsYes.includes('(partido a confirmar)'));
  assert.ok(!teamsNo.includes('(partido a confirmar)'));
});

test('v307 Punto 2: UI de «A confirmar» en app, Autoservicio (sin banner extra en detalle) y CSS ámbar', () => {
  const app = read('js/app.js');
  const css = read('styles.css');
  assert.ok(app.includes('id="match-to-confirm"'));
  assert.ok(app.includes('class="badge to-confirm" id="match-to-confirm-badge">A confirmar</span>'));
  assert.ok(app.includes('class="badge to-confirm self-to-confirm">Partido a confirmar</span>'));
  assert.ok(!app.includes('⚠️ Partido a confirmar'));
  assert.ok(css.includes('.badge.to-confirm'));
});

test('v307 Punto 3: paidAmountToCredit suma solo lo efectivamente cobrado y excluye pendiente', () => {
  assert.equal(paidAmountToCredit({ paid: true, split: true, cash: 3000, transfer: 2000, fromCredit: 1000, pendingTransfer: 4000 }), 6000);
  assert.equal(paidAmountToCredit({ paid: true, split: true, cash: 0, transfer: 0, fromCredit: 0, pendingTransfer: 5000 }), 0);
  assert.equal(paidAmountToCredit({ paid: false }), 0);
});

test('v307 Punto 3: flujo de suspensión al tocar Guardar con cartel para titulares y baja directa de espera/A confirmar', () => {
  const app = read('js/app.js');
  assert.ok(app.includes('function upcomingOrganizerSignups(card)'));
  assert.ok(app.includes('¿Querés quitarlo de todos los partidos y suspenderlo?'));
  assert.ok(app.includes('async function suspendRemovePlayerAtomic(match, person)'));
  assert.ok(app.includes('Baja por suspensión (pago a crédito)'));
  assert.ok(app.includes('askBajaOrPing(m, p, { hideSuspend: forSuspend })'));
  assert.ok(app.includes("const sec = $('#partidos');"));
});

test('v307 Punto 4: helpers de historial de crédito, registro automático y paginación privada por organizador', async () => {
  const entry = creditHistoryEntry({
    organizerUid: 'orgA',
    organizerName: 'Org A',
    personKey: 'r:jug1',
    name: 'Jugador Demo',
    delta: 5000,
    reason: 'Carga de crédito',
    match: { id: '2026-12-26_2100', date: '2026-12-26', time: '21:00' },
    at: Date.parse('2026-12-19T18:30:00-03:00'),
  }, { uid: 'orgA', name: 'Org A' });
  assert.equal(entry.delta, 5000);
  assert.equal(entry.matchLabel, '26/12/2026 · 21:00 hs');
  assert.equal(creditHistoryEntry({ organizerUid: 'orgA', personKey: 'r:jug1', delta: 0 }), null);

  assert.deepEqual(formatCreditHistoryAmount(5000), { positive: true, text: '+$5.000' });
  assert.deepEqual(formatCreditHistoryAmount(-2500), { positive: false, text: '−$2.500' });
  assert.equal(formatCreditHistoryDate(Date.parse('2026-12-19T18:30:00-03:00')), '19/12/2026 · 18:30 hs');
  assert.equal(CREDIT_HISTORY_PAGE, 20);

  const prevStorage = globalThis.localStorage;
  try {
    const { store } = memStore({ uid: 'orgA', name: 'Org A', role: 'organizer' });
    await store.adjustCredit({ personKey: 'r:jug1', organizerUid: 'orgA', organizerName: 'Org A', name: 'Jugador Demo', delta: 5000, reason: 'Carga de crédito', at: 1000 }, 'Org A');
    await store.adjustCredit({ personKey: 'r:jug1', organizerUid: 'orgA', organizerName: 'Org A', name: 'Jugador Demo', delta: -2000, reason: 'Pago de partido con crédito', at: 2000 }, 'Org A');
    await store.adjustCredit({ personKey: 'r:jug1', organizerUid: 'orgA', organizerName: 'Org A', name: 'Jugador Demo', delta: 1000, reason: 'Sobrante de pago a crédito', at: 3000 }, 'Org A');
    await store.adjustCredit({ personKey: 'r:jug1', organizerUid: 'orgB', organizerName: 'Org B', name: 'Jugador Demo', delta: 9000, reason: 'Carga de otro organizador', at: 4000 }, 'Org B');

    const page1 = await store.listCreditHistory({ organizerUid: 'orgA', personKeys: ['r:jug1'], limit: 2 });
    assert.equal(page1.items.length, 2);
    assert.equal(page1.hasMore, true);
    assert.deepEqual(page1.items.map((r) => r.delta), [1000, -2000]);

    const page2 = await store.listCreditHistory({ organizerUid: 'orgA', personKeys: ['r:jug1'], limit: 2, cursor: page1.cursor });
    assert.equal(page2.items.length, 1);
    assert.equal(page2.hasMore, false);
    assert.deepEqual(page2.items.map((r) => r.delta), [5000]);

    const otherOrg = await store.listCreditHistory({ organizerUid: 'orgB', personKeys: ['r:jug1'], limit: 10 });
    assert.equal(otherOrg.items.length, 1);
    assert.equal(otherOrg.items[0].delta, 9000);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('v307 Punto 4: layout de Crédito («Ver detalle» a la derecha del monto, Cargar y Devolver debajo) y modal paginado', () => {
  const app = read('js/app.js');
  const css = read('styles.css');
  assert.ok(app.includes('class="credit-head">' + '$' + '{line}' + '$' + '{detailBtn}</div>'));
  assert.ok(app.includes('class="credit-buttons"'));
  assert.ok(app.includes('id="credit-history-modal"'));
  assert.ok(app.includes('Todavía no hay movimientos de crédito registrados.'));
  assert.ok(app.includes('id="credit-history-more"'));
  assert.ok(css.includes('.credit-history-amount.pos'));
  assert.ok(css.includes('.credit-history-amount.neg'));
});

test('v307: versión f7c-v318 en sw.js, js/app.js y páginas HTML', () => {
  assert.ok(read('sw.js').includes("const VERSION = 'f7c-v318';"));
  assert.ok(read('js/app.js').includes("const APP_VERSION = 'f7c-v318';"));
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.ok(read(page).includes('f7c-v318'), page);
  }
});
