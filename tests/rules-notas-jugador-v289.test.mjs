// v289: playerNote en rosterNotes, solo el dueño lee y escribe.
// Se salta si no hay emulador:
//   firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-notas-jugador-v289.test.mjs"
// Datos ficticios: Tomás / Facundo / Lucas Ferraro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TOMAS = 'tomasFicticioV289';
const FACUNDO = 'facundoFicticioV289';
const FICHA = 'lucas-ferraro';
const NOTE = 'Prefiere jugar de defensor. Avisa siempre a último momento.';

function body(owner, rosterId, extra = {}) {
  return { ownerUid: owner, rosterId, notes: [], ...extra };
}

test('v289: solo el dueño lee y escribe playerNote; el tope es 400', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, updateDoc } = await import('firebase/firestore');
  const { setLogLevel } = await import('firebase/firestore');
  setLogLevel('silent');
  const [hostname, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c-notas-v289',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(port) },
  });
  try {
    await testEnv.clearFirestore();
    const tomasDb = testEnv.authenticatedContext(TOMAS, { email: 'tomas@demo.local' }).firestore();
    const facundoDb = testEnv.authenticatedContext(FACUNDO, { email: 'facundo@demo.local' }).firestore();
    const guestDb = testEnv.unauthenticatedContext().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', TOMAS), { role: 'organizer', name: 'Tomás', email: 'tomas@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', FACUNDO), { role: 'organizer', name: 'Facundo', email: 'facundo@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'roster', FICHA), {
        name: 'Lucas Ferraro', shortName: 'Luca', phone: '', createdBy: 'Tomás', createdByUid: TOMAS,
        holders: [TOMAS], createdAt: 1, updatedAt: 1,
      });
    });

    const tomasRef = doc(tomasDb, 'rosterNotes', `${FICHA}_${TOMAS}`);
    await assertSucceeds(setDoc(tomasRef, body(TOMAS, FICHA, { playerNote: NOTE })));
    const snap = await assertSucceeds(getDoc(tomasRef));
    assert.equal(snap.data().playerNote, NOTE);
    assert.deepEqual(snap.data().notes, []);

    // El otro organizador no lee ni escribe el documento ajeno.
    const facundoOnTomas = doc(facundoDb, 'rosterNotes', `${FICHA}_${TOMAS}`);
    await assertFails(getDoc(facundoOnTomas));
    await assertFails(setDoc(facundoOnTomas, body(TOMAS, FICHA, { playerNote: 'No debería.' })));
    await assertFails(setDoc(facundoOnTomas, body(FACUNDO, FICHA, { playerNote: 'Tampoco con su uid.' })));

    // Facundo, aunque no es titular, escribe SU documento.
    const facundoRef = doc(facundoDb, 'rosterNotes', `${FICHA}_${FACUNDO}`);
    await assertSucceeds(setDoc(facundoRef, body(FACUNDO, FICHA, { playerNote: 'Pide sentarse a veces.' })));
    const mine = await assertSucceeds(getDoc(facundoRef));
    assert.equal(mine.data().playerNote, 'Pide sentarse a veces.');
    await assertFails(getDoc(doc(tomasDb, 'rosterNotes', `${FICHA}_${FACUNDO}`)));

    // Tomás actualiza la nota y las de partido juntas; puede omitir playerNote (docs viejos).
    await assertSucceeds(setDoc(tomasRef, body(TOMAS, FICHA, {
      playerNote: 'Prefiere el mediocampo.',
      notes: [{ id: 'n1', matchId: 'm1', matchDate: '2026-12-05', matchTime: '21:00', text: 'Llegó tarde.', createdAt: 1, updatedAt: 1, authorUid: TOMAS }],
    })));
    await assertSucceeds(setDoc(tomasRef, body(TOMAS, FICHA)));
    await assertSucceeds(setDoc(tomasRef, body(TOMAS, FICHA, { playerNote: '' })));

    // Tope y forma.
    await assertFails(setDoc(tomasRef, body(TOMAS, FICHA, { playerNote: 'x'.repeat(401) })));
    await assertFails(setDoc(tomasRef, body(TOMAS, FICHA, { playerNote: 12 })));
    await assertFails(setDoc(tomasRef, body(TOMAS, FICHA, { playerNote: NOTE, extra: true })));
    await assertFails(setDoc(doc(tomasDb, 'rosterNotes', `${FICHA}_${FACUNDO}`), body(TOMAS, FICHA, { playerNote: NOTE })));
    await assertFails(setDoc(doc(guestDb, 'rosterNotes', `${FICHA}_${TOMAS}`), body(TOMAS, FICHA, { playerNote: NOTE })));
    await assertSucceeds(setDoc(tomasRef, body(TOMAS, FICHA, { playerNote: 'x'.repeat(400) })));
  } finally {
    await testEnv.cleanup();
  }
});
