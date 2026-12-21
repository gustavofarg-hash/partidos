// v310: emulador de Firestore para cupo simultáneo atómico en Autoservicio (abierto y Solo yo),
// playerCount atómico sin sesión, y transacción atómica/idempotente de créditos y creditHistory.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-tanda-v310.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ADMIN = 'adminDemoUid123456';
const ORG_A = 'orgAlphaUid1234567';
const ORG_B = 'orgBetaUid12345678';
const TOKEN_A = 'tokenAlfaDePrueba1234567';
const ROSTER_1 = 'RosterDemoUno0000001';
const ROSTER_2 = 'RosterDemoDos0000002';

async function envFor(projectId) {
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  return initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
}

async function seedBase(testEnv) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const { doc, setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, 'users', ADMIN), { role: 'admin', name: 'Admin Demo', email: 'admin@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', ORG_A), { role: 'organizer', name: 'Org Alfa', email: 'alfa@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', ORG_B), { role: 'organizer', name: 'Org Beta', email: 'beta@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'shareTokens', TOKEN_A), { uid: ORG_A, name: 'Org Alfa', createdAt: 1 });
    await setDoc(doc(db, 'roster', ROSTER_1), { name: 'Jugador Uno', holders: [ORG_A], hasPhone: false, phoneKey: '', createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'roster', ROSTER_2), { name: 'Jugador Dos', holders: [ORG_A], hasPhone: false, phoneKey: '', createdAt: 1, updatedAt: 1 });
  });
}

function guestPlayerDoc(matchId, rosterId, name, { waiting = false, viewers = ['*'], adders = ['*'] } = {}) {
  const now = Date.now();
  return {
    matchId,
    matchDate: '2026-12-28',
    name,
    rosterId,
    selfSignup: true,
    waiting,
    waitOrder: waiting ? 1 : null,
    tentative: !waiting,
    tentativeAt: waiting ? null : now,
    rosterAt: waiting ? null : now,
    addedByUid: ORG_A,
    addedBy: 'Org Alfa',
    signedUpWith: ORG_A,
    signedUpWithName: 'Org Alfa',
    shareToken: TOKEN_A,
    createdAt: now,
    updatedAt: now,
    phone: '',
    hasPhone: false,
    phoneKey: '',
    phoneOwnerUid: '',
    phoneShared: false,
    confirmToken: 'tokConfirmDemo1234567890',
    viewers,
    adders,
  };
}

