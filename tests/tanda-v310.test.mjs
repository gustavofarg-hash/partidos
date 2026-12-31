// v310: A confirmar en ficha, Organiza/Organizan con colores, cupo atómico en Autoservicio,
// creditHistory atómico + unión de fichas, baja por suspensión idempotente, playerCount atómico y diff liviano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchOrganizers, matchOrganizersText } from '../js/access.js';
import { mergeRosterPlan } from '../js/merge-roster.js';
import { hasViewChanged } from '../js/view-diff.js';
import { SELF_MATCH_FULL_TEXT } from '../js/self-signup.js';
import { createStore } from '../js/store.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

test('v310 Punto 1: badge «A confirmar» a la derecha del día en la ficha del jugador y consistente en listas', () => {
  const app = read('js/app.js');
  const css = read('styles.css');
  assert.ok(
    app.includes(`<div class="name">\${esc(capitalize(labelDate(match.date)))}\${match.toConfirm === true && !match.cancelled ? '<span class="badge to-confirm">A confirmar</span>' : ''}</div>`)
  );
  assert.ok(app.includes("m.toConfirm === true && !m.cancelled ? '<span class=\"badge to-confirm\">A confirmar</span>' : ''"));
  assert.ok(app.includes('id="match-to-confirm-badge">A confirmar</span>'));
  assert.ok(app.includes('class="badge to-confirm self-to-confirm">Partido a confirmar</span>'));
  assert.match(css, /\.signup-row \.who \.name\s*\{[^}]*display:\s*flex;/);
});

test('v310 Punto 2: Organiza/Organizan en orden alfabético, sin UIDs crudos, con colores y fuera de Autoservicio', () => {
  const staff = [
    { uid: 'uidMartin', name: 'Martín', role: 'organizer', active: true },
    { uid: 'uidGus', name: 'Gus', role: 'admin', active: true },
    { uid: 'uidAna', name: 'Ana', role: 'organizer', active: true },
    { uid: 'uidEx', name: 'Diego', role: 'organizer', active: false },
  ];
  const solo = { id: 'm1', viewers: ['uidGus'], adders: ['uidGus'], createdByUid: 'uidGus' };
  assert.equal(matchOrganizersText(solo, staff), 'Organiza: Gus');
  assert.deepEqual(matchOrganizers(solo, staff), { label: 'Organiza:', people: [{ uid: 'uidGus', name: 'Gus' }] });

  const open = { id: 'm2', viewers: ['*'], adders: ['*'], createdByUid: 'uidMartin' };
  assert.equal(matchOrganizersText(open, staff), 'Organizan: Ana, Gus, Martín');

  const pair = { id: 'm3', viewers: ['uidMartin', 'uidGus'], adders: ['uidMartin', 'uidGus'], createdByUid: 'uidMartin' };
  assert.equal(matchOrganizersText(pair, staff), 'Organizan: Gus, Martín');

  const oldHist = { id: 'm4', viewers: ['uidEx'], adders: ['uidEx'], createdByUid: 'uidEx' };
  assert.equal(matchOrganizersText(oldHist, staff), 'Organiza: Diego');

  const unknown = { id: 'm5', viewers: ['uidDesconocido999'], adders: ['uidDesconocido999'], createdByUid: 'uidDesconocido999' };
  assert.equal(matchOrganizers(unknown, staff), null);
  assert.equal(matchOrganizersText(unknown, staff), '');

  const app = read('js/app.js');
  assert.ok(app.includes('function matchOrganizersLineHtml('));
  assert.ok(app.includes("info.people.map((person) => orgNameHtml(person.name, person.uid)).join(', ')"));
  assert.ok(app.includes('<div class="match-note" data-venue>' + '$' + '{esc(placeOf(m))}</div>\n      ' + '$' + '{matchOrganizersLineHtml(m)}'));
  assert.ok(app.includes('<p class="hint" id="match-place">' + '$' + '{detailPlaceLine(m)}</p>\n      ' + '$' + "{matchOrganizersLineHtml(m, { tag: 'p', cls: 'hint match-organizers', id: 'match-organizers' })}"));
  const selfIdx = app.indexOf('function renderPlayerSignup(');
  const selfEnd = app.indexOf('function selfSignupFailureText(', selfIdx);
  assert.ok(selfIdx > 0 && selfEnd > selfIdx);
  assert.equal(app.slice(selfIdx, selfEnd).includes('matchOrganizersLineHtml'), false);
});

