// v309: partidos «solo yo» / ocultos cerrados sin sesión, y créditos listados solo por su organizador.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-tanda-v309.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ADMIN = 'adminDemoUid123456';
const ORG_A = 'orgAlphaUid1234567';
const ORG_B = 'orgBetaUid12345678';
const TOKEN_A = 'tokenAlfaDePrueba1234567';

async function envFor(projectId) {
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  return initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
}

async function seedUsers(testEnv) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const { doc, setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, 'users', ADMIN), { role: 'admin', name: 'Admin Demo', email: 'admin@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', ORG_A), { role: 'organizer', name: 'Org Alfa', email: 'alfa@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', ORG_B), { role: 'organizer', name: 'Org Beta', email: 'beta@demo.local', active: true, createdAt: 1 });
  });
}

test('v309: sin sesión no se listan ni se leen partidos «solo yo» ni ocultos; los públicos y el enlace siguen', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, getDocs, query, collection, where, orderBy } = await import('firebase/firestore');
  const testEnv = await envFor('demo-v309-matches');
  try {
    await testEnv.clearFirestore();
    await seedUsers(testEnv);
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const base = { date: '2026-12-26', capacity: 14, createdByUid: ORG_A, createdBy: 'Org Alfa', playerCount: 0 };
      await setDoc(doc(db, 'matches', 'abierto'), { ...base, time: '18:00', viewers: ['*'], adders: ['*'], playerVisible: true, playerKey: TOKEN_A });
      await setDoc(doc(db, 'matches', 'solo'), { ...base, time: '19:00', viewers: [ORG_A], adders: [ORG_A], solo: true, playerVisible: true, playerKey: TOKEN_A });
      await setDoc(doc(db, 'matches', 'solo-oculto'), { ...base, time: '20:00', viewers: [ORG_A], adders: [ORG_A], solo: true, playerVisible: false });
      // Dato viejo: oculto pero con playerKey todavía escrito.
      await setDoc(doc(db, 'matches', 'oculto-con-clave'), { ...base, time: '21:00', viewers: [ORG_A], adders: [ORG_A], solo: true, playerVisible: false, playerKey: TOKEN_A });
    });
    const anon = testEnv.unauthenticatedContext().firestore();
    const matches = collection(anon, 'matches');
    const dates = [where('date', '>=', '2026-12-20'), where('date', '<=', '2026-12-31'), orderBy('date')];

    // Por uid del organizador: negado.
    await assertFails(getDocs(query(matches, where('createdByUid', '==', ORG_A), ...dates)));
    // Por token del enlace: solo los visibles para jugadores (abierto y solo yo visible).
    const link = await assertSucceeds(getDocs(query(matches, where('playerKey', '==', TOKEN_A), where('playerVisible', '==', true), ...dates)));
    assert.deepEqual(link.docs.map((d) => d.id).sort(), ['abierto', 'solo']);
    // Públicos: sigue.
    const open = await assertSucceeds(getDocs(query(matches, where('viewers', 'array-contains', '*'), where('playerVisible', '==', true), ...dates)));
    assert.deepEqual(open.docs.map((d) => d.id), ['abierto']);
    // get por id sin sesión: el abierto sí; solo yo y ocultos no.
    await assertSucceeds(getDoc(doc(anon, 'matches', 'abierto')));
    await assertFails(getDoc(doc(anon, 'matches', 'solo')));
    await assertFails(getDoc(doc(anon, 'matches', 'solo-oculto')));
    await assertFails(getDoc(doc(anon, 'matches', 'oculto-con-clave')));
    // Con sesión pero sin ser organizador: tampoco.
    const stranger = testEnv.authenticatedContext('cuentaSinRol1234567', { email: 'x@demo.local' }).firestore();
    await assertFails(getDoc(doc(stranger, 'matches', 'solo')));
    await assertFails(getDocs(query(collection(stranger, 'matches'), where('createdByUid', '==', ORG_A), ...dates)));

    // El organizador dueño sigue viendo sus partidos; el otro organizador no ve el solo yo ajeno.
    const a = testEnv.authenticatedContext(ORG_A, { email: 'alfa@demo.local' }).firestore();
    const mine = await assertSucceeds(getDocs(query(collection(a, 'matches'), where('viewers', 'array-contains-any', [ORG_A, '*']))));
    assert.equal(mine.docs.length, 4);
    const b = testEnv.authenticatedContext(ORG_B, { email: 'beta@demo.local' }).firestore();
    await assertFails(getDoc(doc(b, 'matches', 'solo')));
    // v307: probar un id libre sigue andando.
    const free = await assertSucceeds(getDoc(doc(b, 'matches', '2026-12-27_1000')));
    assert.equal(free.exists(), false);
  } finally {
    await testEnv.cleanup();
  }
});