test('v310: Autoservicio sin sesión en partido abierto — cupo atómico en servidor, espera permitida y baja descuenta playerCount', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, updateDoc, runTransaction, writeBatch, increment, serverTimestamp } = await import('firebase/firestore');
  const testEnv = await envFor('demo-v310-open');
  try {
    await testEnv.clearFirestore();
    await seedBase(testEnv);
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'matches', 'm-open'), {
        date: '2026-12-28', time: '20:00', capacity: 2, createdByUid: ORG_A, createdBy: 'Org Alfa',
        viewers: ['*'], adders: ['*'], playerVisible: true, playerKey: TOKEN_A, playerCount: 1,
      });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const id1 = `m-open__${ROSTER_1}`;
    const id2 = `m-open__${ROSTER_2}`;

    // Rate limit docs para ambos jugadores
    await assertSucceeds(setDoc(doc(anonDb, 'signupRates', ROSTER_1), { windowStart: serverTimestamp(), count: 1, lastId: id1 }));
    await assertSucceeds(setDoc(doc(anonDb, 'signupRates', ROSTER_2), { windowStart: serverTimestamp(), count: 1, lastId: id2 }));

    // 1er jugador ocupa el último lugar vía runTransaction -> PASA y playerCount pasa a 2
    await assertSucceeds(runTransaction(anonDb, async (tx) => {
      const mRef = doc(anonDb, 'matches', 'm-open');
      const mSnap = await tx.get(mRef);
      assert.equal(mSnap.data().playerCount, 1);
      tx.set(doc(anonDb, 'players', id1), guestPlayerDoc('m-open', ROSTER_1, 'Jugador Uno'));
      tx.update(mRef, { playerCount: 2, updatedAt: Date.now(), lastSelfAction: id1 });
    }));

    // 2do jugador intenta entrar como titular cuando ya está lleno (playerCount == 2 == capacity) -> RECHAZADO por reglas
    const badBatch = writeBatch(anonDb);
    badBatch.set(doc(anonDb, 'players', id2), guestPlayerDoc('m-open', ROSTER_2, 'Jugador Dos', { waiting: false }));
    badBatch.update(doc(anonDb, 'matches', 'm-open'), { playerCount: increment(1), updatedAt: Date.now(), lastSelfAction: id2 });
    await assertFails(badBatch.commit());

    // 2do jugador entra en lista de espera (waiting: true) -> PASA y playerCount pasa a 3
    const waitBatch = writeBatch(anonDb);
    waitBatch.set(doc(anonDb, 'players', id2), guestPlayerDoc('m-open', ROSTER_2, 'Jugador Dos', { waiting: true }));
    waitBatch.update(doc(anonDb, 'matches', 'm-open'), { playerCount: increment(1), updatedAt: Date.now(), lastSelfAction: id2 });
    await assertSucceeds(waitBatch.commit());
    assert.equal((await getDoc(doc(anonDb, 'matches', 'm-open'))).data().playerCount, 3);

    // 1er jugador se baja en lote atómico -> PASA y playerCount baja a 2
    const cancelBatch = writeBatch(anonDb);
    cancelBatch.delete(doc(anonDb, 'players', id1));
    cancelBatch.update(doc(anonDb, 'matches', 'm-open'), { playerCount: increment(-1), updatedAt: Date.now(), lastSelfAction: id1 });
    await assertSucceeds(cancelBatch.commit());
    assert.equal((await getDoc(doc(anonDb, 'matches', 'm-open'))).data().playerCount, 2);

    // Intento malicioso anónimo de alterar playerCount sin alta/baja real -> RECHAZADO
    await assertFails(updateDoc(doc(anonDb, 'matches', 'm-open'), { playerCount: 0, updatedAt: Date.now(), lastSelfAction: 'fake' }));
  } finally {
    await testEnv.cleanup();
  }
});

test('v310: Autoservicio sin sesión en partido «Solo yo» — lote atómico respeta cupo y get anónimo sigue cerrado', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, writeBatch, increment, serverTimestamp } = await import('firebase/firestore');
  const testEnv = await envFor('demo-v310-solo');
  try {
    await testEnv.clearFirestore();
    await seedBase(testEnv);
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'matches', 'm-solo'), {
        date: '2026-12-28', time: '21:00', capacity: 1, createdByUid: ORG_A, createdBy: 'Org Alfa',
        viewers: [ORG_A], adders: [ORG_A], solo: true, playerVisible: true, playerKey: TOKEN_A, playerCount: 0,
      });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const id1 = `m-solo__${ROSTER_1}`;
    const id2 = `m-solo__${ROSTER_2}`;

    // v309 preservado: sin sesión NO se puede hacer getDoc del partido Solo yo
    await assertFails(getDoc(doc(anonDb, 'matches', 'm-solo')));

    await assertSucceeds(setDoc(doc(anonDb, 'signupRates', ROSTER_1), { windowStart: serverTimestamp(), count: 1, lastId: id1 }));
    await assertSucceeds(setDoc(doc(anonDb, 'signupRates', ROSTER_2), { windowStart: serverTimestamp(), count: 1, lastId: id2 }));

    // 1er jugador se anota vía lote atómico -> PASA
    const okBatch = writeBatch(anonDb);
    okBatch.set(doc(anonDb, 'players', id1), guestPlayerDoc('m-solo', ROSTER_1, 'Jugador Uno', { viewers: [ORG_A], adders: [ORG_A] }));
    okBatch.update(doc(anonDb, 'matches', 'm-solo'), { playerCount: increment(1), updatedAt: Date.now(), lastSelfAction: id1 });
    await assertSucceeds(okBatch.commit());

    // 2do jugador intenta entrar cuando ya se completó el cupo (1/1) -> RECHAZADO en servidor
    const fullBatch = writeBatch(anonDb);
    fullBatch.set(doc(anonDb, 'players', id2), guestPlayerDoc('m-solo', ROSTER_2, 'Jugador Dos', { viewers: [ORG_A], adders: [ORG_A] }));
    fullBatch.update(doc(anonDb, 'matches', 'm-solo'), { playerCount: increment(1), updatedAt: Date.now(), lastSelfAction: id2 });
    await assertFails(fullBatch.commit());
  } finally {
    await testEnv.cleanup();
  }
});

