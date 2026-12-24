// v286: unir contactos duplicados de la agenda. Nombres inventados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createDemoStore, DEMO_STORAGE_KEY } from '../js/store.js';
import {
  canOfferMerge,
  duplicateContactPairs,
  mergeBlockReason,
  mergeRosterPlan,
  overlapAsk,
  overlapMatches,
  ownHeldContacts,
  paymentChoiceLabel,
  signupRank,
  MERGE_NOT_OWN,
  MERGE_PAYMENT_CHOICE,
  phoneMergePlan,
} from '../js/merge-roster.js';
import { playerMoreItems } from '../js/player-more.js';
import { personKey } from '../js/roster.js';
import { attachPhone, canonicalWa, contactForRoster } from '../js/privacy.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const more = readFileSync(new URL('../js/player-more.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

function memStore(key) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = key || `${DEMO_STORAGE_KEY}-v286-${Math.random().toString(36).slice(2)}`;
  store.setActor({ uid: 'org-gus', name: 'Gustavo', role: 'organizer' });
  return { store, mem };
}

const gus = { uid: 'org-gus', name: 'Gustavo', role: 'organizer' };
const martin = { uid: 'org-tin', name: 'Martín', role: 'organizer' };

test('se puede unir un contacto propio, también si es compartido; no uno ajeno', () => {
  const own = { id: 'a', name: 'Gonzalo Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  const shared = { id: 'b', name: 'Gonzalu Pérez', holders: ['org-gus', 'org-tin'], createdByUid: 'org-gus' };
  const foreign = { id: 'c', name: 'Laura Benítez', holders: ['org-tin'], createdByUid: 'org-tin' };
  assert.equal(canOfferMerge(own, gus), true);
  assert.equal(canOfferMerge(shared, gus), true);
  assert.equal(canOfferMerge(foreign, gus), false);
  assert.deepEqual(ownHeldContacts([own, shared, foreign], gus).map((row) => row.id), ['a', 'b']);
  assert.equal(mergeBlockReason({ keep: own, drop: shared, actor: gus }), null);
  assert.equal(mergeBlockReason({ keep: own, drop: foreign, actor: gus }).code, MERGE_NOT_OWN);
});

test('Buscar duplicados arma pares con similarPlayerNames (nombres inventados)', () => {
  const contacts = [
    { id: '1', name: 'Gonzalo Pérez' },
    { id: '2', name: 'Gonzalu Pérez' },
    { id: '3', name: 'Juan' },
    { id: '4', name: 'Juan Pérez' },
    { id: '5', name: 'Laura Benítez' },
  ];
  const pairs = duplicateContactPairs(contacts);
  const keys = pairs.map((p) => [p.a.name, p.b.name].sort().join(' + ')).sort();
  assert.ok(keys.includes('Gonzalo Pérez + Gonzalu Pérez'));
  assert.ok(keys.includes('Juan + Juan Pérez'));
  assert.equal(keys.some((row) => row.includes('Laura')), false);
});

test('aviso si ambos están en el mismo partido; si los dos pagaron, hay que elegir el pago', () => {
  const players = [
    { id: 'p1', rosterId: 'keep', matchId: 'm1', name: 'Gonzalo Pérez', paid: true, amount: 5000, method: 'efectivo' },
    { id: 'p2', rosterId: 'drop', matchId: 'm1', name: 'Gonzalu Pérez', paid: true, amount: 7000, method: 'transferencia' },
    { id: 'p3', rosterId: 'keep', matchId: 'm2', name: 'Gonzalo Pérez' },
  ];
  const matches = [
    { id: 'm1', date: '2026-12-12', time: '21:00' },
    { id: 'm2', date: '2026-12-13', time: '19:00' },
  ];
  const overlaps = overlapMatches('keep', 'drop', players, matches);
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].matchId, 'm1');
  assert.equal(overlaps[0].keepPaid, true);
  assert.equal(overlaps[0].dropPaid, true);
  const text = overlapAsk(overlaps);
  assert.match(text, /mismo partido/);
  assert.match(text, /21:00/);
  const keep = { id: 'keep', name: 'Gonzalo Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  const drop = { id: 'drop', name: 'Gonzalu Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  assert.equal(mergeBlockReason({ keep, drop, actor: gus }), null);
  const waiting = mergeRosterPlan({ keep, drop, name: 'Gonzalo Pérez', phone: '', actor: gus, players, matches });
  assert.equal(waiting.ok, false);
  assert.equal(waiting.code, MERGE_PAYMENT_CHOICE);
  assert.match(paymentChoiceLabel(players[0]), /\$5\.000/);
  assert.match(paymentChoiceLabel(players[0]), /efectivo/i);
  const plan = mergeRosterPlan({
    keep, drop, name: 'Gonzalo Pérez', phone: '', actor: gus, players, matches,
    paymentChoices: { m1: 'drop' },
  });
  assert.equal(plan.ok, true);
  const copied = plan.playerPatches.find((row) => row.id === 'p1');
  assert.equal(copied.patch.amount, 7000);
  assert.equal(copied.patch.method, 'transferencia');
});

