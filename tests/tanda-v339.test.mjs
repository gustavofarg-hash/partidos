// v339: nombres con «y», botón de rechazo en claro y avisos con invitados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { joinNames, groupNoticeText, dropNoticeText } from '../js/self-guests.js';
import { joinNames as sharedJoin, guestGroupDupText } from '../js/guests.js';
import { groupConfirmWhatsAppText } from '../js/confirm-notice.js';

const require = createRequire(import.meta.url);
const fn = require('../functions/logic.js');
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');

test('v339: versión', () => {
  assert.match(read('sw.js'), /f7c-v353/);
  assert.match(app, /APP_VERSION = 'f7c-v353'/);
});

test('v339: «y» y «e» antes del último nombre', () => {
  assert.equal(joinNames, sharedJoin);
  const cases = [
    [[], ''],
    [['Leo'], 'Leo'],
    [['Leo', 'Nico'], 'Leo y Nico'],
    [['Leo', 'Nico', 'Tomi'], 'Leo, Nico y Tomi'],
    [['Leo', 'Ignacio'], 'Leo e Ignacio'],
    [['Leo', 'Iván'], 'Leo e Iván'],
    [['Leo', 'Hilario'], 'Leo e Hilario'],
    [['Leo', 'ÍÑIGO'], 'Leo e ÍÑIGO'],
    [['Leo', 'ismael'], 'Leo e ismael'],
    [['Leo', 'Hielo'], 'Leo y Hielo'],
    [['Leo', 'Ian'], 'Leo y Ian'],
    [['Leo', 'Iona'], 'Leo y Iona'],
    [['Leo', 'Hugo'], 'Leo y Hugo'],
    [['Ignacio', 'Leo'], 'Ignacio y Leo'],
  ];
  for (const [names, want] of cases) {
    assert.equal(joinNames(names), want);
    assert.equal(fn.joinNames(names), want);
  }
});

