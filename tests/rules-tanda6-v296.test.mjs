// v296 (tanda 6): reglas nuevas. settings/colors (lo cambia solo el admin), matchPings (lo crea un
// organizador), playerTokens con enabled/orgs/links, y dueAmount/duePromo en filas de otro organizador.
// Nombres inventados: Ana (admin), Bruno y Carla (organizadores), Tomás (jugador).
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-tanda6-v296.test.mjs"
import test from 'node:test';
import { readFileSync } from 'node:fs';

const ANA = 'anaUidFicticia123456';
const BRUNO = 'brunoUidFicticio1234';
const CARLA = 'carlaUidFicticia1234';
const TOMAS = 'RosterTomasAbcdef0001';
const M18 = '2099-03-02_1800';
const M19 = '2099-03-02_1900';

test('v296: reglas de colores, pings de partidos, notificaciones y monto a pagar', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, updateDoc, serverTimestamp } = await import('firebase/firestore');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-tanda6-v296',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    const mk = (time, by, adders) => ({ date: '2099-03-02', time, venueName: 'Cancha de prueba', capacity: 14, createdByUid: by, viewers: ['*'], adders, playerCount: 1, playerVisible: true });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'users', ANA), { role: 'admin', name: 'Ana', email: 'ana@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', BRUNO), { role: 'organizer', name: 'Bruno', email: 'bruno@demo.local', active: true, createdAt: 2 });
      await setDoc(doc(db, 'users', CARLA), { role: 'organizer', name: 'Carla', email: 'carla@demo.local', active: false, createdAt: 3 });
      await setDoc(doc(db, 'roster', TOMAS), { name: 'Tomás Ejemplo', holders: [ANA], createdByUid: ANA, createdAt: 1, updatedAt: 1 });
      await setDoc(doc(db, 'matches', M18), mk('18:00', ANA, [ANA]));
      await setDoc(doc(db, 'matches', M19), mk('19:00', BRUNO, [BRUNO]));
      await setDoc(doc(db, 'players', 'rowAna18'), { matchId: M18, matchDate: '2099-03-02', name: 'Tomás Ejemplo', rosterId: TOMAS, addedByUid: ANA, addedBy: 'Ana', viewers: ['*'], adders: [ANA], createdAt: 1, updatedAt: 1 });
    });
    const ana = testEnv.authenticatedContext(ANA, { email: 'ana@demo.local' }).firestore();
    const bruno = testEnv.authenticatedContext(BRUNO, { email: 'bruno@demo.local' }).firestore();
    const carla = testEnv.authenticatedContext(CARLA, { email: 'carla@demo.local' }).firestore();
    const anon = testEnv.unauthenticatedContext().firestore();

    // settings/colors: el admin escribe; un organizador lee pero no escribe; sin sesión nada.
    await assertSucceeds(setDoc(doc(ana, 'settings', 'colors'), { byUid: { [BRUNO]: 'rosa' }, updatedAt: serverTimestamp(), updatedBy: ANA }));
    await assertFails(setDoc(doc(bruno, 'settings', 'colors'), { byUid: { [BRUNO]: 'verde' }, updatedAt: serverTimestamp(), updatedBy: BRUNO }));
    await assertFails(setDoc(doc(ana, 'settings', 'colors'), { byUid: {}, otro: 1 }));
    await assertFails(setDoc(doc(ana, 'settings', 'colors'), { byUid: {}, updatedBy: BRUNO }));
    await assertSucceeds(getDoc(doc(bruno, 'settings', 'colors')));
    await assertFails(getDoc(doc(anon, 'settings', 'colors')));
    await assertFails(getDoc(doc(carla, 'settings', 'colors')));

    // matchPings: lo crea un organizador activo con su uid; nadie lo lee.
    await assertSucceeds(setDoc(doc(bruno, 'matchPings', 'ping1'), { matchIds: [M19], byUid: BRUNO, createdAt: Date.now() }));
    await assertFails(setDoc(doc(bruno, 'matchPings', 'ping2'), { matchIds: [M19], byUid: ANA, createdAt: Date.now() }));
    await assertFails(setDoc(doc(bruno, 'matchPings', 'ping3'), { matchIds: [], byUid: BRUNO, createdAt: Date.now() }));
    await assertFails(setDoc(doc(bruno, 'matchPings', 'ping4'), { matchIds: [M19], byUid: BRUNO, createdAt: Date.now(), x: 1 }));
    await assertFails(setDoc(doc(anon, 'matchPings', 'ping5'), { matchIds: [M19], byUid: '', createdAt: Date.now() }));
    await assertFails(setDoc(doc(carla, 'matchPings', 'ping6'), { matchIds: [M19], byUid: CARLA, createdAt: Date.now() }));
    await assertFails(getDoc(doc(bruno, 'matchPings', 'ping1')));

    // playerTokens: el jugador guarda enabled/orgs/links de su ficha.
    const tail = 'abcdefghijklmnopqrstuvwx';
    await assertSucceeds(setDoc(doc(anon, 'playerTokens', `${TOMAS}_${tail}`), {
      rosterId: TOMAS, token: tail, updatedAt: Date.now(), enabled: true, orgs: [ANA, BRUNO], links: { [ANA]: `#/jugador/${TOMAS}/tok` },
    }));
    await assertSucceeds(setDoc(doc(anon, 'playerTokens', `${TOMAS}_${tail}`), {
      rosterId: TOMAS, token: tail, updatedAt: Date.now(), enabled: false, orgs: [], links: {},
    }));
    await assertFails(setDoc(doc(anon, 'playerTokens', `${TOMAS}_${tail}`), { rosterId: TOMAS, token: tail, updatedAt: Date.now(), enabled: 'si' }));
    await assertFails(setDoc(doc(anon, 'playerTokens', `${TOMAS}_${tail}`), { rosterId: TOMAS, token: tail, updatedAt: Date.now(), orgs: 'x' }));
    await assertFails(setDoc(doc(anon, 'playerTokens', `${TOMAS}_${tail}`), { rosterId: TOMAS, token: tail, updatedAt: Date.now(), extra: 1 }));

    // dueAmount/duePromo: Bruno no anota en el partido de Ana, pero puede recalcular la promo de la fila.
    await assertSucceeds(updateDoc(doc(bruno, 'players', 'rowAna18'), { dueAmount: 4500, duePromo: 'Promo 2x9000', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(bruno, 'players', 'rowAna18'), { dueAmount: 4500, duePromo: 'Promo 2x9000', name: 'Otro', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(bruno, 'players', 'rowAna18'), { dueAmount: -1, duePromo: '', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(bruno, 'players', 'rowAna18'), { dueAmount: '4500', duePromo: '', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(anon, 'players', 'rowAna18'), { dueAmount: 0, duePromo: '', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(carla, 'players', 'rowAna18'), { dueAmount: 0, duePromo: '', updatedAt: Date.now() }));
    // Ana (quien anota ahí) también.
    await assertSucceeds(updateDoc(doc(ana, 'players', 'rowAna18'), { dueAmount: 5000, duePromo: '', updatedAt: Date.now() }));
  } finally {
    await testEnv.cleanup();
  }
});
