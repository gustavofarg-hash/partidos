// v298: teléfono inventado en las pruebas (1), nombres de organizador en su color (2), link completo del
// «Te confirmaron» (3), nivel propio en fichas de otro organizador (4), estados de pago del Autoservicio (5),
// Ajustes › Autoservicio (6), «Ver partidos jugados» (7) y aviso «Confirmá lo que anotó X» (8).
// Nombres, uids y teléfonos inventados.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/tanda-v298.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { rosterBase, rosterLevelPlan, rosterNamePlan, rosterSeenBy, ownRosterLevel } from '../js/roster.js';
import { SELF_PAY_DEFAULTS, SELF_PAY_KEYS, selfPayLines, selfPayShowFrom, selfPayShowRecord } from '../js/self-pay.js';
import { createDemoStore } from '../js/store.js';

const require = createRequire(import.meta.url);
const logic = require('../functions/logic.js');
const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const app = read('js/app.js');
const store = read('js/store.js');
const sw = read('sw.js');
const css = read('styles.css');
const rules = read('firestore.rules');
const fnIndex = read('functions/index.js');

const ANA = 'anaUidFicticiaV298';
const BRUNO = 'brunoUidFicticioV298';
const CARLA = 'carlaUidFicticiaV298';
const FICHA = 'fichaFicticiaV298';

// Las funciones toman getMessaging al cargarse: un solo doble para todo el archivo.
const pushSent = [];
let fnsCache = null;
function loadFunctions(t) {
  if (fnsCache) return fnsCache;
  process.env.GCLOUD_PROJECT = 'futbol-partidos';
  let messaging;
  try { messaging = require('../functions/node_modules/firebase-admin/lib/messaging/index.js'); }
  catch { t.skip('sin firebase-admin en functions/node_modules'); return null; }
  const fake = {
    sendEachForMulticast: async (msg) => {
      pushSent.push(msg);
      return { responses: msg.tokens.map((tok) => (tok === 'celMuerto' ? { success: false, error: { code: 'messaging/registration-token-not-registered' } } : { success: true })) };
    },
  };
  Object.defineProperty(messaging, 'getMessaging', { value: () => fake, configurable: true, writable: true });
  const fns = require('../functions/index.js');
  const { getFirestore } = require('../functions/node_modules/firebase-admin/lib/firestore/index.js');
  fnsCache = { fns, db: getFirestore() };
  return fnsCache;
}

function memStorage() {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  return mem;
}

// ---------- 1 ----------
test('1: el teléfono de la fixture «Facundo» es inventado (5555-0123) y la fila sigue andando', () => {
  const e2e = read('tests/e2e.mjs');
  assert.match(e2e, /row\.name === 'Facundo Ficcion' && row\.phone === '\+54 9 11 5555-0123'/);
  assert.match(e2e, /row\.pay\.includes\('Efectivo \$4\.500'\)/);
  assert.match(e2e, /'11 5555-0123'/);
  assert.match(read('tests/unit.test.mjs'), /5491155550123/);
});

// ---------- 2 ----------
function orgHelpers({ colors = {}, users = [] } = {}) {
  const start = app.indexOf('function orgNameHtml(');
  const end = app.indexOf('function payMarkup(');
  const src = app.slice(start, end);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const orgColorFor = (name, list, map) => {
    const user = (list || []).find((row) => row.name === name);
    return user ? map[user.uid] || '' : '';
  };
  const orgColorAttrs = (key) => (key ? (key.startsWith('h') ? { cls: 'org-c-gen', style: `--org-h:${key.slice(1)}` } : { cls: `org-c-${key}`, style: '' }) : { cls: '', style: '' });
  // eslint-disable-next-line no-new-func
  return new Function('esc', 'orgColors', 'orgColorFor', 'orgColorAttrs', 'app', `${src}; return { orgNameHtml, orgTextHtml };`)(
    esc, () => colors, orgColorFor, orgColorAttrs, { users },
  );
}

test('2: solo el nombre del organizador va en su color; la etiqueta queda neutra', () => {
  const { orgNameHtml, orgTextHtml } = orgHelpers({ colors: { [ANA]: 'violeta', [BRUNO]: 'h200' }, users: [{ uid: ANA, name: 'Ana' }, { uid: BRUNO, name: 'Bruno' }] });
  assert.equal(orgNameHtml('Ana'), '<span class="org-name org-c-violeta">Ana</span>');
  assert.equal(orgNameHtml('Bruno', BRUNO), '<span class="org-name org-c-gen" style="--org-h:200">Bruno</span>');
  assert.equal(orgNameHtml('Desconocido'), '<span class="org-name">Desconocido</span>');
  assert.equal(orgNameHtml(''), '');
  assert.equal(orgTextHtml('Efectivo $4.000 a Ana', [{ name: 'Ana' }]), 'Efectivo $4.000 a <span class="org-name org-c-violeta">Ana</span>');
  assert.equal(orgTextHtml('Se anotó con: Ana (auto)', [{ name: 'Ana', uid: ANA }]), 'Se anotó con: <span class="org-name org-c-violeta">Ana</span> (auto)');
  assert.equal(
    orgTextHtml('Ana le pasa $3.000 a Bruno', [{ name: 'Ana' }, { name: 'Bruno' }]),
    '<span class="org-name org-c-violeta">Ana</span> le pasa $3.000 a <span class="org-name org-c-gen" style="--org-h:200">Bruno</span>',
  );
  assert.equal(orgTextHtml('Usó crédito $2.000', [{ name: '' }]), 'Usó crédito $2.000');
  assert.equal(orgTextHtml('<b>', []), '&lt;b&gt;');
});