test('v310 Punto 3: cupo simultáneo en Autoservicio rechaza al segundo con match-full y aviso claro', async () => {
  globalThis.localStorage = memoryStorage();
  const store = await createStore(null, () => {});
  store.setActor({ uid: 'orgA', name: 'Gus', role: 'admin' });
  const matchId = await store.addMatch({ date: '2026-12-29', time: '20:00', perTeam: 5, capacity: 2 });
  const r1 = await store.addRoster({ name: 'Jugador Uno' });
  const r2 = await store.addRoster({ name: 'Jugador Dos' });
  const r3 = await store.addRoster({ name: 'Jugador Tres' });
  const match = { id: matchId, date: '2026-12-29', time: '20:00', capacity: 2, viewers: ['*'], adders: ['*'], playerVisible: true };
  await store.addPlayer(match, { name: 'Jugador Uno', rosterId: r1 }, 'Gus');
  await store.selfJoin(match, { id: r2, name: 'Jugador Dos' }, { waiting: false, organizer: { uid: 'orgA', name: 'Gus', token: 'tokA1234567890123456' } });
  await assert.rejects(
    () => store.selfJoin(match, { id: r3, name: 'Jugador Tres' }, { waiting: false, organizer: { uid: 'orgA', name: 'Gus', token: 'tokA1234567890123456' } }),
    (err) => err?.code === 'match-full' && err?.message === SELF_MATCH_FULL_TEXT
  );
  const waitId = await store.selfJoin(match, { id: r3, name: 'Jugador Tres' }, { waiting: true, organizer: { uid: 'orgA', name: 'Gus', token: 'tokA1234567890123456' } });
  assert.ok(waitId);
});