test('no bloquea si ambos tienen link de Autoservicio; se conserva el de la ficha que queda', () => {
  const keep = { id: 'keep', name: 'Gonzalo Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  const drop = { id: 'drop', name: 'Gonzalu Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  assert.equal(mergeBlockReason({ keep, drop, actor: gus, keepLocked: true, dropLocked: true }), null);
  const plan = mergeRosterPlan({ keep, drop, name: 'Gonzalo Pérez', phone: '', actor: gus, keepLocked: true, dropLocked: true });
  assert.equal(plan.ok, true);
  assert.equal(plan.moveLock, false);
  assert.equal(plan.redirect.intoId, 'keep');
});

test('en un partido en común queda el mejor estado: titular > pendiente > espera', () => {
  assert.equal(signupRank({}), 3);
  assert.equal(signupRank({ tentative: true }), 2);
  assert.equal(signupRank({ waiting: true }), 1);
  const keep = { id: 'keep', name: 'Gonzalo Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  const drop = { id: 'drop', name: 'Gonzalu Pérez', holders: ['org-gus'], createdByUid: 'org-gus' };
  const players = [
    { id: 'p1', rosterId: 'keep', matchId: 'm1', name: 'Gonzalo Pérez', waiting: true, waitOrder: 2 },
    { id: 'p2', rosterId: 'drop', matchId: 'm1', name: 'Gonzalu Pérez' },
  ];
  const matches = [{ id: 'm1', date: '2026-12-12', time: '21:00' }];
  const plan = mergeRosterPlan({ keep, drop, name: 'Gonzalo Pérez', phone: '', actor: gus, players, matches });
  assert.equal(plan.ok, true);
  const patch = plan.playerPatches.find((row) => row.id === 'p1').patch;
  assert.equal(patch.waiting, false);
  assert.equal(patch.tentative, false);
  assert.equal(plan.playerDeletes.some((row) => row.id === 'p2'), true);
});

test('el plan pasa anotaciones y crédito al que queda y borra al duplicado del mismo partido', () => {
  const keep = { id: 'keep', name: 'Gonzalo Pérez', holders: ['org-gus'], createdByUid: 'org-gus', phone: '1155550101' };
  const drop = { id: 'drop', name: 'Gonzalu Pérez', holders: ['org-gus'], createdByUid: 'org-gus', phone: '' };
  const players = [
    { id: 'p1', rosterId: 'keep', matchId: 'm1', name: 'Gonzalo Pérez' },
    { id: 'p2', rosterId: 'drop', matchId: 'm1', name: 'Gonzalu Pérez', paid: true, amount: 5000, method: 'efectivo' },
    { id: 'p3', rosterId: 'drop', matchId: 'm2', name: 'Gonzalu Pérez' },
    { id: 'g1', rosterId: '', matchId: 'm1', name: 'Invitado 1', invitedBy: 'p2', invitedByName: 'Gonzalu Pérez' },
  ];
  const matches = [
    { id: 'm1', date: '2026-12-12', time: '21:00' },
    { id: 'm2', date: '2026-12-13', time: '19:00' },
  ];
  const credits = [{ id: 'c1', personKey: 'r:drop', organizerUid: 'org-gus', organizerName: 'Gustavo', amount: 800, name: 'Gonzalu Pérez' }];
  const plan = mergeRosterPlan({
    keep, drop, name: 'Gonzalo Pérez', phone: '1155550101', actor: gus, players, matches, credits,
  });
  assert.equal(plan.ok, true);
  assert.ok(plan.playerDeletes.some((row) => row.id === 'p2'));
  const copied = plan.playerPatches.find((row) => row.id === 'p1');
  assert.equal(copied.patch.amount, 5000);
  const moved = plan.playerPatches.find((row) => row.id === 'p3');
  assert.equal(moved.patch.rosterId, 'keep');
  assert.equal(moved.patch.name, 'Gonzalo Pérez');
  assert.ok(plan.invitedByMoves.some((row) => row.id === 'g1' && row.invitedBy === 'p1'));
  assert.ok(plan.creditMoves.some((row) => row.fromKey === 'r:drop' && row.toKey.startsWith('p:')));
  assert.equal(plan.redirect.intoId, 'keep');
});

test('el store une nombre, teléfono, partidos y crédito, y borra el duplicado', async () => {
  const { store, mem } = memStore();
  await store.init();
  const keepId = await store.addRoster({ name: 'Gonzalo Pérez', phone: '11 5555-0101' }, 'Gustavo');
  const dropId = await store.addRoster({ name: 'Gonzalu Pérez', phone: '11 5555-0102' }, 'Gustavo');
  const matchA = await store.addMatch({ date: '2026-12-12', time: '21:00', price: 5000 }, 'Gustavo');
  const matchB = await store.addMatch({ date: '2026-12-13', time: '19:00', price: 5000 }, 'Gustavo');
  const load = () => JSON.parse(mem.get(store.key));
  const pKeep = await store.addPlayer({ id: matchA, date: '2026-12-12', ...load().matches[matchA] }, { name: 'Gonzalo Pérez', phone: '11 5555-0101', rosterId: keepId }, 'Gustavo');
  const pDrop = await store.addPlayer({ id: matchB, date: '2026-12-13', ...load().matches[matchB] }, { name: 'Gonzalu Pérez', phone: '11 5555-0102', rosterId: dropId }, 'Gustavo');
  await store.adjustCredit({ personKey: `r:${dropId}`, organizerUid: 'org-gus', organizerName: 'Gustavo', name: 'Gonzalu Pérez', delta: 800 }, 'Gustavo');
  const result = await store.mergeRoster(keepId, dropId, { name: 'Gonzalo Pérez', phone: '11 5555-0101' });
  assert.equal(result, keepId);
  const db = load();
  assert.ok(db.roster[keepId]);
  assert.equal(db.roster[dropId], undefined);
  assert.equal(db.players[pDrop].rosterId, keepId);
  assert.equal(db.players[pDrop].name, 'Gonzalo Pérez');
  assert.equal(db.players[pKeep].rosterId, keepId);
  const destKey = personKey({ id: keepId, rosterId: keepId, phone: db.contacts?.roster?.[keepId]?.phone || '1155550101' }, []);
  const credit = Object.values(db.credits || {}).find((row) => row.personKey === destKey || row.personKey === `r:${keepId}`);
  assert.ok(credit, 'el crédito tiene que pasar al contacto que queda');
  assert.equal(credit.amount, 800);
  assert.equal(db.rosterRedirects[dropId].intoId, keepId);
});

test('si coinciden en un partido y solo el duplicado pagó, el pago queda en el que se mantiene', async () => {
  const { store, mem } = memStore();
  await store.init();
  const keepId = await store.addRoster({ name: 'Gonzalo Pérez' }, 'Gustavo');
  const dropId = await store.addRoster({ name: 'Gonzalu Pérez' }, 'Gustavo');
  const matchA = await store.addMatch({ date: '2026-12-12', time: '21:00', price: 5000 }, 'Gustavo');
  const db0 = () => {
    const db = JSON.parse(mem.get(store.key));
    return { id: matchA, date: '2026-12-12', ...db.matches[matchA] };
  };
  const pKeep = await store.addPlayer(db0(), { name: 'Gonzalo Pérez', rosterId: keepId }, 'Gustavo');
  const pDrop = await store.addPlayer(db0(), { name: 'Gonzalu Pérez', rosterId: dropId }, 'Gustavo');
  await store.updatePlayer(pDrop, { paid: true, amount: 5000, method: 'efectivo' });
  await store.mergeRoster(keepId, dropId, { name: 'Gonzalo Pérez', phone: '' });
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.players[pDrop], undefined);
  assert.equal(db.players[pKeep].paid, true);
  assert.equal(db.players[pKeep].amount, 5000);
  assert.equal(db.players[pKeep].rosterId, keepId);
});

test('si ambos pagaron, el store deja el pago que eligió el organizador', async () => {
  const { store, mem } = memStore();
  await store.init();
  const keepId = await store.addRoster({ name: 'Gonzalo Pérez' }, 'Gustavo');
  const dropId = await store.addRoster({ name: 'Gonzalu Pérez' }, 'Gustavo');
  const matchA = await store.addMatch({ date: '2026-12-12', time: '21:00', price: 7000 }, 'Gustavo');
  const db0 = () => {
    const db = JSON.parse(mem.get(store.key));
    return { id: matchA, date: '2026-12-12', ...db.matches[matchA] };
  };
  const pKeep = await store.addPlayer(db0(), { name: 'Gonzalo Pérez', rosterId: keepId }, 'Gustavo');
  const pDrop = await store.addPlayer(db0(), { name: 'Gonzalu Pérez', rosterId: dropId }, 'Gustavo');
  await store.updatePlayer(pKeep, { paid: true, amount: 5000, method: 'efectivo' });
  await store.updatePlayer(pDrop, { paid: true, amount: 7000, method: 'transferencia' });
  await store.mergeRoster(keepId, dropId, { name: 'Gonzalo Pérez', phone: '', paymentChoices: { [matchA]: 'drop' } });
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.players[pDrop], undefined);
  assert.equal(db.players[pKeep].amount, 7000);
  assert.equal(db.players[pKeep].method, 'transferencia');
});

