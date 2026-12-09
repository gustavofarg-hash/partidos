// v298b: el admin da de alta a un jugador existente con «Se anotó con» = OTRO organizador.
// Antes (v217 en adelante) el alta del organizador pide signedUpWith == addedByUid; con otro uid daba
// false, validPlayer pasaba el tope de 1000 expresiones y también se negaba la regla general del admin:
// «No se pudo guardar al anotar … (players/{id} + phoneGuards): Firebase rechazó el permiso».
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-admin-se-anoto-con-v298b.test.mjs"
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { phoneGuardDoc, phoneGuardId } from '../js/phone-guard.js';

const ADMIN = 'adminGustavoUid12345';
const FAB = 'orgFabianUid123456789';
const MARTIN = 'orgMartinUid1234567';
const OPEN = '2026-12-10_2000';
const K1 = '1'.repeat(64); // ficha de Fabián (con teléfono)
const K2 = '2'.repeat(64); // ficha de Gustavo (con teléfono)
const K3 = '3'.repeat(64); // jugador con teléfono propio
const R_FAB = 'RosterAnaAbcdefgh0001';
const R_ADMIN = 'RosterBetoAbcdefg0002';
const R_FAB2 = 'RosterDinoAbcdefg0004';
const R_FAB3 = 'RosterEmaAbcdefgh0005';
const K4 = '4'.repeat(64);
const K5 = '5'.repeat(64);
const R_NOPHONE = 'RosterCeciAbcdefg0003';
const LINK = 'linkKeyAbcdefgh01';

function seed(db, fs) {
  const { doc, setDoc } = fs;
  return Promise.all([
    setDoc(doc(db, 'users', ADMIN), { role: 'admin', name: 'Gustavo', email: 'g@demo.local', active: true, createdAt: 1 }),
    setDoc(doc(db, 'users', FAB), { role: 'organizer', name: 'Fabián', email: 'f@demo.local', active: true, createdAt: 1 }),
    setDoc(doc(db, 'users', MARTIN), { role: 'organizer', name: 'Martín', email: 'm@demo.local', active: true, createdAt: 1 }),
    setDoc(doc(db, 'roster', R_FAB), { name: 'Ana', holders: [FAB], createdByUid: FAB, phoneKey: K1, hasPhone: true, createdAt: 1, updatedAt: 1 }),
    setDoc(doc(db, 'roster', R_ADMIN), { name: 'Beto', holders: [ADMIN], createdByUid: ADMIN, phoneKey: K2, hasPhone: true, createdAt: 1, updatedAt: 1 }),
    setDoc(doc(db, 'roster', R_FAB2), { name: 'Dino', holders: [FAB], createdByUid: FAB, phoneKey: K4, hasPhone: true, createdAt: 1, updatedAt: 1 }),
    setDoc(doc(db, 'roster', R_FAB3), { name: 'Ema', holders: [FAB], createdByUid: FAB, phoneKey: K5, hasPhone: true, createdAt: 1, updatedAt: 1 }),
    setDoc(doc(db, 'roster', R_NOPHONE), { name: 'Ceci', holders: [FAB], createdByUid: FAB, createdAt: 1, updatedAt: 1 }),
    setDoc(doc(db, 'matches', OPEN), {
      date: '2026-12-10', time: '20:00', venueName: 'Polideportivo Colegiales', capacity: 14,
      createdByUid: ADMIN, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true,
    }),
  ]);
}

// La misma forma que arma FirebaseStore.addPlayer (sin teléfono en claro: huella y/o ficha).
function row(extra = {}) {
  const now = Date.now();
  const made = {
    matchId: OPEN, matchDate: '2026-12-10', name: 'Ana', phone: '',
    addedBy: 'Gustavo', addedByUid: ADMIN, createdAt: now, updatedAt: now,
    waiting: false, waitOrder: null, rosterAt: now, confirmToken: 'confirmTokenValue1234',
    hasPhone: false, phoneKey: '', phoneOwnerUid: '', phoneShared: false,
    viewers: ['*'], adders: ['*'], rosterId: R_FAB, linkKey: LINK,
    ...extra,
  };
  if (!made.rosterId) delete made.rosterId; // sin ficha, la fila no lleva rosterId
  return made;
}
const withOther = (extra = {}) => ({ signedUpWith: FAB, signedUpWithName: 'Fabián', ...extra });
const withSelf = (extra = {}) => ({ signedUpWith: ADMIN, signedUpWithName: 'Gustavo', ...extra });

