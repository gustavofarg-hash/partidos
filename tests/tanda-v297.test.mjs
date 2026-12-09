// v297: aceptar desde la app avisa al jugador (2), renglones de pago por medio y organizador (4) y colores de
// organizadores en su tarjeta, 12 + generados, asignados por la app del admin (5). Nombres inventados.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/tanda-v297.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paymentCollectorLines, paymentStatusText } from '../js/payments.js';
import { ORG_COLORS, generatedOrgColor, isOrgColorKey, missingOrgColors, orgColorAttrs, orgColorHue, orgColorMap, orgColorRecord } from '../js/org-colors.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

const ORG = 'gusUidFicticio000001';
const MARTIN = 'martinUidFicticio001';
const ROSTER = 'FichaTavitoFicticia1';
const SHARE = 'shareTokenFicticio0000001';
const MATCH = '2099-03-12_1730';

test('2 (emulador): el «confirmado» que escribe el organizador pasa la regla; el de v296 la regla lo negaba', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { initializeTestEnvironment, assertFails } = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { doc, setDoc, addDoc, collection, getDocs } = fs;
  const { FirebaseStore } = await import('../js/store.js');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-confirmado-v297',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users', ORG), { role: 'organizer', name: 'Gus Ficticio', email: 'gus@demo.local', active: true, createdAt: 1 });
    });
    const match = { id: MATCH, date: '2099-03-12', time: '17:30', venueName: 'Cancha de prueba', capacity: 14, createdByUid: ORG };
    // Fila del Autoservicio como la de la prueba: la anotó el link del organizador (addedByUid y shareToken llenos).
    const row = { id: `${MATCH}__${ROSTER}`, matchId: MATCH, name: 'Tavito Ficticio', rosterId: ROSTER, selfSignup: true, tentative: true, waiting: false, addedByUid: ORG, shareToken: SHARE };
    const db = testEnv.authenticatedContext(ORG, { email: 'gus@demo.local' }).firestore();

    // Lo que mandaba v296 (organizerUid y shareToken de la fila): la regla lo niega. Esa era la causa.
    await assertFails(addDoc(collection(db, 'signupPings'), {
      kind: 'confirmado', name: row.name, playerId: row.id, rosterId: ROSTER, matchId: MATCH, date: match.date, time: match.time,
      venueName: match.venueName, createdAt: Date.now(), organizerUid: ORG, shareToken: SHARE,
    }));

    const s = new FirebaseStore();
    s.fs = fs;
    s.db = db;
    s.actor = { uid: ORG, name: 'Gus Ficticio', role: 'organizer' };
    s._emit = () => {};
    s.state.players = [row];
    s.state.matches = [match];
    s.clearTentative = async () => {};
    const told = await s.confirmSelf(row.id);
    assert.equal(told.pingFailed, undefined);
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const pings = (await getDocs(collection(context.firestore(), 'signupPings'))).docs.map((d) => d.data());
      assert.equal(pings.length, 1);
      assert.equal(pings[0].kind, 'confirmado');
      assert.equal(pings[0].rosterId, ROSTER);
      assert.equal(pings[0].organizerUid, '');
      assert.equal(pings[0].shareToken, '');
    });

    // Si igual falla (p. ej. sin permiso), la confirmación sigue y se avisa: pingFailed, sin tragarse el error.
    const other = new FirebaseStore();
    other.fs = fs;
    other.db = testEnv.authenticatedContext(MARTIN, { email: 'm@demo.local' }).firestore(); // sin users/{uid}: no es staff
    other.actor = { uid: MARTIN, name: 'Martín Ficticio', role: 'organizer' };
    other._emit = () => {};
    other.state.players = [row];
    other.state.matches = [match];
    other.clearTentative = async () => {};
    const errors = [];
    const orig = console.error;
    console.error = (...args) => errors.push(args);
    try {
      const res = await other.confirmSelf(row.id);
      assert.equal(res.pingFailed, true);
    } finally { console.error = orig; }
    assert.equal(errors.length, 1);
    assert.match(String(errors[0][0]), /aviso confirmado/);
  } finally {
    await testEnv.cleanup();
  }
});