test('une ficha compartida y conserva holders y names del otro organizador', async () => {
  const { store, mem } = memStore();
  await store.init();
  const keepId = await store.addRoster({ name: 'Gonzalo Pérez', phone: '11 5555-0101' }, 'Gustavo');
  const dropId = await store.addRoster({ name: 'Gonzalu Pérez' }, 'Gustavo');
  const db = JSON.parse(mem.get(store.key));
  db.roster[dropId].holders = ['org-gus', 'org-tin'];
  db.roster[dropId].names = { 'org-tin': { name: 'Gonza', shortName: 'Gonza' } };
  mem.set(store.key, JSON.stringify(db));
  await store.mergeRoster(keepId, dropId, { name: 'Gonzalo Pérez', phone: '11 5555-0101' });
  const next = JSON.parse(mem.get(store.key));
  assert.ok(next.roster[keepId].holders.includes('org-gus'));
  assert.ok(next.roster[keepId].holders.includes('org-tin'));
  assert.equal(next.roster[keepId].names['org-tin'].name, 'Gonza');
  assert.equal(next.roster[dropId], undefined);
});

test('si el otro organizador ve un teléfono distinto, no se bloquea y cada uno sigue con el suyo', () => {
  const keep = { id: 'keep', name: 'Gonzalo Pérez', holders: ['org-gus'], createdByUid: 'org-gus', phone: '1155550101' };
  const drop = { id: 'drop', name: 'Gonzalu Pérez', holders: ['org-gus', 'org-tin'], createdByUid: 'org-gus', phone: '1155550102' };
  assert.equal(mergeBlockReason({ keep, drop, actor: gus, phone: '1155550101' }), null);
  const phones = phoneMergePlan({
    keep, drop, actor: gus, phone: '1155550101',
    keepContact: { phone: '1155550101', ownerUid: 'org-gus' },
    dropContact: { phone: '1155550102', ownerUid: 'org-tin' },
  });
  assert.equal(phones.dropReserved, true);
  assert.equal(phones.leaveDropContact, true);
  assert.equal(phones.writeKeepChosen, true);
  const contacts = {
    keep: { phone: '1155550101', ownerUid: 'org-gus', readers: ['org-gus'] },
    drop: { phone: '1155550102', ownerUid: 'org-tin', readers: ['org-tin'] },
  };
  const redirects = { drop: { intoId: 'keep' } };
  const forGus = contactForRoster('keep', contacts, redirects, 'org-gus');
  const forTin = contactForRoster('keep', contacts, redirects, 'org-tin');
  assert.equal(forGus.phone, '1155550101');
  assert.equal(forTin.phone, '1155550102');
  assert.equal(attachPhone({ id: 'keep', holders: ['org-gus', 'org-tin'] }, forTin, 'org-tin').phone, '1155550102');
  assert.equal(attachPhone({ id: 'keep', holders: ['org-gus', 'org-tin'] }, forGus, 'org-gus').phone, '1155550101');
});

