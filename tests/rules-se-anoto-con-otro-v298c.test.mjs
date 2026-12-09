// v298c: un organizador (no admin) puede anotar «Se anotó con» OTRO organizador, al crear y al editar.
// El elegido tiene que ser una cuenta activa de organizador/admin que ve y anota en ese partido (el mismo
// filtro de la lista de la app). Todo lo demás sigue igual: nadie anota a nombre de otro (addedByUid),
// sin sesión no se anota y la guardia de teléfono no cambia.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-se-anoto-con-otro-v298c.test.mjs"
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { phoneGuardDoc, phoneGuardId } from '../js/phone-guard.js';

const ADMIN = 'adminGustavoUid12345';
const FAB = 'orgFabianUid123456789';
const MARTIN = 'orgMartinUid1234567';
const LEO = 'orgLeoUid12345678901';      // organizador activo, fuera de los partidos cerrados
const OFF = 'orgBajaUid1234567890';      // organizador dado de baja
const OPEN = '2026-12-10_2000';          // abierto
const CLOSED = '2026-12-11_2000';        // lo ven y anotan Gustavo, Martín y Fabián; lo creó Gustavo
const VIEW = '2026-12-12_2000';          // lo ven Gustavo, Martín y Fabián, pero solo anotan Gustavo y Martín
const SOLO = '2026-12-13_2000';          // «Solo yo» de Martín
const MINE = '2026-12-14_2000';          // lo creó Fabián; no está en adders (el creador siempre anota)
const BIG = '2026-12-15_2000';           // 30 organizadores en viewers y adders (el peor caso de las reglas)
const PLAYER_KEY = 'playerKeyAbcdefghijklmnop';
const K1 = '1'.repeat(64);
const K2 = '2'.repeat(64);
const R_FAB = 'RosterAnaAbcdefgh0001';   // ficha de Fabián, con teléfono
const R_MARTIN = 'RosterBetoAbcdefg0002';

const day = (id) => id.slice(0, 10);
const crowd = Array.from({ length: 26 }, (_, i) => `orgCrowd${String(i).padStart(2, '0')}Uid12345678`);

function seed(db, fs) {
  const { doc, setDoc } = fs;
  const user = (uid, role, name, active = true) => setDoc(doc(db, 'users', uid), { role, name, email: `${name.toLowerCase()}@demo.local`, active, createdAt: 1 });
  const match = (id, extra) => setDoc(doc(db, 'matches', id), {
    date: day(id), time: '20:00', venueName: 'Polideportivo Colegiales', capacity: 14, playerCount: 0, playerVisible: true, ...extra,
  });
  return Promise.all([
    user(ADMIN, 'admin', 'Gustavo'), user(FAB, 'organizer', 'Fabián'), user(MARTIN, 'organizer', 'Martín'),
    user(LEO, 'organizer', 'Leo'), user(OFF, 'organizer', 'Baja', false),
    setDoc(doc(db, 'roster', R_FAB), { name: 'Ana', holders: [FAB], createdByUid: FAB, phoneKey: K1, hasPhone: true, createdAt: 1, updatedAt: 1 }),
    setDoc(doc(db, 'roster', R_MARTIN), { name: 'Beto', holders: [MARTIN], createdByUid: MARTIN, phoneKey: K2, hasPhone: true, createdAt: 1, updatedAt: 1 }),
    match(OPEN, { createdByUid: ADMIN, viewers: ['*'], adders: ['*'] }),
    match(CLOSED, { createdByUid: ADMIN, viewers: [ADMIN, MARTIN, FAB], adders: [ADMIN, MARTIN, FAB] }),
    match(VIEW, { createdByUid: ADMIN, viewers: [ADMIN, MARTIN, FAB], adders: [ADMIN, MARTIN] }),
    match(SOLO, { createdByUid: MARTIN, viewers: [MARTIN], adders: [MARTIN], solo: true }),
    match(MINE, { createdByUid: FAB, viewers: [FAB, MARTIN], adders: [MARTIN] }),
    match(BIG, { playerKey: PLAYER_KEY, createdByUid: ADMIN, viewers: [ADMIN, MARTIN, FAB, ...crowd], adders: [ADMIN, MARTIN, FAB, ...crowd] }),
  ]);
}

const ACCESS = {
  [OPEN]: { viewers: ['*'], adders: ['*'] },
  [CLOSED]: { viewers: [ADMIN, MARTIN, FAB], adders: [ADMIN, MARTIN, FAB] },
  [VIEW]: { viewers: [ADMIN, MARTIN, FAB], adders: [ADMIN, MARTIN] },
  [SOLO]: { viewers: [MARTIN], adders: [MARTIN] },
  [MINE]: { viewers: [FAB, MARTIN], adders: [MARTIN] },
  [BIG]: { viewers: [ADMIN, MARTIN, FAB, ...crowd], adders: [ADMIN, MARTIN, FAB, ...crowd] },
};