test('v310 Punto 4: creditHistory atómico en adjustCredit y saldo transferido en mergeRoster', async () => {
  const storeSrc = read('js/store.js');
  const adjStart = storeSrc.indexOf('async adjustCredit(input, who) {', storeSrc.indexOf('class FirebaseStore'));
  const adjEnd = storeSrc.indexOf('async listCreditHistory(', adjStart);
  const adjBody = storeSrc.slice(adjStart, adjEnd);
  assert.ok(adjBody.includes("tx.set(doc(this.db, 'creditHistory', histId), entry);"));
  assert.equal(adjBody.includes("this.fs.setDoc(doc(this.db, 'creditHistory'"), false);

  const plan = mergeRosterPlan({
    keep: { id: 'rKeep', name: 'Lucas Demo', holders: ['orgA'] },
    drop: { id: 'rDrop', name: 'Luquitas Demo', holders: ['orgA'] },
    name: 'Lucas Demo',
    phone: '',
    actor: { uid: 'orgA', name: 'Gus', role: 'admin' },
    credits: [
      { id: 'orgA__r:rDrop', personKey: 'r:rDrop', organizerUid: 'orgA', organizerName: 'Gus', amount: 4500, name: 'Luquitas Demo' },
    ],
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.creditMoves.length, 1);
  assert.equal(plan.creditMoves[0].fromDrop, true);

  globalThis.localStorage = memoryStorage();
  const store = await createStore(null, () => {});
  store.setActor({ uid: 'orgA', name: 'Gus', role: 'admin' });
  const keepId = await store.addRoster({ name: 'Lucas Demo' });
  const dropId = await store.addRoster({ name: 'Luquitas Demo' });
  await store.adjustCredit({
    personKey: 'r:' + dropId,
    organizerUid: 'orgA',
    organizerName: 'Gus',
    name: 'Luquitas Demo',
    delta: 4500,
    reason: 'Carga de crédito',
  }, 'Gus');
  await store.mergeRoster(keepId, dropId, { name: 'Lucas Demo', phone: '' });
  const hist = await store.listCreditHistory({ organizerUid: 'orgA', personKeys: ['r:' + keepId] });
  assert.ok(hist.items.some((item) => item.delta === 4500 && /unión de ficha/i.test(item.reason)));
});

test('v310 Punto 5: baja por suspensión con pago a crédito es atómica e idempotente (nunca acredita dos veces)', async () => {
  globalThis.localStorage = memoryStorage();
  const store = await createStore(null, () => {});
  store.setActor({ uid: 'orgA', name: 'Gus', role: 'admin' });
  const matchId = await store.addMatch({ date: '2026-12-30', time: '21:00', perTeam: 7, capacity: 14 });
  const rosterId = await store.addRoster({ name: 'Pedro Demo' });
  const match = { id: matchId, date: '2026-12-30', time: '21:00', capacity: 14 };
  const playerId = await store.addPlayer(match, { name: 'Pedro Demo', rosterId }, 'Gus');
  await store.setPayment(playerId, { paid: true, cash: 6000, cashTo: 'Gus' }, 'Gus');
  const creditInput = {
    personKey: 'r:' + rosterId,
    organizerUid: 'orgA',
    organizerName: 'Gus',
    name: 'Pedro Demo',
    rosterId,
    delta: 6000,
    reason: 'Baja por suspensión (pago a crédito)',
    match,
  };
  const first = await store.suspendRemoveWithCredit(playerId, { match, creditInput, who: 'Gus' });
  assert.deepEqual(first, { removed: true, credited: 6000 });
  const second = await store.suspendRemoveWithCredit(playerId, { match, creditInput, who: 'Gus' });
  assert.deepEqual(second, { removed: false, credited: 0 });
  const hist = await store.listCreditHistory({ organizerUid: 'orgA', personKeys: ['r:' + rosterId] });
  assert.equal(hist.items.length, 1);
  assert.equal(hist.items[0].delta, 6000);
});

test('v310 Punto 6: playerCount atómico (increment en altas, runTransaction en bajas y en Autoservicio)', () => {
  const storeSrc = read('js/store.js');
  assert.ok(storeSrc.includes('return { playerCount: fs.increment(Math.trunc(Number(delta))) };'));
  assert.ok(storeSrc.includes('async _adjustMatchCount(matchId, delta,'));
  // v336: misma transacción/lote, con la marca n6:.
  assert.ok(storeSrc.includes("{ playerCount: prev + 1, updatedAt: now, lastSelfAction: 'n6:' + id }"));
  assert.ok(storeSrc.includes("batch.update(doc(this.db, 'matches', player.matchId), { [Object.keys(countFix)[0]]: increment(-1), updatedAt: Date.now(), lastSelfAction: 'n6:' + playerId });"));
});

test('v310 Punto 7: detección liviana de redibujos sin JSON.stringify masivo', () => {
  const arr1 = [{ id: 'a' }];
  const arr2 = [{ id: 'b' }];
  const meta1 = { from: '2026-12-01', to: '2026-12-31', caption: '30 partidos' };
  const meta2 = { from: '2026-12-01', to: '2026-12-31', caption: '30 partidos' };
  const meta3 = { from: '2026-12-01', to: '2026-12-31', caption: '31 partidos' };
  assert.equal(hasViewChanged(null, [arr1, meta1, false]), true);
  assert.equal(hasViewChanged([arr1, meta1, false], [arr1, meta2, false]), false);
  assert.equal(hasViewChanged([arr1, meta1, false], [arr2, meta2, false]), true);
  assert.equal(hasViewChanged([arr1, meta1, false], [arr1, meta3, false]), true);
  assert.equal(hasViewChanged([arr1, meta1, false], [arr1, meta1, true]), true);
  const app = read('js/app.js');
  assert.equal(app.includes('const stamp = JSON.stringify([app.matches,'), false);
  assert.ok(app.includes('hasViewChanged(app.viewSlots, nextSlots)'));
});

test('v310: versión f7c-v353 y js/view-diff.js en precache del Service Worker', () => {
  const sw = read('sw.js');
  assert.match(sw, /const VERSION = 'f7c-v353';/);
  assert.ok(sw.includes("'js/view-diff.js'"));
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v353';/);
});