test('al unir, el store deja el teléfono del otro organizador y el que une ve el que eligió', async () => {
  const { store, mem } = memStore();
  await store.init();
  const keepId = await store.addRoster({ name: 'Gonzalo Pérez', phone: '11 5555-0101' }, 'Gustavo');
  const dropId = await store.addRoster({ name: 'Gonzalu Pérez', phone: '11 5555-0102' }, 'Gustavo');
  const db0 = JSON.parse(mem.get(store.key));
  db0.roster[dropId].holders = ['org-gus', 'org-tin'];
  db0.roster[dropId].names = { 'org-tin': { name: 'Gonza', shortName: 'Gonza' } };
  mem.set(store.key, JSON.stringify(db0));
  await store.mergeRoster(keepId, dropId, { name: 'Gonzalo Pérez', phone: '11 5555-0101' });
  const next = JSON.parse(mem.get(store.key));
  const contacts = next.contacts.roster;
  const redirects = next.rosterRedirects;
  const a = canonicalWa('11 5555-0101');
  const b = canonicalWa('11 5555-0102');
  assert.equal(contacts[keepId].phone, a);
  assert.equal(contacts[dropId].phone, b);
  assert.equal(contactForRoster(keepId, contacts, redirects, 'org-gus').phone, a);
  assert.equal(contactForRoster(keepId, contacts, redirects, 'org-tin').phone, b);
  assert.equal(next.roster[keepId].names['org-tin'].name, 'Gonza');
});