test('2: lugares donde aparece el nombre del organizador', () => {
  const pay = app.slice(app.indexOf('function payMarkup('), app.indexOf('function promoOf('));
  assert.match(pay, /<div class="pay-line pay-by">\$\{orgTextHtml\(item\.text, \[\{ name: item\.name \}\]\)\}<\/div>/);
  assert.doesNotMatch(pay, /pay-by\$\{colorCls/);
  assert.match(pay, /orgTextHtml\(awaitingItemText\(item\), \[\{ name: item\.to, uid: item\.toUid \}\]\)/);
  const added = app.slice(app.indexOf('function addedTag('), app.indexOf('function signupStaffOptions('));
  assert.match(added, /<span class="tag org-tag">Agregó: \$\{player\.addedBy \? orgNameHtml\(player\.addedBy, player\.addedByUid\) : '\?'\}<\/span>/);
  const signed = app.slice(app.indexOf('function signedUpTag('), app.indexOf('function playerIndex('));
  assert.match(signed, /<span class="tag org-tag">\$\{orgTextHtml\(line, \[\{ name: player\.signedUpWithName, uid: player\.signedUpWith \}\]\)\}<\/span>/);
  assert.match(app, /Agregó: \$\{p\.addedBy \? orgNameHtml\(p\.addedBy, p\.addedByUid\) : '\?'\}<\/p>/);
  assert.match(app, /id="signed-up-line">\$\{orgTextHtml\(signedUpWithLine\(p\)/);
  // Registro
  assert.match(app, /<span>Registró: \$\{orgNameHtml\(entry\.actorName, entry\.actorUid\)\}<\/span>/);
  assert.match(app, /<span>Cobró: \$\{orgNameHtml\(entry\.paidTo\)\}<\/span>/);
  // Compensación
  assert.match(app, /<b>\$\{orgNameHtml\(row\.name, row\.uid\)\}<\/b> cobró/);
  assert.match(app, /orgTextHtml\(label, \[\{ name: transfer\.fromName, uid: transfer\.fromUid \}, \{ name: transfer\.toName, uid: transfer\.toUid \}\]\)/);
  // Caja (detalle del mes y «Pagó $X» por organizador)
  assert.match(app, /<div class="played-anoto">\$\{orgTextHtml\(item\.addedLabel, \[\{ name: item\.organizerName \}\]\)\}<\/div>/);
  assert.match(app, /orgTextHtml\(row\.text, \[\{ name: row\.name, uid: row\.uid \}\]\)/);
  // «Confirmado (por X)»
  assert.match(app, /\/\^Confirmado \\\(por \(\.\+\)\\\)\$\//);
  assert.match(css, /\.tag\.org-tag \{ color: var\(--muted\); \}/);
  assert.match(css, /\.org-name \{ font-weight: 700; \}/);
  assert.doesNotMatch(app, /organizerTagClass\(/);
});

// ---------- 3 ----------
test('3: el «Te confirmaron» abre el Autoservicio completo, en producción y en /prueba/', () => {
  const m = { date: '2026-12-10', time: '21:00', venueName: 'Cancha de prueba' };
  const prod = logic.pushCopy('confirmado', { rosterId: 'FichaX', shareToken: 'tokOrg', linkKey: 'claveX' }, m, 'futbol-partidos');
  assert.equal(prod.url, 'https://gustavofarg-hash.github.io/partidos/autoservicio/#/jugador/FichaX/tokOrg/claveX');
  assert.equal(prod.body, '¡Te confirmaron para el Jueves 10/12 21:00 en Cancha de prueba!');
  const trial = logic.pushCopy('confirmado', { rosterId: 'FichaX', shareToken: 'tokOrg', linkKey: 'claveX' }, m, 'mis-partidos-prueba');
  assert.equal(trial.url, 'https://gustavofarg-hash.github.io/partidos/prueba/autoservicio/#/jugador/FichaX/tokOrg/claveX');
  assert.equal(logic.selfServiceUrl('futbol-partidos', 'FichaX', '', 'claveX'), 'https://gustavofarg-hash.github.io/partidos/autoservicio/#/jugador/FichaX/-/claveX');
  assert.equal(logic.selfServiceUrl('futbol-partidos', 'FichaX', 'tokOrg', ''), 'https://gustavofarg-hash.github.io/partidos/autoservicio/#/jugador/FichaX/tokOrg');
  assert.equal(logic.selfServiceUrl('futbol-partidos', 'Ficha X', 'a/b', ''), 'https://gustavofarg-hash.github.io/partidos/autoservicio/#/jugador/Ficha%20X/a%2Fb');
  // La fila manda el token; la clave vigente es la de rosterLocks (la de la fila puede ser vieja).
  assert.deepEqual(logic.confirmLinkParts({ rosterId: 'FichaX', player: { shareToken: 'tokFila', linkKey: 'vieja' }, lockKey: 'nueva', links: [] }), { token: 'tokFila', key: 'nueva' });
  // Sin token en la fila: el link guardado por el jugador, si es de esta ficha y con la clave vigente.
  assert.deepEqual(logic.confirmLinkParts({
    rosterId: 'FichaX', player: {}, lockKey: 'nueva',
    links: ['#/jugador/OtraFicha/tokOtro/nueva', '#/jugador/FichaX/tokViejo/vieja', '#/jugador/FichaX/tokBueno/nueva'],
  }), { token: 'tokBueno', key: 'nueva' });
  assert.deepEqual(logic.confirmLinkParts({ rosterId: 'FichaX', player: null, lockKey: '', links: ['#/jugador/FichaX/tokSolo'] }), { token: 'tokSolo', key: '' });
  assert.deepEqual(logic.selfLinkParts('https://x.test/partidos/autoservicio/#/jugador/A/-/k'), { id: 'A', token: '', key: 'k' });
  // El worker toma la pestaña de su base: el de /partidos/ no manda a una de /partidos/prueba/.
  assert.match(sw, /client\.url\.startsWith\(scope\)\s*&& \(TRIAL \|\| !client\.url\.startsWith\(`\$\{scope\}prueba\/`\)\)/);
  assert.match(fnIndex, /db\.doc\(`rosterLocks\/\$\{rosterId\}`\)\.get\(\)/);
});

test('3 (emulador): notifySelfSignup manda el link completo con el token del organizador y la clave vigente', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const loaded = loadFunctions(t);
  if (!loaded) return;
  const { fns, db } = loaded;
  pushSent.length = 0;
  const sent = pushSent;
  for (const col of ['users', 'matches', 'players', 'playerTokens', 'signupPings', 'rosterLocks', 'organizerTokens']) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
  await db.doc('matches/m3').set({ date: '2026-12-10', time: '21:00', venueName: 'Cancha de prueba', createdByUid: ANA });
  await db.doc('players/p3').set({ matchId: 'm3', name: 'Tito Ficticio', rosterId: FICHA, shareToken: 'tokOrgAna', linkKey: 'claveVieja', addedByUid: ANA });
  await db.doc(`rosterLocks/${FICHA}`).set({ key: 'claveNueva', at: 1, by: ANA });
  await db.doc(`playerTokens/${FICHA}_t1`).set({ rosterId: FICHA, token: 'celTito', enabled: true, links: { [ANA]: `#/jugador/${FICHA}/tokOrgAna/claveNueva` } });
  const ping = await db.collection('signupPings').add({ kind: 'confirmado', name: 'Tito Ficticio', playerId: 'p3', rosterId: FICHA, matchId: 'm3', organizerUid: '', shareToken: '' });
  const snap = await ping.get();
  await fns.notifySelfSignup.run({ data: { data: () => snap.data(), ref: snap.ref }, params: { pingId: snap.id } });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].tokens, ['celTito']);
  assert.equal(sent[0].data.url, `https://gustavofarg-hash.github.io/partidos/autoservicio/#/jugador/${FICHA}/tokOrgAna/claveNueva`);
  assert.equal((await db.collection('signupPings').get()).size, 0);
});

// ---------- 4 ----------
test('4: el nivel propio en la ficha de otro organizador manda solo para mí y vuelve al suyo si lo borro', () => {
  const ficha = { id: FICHA, name: 'Tito Ficticio', level: 6, holders: [ANA], createdByUid: ANA };
  // Bruno no es titular: sin nivel propio ve el de Ana.
  assert.equal(rosterSeenBy(ficha, { uid: BRUNO }).level, 6);
  // Con nivel propio ve el suyo (y solo el suyo).
  const conMio = { ...ficha, names: { [BRUNO]: { level: 8.5 } } };
  const seen = rosterSeenBy(conMio, { uid: BRUNO });
  assert.equal(seen.level, 8.5);
  assert.equal(seen.ownLevel, true);
  assert.equal(seen.name, 'Tito Ficticio');
  assert.equal(seen.ownName, false);
  // Ana sigue viendo el suyo; si Ana lo cambia, el de Bruno queda.
  assert.equal(rosterSeenBy(conMio, { uid: ANA }).level, 6);
  assert.equal(rosterSeenBy({ ...conMio, level: 4 }, { uid: BRUNO }).level, 8.5);
  // Copiar la ficha a otro lado lleva el nivel de la ficha, no el propio.
  assert.equal(rosterBase(seen).level, 6);
  assert.equal(ownRosterLevel(conMio, BRUNO), 8.5);
  // Plan: con apodo propio, el nivel se suma a la entrada; borrarlo deja el apodo.
  const conApodo = { ...ficha, names: { [BRUNO]: { name: 'Tito Ficticio', shortName: 'Titi' } } };
  assert.deepEqual(rosterLevelPlan(conApodo, BRUNO, 7), { uid: BRUNO, entry: { name: 'Tito Ficticio', shortName: 'Titi', level: 7 } });
  assert.deepEqual(rosterLevelPlan({ ...ficha, names: { [BRUNO]: { name: 'Tito Ficticio', shortName: 'Titi', level: 7 } } }, BRUNO, null), { uid: BRUNO, entry: { name: 'Tito Ficticio', shortName: 'Titi' } });
  assert.deepEqual(rosterLevelPlan(conMio, BRUNO, null), { uid: BRUNO, drop: true, had: true });
  assert.deepEqual(rosterLevelPlan(ficha, BRUNO, 5.5), { uid: BRUNO, entry: { level: 5.5 } });
  // Guardar el apodo no pisa el nivel propio; volver al nombre de la ficha deja solo el nivel.
  const ambos = { ...ficha, names: { [BRUNO]: { name: 'Tito Ficticio', shortName: 'Titi', level: 7 } } };
  assert.deepEqual(rosterNamePlan(ambos, BRUNO, { shortName: 'Tote' }, { uid: BRUNO }).entry, { name: 'Tito Ficticio', shortName: 'Tote', level: 7 });
  assert.deepEqual(rosterNamePlan(ambos, BRUNO, { shortName: '' }, { uid: BRUNO }), { mode: 'own', uid: BRUNO, entry: { level: 7 } });
  // Los equipos y el nivel en la lista salen de app.roster (ya visto por este organizador).
  assert.match(app, /return \{ id: player\.id, level: person\?\.level \?\? player\.level/);
  assert.match(app, /const levelPrivate = !own && canEditRosterNick\(person, actorWithRole\(\)\);/);
  assert.match(app, /Promise\.resolve\(app\.store\.setRosterLevel\(person\.id, value\)\)/);
  assert.match(app, /parsed\.ok && parsed\.level == null && levelPrivate && person\.ownLevel === true/);
});

test('4: modo demo guarda names.{uid}.level y lo borra', async () => {
  const mem = memStorage();
  const s = createDemoStore();
  s.key = 'f7c-test-nivel-v298';
  s.setActor({ uid: ANA, name: 'Ana', role: 'organizer' });
  const id = await s.addRoster({ name: 'Tito Ficticio' }, 'Ana');
  await s.patchRoster(id, { level: 6 });
  s.setActor({ uid: BRUNO, name: 'Bruno', role: 'organizer' });
  await s.setRosterLevel(id, 8);
  let raw = JSON.parse(mem.get(s.key)).roster[id];
  assert.equal(raw.level, 6);
  assert.deepEqual(raw.names[BRUNO], { level: 8 });
  await assert.rejects(s.setRosterLevel(id, 11), /El nivel va de 1 a 10/);
  await s.setRosterLevel(id, null);
  raw = JSON.parse(mem.get(s.key)).roster[id];
  assert.equal(raw.names, undefined);
  assert.equal(raw.level, 6);
});

test('4 (emulador): regla de names.{uid}.level y setRosterLevel de Firestore', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { doc, setDoc, updateDoc, getDoc, setLogLevel } = fs;
  setLogLevel('silent');
  const { FirebaseStore } = await import('../js/store.js');
  const [hostname, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c-nivel-v298',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(port) },
  });
  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const [uid, name] of [[ANA, 'Ana'], [BRUNO, 'Bruno'], [CARLA, 'Carla']]) {
        await setDoc(doc(db, 'users', uid), { role: 'organizer', name, email: `${name.toLowerCase()}@demo.local`, active: true, createdAt: 1 });
      }
      await setDoc(doc(db, 'roster', FICHA), { name: 'Tito Ficticio', shortName: 'Tito', phone: '', level: 6, createdBy: 'Ana', createdByUid: ANA, holders: [ANA], createdAt: 1, updatedAt: 1 });
    });
    const anaDb = testEnv.authenticatedContext(ANA, { email: 'ana@demo.local' }).firestore();
    const brunoDb = testEnv.authenticatedContext(BRUNO, { email: 'bruno@demo.local' }).firestore();
    // Solo nivel, o nivel con nombre y apodo propios: pasa. La base no cambia.
    await assertSucceeds(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${BRUNO}`]: { level: 8.5 }, updatedAt: 2 }));
    await assertSucceeds(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${BRUNO}`]: { name: 'Tito Ficticio', shortName: 'Titi', level: 7 }, updatedAt: 3 }));
    // Fuera de rango, de tipo equivocado, apodo sin nombre o una llave más: no.
    await assertFails(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${BRUNO}`]: { level: 11 }, updatedAt: 4 }));
    await assertFails(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${BRUNO}`]: { level: '8' }, updatedAt: 4 }));
    await assertFails(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${BRUNO}`]: { shortName: 'X', level: 8 }, updatedAt: 4 }));
    await assertFails(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${BRUNO}`]: { level: 8, extra: 1 }, updatedAt: 4 }));
    // Ni el nivel de la ficha ni la entrada de otro.
    await assertFails(updateDoc(doc(brunoDb, 'roster', FICHA), { level: 9, updatedAt: 4 }));
    await assertFails(updateDoc(doc(brunoDb, 'roster', FICHA), { [`names.${ANA}`]: { level: 9 }, updatedAt: 4 }));
    // La titular sigue cambiando el nivel de la ficha; el de Bruno queda.
    await assertSucceeds(updateDoc(doc(anaDb, 'roster', FICHA), { level: 4, updatedAt: 5 }));
    let data = (await getDoc(doc(anaDb, 'roster', FICHA))).data();
    assert.equal(data.level, 4);
    assert.deepEqual(data.names[BRUNO], { name: 'Tito Ficticio', shortName: 'Titi', level: 7 });

    // El store de Firestore: guarda, vuelve a guardar y borra solo su nivel.
    const s = new FirebaseStore();
    s.fs = fs;
    s.db = testEnv.authenticatedContext(CARLA, { email: 'carla@demo.local' }).firestore();
    s.actor = { uid: CARLA, name: 'Carla', role: 'organizer' };
    s._emit = () => {};
    const load = async () => rosterSeenBy({ id: FICHA, ...(await getDoc(doc(anaDb, 'roster', FICHA))).data() }, { uid: CARLA });
    s.state.roster = [await load()];
    await s.setRosterLevel(FICHA, 9.5);
    data = (await getDoc(doc(anaDb, 'roster', FICHA))).data();
    assert.deepEqual(data.names[CARLA], { level: 9.5 });
    assert.equal(data.level, 4);
    s.state.roster = [await load()];
    assert.equal(s.state.roster[0].level, 9.5);
    await s.setRosterLevel(FICHA, null);
    data = (await getDoc(doc(anaDb, 'roster', FICHA))).data();
    assert.equal(data.names[CARLA], undefined);
    assert.deepEqual(data.names[BRUNO], { name: 'Tito Ficticio', shortName: 'Titi', level: 7 });
    s.state.roster = [await load()];
    assert.equal(s.state.roster[0].level, 4);
    // El apodo propio de Bruno con su store no le borra el nivel.
    const b = new FirebaseStore();
    b.fs = fs;
    b.db = brunoDb;
    b.actor = { uid: BRUNO, name: 'Bruno', role: 'organizer' };
    b._emit = () => {};
    b.state.roster = [rosterSeenBy({ id: FICHA, ...(await getDoc(doc(anaDb, 'roster', FICHA))).data() }, { uid: BRUNO })];
    b.state.players = [];
    await b.setRosterNick(FICHA, 'Tote');
    data = (await getDoc(doc(anaDb, 'roster', FICHA))).data();
    assert.deepEqual(data.names[BRUNO], { name: 'Tito Ficticio', shortName: 'Tote', level: 7 });
  } finally {
    await testEnv.cleanup();
  }
});