test('v298b: alta del admin con «Se anotó con» otro organizador', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { doc, updateDoc, writeBatch } = fs;
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-v298b',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled((ctx) => seed(ctx.firestore(), fs));
    const admin = testEnv.authenticatedContext(ADMIN, { email: 'g@demo.local' }).firestore();
    const fab = testEnv.authenticatedContext(FAB, { email: 'f@demo.local' }).firestore();
    const martin = testEnv.authenticatedContext(MARTIN, { email: 'm@demo.local' }).firestore();
    const anon = testEnv.unauthenticatedContext().firestore();
    const guardRef = (db, key) => doc(db, 'phoneGuards', phoneGuardId(OPEN, key));
    // El alta con huella: jugador + guardia en el mismo lote (como _createPlayerWithGuard).
    const addWithGuard = (db, id, r, key) => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'players', id), r);
      batch.set(guardRef(db, key), phoneGuardDoc(id, r, key));
      return batch.commit();
    };

    // 1. El caso del reporte: ficha de OTRO organizador (huella por la ficha) y «Se anotó con» Fabián.
    await assertSucceeds(addWithGuard(admin, 'anaOtro', row({ name: 'Ana', ...withOther() }), K1));
    // 2. Otro jugador de otro organizador (otra huella), pero «Se anotó con» yo (admin).
    await assertSucceeds(addWithGuard(admin, 'dinoYo', row({ name: 'Dino', rosterId: R_FAB2, ...withSelf() }), K4));
    // Y sin «Se anotó con» en la fila.
    await assertSucceeds(addWithGuard(admin, 'dinoSin', row({ name: 'Dino Sin', rosterId: R_FAB3 }), K5));

    // 3. Ficha propia del admin con huella, «Se anotó con» otro organizador; y con él mismo.
    await assertSucceeds(addWithGuard(admin, 'betoOtro', row({ name: 'Beto', rosterId: R_ADMIN, ...withOther() }), K2));
    // 4. Teléfono propio del jugador (phoneKey en la fila), otro organizador.
    await assertSucceeds(addWithGuard(admin, 'telOtro', row({ name: 'Tel', rosterId: '', hasPhone: true, phoneKey: K3, phoneOwnerUid: ADMIN, ...withOther() }), K3));
    // 5. Sin teléfono: ficha ajena, sin ficha, a la espera, a prueba (tentative), con y sin «Se anotó con».
    await assertSucceeds(fs.setDoc(doc(admin, 'players', 'ceciOtro'), row({ name: 'Ceci', rosterId: R_NOPHONE, ...withOther() })));
    await assertSucceeds(fs.setDoc(doc(admin, 'players', 'ceciYo'), row({ name: 'Ceci Yo', rosterId: R_NOPHONE, ...withSelf() })));
    await assertSucceeds(fs.setDoc(doc(admin, 'players', 'ceciSin'), row({ name: 'Ceci Sin', rosterId: R_NOPHONE })));
    await assertSucceeds(fs.setDoc(doc(admin, 'players', 'suelto'), row({ name: 'Suelto', rosterId: '', ...withOther() })));
    await assertSucceeds(fs.setDoc(doc(admin, 'players', 'espera'), row({ name: 'Espera', rosterId: R_NOPHONE, waiting: true, waitOrder: 1, rosterAt: null, ...withOther() })));
    await assertSucceeds(fs.setDoc(doc(admin, 'players', 'prueba'), row({ name: 'Prueba', rosterId: R_NOPHONE, tentative: true, tentativeAt: Date.now(), ...withOther() })));

    // 6. El admin cambia «Se anotó con» de un jugador ya anotado y lo baja con su guardia.
    await assertSucceeds(updateDoc(doc(admin, 'players', 'ceciYo'), { ...withOther(), updatedAt: Date.now() }));
    await assertSucceeds(updateDoc(doc(admin, 'players', 'ceciOtro'), { ...withSelf(), updatedAt: Date.now() }));
    {
      const batch = writeBatch(admin);
      batch.delete(doc(admin, 'players', 'anaOtro'));
      batch.delete(guardRef(admin, K1));
      await assertSucceeds(batch.commit());
    }

    // 7. Los casos de siempre del organizador siguen igual: su alta con él mismo, con y sin huella.
    await assertSucceeds(addWithGuard(fab, 'anaFab', row({ name: 'Ana', addedBy: 'Fabián', addedByUid: FAB, phoneOwnerUid: FAB, ...{ signedUpWith: FAB, signedUpWithName: 'Fabián' } }), K1));
    await assertSucceeds(fs.setDoc(doc(fab, 'players', 'ceciFab'), row({ name: 'Ceci F', rosterId: R_NOPHONE, addedBy: 'Fabián', addedByUid: FAB, signedUpWith: FAB, signedUpWithName: 'Fabián' })));
    // Y se sigue sin poder anotar a nombre de otro: ni un organizador ni sin sesión se llevan el atajo del admin.
    await assertFails(fs.setDoc(doc(martin, 'players', 'falso'), row({ name: 'Falso', rosterId: R_NOPHONE, addedBy: 'Gustavo', addedByUid: ADMIN })));
    // v298c: un organizador que no es admin sí puede anotar «Se anotó con» otro organizador activo que anota en el partido.
    await assertSucceeds(fs.setDoc(doc(martin, 'players', 'conOtro'), row({ name: 'Con Otro', rosterId: R_NOPHONE, addedBy: 'Martín', addedByUid: MARTIN, ...withOther() })));
    await assertFails(fs.setDoc(doc(anon, 'players', 'falso3'), row({ name: 'Falso3', rosterId: R_NOPHONE })));
    // La guardia de otro jugador vivo sigue frenando también al admin (huella K2 ya tomada por «betoOtro»).
    await assertFails(addWithGuard(martin, 'betoDos', row({ name: 'Beto2', rosterId: R_ADMIN, addedBy: 'Martín', addedByUid: MARTIN, phoneOwnerUid: MARTIN, signedUpWith: MARTIN, signedUpWithName: 'Martín' }), K2));
  } finally {
    await testEnv.cleanup();
  }
});
