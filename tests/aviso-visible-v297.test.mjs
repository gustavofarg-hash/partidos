// v297: (A) con la pestaña de la app a la vista, el aviso «Lugar confirmado» no se veía: Firebase no llama a
// onBackgroundMessage cuando hay una pestaña visible, le manda el mensaje a la página, y la app no lo mostraba.
// (B) el aviso local al aceptar desde el push dice «Confirmado correctamente Jugador · día · hora · lugar».
// Nombres inventados (Tavito Ficticio, Cancha de prueba). Corre sin emulador salvo el último test.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/aviso-visible-v297.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { foregroundPushPayload, foregroundPushText, showForegroundPush } from '../js/push.js';

const require = createRequire(import.meta.url);
const swSource = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

/** Carga sw.js en un contexto con lo mínimo de un worker. Devuelve los handlers y lo que mostró. */
function loadSw({ fetchImpl } = {}) {
  const handlers = {};
  const shown = [];
  let background = null;
  const self = {
    location: { pathname: '/partidos/sw.js', href: 'https://ficticio.test/partidos/sw.js' },
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: { scope: 'https://ficticio.test/partidos/', showNotification: async (title, note) => { shown.push({ title, note }); } },
    clients: { matchAll: async () => [], claim: async () => {}, openWindow: async () => {} },
    skipWaiting: async () => {},
  };
  const context = {
    self,
    importScripts: () => {},
    firebase: { initializeApp: () => {}, messaging: () => ({ onBackgroundMessage: (fn) => { background = fn; } }) },
    caches: { open: async () => ({ put: async () => {} }), keys: async () => [], delete: async () => {} },
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => ({}) })),
    Request: class {}, URL, Promise, Date, JSON, console,
  };
  vm.createContext(context);
  vm.runInContext(swSource, context);
  return { handlers, shown, background: () => background, self };
}

async function clickAceptar(sw, response) {
  const waits = [];
  const closed = [];
  sw.handlers.notificationclick({
    action: 'aceptar',
    notification: { close: () => closed.push(1), data: { actionToken: 'a'.repeat(64), decideUrl: 'https://funciones.test/decideSignup', tag: 'signup-1', url: './' } },
    waitUntil: (p) => waits.push(p),
  });
  await Promise.all(waits);
  return closed;
}

test('B: Aceptar muestra «Confirmado correctamente Jugador · día · hora · lugar»', async () => {
  let sent = null;
  const sw = loadSw({
    fetchImpl: async (url, init) => {
      sent = { url, body: JSON.parse(init.body) };
      return { ok: true, json: async () => ({ ok: true, op: 'confirm', name: 'Tavito Ficticio', date: '2026-12-10', time: '21:00', venueName: 'Cancha de prueba' }) };
    },
  });
  await clickAceptar(sw);
  assert.equal(sent.body.decision, 'aceptar');
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].note.body, 'Confirmado correctamente Tavito Ficticio · jue 10/12 · 21:00 · Cancha de prueba');
});

test('B: Rechazar y el error siguen igual; sin datos de la función queda «Aceptado»', async () => {
  const reject = loadSw({ fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true, op: 'delete' }) }) });
  const waits = [];
  reject.handlers.notificationclick({ action: 'rechazar', notification: { close() {}, data: { actionToken: 'a'.repeat(64), decideUrl: 'https://funciones.test/d' } }, waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  assert.equal(reject.shown[0].note.body, 'Rechazado');

  const fail = loadSw({ fetchImpl: async () => ({ ok: false, json: async () => ({ ok: false }) }) });
  await clickAceptar(fail);
  assert.equal(fail.shown[0].note.body, 'No se pudo. Abrí Jugadores a confirmar.');

  const down = loadSw({ fetchImpl: async () => { throw new Error('sin red'); } });
  await clickAceptar(down);
  assert.equal(down.shown[0].note.body, 'No se pudo. Abrí Jugadores a confirmar.');

  const old = loadSw({ fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true, op: 'confirm' }) }) });
  await clickAceptar(old);
  assert.equal(old.shown[0].note.body, 'Aceptado');
  const noJson = loadSw({ fetchImpl: async () => ({ ok: true, json: async () => { throw new Error('vacío'); } }) });
  await clickAceptar(noJson);
  assert.equal(noJson.shown[0].note.body, 'Aceptado');
});