test('v339: los avisos de grupos usan la misma unión', () => {
  const g = (...n) => n.map((name) => ({ name }));
  assert.equal(groupNoticeText({ hostName: 'Tito', guests: g('Leo', 'Nico'), kind: 'group' }), 'Tito se quiere anotar con 2 invitados: Leo y Nico');
  assert.equal(groupNoticeText({ hostName: 'Tito', guests: g('Leo'), kind: 'group' }), 'Tito se quiere anotar con 1 invitado: Leo');
  assert.equal(groupNoticeText({ hostName: 'Tito', guests: g('Leo', 'Ivo'), kind: 'later' }), 'Tito quiere sumar a 2 invitados: Leo e Ivo');
  assert.equal(groupNoticeText({ hostName: 'Tito', guests: g('Leo', 'Nico', 'Tomi'), kind: 'waiting' }), 'Tito se anotó en la lista de espera con 3 invitados: Leo, Nico y Tomi');
  for (const kind of ['group', 'later', 'waiting']) {
    for (const guests of [g('Leo'), g('Leo', 'Nico'), g('Leo', 'Nico', 'Ignacio')]) {
      assert.equal(fn.groupNoticeText({ hostName: 'Tito', guests, kind }), groupNoticeText({ hostName: 'Tito', guests, kind }));
    }
  }
  assert.equal(dropNoticeText({ kind: 'host', name: 'Tito', guests: ['Leo', 'Iván'] }), 'Tito se bajó con sus invitados Leo e Iván');
  assert.match(groupConfirmWhatsAppText('Tito', { date: '2026-12-31', time: '20:00' }, g('Leo', 'Nico', 'Tomi')), /Leo, Nico y Tomi/);
  assert.match(guestGroupDupText('form', ['Leo', 'Ivo']), /Leo e Ivo/);
  assert.doesNotMatch(app, /sus invitados \(\$\{[^}]*join\(', '\)/);
  assert.match(app, /¿Quitar también a sus invitados \(\$\{joinNames\(/);
  assert.match(app, /¿Bajar también a sus invitados \(\$\{joinNames\(/);
});

test('v339: rechazo en tema claro con fondo claro', () => {
  const css = read('styles.css');
  assert.match(css, /html:root:not\(\.dark\) #pending-signups \.btn\.danger\[data-sg-reject\] \{ background: #fff6f6; color: var\(--danger\); \}/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{ \.btn\.danger \{ background: #2a1515; \} \}/);
});

const RID = 'FichaFicticia0000339';
const match = { id: 'm1', date: '2026-12-31', time: '20:00', venueName: 'Sede Ficticia' };
const WHEN = '31/12 · 20:00 · Sede Ficticia';
const HID = 'm1__' + RID;
const host = (o = {}) => ({ matchId: 'm1', name: 'Tito', rosterId: RID, selfSignup: true, tentative: true, waiting: false, ...o });
const guest = (slot, name, o = {}) => ({ matchId: 'm1', name, selfSignup: true, selfGuest: true, guestSlot: slot, invitedBy: HID, tentative: true, waiting: false, ...o });

function fakeDb(docs, { fail = false } = {}) {
  return {
    doc: (p) => ({ path: p }),
    collection: (c) => ({
      where: (k, _op, v) => {
        const q = { query: true, c, k, v };
        q.get = async () => { if (fail) throw new Error('x'); return snap(q); };
        return q;
      },
    }),
  };
  function snap(q) {
    return { docs: Object.entries(docs).filter(([p, d]) => p.startsWith(q.c + '/') && d[q.k] === q.v).map(([p, d]) => ({ id: p.slice(q.c.length + 1), data: () => d })) };
  }
}
const ping = (kind, o = {}) => ({ kind, name: 'Tito', playerId: HID, rosterId: RID, matchId: 'm1', createdAt: 100000, ...o });

test('v339: push con invitados sin botones; solo, igual que antes', async () => {
  const solo = await fn.signupPush(fakeDb({ ['players/' + HID]: host() }), ping('alta'), match, '');
  assert.deepEqual(solo, { copy: fn.pushCopy('alta', { name: 'Tito' }, match, ''), buttons: true });

  const docs = { ['players/' + HID]: host(), ['players/' + HID + '__g2']: guest(2, 'Nico'), ['players/' + HID + '__g1']: guest(1, 'Leo'), 'players/otro': guest(1, 'Ajeno', { invitedBy: 'x' }) };
  const group = await fn.signupPush(fakeDb(docs), ping('alta'), match, '');
  assert.equal(group.buttons, false);
  assert.equal(group.copy.body, 'Tito se quiere anotar con 2 invitados: Leo y Nico. ' + WHEN);
  assert.match(group.copy.url, /#\/a-confirmar$/);
  const fields = fn.pushFields('alta', group.copy, { actionToken: '', playerId: HID });
  assert.equal(fields.actionToken, undefined);
  assert.equal(fields.decideUrl, undefined);

  const one = await fn.signupPush(fakeDb({ ['players/' + HID]: host(), ['players/g']: guest(1, 'Leo') }), ping('alta'), match, '');
  assert.equal(one.copy.body, 'Tito se quiere anotar con 1 invitado: Leo. ' + WHEN);

  const later = { ['players/' + HID]: host({ tentative: null }), 'players/a': guest(1, 'Viejo', { tentative: null }), 'players/b': guest(2, 'Leo') };
  const l1 = await fn.signupPush(fakeDb(later), ping('alta'), match, '');
  assert.equal(l1.copy.body, 'Tito quiere sumar a Leo. ' + WHEN);
  assert.equal(l1.buttons, false);
  later['players/c'] = guest(3, 'Ivo');
  assert.equal((await fn.signupPush(fakeDb(later), ping('alta'), match, '')).copy.body, 'Tito quiere sumar a 2 invitados: Leo e Ivo. ' + WHEN);

  const w = { waiting: true, tentative: false };
  const wait = await fn.signupPush(fakeDb({ ['players/' + HID]: host(w), 'players/a': guest(1, 'Leo', w), 'players/b': guest(2, 'Nico', w) }), ping('espera'), match, '');
  assert.equal(wait.copy.body, 'Tito se anotó en la lista de espera con 2 invitados: Leo y Nico. ' + WHEN);
  assert.equal(wait.buttons, false);
  assert.deepEqual((await fn.signupPush(fakeDb({ ['players/' + HID]: host(w) }), ping('espera'), match, '')).copy, fn.pushCopy('espera', { name: 'Tito' }, match, ''));

  const broken = await fn.signupPush(fakeDb({}, { fail: true }), ping('alta'), match, '');
  assert.equal(broken.buttons, false);
  assert.match(read('functions/index.js'), /if \(buttons\) \{/);
});

test('v339: push de baja con invitados', async () => {
  const g = await fn.signupPush(fakeDb({ ['players/' + HID]: host({ tentative: null }) }), ping('baja', { name: 'Leo', playerId: HID + '__g1' }), match, '');
  assert.equal(g.copy.body, 'Leo (invitado de Tito) se bajó. ' + WHEN);
  const notice = { matchId: 'm1', rosterId: RID, name: 'Tito', kind: 'host', guests: ['Leo', 'Nico'], createdAt: 99000 };
  const h = await fn.signupPush(fakeDb({ 'dropNotices/n': notice }), ping('baja'), match, '');
  assert.equal(h.copy.body, 'Tito se bajó con sus invitados Leo y Nico. ' + WHEN);
  const solo = await fn.signupPush(fakeDb({ 'dropNotices/n': { ...notice, guests: [] } }), ping('baja'), match, '');
  assert.equal(solo.copy.body, 'Tito se bajó. ' + WHEN);
});

test('v339: decideInTransaction no decide un anfitrión con invitados', async () => {
  const run = async (extra, decision) => {
    const docs = { 'signupActions/t': { playerId: HID, uid: '', used: false, expiresAt: Date.now() + 60000 }, ['players/' + HID]: host(), 'matches/m1': { playerCount: 3 }, ...extra };
    const db = fakeDb(docs);
    const writes = [];
    const tx = {
      get: async (ref) => { assert.equal(writes.length, 0); if (ref.query) return ref.get(); return { exists: !!docs[ref.path], data: () => docs[ref.path] }; },
      update: (ref) => writes.push(ref.path),
      delete: (ref) => writes.push(ref.path),
    };
    const out = await fn.decideInTransaction(db, tx, db.doc('signupActions/t'), decision, 1);
    return { out, writes };
  };
  for (const d of ['aceptar', 'rechazar']) {
    const r = await run({ 'players/g': guest(1, 'Leo') }, d);
    assert.deepEqual(r.out, { ok: false, status: 409, error: fn.GROUP_REFUSAL, group: true });
    assert.deepEqual(r.writes, []);
  }
  for (const o of [{ tentative: null }, { tentative: false, waiting: true }]) {
    const r = await run({ 'players/g': guest(1, 'Leo', o) }, 'rechazar');
    assert.equal(r.out.group, true);
    assert.deepEqual(r.writes, []);
    assert.equal((await run({ 'players/g': guest(1, 'Leo', o) }, 'aceptar')).out.op, 'confirm');
  }
  assert.equal((await run({ 'players/g': guest(1, 'Leo', { matchId: 'm2' }) }, 'rechazar')).out.op, 'delete');
});

function loadSw(fetchImpl) {
  const handlers = {}; const shown = []; const opened = []; let background;
  const self = {
    location: { pathname: '/partidos/sw.js', href: 'https://ficticio.test/partidos/sw.js' },
    addEventListener: (t, f) => { handlers[t] = f; },
    registration: { scope: 'https://ficticio.test/partidos/', showNotification: async (title, note) => { shown.push(note); } },
    clients: { matchAll: async () => [], claim: async () => {}, openWindow: async (u) => { opened.push(u); } },
    skipWaiting: async () => {},
  };
  const ctx = { self, importScripts: () => {}, firebase: { initializeApp: () => {}, messaging: () => ({ onBackgroundMessage: (f) => { background = f; } }) },
    caches: { open: async () => ({ put: async () => {} }), keys: async () => [], delete: async () => {} }, fetch: fetchImpl, Request: class {}, URL, Promise, Date, JSON, console };
  vm.createContext(ctx);
  vm.runInContext(read('sw.js'), ctx);
  const click = async (action, data) => { const w = []; handlers.notificationclick({ action, notification: { close() {}, data }, waitUntil: (p) => w.push(p) }); await Promise.all(w); };
  return { shown, opened, click, push: (data) => background({ data }) };
}

test('v339: el worker abre la app sin botones y explica el rechazo del grupo', async () => {
  const url = 'https://ficticio.test/partidos/#/a-confirmar';
  const sw = loadSw(async () => ({ ok: false, status: 409, json: async () => ({ ok: false, error: fn.GROUP_REFUSAL, group: true }) }));
  await sw.push({ kind: 'alta', title: 'Mis Partidos', body: 'x', url });
  assert.equal(sw.shown[0].actions, undefined);
  await sw.click('', sw.shown[0].data);
  assert.deepEqual(sw.opened, [url]);
  for (const action of ['aceptar', 'rechazar']) {
    await sw.click(action, { actionToken: 'a'.repeat(64), decideUrl: 'https://f.test/d', url });
    const note = sw.shown.at(-1);
    assert.equal(note.body, fn.GROUP_REFUSAL);
    assert.equal(note.data.url, url);
  }
});

test('v339 (emulador): notifySelfSignup y decideSignup con invitados', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  process.env.GCLOUD_PROJECT ||= 'demo-v339';
  let messaging;
  try { messaging = require('../functions/node_modules/firebase-admin/lib/messaging/index.js'); }
  catch { t.skip('sin firebase-admin en functions/node_modules'); return; }
  const sent = [];
  const fake = { sendEachForMulticast: async (msg) => { sent.push(msg); return { responses: msg.tokens.map(() => ({ success: true })) }; } };
  Object.defineProperty(messaging, 'getMessaging', { value: () => fake, configurable: true, writable: true });
  const fns = require('../functions/index.js');
  const db = require('../functions/node_modules/firebase-admin/lib/firestore/index.js').getFirestore();
  for (const col of ['users', 'matches', 'players', 'signupActions', 'organizerTokens', 'log', 'signupPings', 'roster', 'dropNotices']) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
  await db.doc('users/orgA').set({ role: 'organizer', name: 'Pablo', active: true });
  await db.doc('matches/m1').set({ ...match, capacity: 14, createdByUid: 'orgA', adders: ['orgA'], playerCount: 3 });
  await db.doc('organizerTokens/a').set({ uid: 'orgA', token: 'devA' });
  const fire = async (kind, o = {}) => {
    sent.length = 0;
    await fns.notifySelfSignup.run({ data: { data: () => ping(kind, { organizerUid: 'orgA', ...o }), ref: db.doc('signupPings/p') }, params: { pingId: 'p' } });
    return sent[0].data;
  };
  await db.doc('players/' + HID).set(host());
  const solo = await fire('alta');
  assert.equal(solo.body, 'Tito se anotó y espera confirmación. ' + WHEN);
  assert.match(solo.actionToken, /^[a-f0-9]{64}$/);
  await db.doc('players/' + HID + '__g1').set(guest(1, 'Leo'));
  await db.doc('players/' + HID + '__g2').set(guest(2, 'Nico'));
  const group = await fire('alta');
  assert.equal(group.body, 'Tito se quiere anotar con 2 invitados: Leo y Nico. ' + WHEN);
  assert.equal(group.actionToken, undefined);
  assert.equal(group.decideUrl, undefined);
  assert.match(group.url, /#\/a-confirmar$/);
  assert.equal((await db.collection('signupActions').get()).size, 1);
  const call = (decision) => new Promise((resolve, reject) => {
    const res = { statusCode: 200, setHeader() {}, getHeader() {}, removeHeader() {}, status(c) { this.statusCode = c; return this; }, json(data) { resolve({ status: this.statusCode, data }); return this; }, send(data) { resolve({ status: this.statusCode, data }); return this; }, end() { resolve({ status: this.statusCode }); return this; }, on() {}, once() {}, emit() {} };
    const req = { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://ficticio.test' }, body: { token: solo.actionToken, decision }, url: '/', get: (k) => req.headers[k.toLowerCase()], header: (k) => req.headers[k.toLowerCase()] };
    Promise.resolve(fns.decideSignup(req, res)).catch(reject);
  });
  for (const d of ['aceptar', 'rechazar']) {
    assert.deepEqual(await call(d), { status: 409, data: { ok: false, error: fn.GROUP_REFUSAL, group: true } });
  }
  assert.equal((await db.doc('signupActions/' + solo.actionToken).get()).data().used, false);
  assert.equal((await db.doc('players/' + HID).get()).data().tentative, true);
  assert.equal((await db.doc('matches/m1').get()).data().playerCount, 3);
  await db.doc('players/' + HID).update({ tentative: null });
  await db.doc('players/' + HID + '__g1').update({ tentative: null });
  assert.equal((await fire('alta')).body, 'Tito quiere sumar a Nico. ' + WHEN);
  await db.doc('players/' + HID + '__g2').update({ tentative: false, waiting: true });
  assert.equal((await fire('espera')).body, 'Tito se anotó en la lista de espera con 1 invitado: Nico. ' + WHEN);
  assert.equal((await fire('baja', { name: 'Leo', playerId: HID + '__g1' })).body, 'Leo (invitado de Tito) se bajó. ' + WHEN);
});