test('2: la app dice si el aviso al jugador no salió', () => {
  const fn = app.slice(app.indexOf('function confirmPlayerPlace'), app.indexOf("const CONFIRM_PING_FAILED"));
  assert.match(fn, /if \(told\?\.pingFailed\) toast\(CONFIRM_PING_FAILED, 4500\);/);
  assert.match(app, /const CONFIRM_PING_FAILED = 'Lugar confirmado, pero no se pudo avisar al jugador\.';/);
  assert.doesNotMatch(store, /catch \{ \/\* sin la función el teléfono no suena, y la confirmación queda \*\/ \}/);
  assert.match(store, /organizerUid: kind === 'confirmado' \? '' :/);
  assert.match(store, /shareToken: kind === 'confirmado' \? '' :/);
});

test('4: un renglón por pago (medio × organizador), sin «Pagó $X» arriba', () => {
  const mixed = {
    paid: true, split: true, cash: 9000, transfer: 7000, fromCredit: 2000, pendingTransfer: 0,
    cashTo: 'Martín', creditTo: 'Gus', transferParts: [{ to: 'Gus', amount: 5000 }, { to: 'Lucía', amount: 2000 }],
  };
  assert.deepEqual(paymentCollectorLines(mixed).lines.map((l) => [l.text, l.name]), [
    ['Efectivo $9.000 a Martín', 'Martín'],
    ['Transfirió $5.000 a Gus', 'Gus'],
    ['Transfirió $2.000 a Lucía', 'Lucía'],
    ['Usó crédito $2.000', 'Gus'],
  ]);
  // Dos transferencias al mismo organizador: un renglón con la suma.
  assert.deepEqual(paymentCollectorLines({ paid: true, split: true, transfer: 6000, transferParts: [{ to: 'Gus', amount: 5000 }, { to: 'gus', amount: 1000 }] }).lines.map((l) => l.text), ['Transfirió $6.000 a Gus']);
  // Pagos viejos, sin organizador.
  assert.deepEqual(paymentCollectorLines({ paid: true, amount: 5000, method: 'transferencia' }).lines.map((l) => l.text), ['Transfirió $5.000']);
  assert.deepEqual(paymentCollectorLines({ paid: true, amount: 5000, method: 'efectivo' }).lines.map((l) => l.text), ['Efectivo $5.000']);
  // Lo pendiente no entra (tiene su cartel), y quien juega gratis no tiene renglones.
  assert.deepEqual(paymentCollectorLines({ paid: true, split: true, cash: 4000, pendingTransfer: 5000, cashTo: 'Martín', pendingTo: 'Gus' }).lines.map((l) => l.text), ['Efectivo $4.000 a Martín']);
  assert.equal(paymentCollectorLines({ paid: true, freePlay: true, amount: 0 }), null);
  // La lista copiada y el perfil no cambian: siguen con su texto.
  assert.match(paymentStatusText({ paid: true, amount: 5000, method: 'transferencia' }), /5\.000/);
  const pay = app.slice(app.indexOf('function payMarkup'), app.indexOf('function promoOf'));
  assert.doesNotMatch(pay, /collected\.head/);
  assert.match(pay, /class="pay-line pay-by/);
  assert.match(pay, /pendingStatusText\(player\)/);
});

test('5: 12 colores distintos, con claro y oscuro; generados lejos de los usados y nunca ámbar ni rojo', () => {
  assert.equal(ORG_COLORS.length, 12);
  assert.equal(new Set(ORG_COLORS.map((c) => c.key)).size, 12);
  for (const { key } of ORG_COLORS) {
    assert.match(css, new RegExp(`\\.org-c-${key} \\{ color: `), key);
    if (key !== 'celeste') assert.match(css, new RegExp(`html\\.dark \\.org-c-${key} \\{ color: `), `${key} oscuro`);
  }
  assert.match(css, /\.org-c-gen \{ color: hsl\(var\(--org-h, 200\) 70% 32%\) !important; \}/);
  assert.match(css, /html\.dark \.org-c-gen \{ color: hsl\(var\(--org-h, 200\) 85% 74%\) !important; \}/);
  const all = ORG_COLORS.map((c) => c.key);
  const first = generatedOrgColor(all);
  assert.ok(isOrgColorKey(first));
  const second = generatedOrgColor([...all, first]);
  assert.notEqual(first, second);
  for (const key of [first, second, generatedOrgColor([...all, first, second])]) {
    const h = orgColorHue(key);
    assert.ok(!(h >= 345 || h <= 15) && !(h >= 33 && h <= 65), `${key} no es rojo ni ámbar`);
  }
  assert.deepEqual(orgColorAttrs('h137'), { cls: 'org-c-gen', style: '--org-h:137' });
  assert.deepEqual(orgColorAttrs('violeta'), { cls: 'org-c-violeta', style: '' });
  assert.equal(isOrgColorKey('h360'), false);
  assert.equal(isOrgColorKey('rojo'), false);
});

test('5: el nuevo recibe uno libre; con los 12 usados, uno generado distinto; lo guardado manda', () => {
  const users = [
    { uid: 'ana', name: 'Ana Ficticia', role: 'admin', createdAt: 1 },
    { uid: 'bruno', name: 'Bruno Ficticio', role: 'organizer', createdAt: 2 },
    { uid: 'carla', name: 'Carla Ficticia', role: 'organizer', createdAt: 3 },
  ];
  // Bruno eligió turquesa: Carla (sin color) recibe el primero libre, violeta. Nadie repite.
  const saved = { byUid: { ana: 'celeste', bruno: 'turquesa' } };
  const map = orgColorMap(users, saved);
  assert.deepEqual(map, { ana: 'celeste', bruno: 'turquesa', carla: 'violeta' });
  assert.deepEqual(missingOrgColors(users, saved), ['carla']);
  assert.deepEqual(missingOrgColors(users, { byUid: map }), []);
  // El admin sin color guardado y el celeste ocupado: otro libre.
  assert.equal(orgColorMap(users, { byUid: { bruno: 'celeste' } }).ana, 'violeta');
  // 14 organizadores: los 12 y dos generados, todos distintos.
  const many = Array.from({ length: 14 }, (_, i) => ({ uid: `u${String(i).padStart(2, '0')}`, name: `Org ${i}`, role: i ? 'organizer' : 'admin', createdAt: i }));
  const big = orgColorMap(many);
  assert.equal(new Set(Object.values(big)).size, 14);
  assert.equal(Object.values(big).filter((k) => /^h\d+$/.test(k)).length, 2);
  // Un generado guardado se respeta y se puede guardar.
  assert.deepEqual(orgColorRecord({ ana: 'h200', bruno: 'rojo', nadie: 'verde' }, users), { byUid: { ana: 'h200' } });
});

test('5: el selector vive en la tarjeta de cada organizador (solo el admin); no hay sección suelta en Ajustes', () => {
  assert.doesNotMatch(app, /orgColorFormHtml|org-color-form|bindOrgColorForm/);
  const users = app.slice(app.indexOf('function renderUsers'), app.indexOf('let levelCaretIntent'));
  assert.match(users, /if \(app\.role !== 'admin'\) \{/);
  assert.match(users, /orgColorPickerHtml\(user, colors\)/);
  assert.match(users, /data-org-color-pick/);
  assert.match(users, /ensureOrgColorsSaved\(\);/);
  const ensure = app.slice(app.indexOf('function ensureOrgColorsSaved'), app.indexOf('function orgColorPickerHtml'));
  assert.match(ensure, /app\.role !== 'admin'/);
  assert.match(ensure, /saved\.failed === true/);
  assert.match(ensure, /missingOrgColors\(app\.users, saved\)/);
  assert.match(store, /return \{ byUid: \{\}, failed: true \};/);
  assert.doesNotMatch(css, /\.org-color-row/);
  assert.match(sw, /const VERSION = 'f7c-v299b';/);
});