// ---------- 5 ----------
test('5: estados de pago del Autoservicio: por defecto solo «Pagado»; apagado no se muestra', () => {
  assert.deepEqual(SELF_PAY_KEYS, ['paid', 'process', 'partial', 'pending', 'promo']);
  assert.deepEqual(selfPayShowFrom(null), { paid: true, process: false, partial: false, pending: false, promo: false });
  assert.deepEqual(selfPayShowFrom({ paid: false, promo: true, raro: true }), { paid: false, process: false, partial: false, pending: false, promo: true });
  assert.deepEqual(selfPayShowRecord({ paid: true, process: 'si', otra: true }), { paid: true, process: false, partial: false, pending: false, promo: false });
  const m = { id: 'm5', date: '2026-12-10', time: '21:00', price: 5000 };
  const row = (extra) => ({ id: 'p5', matchId: 'm5', name: 'Tito Ficticio', waiting: false, ...extra });
  const lines = (extra, show) => selfPayLines(row(extra), m, show).map((l) => `${l.key}:${l.text}`);
  const def = SELF_PAY_DEFAULTS;
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, amount: 5000, method: 'efectivo', duePromo: 'Promo 2x9000' }, def), ['paid:Pagado']);
  assert.deepEqual(lines({ dueAmount: 5000 }, def), []);
  assert.deepEqual(lines({ dueAmount: 5000, awaiting: [{ id: 'x', amount: 5000, to: 'Ana', toUid: ANA, kind: 'cash' }] }, def), []);
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, cash: 2000, transfer: 0, pendingTransfer: 3000 }, def), []);
  // Prendidos uno por uno.
  const all = { paid: true, process: true, partial: true, pending: true, promo: true };
  assert.deepEqual(lines({ dueAmount: 4500, duePromo: 'Promo 2x9000' }, all), ['pending:Pendiente de pago $4.500', 'promo:Promo 2x9000']);
  assert.deepEqual(lines({ dueAmount: 4500, duePromo: 'Promo 2x9000' }, { ...def, promo: true }), ['promo:Promo 2x9000']);
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, cash: 2000, transfer: 0, pendingTransfer: 3000 }, { ...def, partial: true }), ['partial:Pagó $2.000', 'partial:Faltan pagar $3.000']);
  assert.deepEqual(lines({ dueAmount: 5000, awaiting: [{ id: 'x', amount: 5000, to: 'Ana', toUid: ANA, kind: 'cash' }] }, { ...def, process: true }), ['process:Pago en proceso...']);
  assert.deepEqual(lines({ dueAmount: 5000, paid: true, amount: 5000, method: 'efectivo' }, { ...def, paid: false }), []);
  // El Autoservicio usa lo de Ajustes; hasta leerlo, los valores por defecto.
  assert.match(app, /selfPayLines\(player, match, selfPayShow\(\)\)/);
  assert.match(app, /function selfPayShow\(\) \{[\s\S]*?return SELF_PAY_DEFAULTS;/);
  assert.match(store, /getDoc\(doc\(this\.db, 'settings', 'selfpay'\)\)/);
});