test('v309: cada organizador lista solo sus créditos; get por id y escrituras entre organizadores siguen', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, deleteDoc, getDocs, query, collection, where } = await import('firebase/firestore');
  const testEnv = await envFor('demo-v309-credits');
  try {
    await testEnv.clearFirestore();
    await seedUsers(testEnv);
    const credit = (org, name, key, amount) => ({ personKey: key, organizerUid: org, organizerName: name, amount, name: 'Jugador Demo', updatedAt: 1, updatedBy: name });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'credits', `${ORG_A}__r:fichaDemo1`), credit(ORG_A, 'Org Alfa', 'r:fichaDemo1', 500));
      await setDoc(doc(db, 'credits', `${ORG_B}__r:fichaDemo1`), credit(ORG_B, 'Org Beta', 'r:fichaDemo1', 700));
    });
    const a = testEnv.authenticatedContext(ORG_A, { email: 'alfa@demo.local' }).firestore();
    const b = testEnv.authenticatedContext(ORG_B, { email: 'beta@demo.local' }).firestore();
    const anon = testEnv.unauthenticatedContext().firestore();

    const mine = await assertSucceeds(getDocs(query(collection(a, 'credits'), where('organizerUid', '==', ORG_A))));
    assert.deepEqual(mine.docs.map((d) => d.id), [`${ORG_A}__r:fichaDemo1`]);
    // Listar todo, lo ajeno, o por persona sin fijar organizador: negado.
    await assertFails(getDocs(collection(a, 'credits')));
    await assertFails(getDocs(query(collection(a, 'credits'), where('organizerUid', '==', ORG_B))));
    await assertFails(getDocs(query(collection(a, 'credits'), where('personKey', '==', 'r:fichaDemo1'))));
    await assertFails(getDocs(collection(anon, 'credits')));
    // Propios por persona (unión / cambio de clave).
    const own = await assertSucceeds(getDocs(query(collection(a, 'credits'), where('organizerUid', '==', ORG_A), where('personKey', '==', 'r:fichaDemo1'))));
    assert.equal(own.docs.length, 1);

    // get por id: sigue permitido a organizadores activos (flujos entre organizadores), no sin sesión.
    await assertSucceeds(getDoc(doc(a, 'credits', `${ORG_B}__r:fichaDemo1`)));
    const missing = await assertSucceeds(getDoc(doc(a, 'credits', `${ORG_B}__r:noExiste`)));
    assert.equal(missing.exists(), false);
    await assertFails(getDoc(doc(anon, 'credits', `${ORG_A}__r:fichaDemo1`)));

    // Escritura de A sobre crédito de B (sobrante / unión): sigue.
    await assertSucceeds(setDoc(doc(a, 'credits', `${ORG_B}__r:fichaDemo1`), credit(ORG_B, 'Org Beta', 'r:fichaDemo1', 900)));
    await assertSucceeds(deleteDoc(doc(b, 'credits', `${ORG_B}__r:fichaDemo1`)));

    // Admin (backup) lee todo.
    const admin = testEnv.authenticatedContext(ADMIN, { email: 'admin@demo.local' }).firestore();
    const all = await assertSucceeds(getDocs(collection(admin, 'credits')));
    assert.equal(all.docs.length, 1);
  } finally {
    await testEnv.cleanup();
  }
});