test('B: faltan datos sueltos: se omiten sin dejar «·» de sobra; día de domingo y lunes', async () => {
  const sw = loadSw({ fetchImpl: async () => ({ ok: true, json: async () => ({ name: 'Tavito Ficticio', date: '2026-12-13', time: '', venueName: '' }) }) });
  await clickAceptar(sw);
  assert.equal(sw.shown[0].note.body, 'Confirmado correctamente Tavito Ficticio · dom 13/12');
  const lunes = loadSw({ fetchImpl: async () => ({ ok: true, json: async () => ({ name: 'Ana Ficticia', date: '2026-12-14', time: '9:30', venueName: 'Sede' }) }) });
  await clickAceptar(lunes);
  assert.equal(lunes.shown[0].note.body, 'Confirmado correctamente Ana Ficticia · lun 14/12 · 9:30 · Sede');
});

test('A: el aviso con la app cerrada sigue igual (Aceptar y Rechazar en el «alta»)', async () => {
  const sw = loadSw();
  const bg = sw.background();
  assert.equal(typeof bg, 'function');
  await bg({ data: { kind: 'alta', title: 'Nueva anotación', body: 'Tavito Ficticio se anotó', actionToken: 'b'.repeat(64), decideUrl: 'https://funciones.test/d', tag: 'signup-9', url: '#/x' } });
  assert.equal(sw.shown[0].title, 'Nueva anotación');
  assert.equal(sw.shown[0].note.actions.map((a) => a.action).join(','), 'aceptar,rechazar');
  assert.equal(sw.shown[0].note.tag, 'signup-9');
  await bg({ data: { kind: 'confirmado', title: 'Lugar confirmado', body: 'Cancha de prueba', tag: 'confirm-1' } });
  assert.equal(sw.shown[1].title, 'Lugar confirmado');
  assert.equal(sw.shown[1].note.actions, undefined);
});

test('A: mensaje de Firebase con la pestaña visible → la página se lo pasa al worker y se muestra', async () => {
  const fromFirebase = {
    isFirebaseMessaging: true,
    messageType: 'push-received',
    data: { kind: 'confirmado', title: 'Lugar confirmado', body: 'Tavito Ficticio · jueves 10/12 · Cancha de prueba', tag: 'confirm-7', url: '#/jugador/abc' },
  };
  assert.ok(foregroundPushPayload(fromFirebase));
  // lo que no es de Firebase, o es otra cosa (p. ej. el «open» del click), no se toca
  assert.equal(foregroundPushPayload({ type: 'open', url: '#/x' }), null);
  assert.equal(foregroundPushPayload({ isFirebaseMessaging: true, messageType: 'notification-clicked', data: { a: 1 } }), null);
  assert.equal(foregroundPushPayload(null), null);
  assert.equal(foregroundPushPayload({ isFirebaseMessaging: true, messageType: 'push-received' }), null);

  const sw = loadSw();
  const posted = [];
  const worker = { postMessage: (msg) => { posted.push(msg); } };
  Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { ready: Promise.resolve({ active: worker }) } }, configurable: true, writable: true });
  globalThis.Notification = { permission: 'granted' };
  try {
    assert.equal(await showForegroundPush(fromFirebase), true);
    assert.equal(posted.length, 1);
    const waits = [];
    sw.handlers.message({ data: posted[0], waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    assert.equal(sw.shown.length, 1);
    assert.equal(sw.shown[0].title, 'Lugar confirmado');
    assert.equal(sw.shown[0].note.body, 'Tavito Ficticio · jueves 10/12 · Cancha de prueba');
    assert.equal(sw.shown[0].note.tag, 'confirm-7');
    assert.equal(sw.shown[0].note.data.url, '#/jugador/abc');
    // sin permiso no se manda nada
    globalThis.Notification = { permission: 'denied' };
    assert.equal(await showForegroundPush(fromFirebase), false);
    assert.equal(posted.length, 1);
  } finally {
    delete globalThis.navigator;
    delete globalThis.Notification;
  }
  // el worker ignora mensajes que no son suyos
  const idle = loadSw();
  idle.handlers.message({ data: { type: 'otra-cosa', payload: {} }, waitUntil: () => { throw new Error('no debía mostrar'); } });
  idle.handlers.message({ data: null, waitUntil: () => { throw new Error('no debía mostrar'); } });
});