test('5: modo demo guarda settings.selfpay', async () => {
  const mem = memStorage();
  const s = createDemoStore();
  s.key = 'f7c-test-selfpay-v298';
  s.setActor({ uid: ANA, name: 'Ana', role: 'admin' });
  assert.deepEqual(await s.loadSelfPayShow(), SELF_PAY_DEFAULTS);
  assert.deepEqual(await s.setSelfPayShow({ paid: false, pending: true }), { paid: false, process: false, partial: false, pending: true, promo: false });
  assert.deepEqual(JSON.parse(mem.get(s.key)).settings.selfpay, { paid: false, process: false, partial: false, pending: true, promo: false });
  assert.deepEqual(await s.loadSelfPayShow(), { paid: false, process: false, partial: false, pending: true, promo: false });
});

test('5 (emulador): settings/selfpay lo lee el Autoservicio sin sesión y lo escribe solo el admin', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { doc, setDoc, getDoc, getDocs, collection, deleteDoc, serverTimestamp, setLogLevel } = fs;
  setLogLevel('silent');
  const { FirebaseStore } = await import('../js/store.js');
  const [hostname, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c-selfpay-v298',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(port) },
  });
  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', ANA), { role: 'admin', name: 'Ana', email: 'ana@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(ctx.firestore(), 'users', BRUNO), { role: 'organizer', name: 'Bruno', email: 'bruno@demo.local', active: true, createdAt: 1 });
    });
    const anaDb = testEnv.authenticatedContext(ANA, { email: 'ana@demo.local' }).firestore();
    const brunoDb = testEnv.authenticatedContext(BRUNO, { email: 'bruno@demo.local' }).firestore();
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(brunoDb, 'settings', 'selfpay'), { paid: true, process: true, partial: false, pending: false, promo: false }));
    await assertFails(setDoc(doc(anon, 'settings', 'selfpay'), { paid: true }));
    await assertFails(setDoc(doc(anaDb, 'settings', 'selfpay'), { paid: true, color: 'x' }));
    await assertFails(setDoc(doc(anaDb, 'settings', 'selfpay'), { paid: 'si' }));
    await assertFails(setDoc(doc(anaDb, 'settings', 'selfpay'), { paid: true, updatedBy: BRUNO }));
    await assertSucceeds(setDoc(doc(anaDb, 'settings', 'selfpay'), { paid: true, process: true, partial: false, pending: false, promo: true, updatedAt: serverTimestamp(), updatedBy: ANA }));
    await assertSucceeds(getDoc(doc(anon, 'settings', 'selfpay')));
    await assertSucceeds(getDoc(doc(brunoDb, 'settings', 'selfpay')));
    await assertFails(getDocs(collection(anon, 'settings')));
    await assertFails(deleteDoc(doc(brunoDb, 'settings', 'selfpay')));
    // El store: el admin guarda; el Autoservicio (sin sesión) lee.
    const admin = new FirebaseStore();
    admin.fs = fs; admin.db = anaDb; admin.actor = { uid: ANA, name: 'Ana', role: 'admin' }; admin._emit = () => {};
    assert.deepEqual(await admin.setSelfPayShow({ paid: false, pending: true }), { paid: false, process: false, partial: false, pending: true, promo: false });
    const guest = new FirebaseStore();
    guest.fs = fs; guest.db = anon; guest._emit = () => {};
    assert.deepEqual(await guest.loadSelfPayShow(), { paid: false, process: false, partial: false, pending: true, promo: false });
    // Un organizador no admin no puede.
    const org = new FirebaseStore();
    org.fs = fs; org.db = brunoDb; org.actor = { uid: BRUNO, name: 'Bruno', role: 'organizer' }; org._emit = () => {};
    await assert.rejects(org.setSelfPayShow({ paid: true }));
    // Las otras llaves de settings no cambian.
    await assertSucceeds(getDoc(doc(anon, 'settings', 'signup')));
    await assertFails(getDoc(doc(anon, 'settings', 'colors')));
  } finally {
    await testEnv.cleanup();
  }
});

