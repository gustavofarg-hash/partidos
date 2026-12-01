// v288: un organizador activo guarda solo names.{suUid} en una ficha ajena.
// Se salta si no hay emulador:
//   firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-apodo-ajeno-v288.test.mjs"
// Datos ficticios: Luis / Diego / Pablo Romero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const LUIS = 'luisFicticioV288';
const DIEGO = 'diegoFicticioV288';
const ANA = 'anaFicticiaV288';
const FICHA = 'pablo-romero';

test('v288: names.{uid} propio en ficha ajena; la base no se toca', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, updateDoc, getDoc, deleteField, setLogLevel } = await import('firebase/firestore');
  setLogLevel('silent');
  const [hostname, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c-apodo-v288',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(port) },
  });
  try {
    await testEnv.clearFirestore();
    const luisDb = testEnv.authenticatedContext(LUIS, { email: 'luis@demo.local' }).firestore();
    const diegoDb = testEnv.authenticatedContext(DIEGO, { email: 'diego@demo.local' }).firestore();
    const anaDb = testEnv.authenticatedContext(ANA, { email: 'ana@demo.local' }).firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', LUIS), { role: 'organizer', name: 'Luis', email: 'luis@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', DIEGO), { role: 'organizer', name: 'Diego', email: 'diego@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', ANA), { role: 'organizer', name: 'Ana', email: 'ana@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'roster', FICHA), {
        name: 'Pablo Romero', shortName: 'Pablo', phone: '', createdBy: 'Luis', createdByUid: LUIS,
        holders: [LUIS], createdAt: 1, updatedAt: 1,
      });
    });

    // Guarda solo su names.{uid}. La base queda igual.
    await assertSucceeds(updateDoc(doc(diegoDb, 'roster', FICHA), {
      [`names.${DIEGO}`]: { name: 'Pablo Romero', shortName: 'Pablo R' },
      updatedAt: 2,
    }));
    let snap = await assertSucceeds(getDoc(doc(luisDb, 'roster', FICHA)));
    let data = snap.data();
    assert.equal(data.name, 'Pablo Romero');
    assert.equal(data.shortName, 'Pablo');
    assert.deepEqual(data.holders, [LUIS]);
    assert.deepEqual(data.names[DIEGO], { name: 'Pablo Romero', shortName: 'Pablo R' });
    assert.equal(data.names[LUIS], undefined);

    // No puede escribir la entrada del titular, ni el name/shortName de la ficha.
    await assertFails(updateDoc(doc(diegoDb, 'roster', FICHA), { [`names.${LUIS}`]: { name: 'Pablo Romero', shortName: 'Pablo X' }, updatedAt: 3 }));
    await assertFails(updateDoc(doc(diegoDb, 'roster', FICHA), { name: 'Pablo X', updatedAt: 3 }));
    await assertFails(updateDoc(doc(diegoDb, 'roster', FICHA), {
      [`names.${DIEGO}`]: { name: 'Pablo Romero', shortName: 'Pablo X' },
      shortName: 'Pablo X',
      updatedAt: 3,
    }));
    // Sin updatedAt no entra en el atajo de names.{uid}.
    await assertFails(updateDoc(doc(diegoDb, 'roster', FICHA), { [`names.${DIEGO}`]: { name: 'Pablo Romero', shortName: 'Pablo X' } }));
    snap = await assertSucceeds(getDoc(doc(luisDb, 'roster', FICHA)));
    data = snap.data();
    assert.equal(data.name, 'Pablo Romero');
    assert.equal(data.shortName, 'Pablo');
    assert.deepEqual(data.holders, [LUIS]);
    assert.deepEqual(data.names[DIEGO], { name: 'Pablo Romero', shortName: 'Pablo R' });

    // Organizador no admin, no titular: lo mismo.
    await assertSucceeds(updateDoc(doc(anaDb, 'roster', FICHA), {
      [`names.${ANA}`]: { name: 'Pablo Romero', shortName: 'Pablo A' },
      updatedAt: 3,
    }));
    // Puede borrar solo la suya.
    await assertSucceeds(updateDoc(doc(anaDb, 'roster', FICHA), { [`names.${ANA}`]: deleteField(), updatedAt: 4 }));
    await assertFails(updateDoc(doc(anaDb, 'roster', FICHA), { [`names.${DIEGO}`]: deleteField(), updatedAt: 4 }));

    // El titular sigue pudiendo escribir el shortName de la ficha.
    await assertSucceeds(updateDoc(doc(luisDb, 'roster', FICHA), { shortName: 'Pablito', updatedAt: 5 }));
    snap = await assertSucceeds(getDoc(doc(luisDb, 'roster', FICHA)));
    data = snap.data();
    assert.equal(data.shortName, 'Pablito');
    assert.deepEqual(data.names[DIEGO], { name: 'Pablo Romero', shortName: 'Pablo R' });
  } finally {
    await testEnv.cleanup();
  }
});
