// Tests de reglas de Firestore para v307 (Puntos 1, 2 y 4).
// Ejecutar con emulador:
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-tanda-v307.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ADMIN = 'adminDemoUid123456';
const ORG_A = 'orgAlphaUid1234567';
const ORG_B = 'orgBetaUid12345678';

test('v307 reglas: Punto 1 (get en id libre vs partido oculto), Punto 2 (toConfirm) y Punto 4 (creditHistory privado)', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, updateDoc, deleteDoc, getDocs, query, collection, where, orderBy } = await import('firebase/firestore');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-v307-rules',
    firestore: {
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
      host: hostname,
      port: Number(portRaw),
    },
  });

  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'users', ADMIN), { role: 'admin', name: 'Admin Demo', email: 'admin@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', ORG_A), { role: 'organizer', name: 'Org Alfa', email: 'alfa@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', ORG_B), { role: 'organizer', name: 'Org Beta', email: 'beta@demo.local', active: true, createdAt: 1 });
      // Partido «Solo yo» de Org Alfa sin playerKey: oculto para Org Beta
      await setDoc(doc(db, 'matches', '2026-12-26_2100'), {
        date: '2026-12-26',
        time: '21:00',
        venueName: 'Sede Norte',
        capacity: 14,
        createdByUid: ORG_A,
        viewers: [ORG_A],
        adders: [ORG_A],
        playerVisible: false,
        playerCount: 0,
        solo: true,
      });
    });

    const dbAdmin = testEnv.authenticatedContext(ADMIN, { email: 'admin@demo.local' }).firestore();
    const dbA = testEnv.authenticatedContext(ORG_A, { email: 'alfa@demo.local' }).firestore();
    const dbB = testEnv.authenticatedContext(ORG_B, { email: 'beta@demo.local' }).firestore();
    const dbAnon = testEnv.unauthenticatedContext().firestore();

    // --- Punto 1: colisión de IDs con «Solo yo» ---
    // Org Beta NO puede leer el partido oculto existente de Org Alfa -> permission-denied
    await assertFails(getDoc(doc(dbB, 'matches', '2026-12-26_2100')));
    // Org Beta SÍ puede consultar el id candidato libre -> existe = false
    const freeSnap = await assertSucceeds(getDoc(doc(dbB, 'matches', '2026-12-26_2100-2')));
    assert.equal(freeSnap.exists(), false);
    // Anónimo NO puede usar resource == null
    await assertFails(getDoc(doc(dbAnon, 'matches', '2026-12-26_2100-2')));
    // Org Beta crea su partido en -2 con toConfirm: true (Punto 2)
    await assertSucceeds(setDoc(doc(dbB, 'matches', '2026-12-26_2100-2'), {
      date: '2026-12-26',
      time: '21:00',
      venueName: 'Sede Norte',
      capacity: 14,
      createdByUid: ORG_B,
      viewers: ['*'],
      adders: [ORG_B, ORG_A],
      playerVisible: true,
      toConfirm: true,
      playerCount: 0,
    }));

    // --- Punto 2: toConfirm bool en validMatch + editable por organizador participante ---
    await assertFails(setDoc(doc(dbB, 'matches', '2026-12-26_2200'), {
      date: '2026-12-26',
      time: '22:00',
      venueName: 'Sede Norte',
      capacity: 14,
      createdByUid: ORG_B,
      viewers: ['*'],
      adders: [ORG_B],
      toConfirm: 'si',
      playerCount: 0,
    }));
    // Org Alfa participa (está en adders) y puede destildar toConfirm
    await assertSucceeds(updateDoc(doc(dbA, 'matches', '2026-12-26_2100-2'), { toConfirm: false }));

    // --- Punto 4: creditHistory privado por organizador ---
    const moveA = {
      organizerUid: ORG_A,
      organizerName: 'Org Alfa',
      personKey: 'r:jugDemo1',
      rosterId: 'jugDemo1',
      playerName: 'Jugador Demo',
      delta: 5000,
      reason: 'Carga de crédito',
      at: 1700000001000,
      actorUid: ORG_A,
      actorName: 'Org Alfa',
    };
    const moveB = {
      organizerUid: ORG_B,
      organizerName: 'Org Beta',
      personKey: 'r:jugDemo1',
      rosterId: 'jugDemo1',
      playerName: 'Jugador Demo',
      delta: -2000,
      reason: 'Pago de partido con crédito',
      matchId: '2026-12-26_2100-2',
      matchDate: '2026-12-26',
      matchTime: '21:00',
      matchLabel: '26/12/2026 · 21:00 hs',
      at: 1700000002000,
      actorUid: ORG_B,
      actorName: 'Org Beta',
    };
    await assertSucceeds(setDoc(doc(dbA, 'creditHistory', 'mov-a-1'), moveA));
    await assertSucceeds(setDoc(doc(dbB, 'creditHistory', 'mov-b-1'), moveB));

    // Org A lee y lista solo los propios
    await assertSucceeds(getDoc(doc(dbA, 'creditHistory', 'mov-a-1')));
    const listA = await assertSucceeds(getDocs(query(
      collection(dbA, 'creditHistory'),
      where('organizerUid', '==', ORG_A),
      where('personKey', 'in', ['r:jugDemo1']),
      orderBy('at', 'desc'),
    )));
    assert.deepEqual(listA.docs.map((d) => d.id), ['mov-a-1']);

    // Org A NO puede leer ni listar los de Org B
    await assertFails(getDoc(doc(dbA, 'creditHistory', 'mov-b-1')));
    await assertFails(getDocs(query(
      collection(dbA, 'creditHistory'),
      where('organizerUid', '==', ORG_B),
      where('personKey', '==', 'r:jugDemo1'),
    )));

    // Anónimo no puede leer ni crear
    await assertFails(getDoc(doc(dbAnon, 'creditHistory', 'mov-a-1')));
    await assertFails(setDoc(doc(dbAnon, 'creditHistory', 'mov-anon'), moveA));

    // Inmutable: no se puede editar; solo admin puede borrar
    await assertFails(updateDoc(doc(dbA, 'creditHistory', 'mov-a-1'), { delta: 9999 }));
    await assertFails(deleteDoc(doc(dbA, 'creditHistory', 'mov-a-1')));
    await assertSucceeds(deleteDoc(doc(dbAdmin, 'creditHistory', 'mov-a-1')));

    // Validaciones: delta 0 o actorUid falso fallan
    await assertFails(setDoc(doc(dbA, 'creditHistory', 'mov-zero'), { ...moveA, delta: 0 }));
    await assertFails(setDoc(doc(dbA, 'creditHistory', 'mov-spoof'), { ...moveA, actorUid: ORG_B }));
  } finally {
    await testEnv.cleanup();
  }
});