// ---------- 6 ----------
test('6: Ajustes › Autoservicio (solo el admin) con el límite para anotarse y los estados de pago', () => {
  const settings = app.slice(app.indexOf('function openSettings()'), app.indexOf("const sizePick = $('#set-text-size');"));
  assert.match(settings, /\$\{app\.role === 'admin' \? `<section id="set-autoservicio" class="set-section">\s*<h4 class="set-title">Autoservicio<\/h4>\s*<form id="signup-limit-form" novalidate>/);
  const section = settings.slice(settings.indexOf('<section id="set-autoservicio"'), settings.indexOf('</section>'));
  assert.match(section, /id="signup-limit-form"/);
  assert.match(section, /id="self-pay-form"/);
  assert.match(section, /SELF_PAY_KEYS\.map\(\(key\) => `<label class="checkline" id="self-pay-\$\{key\}"><input type="checkbox" name="\$\{key\}" data-self-pay="\$\{key\}"/);
  // El límite ya no está suelto fuera de la sección.
  assert.equal((settings.match(/id="signup-limit-form"/g) || []).length, 1);
  assert.match(settings, /app\.store\.setSelfPayShow\(next\)/);
  assert.match(settings, /Solo el administrador puede cambiar esto\./);
});

// ---------- 7 ----------
test('7: el botón del menú del jugador dice «Ver partidos jugados»; la pantalla conserva el título', () => {
  assert.match(app, /id="\$\{ids\.stats\}">Ver partidos jugados<\/button>/);
  assert.doesNotMatch(app, />Ver movimientos</);
  assert.match(app, /title: 'Movimientos por jugador'/);
});

// ---------- 8 ----------
test('8: qué pagos avisan y el texto del aviso', () => {
  const before = { awaiting: [{ id: 'viejo', kind: 'cash', amount: 3000, to: 'Bruno', toUid: BRUNO, byUid: ANA }] };
  const after = {
    awaiting: [
      { id: 'viejo', kind: 'cash', amount: 3000, to: 'Bruno', toUid: BRUNO, byUid: ANA },
      { id: 'nuevo1', kind: 'transfer', amount: 5000, to: 'Bruno', toUid: BRUNO, byUid: ANA },
      { id: 'nuevo2', kind: 'cash', amount: 4500, to: 'Carla', toUid: CARLA, byUid: ANA },
      { id: 'credito', kind: 'credit', amount: 1000, to: 'Bruno', toUid: BRUNO, byUid: ANA },
      { id: 'propio', kind: 'cash', amount: 1000, to: 'Ana', toUid: ANA, byUid: ANA },
      { id: 'sinautor', kind: 'cash', amount: 1000, to: 'Bruno', toUid: BRUNO },
    ],
  };
  assert.deepEqual(logic.newPaymentsToConfirm(before, after).map((i) => `${i.id}>${i.toUid}`), [`nuevo1>${BRUNO}`, `nuevo2>${CARLA}`]);
  assert.deepEqual(logic.newPaymentsToConfirm(after, after), []);
  assert.deepEqual(logic.newPaymentsToConfirm(null, { awaiting: [after.awaiting[1]] }).length, 1);
  assert.equal(logic.moneyLabel(5000), '$5.000');
  assert.equal(logic.moneyLabel(1234567), '$1.234.567');
  assert.equal(logic.moneyLabel(900), '$900');
  const copy = logic.paymentConfirmCopy({
    recorderName: 'Ana Ficticia', playerName: 'Tito Ficticio', item: { kind: 'cash', amount: 5000 },
    match: { date: '2026-12-08', time: '18:30' }, project: 'futbol-partidos',
  });
  assert.equal(copy.title, 'Confirmá lo que anotó Ana Ficticia:');
  assert.equal(copy.body, 'Tito Ficticio te pagó $5.000 en Efectivo el partido del Martes 8/12 18:30?');
  assert.equal(copy.url, 'https://gustavofarg-hash.github.io/partidos/#/');
  const transfer = logic.paymentConfirmCopy({ recorderName: 'Ana', playerName: 'Tito', item: { kind: 'transfer', amount: 4500 }, match: { date: '2026-12-13', time: '09:00' }, project: 'mis-partidos-prueba' });
  assert.equal(transfer.body, 'Tito te pagó $4.500 en Transferencia el partido del Domingo 13/12 09:00?');
  assert.equal(transfer.url, 'https://gustavofarg-hash.github.io/partidos/prueba/#/');
  assert.deepEqual(logic.paymentPushFields(copy, { playerId: 'p8', itemId: 'nuevo1', tag: 't' }), {
    title: copy.title, body: copy.body, url: copy.url, icon: 'icons/icon-192.png', badge: 'icons/badge-mono.png',
    kind: 'pago', tag: 't', playerId: 'p8', itemId: 'nuevo1',
  });
});

test('8: el worker pone Confirmar/Rechazar y abre la app con la misma acción que ✅/❌', () => {
  assert.match(sw, /if \(data\.kind === 'pago' && data\.playerId && data\.itemId\) \{\s*note\.actions = \[\s*\{ action: 'confirmar', title: 'Confirmar' \},\s*\{ action: 'rechazar-pago', title: 'Rechazar' \},/);
  assert.match(sw, /itemId: data\.itemId \|\| '',/);
  assert.match(sw, /#\/confirmar-pago\/\$\{encodeURIComponent\(data\.playerId\)\}\/\$\{encodeURIComponent\(data\.itemId\)\}\/\$\{verdict\}/);
  assert.match(sw, /\(action === 'confirmar' \|\| action === 'rechazar-pago'\) && data\.kind === 'pago'/);
  // La app hace exactamente lo de ✅/❌: resolveConfirmRows → resolveAwaiting con la sesión de este organizador.
  const fn = app.slice(app.indexOf('function runPayDecision()'), app.indexOf('function paintConfirmTop()'));
  assert.match(fn, /myAwaiting\(\)\.find\(\(item\) => item\.player\.id === want\.playerId && item\.id === want\.itemId\)/);
  assert.match(fn, /resolveConfirmRows\(\[\[row\.player\.id, row\.id\]\], want\.accept\)/);
  assert.match(app, /takePayDecisionHash\(\);\nwindow\.addEventListener\('hashchange', \(\) => \{\n  takePayDecisionHash\(\);/);
  // La app desde el worker: el payload de la función pasa tal cual a pushNote (también con la pestaña a la vista).
  const fnSrc = fnIndex.slice(fnIndex.indexOf('exports.notifyPaymentConfirm'));
  assert.match(fnSrc, /onDocumentWritten\(\s*\{ document: 'players\/\{playerId\}', region: 'southamerica-east1' \}/);
  assert.match(fnSrc, /collection\('organizerTokens'\)\.where\('uid', '==', item\.toUid\)/);
});

test('8 (app): el hash del aviso se toma, se limpia y resuelve el pago con ✅/❌', async () => {
  const start = app.indexOf('const PAY_DECISION_HASH');
  const end = app.indexOf('function paintConfirmTop()');
  const src = app.slice(start, end);
  const calls = [];
  const toasts = [];
  let awaiting = [{ id: 'nuevo1', player: { id: 'p8' } }];
  const env = {
    app: { session: { user: { uid: BRUNO } } },
    location: { hash: '#/confirmar-pago/p8/nuevo1/ok', pathname: '/partidos/', search: '' },
    history: { state: null, replaceState(_s, _t, url) { env.location.hash = url.slice(url.indexOf('#')); } },
  };
  const timers = [];
  // eslint-disable-next-line no-new-func
  const mod = new Function('app', 'location', 'history', 'setTimeout', 'actor', 'myAwaiting', 'resolveConfirmRows', 'toast',
    `${src}; return { takePayDecisionHash, runPayDecision, PAY_DECISION_WAIT_MS };`)(
    env.app, env.location, env.history, (fnc) => timers.push(fnc), () => ({ uid: BRUNO }), () => awaiting,
    async (list, accept) => { calls.push([list, accept]); awaiting = []; }, (msg) => toasts.push(msg),
  );
  assert.equal(mod.takePayDecisionHash(), true);
  assert.equal(env.location.hash, '#/');
  assert.deepEqual(env.app.payDecision.accept, true);
  mod.runPayDecision();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [[[['p8', 'nuevo1']], true]]);
  assert.deepEqual(toasts, ['Pago confirmado']);
  assert.equal(env.app.payDecision, null);
  // Rechazar.
  awaiting = [{ id: 'nuevo2', player: { id: 'p9' } }];
  env.location.hash = '#/confirmar-pago/p9/nuevo2/no';
  mod.takePayDecisionHash();
  mod.runPayDecision();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls[1], [[['p9', 'nuevo2']], false]);
  assert.equal(toasts[1], 'Pago rechazado');
  // Ya resuelto en otro lado: espera a que carguen los datos y después avisa.
  env.location.hash = '#/confirmar-pago/p9/nuevo2/ok';
  mod.takePayDecisionHash();
  mod.runPayDecision();
  assert.equal(calls.length, 2);
  env.app.payDecision.at -= mod.PAY_DECISION_WAIT_MS + 1;
  mod.runPayDecision();
  assert.equal(toasts[2], 'Ese pago ya no está para confirmar.');
  // Otro hash: no se toca.
  env.location.hash = '#/partido/x';
  assert.equal(mod.takePayDecisionHash(), false);
  assert.equal(env.location.hash, '#/partido/x');
});

test('8 (emulador): notifyPaymentConfirm avisa solo al que cobró, con sus tokens', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const loaded = loadFunctions(t);
  if (!loaded) return;
  const { fns, db } = loaded;
  pushSent.length = 0;
  const sent = pushSent;
  for (const col of ['users', 'matches', 'players', 'organizerTokens']) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
  await db.doc(`users/${ANA}`).set({ role: 'organizer', name: 'Ana Ficticia', active: true });
  await db.doc(`users/${BRUNO}`).set({ role: 'organizer', name: 'Bruno Ficticio', active: true });
  await db.doc('matches/m8').set({ date: '2026-12-08', time: '18:30', createdByUid: ANA });
  await db.doc('organizerTokens/b1').set({ uid: BRUNO, token: 'celBruno' });
  await db.doc('organizerTokens/b2').set({ uid: BRUNO, token: 'celMuerto' });
  await db.doc('organizerTokens/a1').set({ uid: ANA, token: 'celAna' });
  const base = { matchId: 'm8', name: 'Tito Ficticio', rosterId: FICHA };
  const before = { ...base, awaiting: null };
  const after = { ...base, awaiting: [{ id: 'it1', kind: 'transfer', amount: 5000, to: 'Bruno', toUid: BRUNO, byUid: ANA, at: 1 }] };
  const ev = (b, a) => ({
    params: { playerId: 'p8' },
    data: { before: { exists: !!b, data: () => b }, after: { exists: !!a, data: () => a } },
  });
  await fns.notifyPaymentConfirm.run(ev(before, after));
  assert.equal(sent.length, 1);
  assert.deepEqual([...sent[0].tokens].sort(), ['celBruno', 'celMuerto']);
  assert.equal(sent[0].data.title, 'Confirmá lo que anotó Ana Ficticia:');
  assert.equal(sent[0].data.body, 'Tito Ficticio te pagó $5.000 en Transferencia el partido del Martes 8/12 18:30?');
  assert.equal(sent[0].data.kind, 'pago');
  assert.equal(sent[0].data.playerId, 'p8');
  assert.equal(sent[0].data.itemId, 'it1');
  assert.equal((await db.doc('organizerTokens/b2').get()).exists, false);
  assert.equal((await db.doc('organizerTokens/a1').get()).exists, true);
  // Otro cambio del jugador sin pagos nuevos (o el mismo pago): nada. Lo cargó el mismo que cobra: nada.
  await fns.notifyPaymentConfirm.run(ev(after, { ...after, updatedAt: 2 }));
  await fns.notifyPaymentConfirm.run(ev(before, { ...base, awaiting: [{ id: 'it2', kind: 'cash', amount: 3000, to: 'Bruno', toUid: BRUNO, byUid: BRUNO }] }));
  await fns.notifyPaymentConfirm.run(ev(after, null));
  assert.equal(sent.length, 1);
  // Efectivo: también avisa.
  await fns.notifyPaymentConfirm.run(ev(after, { ...after, awaiting: [...after.awaiting, { id: 'it3', kind: 'cash', amount: 4500, to: 'Bruno', toUid: BRUNO, byUid: ANA }] }));
  assert.equal(sent.length, 2);
  assert.equal(sent[1].data.body, 'Tito Ficticio te pagó $4.500 en Efectivo el partido del Martes 8/12 18:30?');
  // El jugador no se toca.
  assert.equal((await db.doc('players/p8').get()).exists, false);
});

test('v298: versión y reglas', () => {
  assert.match(sw, /const VERSION = 'f7c-v300c';/);
  assert.match(app, /const APP_VERSION = 'f7c-v300c';/);
  assert.match(rules, /e\.keys\(\)\.hasOnly\(\['name', 'shortName', 'level'\]\)/);
  assert.match(rules, /allow get: if docId == 'selfpay';/);
});