test('el menú de 3 puntitos de la ficha trae Unir; no hay botón en la ficha', () => {
  assert.doesNotMatch(app, /id="profile-merge"/);
  assert.doesNotMatch(css, /#profile-merge/);
  assert.match(more, /Unir con otro contacto/);
  assert.match(app, /canMerge = id === 'profile-more'/);
  assert.match(app, /kind === 'merge'/);
  assert.match(app, /function openMergePayments/);
  assert.match(app, /id="roster-dups">Duplicados<\/button>/); // v316: el botón pasó a la barra de filtros
  assert.match(app, /#\/jugadores\/duplicados/);
  assert.match(app, /askConfirm\(overlapAsk\(overlaps\), \{ okText: 'Unir igual' \}\)/);
  assert.match(app, /store\.mergeRoster/);
  assert.match(sw, /js\/merge-roster\.js/);
  assert.match(css, /html\.dark \.merge-set/);
  const v286 = css.indexOf('/* v286:');
  assert.ok(v286 >= 0);
  assert.doesNotMatch(css.slice(v286), /prefers-color-scheme/);
  assert.match(sw, /const VERSION = 'f7c-v317'/);
  assert.match(app, /const APP_VERSION = 'f7c-v317'/);
  assert.deepEqual(
    playerMoreItems({ canReset: true, canCredit: true, creditAmount: 10, canMerge: true }).map((i) => i.label),
    ['🔃 Resetear link', 'Compartir link', 'Unir con otro contacto', 'Cargar Crédito', 'Devolver Crédito'],
  );
  assert.deepEqual(
    playerMoreItems({ canReset: true, canCredit: true, creditAmount: 10 }).map((i) => i.label),
    ['🔃 Resetear link', 'Compartir link', 'Cargar Crédito', 'Devolver Crédito'],
  );
});

test('las reglas de Firestore permiten unir holders y names del otro organizador', () => {
  assert.match(rules, /function holdersUnionOk/);
  assert.match(rules, /function namesUnionOk/);
  assert.match(rules, /mergeRedirectOk/);
  assert.match(rules, /v286: unir con un duplicado/);
});