// La forma que arma FirebaseStore.addPlayer para un organizador (sin teléfono en claro).
function row(matchId, by, extra = {}) {
  const now = Date.now();
  const made = {
    matchId, matchDate: day(matchId), name: 'Dino', phone: '',
    addedBy: by.name, addedByUid: by.uid, createdAt: now, updatedAt: now,
    waiting: false, waitOrder: null, rosterAt: now, confirmToken: 'confirmTokenValue1234',
    hasPhone: false, phoneKey: '', phoneOwnerUid: '', phoneShared: false,
    ...ACCESS[matchId], ...extra,
  };
  if (!made.rosterId) delete made.rosterId;
  return made;
}
const martin = { uid: MARTIN, name: 'Martín' };
const fabian = { uid: FAB, name: 'Fabián' };
const org = (u) => ({ signedUpWith: u.uid, signedUpWithName: u.name });
const GUS = { uid: ADMIN, name: 'Gustavo' };
const leo = { uid: LEO, name: 'Leo' };

test('v298c: «Se anotó con» otro organizador (crear y editar) con permisos del partido', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const lib = await import('@firebase/rules-unit-testing');
  const { initializeTestEnvironment } = lib;
  // Cada paso dice su línea si falla.
  const at = () => (new Error().stack.split('\n')[3] || '').replace(/^.*\(?file:.*\/([^/]+:\d+):\d+\)?$/, '$1');
  const assertSucceeds = (p) => { const where = at(); return lib.assertSucceeds(p).catch((e) => { throw new Error(`debía entrar (${where}): ${e.message}`); }); };
  const assertFails = (p) => { const where = at(); return lib.assertFails(p).catch((e) => { throw new Error(`debía negarse (${where}): ${e.message}`); }); };
  const fs = await import('firebase/firestore');
  const { doc, setDoc, updateDoc, writeBatch } = fs;
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-v298c',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled((ctx) => seed(ctx.firestore(), fs));
    const ctx = (uid) => testEnv.authenticatedContext(uid, { email: `${uid}@demo.local` }).firestore();
    const mar = ctx(MARTIN);
    const fab = ctx(FAB);
    const anon = testEnv.unauthenticatedContext().firestore();
    const guardRef = (db, matchId, key) => doc(db, 'phoneGuards', phoneGuardId(matchId, key));
    const add = (db, id, r) => setDoc(doc(db, 'players', id), r);
    const addWithGuard = (db, id, r, key) => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'players', id), r);
      batch.set(guardRef(db, r.matchId, key), phoneGuardDoc(id, r, key));
      return batch.commit();
    };

    // 1. Crear: Martín (no admin) anota «Se anotó con» Fabián o Gustavo en un partido abierto.
    await assertSucceeds(add(mar, 'conFab', row(OPEN, martin, org(fabian))));
    await assertSucceeds(add(mar, 'conGus', row(OPEN, martin, org(GUS))));
    await assertSucceeds(add(mar, 'conYo', row(OPEN, martin, org(martin))));
    await assertSucceeds(add(mar, 'sinCampo', row(OPEN, martin)));
    // También con la ficha de Fabián (teléfono por la ficha: jugador + guardia en el lote).
    await assertSucceeds(addWithGuard(mar, 'anaFab', row(OPEN, martin, { name: 'Ana', rosterId: R_FAB, ...org(fabian) }), K1));
    // Y a la espera, a prueba y «No jugó pero pagó».
    await assertSucceeds(add(mar, 'espera', row(OPEN, martin, { waiting: true, waitOrder: 1, rosterAt: null, ...org(fabian) })));
    await assertSucceeds(add(mar, 'prueba', row(OPEN, martin, { tentative: true, tentativeAt: Date.now(), ...org(fabian) })));

    // 2. Partido cerrado: Fabián y Gustavo ven y anotan → entra.
    await assertSucceeds(add(mar, 'cerradoFab', row(CLOSED, martin, org(fabian))));
    await assertSucceeds(add(mar, 'cerradoGus', row(CLOSED, martin, org(GUS))));
    // El creador del partido siempre anota, aunque no figure en adders.
    await assertSucceeds(add(mar, 'delCreador', row(MINE, martin, org(fabian))));

    // 3. Sin acceso al partido, no: solo ve (no anota), partido «Solo yo», fuera de la lista, con la lista llena.
    await assertFails(add(mar, 'soloVe', row(VIEW, martin, org(fabian))));
    await assertSucceeds(add(mar, 'verConGus', row(VIEW, martin, org(GUS))));
    await assertFails(add(mar, 'solo', row(SOLO, martin, org(fabian))));
    await assertFails(add(mar, 'fuera', row(CLOSED, martin, org(leo))));
    await assertFails(add(mar, 'fueraAbierto-baja', row(OPEN, martin, org({ uid: OFF, name: 'Baja' }))));
    // Cuenta que no existe, nombre que no es el de la cuenta, uid vacío o raro.
    await assertFails(add(mar, 'noExiste', row(OPEN, martin, org({ uid: 'uidQueNoExiste123456', name: 'Fantasma' }))));
    await assertFails(add(mar, 'otroNombre', row(OPEN, martin, { signedUpWith: FAB, signedUpWithName: 'Gustavo' })));
    await assertFails(add(mar, 'sinNombre', row(OPEN, martin, { signedUpWith: FAB })));
    await assertFails(add(mar, 'uidVacio', row(OPEN, martin, { signedUpWith: '', signedUpWithName: 'Fabián' })));
    await assertFails(add(mar, 'uidRaro', row(OPEN, martin, { signedUpWith: 'a/b', signedUpWithName: 'Fabián' })));

    // 4. Lo demás sigue cerrado: no se anota a nombre de otro, ni sin sesión.
    await assertFails(add(mar, 'suplanta', row(OPEN, { uid: FAB, name: 'Fabián' }, org(fabian))));
    await assertFails(add(mar, 'suplantaGus', row(OPEN, GUS, org(GUS))));
    await assertFails(add(anon, 'anonimo', row(OPEN, martin, org(fabian))));
    await assertFails(add(anon, 'anonimo2', row(OPEN, martin)));
    // La guardia de teléfono sigue igual: sin guardia, o con la de otro jugador, no entra.
    await assertFails(add(mar, 'sinGuardia', row(OPEN, martin, { name: 'Ana 2', rosterId: R_FAB, ...org(fabian) })));
    await assertFails(addWithGuard(mar, 'anaDos', row(OPEN, martin, { name: 'Ana 2', rosterId: R_FAB, ...org(fabian) }), K1));
    // Ficha propia de Martín con otro organizador.
    await assertSucceeds(addWithGuard(mar, 'betoFab', row(OPEN, martin, { name: 'Beto', rosterId: R_MARTIN, ...org(fabian) }), K2));

    // 5. El peor caso para el tope de 1000 expresiones: partido con 29 organizadores, ficha con teléfono,
    //    apodo y a prueba. (Con el check de acceso largo, este alta pasaba de 1000 expresiones.)
    // Con lo que suma addPlayer cuando hay ficha: el token del enlace del partido y la clave del enlace.
    const full = { rosterId: R_FAB, shareToken: PLAYER_KEY, linkKey: 'linkKeyAbcdefgh01' };
    await assertSucceeds(addWithGuard(mar, 'grande', row(BIG, martin, { name: 'Ana', ...full, shortName: 'Anita', tentative: true, tentativeAt: Date.now(), ...org(fabian) }), K1));
    await assertSucceeds(addWithGuard(mar, 'grandeGus', row(BIG, martin, { name: 'Ana 3', ...full, rosterId: R_MARTIN, ...org(GUS) }), K2));

    // 6. Editar «Se anotó con» de una fila ya anotada.
    const patch = (db, id, extra) => updateDoc(doc(db, 'players', id), { ...extra, updatedAt: Date.now() });
    await assertSucceeds(patch(mar, 'conYo', org(fabian)));
    await assertSucceeds(patch(mar, 'conYo', org(GUS)));
    await assertSucceeds(patch(mar, 'conYo', org(martin)));
    await assertSucceeds(patch(mar, 'sinCampo', org(fabian))); // una fila vieja, sin el campo
    await assertSucceeds(patch(mar, 'cerradoFab', org(GUS)));
    await assertFails(patch(mar, 'cerradoFab', org(leo)));
    await assertFails(patch(mar, 'conYo', org({ uid: OFF, name: 'Baja' })));
    await assertFails(patch(mar, 'conYo', org({ uid: 'uidQueNoExiste123456', name: 'Fantasma' })));
    await assertFails(patch(mar, 'conYo', { signedUpWithName: 'Otro nombre' }));
    await assertFails(patch(mar, 'verConGus', org(fabian))); // Fabián solo ve ese partido
    await assertFails(patch(anon, 'conYo', org(fabian)));
    // Editar otra cosa de una fila con «Se anotó con» otro organizador no vuelve a mirar nada.
    await assertSucceeds(patch(mar, 'conFab', { paid: true, amount: 5000, method: 'efectivo', cash: 5000 }));
    await assertSucceeds(patch(mar, 'conFab', { waiting: true, waitOrder: 2, rosterAt: null }));
    await assertSucceeds(patch(mar, 'conFab', { shortName: 'Din' }));
    // Fabián dado de baja después: la fila vieja se sigue editando (no cambia «Se anotó con»).
    await testEnv.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'users', FAB), { active: false }));
    await assertSucceeds(patch(mar, 'conFab', { paid: false, amount: null, method: null, cash: null }));
    await assertFails(add(mar, 'conFabBaja', row(OPEN, martin, org(fabian))));
    await assertFails(patch(mar, 'conYo', org(fabian)));
    await testEnv.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'users', FAB), { active: true }));
    // Fabián (otro organizador) también puede tocarla: el partido es abierto.
    await assertSucceeds(patch(fab, 'conGus', org(fabian)));
  } finally {
    await testEnv.cleanup();
  }
});