test('1: el cartel en la app usa el cuerpo del aviso (o el título)', () => {
  assert.equal(foregroundPushText({ data: { title: 'Mis Partidos', body: '¡Te confirmaron para el Jueves 10/12 21:00 en Cancha de prueba!' } }), '¡Te confirmaron para el Jueves 10/12 21:00 en Cancha de prueba!');
  assert.equal(foregroundPushText({ data: { title: 'Nuevo partido' } }), 'Nuevo partido');
  assert.equal(foregroundPushText({ data: {}, notification: { body: 'Hola' } }), 'Hola');
  assert.equal(foregroundPushText({ data: {} }), '');
});

test('3: Aceptar con el jugador ya confirmado dice «Nombre ya estaba confirmado»; otros 409 y errores, el texto de siempre', async () => {
  const already = loadSw({ fetchImpl: async () => ({ ok: false, status: 409, json: async () => ({ ok: false, error: 'ya confirmado', alreadyConfirmed: true, name: 'Tavito Ficticio' }) }) });
  await clickAceptar(already);
  assert.equal(already.shown[0].note.body, 'Tavito Ficticio ya estaba confirmado');
  const noName = loadSw({ fetchImpl: async () => ({ ok: false, status: 409, json: async () => ({ ok: false, alreadyConfirmed: true, name: '' }) }) });
  await clickAceptar(noName);
  assert.equal(noName.shown[0].note.body, 'Ya estaba confirmado');
  const gone = loadSw({ fetchImpl: async () => ({ ok: false, status: 409, json: async () => ({ ok: false, error: 'ya no está pendiente' }) }) });
  await clickAceptar(gone);
  assert.equal(gone.shown[0].note.body, 'No se pudo. Abrí Jugadores a confirmar.');
  const boom = loadSw({ fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ ok: false, alreadyConfirmed: true, name: 'X' }) }) });
  await clickAceptar(boom);
  assert.equal(boom.shown[0].note.body, 'No se pudo. Abrí Jugadores a confirmar.');
  const badJson = loadSw({ fetchImpl: async () => ({ ok: false, status: 409, json: async () => { throw new Error('vacío'); } }) });
  await clickAceptar(badJson);
  assert.equal(badJson.shown[0].note.body, 'No se pudo. Abrí Jugadores a confirmar.');
});

test('A: la app engancha el mensaje del worker; versión f7c-v300f sin cambios de reglas', () => {
  // v297: aviso del sistema y, además, el cartel adentro de la app con el mismo texto.
  const hook = appSource.slice(appSource.indexOf("navigator.serviceWorker.addEventListener('message'"), appSource.indexOf('function bindTabSwipe'));
  assert.match(hook, /const push = foregroundPushPayload\(event\.data\);/);
  assert.match(hook, /showForegroundPush\(event\.data\)\.catch/);
  assert.match(hook, /const text = foregroundPushText\(push\);\s*if \(text\) toast\(text, 4500\);/);
  assert.match(swSource, /const VERSION = 'f7c-v300f';/);
  assert.match(appSource, /const APP_VERSION = 'f7c-v300f';/);
  assert.match(swSource, /msg\.type !== 'f7c-show-push'/);
});