test('v310: transacción atómica de crédito + creditHistory y baja por suspensión idempotente', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, runTransaction } = await import('firebase/firestore');
  const testEnv = await envFor('demo-v310-credit');
  try {
    await testEnv.clearFirestore();
    await seedBase(testEnv);
    const playerId = 'playerSuspDemo001';
    const creditId = `${ORG_A}__r:${ROSTER_1}`;
    const histId = `susp_${playerId}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'matches', 'm-susp'), {
        date: '2026-12-28', time: '22:00', capacity: 14, createdByUid: ORG_A, createdBy: 'Org Alfa',
        viewers: ['*'], adders: ['*'], playerVisible: true, playerCount: 1,
      });
      await setDoc(doc(db, 'players', playerId), {
        matchId: 'm-susp', matchDate: '2026-12-28', name: 'Jugador Uno', rosterId: ROSTER_1,
        paid: true, cash: 5000, cashTo: 'Org Alfa', viewers: ['*'], adders: ['*'], addedByUid: ORG_A,
      });
    });

    const dbA = testEnv.authenticatedContext(ORG_A, { email: 'alfa@demo.local' }).firestore();
    const dbB = testEnv.authenticatedContext(ORG_B, { email: 'beta@demo.local' }).firestore();

    // Transacción atómica de baja por suspensión: lee creditHistory inexistente (resource == null), acredita, registra historial, borra jugador y resta playerCount
    await assertSucceeds(runTransaction(dbA, async (tx) => {
      const pRef = doc(dbA, 'players', playerId);
      const mRef = doc(dbA, 'matches', 'm-susp');
      const cRef = doc(dbA, 'credits', creditId);
      const hRef = doc(dbA, 'creditHistory', histId);
      const [pSnap, mSnap, cSnap, hSnap] = await Promise.all([tx.get(pRef), tx.get(mRef), tx.get(cRef), tx.get(hRef)]);
      assert.equal(pSnap.exists(), true);
      assert.equal(hSnap.exists(), false);
      const prev = cSnap.exists() ? Number(cSnap.data().amount) : 0;
      tx.set(cRef, {
        personKey: `r:${ROSTER_1}`, organizerUid: ORG_A, organizerName: 'Org Alfa', name: 'Jugador Uno',
        amount: prev + 5000, updatedAt: Date.now(), updatedBy: 'Org Alfa',
      });
      tx.set(hRef, {
        organizerUid: ORG_A, organizerName: 'Org Alfa', personKey: `r:${ROSTER_1}`, rosterId: ROSTER_1,
        playerName: 'Jugador Uno', delta: 5000, reason: 'Baja por suspensión (pago a crédito)',
        matchId: 'm-susp', matchDate: '2026-12-28', matchTime: '22:00', matchLabel: '28/12/2026 · 22:00 hs',
        at: Date.now(), actorUid: ORG_A, actorName: 'Org Alfa',
      });
      tx.delete(pRef);
      tx.update(mRef, { playerCount: Math.max(0, (mSnap.data().playerCount || 0) - 1), updatedAt: Date.now() });
    }));

    // Verifica resultado final y privacidad de creditHistory (ORG_B no puede leerlo)
    assert.equal((await getDoc(doc(dbA, 'matches', 'm-susp'))).data().playerCount, 0);
    assert.equal((await getDoc(doc(dbA, 'credits', creditId))).data().amount, 5000);
    assert.equal((await getDoc(doc(dbA, 'creditHistory', histId))).data().delta, 5000);
    await assertFails(getDoc(doc(dbB, 'creditHistory', histId)));
  } finally {
    await testEnv.cleanup();
  }
});