test('funciones (emulador): Aceptar devuelve jugador, día, hora y lugar; Rechazar no; el aviso «Lugar confirmado» sale', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  process.env.GCLOUD_PROJECT ||= 'demo-aviso-v297';
  let messaging;
  try { messaging = require('../functions/node_modules/firebase-admin/lib/messaging/index.js'); }
  catch { t.skip('sin firebase-admin en functions/node_modules'); return; }
  const sent = [];
  const fake = { sendEachForMulticast: async (msg) => { sent.push(msg); return { responses: msg.tokens.map(() => ({ success: true })) }; } };
  Object.defineProperty(messaging, 'getMessaging', { value: () => fake, configurable: true, writable: true });
  const fns = require('../functions/index.js');
  const { getFirestore } = require('../functions/node_modules/firebase-admin/lib/firestore/index.js');
  const db = getFirestore();
  for (const col of ['users', 'matches', 'players', 'signupActions', 'playerTokens', 'log', 'signupPings', 'roster']) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
  await db.doc('users/orgA').set({ role: 'organizer', name: 'Martín Ficticio', active: true });
  await db.doc('matches/m1').set({ date: '2026-12-10', time: '21:00', capacity: 14, createdByUid: 'orgA', adders: ['orgA'], venueName: 'Cancha de prueba' });
  const row = { matchId: 'm1', matchDate: '2026-12-10', name: 'Tavito Ficticio', rosterId: 'FichaFicticia000001', selfSignup: true, waiting: false, tentative: true, tentativeAt: 1, addedByUid: 'orgA', confirmToken: 'tokFicticio000000001' };
  await db.doc('players/p1').set(row);
  await db.doc('players/p2').set({ ...row, name: 'Ana Ficticia', rosterId: 'FichaFicticia000002' });
  const t1 = 'c'.repeat(64);
  const t2 = 'd'.repeat(64);
  await db.doc(`signupActions/${t1}`).set({ playerId: 'p1', matchId: 'm1', uid: 'orgA', used: false, createdAt: 1, expiresAt: Date.now() + 3600e3 });
  await db.doc(`signupActions/${t2}`).set({ playerId: 'p2', matchId: 'm1', uid: 'orgA', used: false, createdAt: 1, expiresAt: Date.now() + 3600e3 });
  // Tavito tiene dos celulares: uno viejo (sin «enabled») y uno nuevo con «enabled: true».
  await db.doc('playerTokens/FichaFicticia000001_tokViejo').set({ rosterId: 'FichaFicticia000001', token: 'tokViejo', updatedAt: 1 });
  await db.doc('playerTokens/FichaFicticia000001_tokNuevo').set({ rosterId: 'FichaFicticia000001', token: 'tokNuevo', updatedAt: 2, enabled: true });

  const call = (body) => new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, setHeader() {}, getHeader() {}, removeHeader() {},
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ status: this.statusCode, data }); return this; },
      send(data) { resolve({ status: this.statusCode, data }); return this; },
      end() { resolve({ status: this.statusCode }); return this; },
      on() {}, once() {}, emit() {},
    };
    const req = { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://ficticio.test' }, body, url: '/', get: (k) => req.headers[k.toLowerCase()], header: (k) => req.headers[k.toLowerCase()] };
    Promise.resolve(fns.decideSignup(req, res)).catch(reject);
  });

  const ok = await call({ token: t1, decision: 'aceptar' });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data, { ok: true, op: 'confirm', name: 'Tavito Ficticio', date: '2026-12-10', time: '21:00', venueName: 'Cancha de prueba' });
  // v297 (3): otro aviso de Aceptar sobre Tavito, ya confirmado: 409 con su nombre.
  const t3 = 'e'.repeat(64);
  await db.doc(`signupActions/${t3}`).set({ playerId: 'p1', matchId: 'm1', uid: 'orgA', used: false, createdAt: 1, expiresAt: Date.now() + 3600e3 });
  const again = await call({ token: t3, decision: 'aceptar' });
  assert.equal(again.status, 409);
  assert.deepEqual(again.data, { ok: false, error: 'ya confirmado', alreadyConfirmed: true, name: 'Tavito Ficticio' });
  // el mismo token ya usado, otra vez Aceptar: también «ya estaba confirmado»
  const twice = await call({ token: t1, decision: 'aceptar' });
  assert.equal(twice.status, 409);
  assert.equal(twice.data.alreadyConfirmed, true);
  assert.equal((await db.collection('signupPings').get()).size, 1);
  const no = await call({ token: t2, decision: 'rechazar' });
  assert.equal(no.status, 200);
  assert.deepEqual(no.data, { ok: true, op: 'delete' });
  const t4 = 'f'.repeat(64);
  await db.doc(`signupActions/${t4}`).set({ playerId: 'p2', matchId: 'm1', uid: 'orgA', used: false, createdAt: 1, expiresAt: Date.now() + 3600e3 });
  const goneRow = await call({ token: t4, decision: 'aceptar' });
  assert.equal(goneRow.status, 409);
  assert.deepEqual(goneRow.data, { ok: false, error: 'ya no está pendiente' });

  // El «confirmado» que dejó Aceptar lo manda a los dos celulares de Tavito.
  const pings = await db.collection('signupPings').get();
  assert.equal(pings.size, 1);
  const ping = pings.docs[0];
  assert.equal(ping.data().kind, 'confirmado');
  await fns.notifySelfSignup.run({ data: { data: () => ping.data(), ref: ping.ref }, params: { pingId: ping.id } });
  assert.equal(sent.length, 1);
  assert.deepEqual([...sent[0].tokens].sort(), ['tokNuevo', 'tokViejo']);
  assert.equal(sent[0].data.kind, 'confirmado');
  assert.equal(sent[0].data.title, 'Mis Partidos');
  assert.equal(sent[0].data.body, '¡Te confirmaron para el Jueves 10/12 21:00 en Cancha de prueba!');
});
