// v268: cada organizador lee y escribe solo sus gastos en expenses/{id}.
// Se salta si no hay emulador. Con el emulador:
//   firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-gastos-v268.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const EXPENSE = {
  date: '2026-11-30',
  amount: 1500,
  description: 'Cancha',
  uid: 'org-a',
  createdAt: 1,
  updatedAt: 1,
};

test('un organizador no ve ni cambia los gastos de otro', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, getDocs, collection, query, where, updateDoc, deleteDoc } = await import('firebase/firestore');
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const [hostname, portRaw] = host.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c-expenses',
    firestore: {
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
      host: hostname,
      port: Number(portRaw),
    },
  });
  try {
    await testEnv.clearFirestore();
    const admin = testEnv.authenticatedContext('admin-uid', { email: 'gustavof.arg@gmail.com' });
    await assertSucceeds(setDoc(doc(admin.firestore(), 'users', 'admin-uid'), {
      role: 'admin', name: 'Gus', email: 'gustavof.arg@gmail.com', active: true, createdAt: 1,
    }));
    await assertSucceeds(setDoc(doc(admin.firestore(), 'users', 'org-a'), {
      role: 'organizer', name: 'Agus', email: 'agus@ficticio.test', active: true, createdAt: 1,
    }));
    await assertSucceeds(setDoc(doc(admin.firestore(), 'users', 'org-b'), {
      role: 'organizer', name: 'Alfonso', email: 'alfonso@ficticio.test', active: true, createdAt: 1,
    }));
    const a = testEnv.authenticatedContext('org-a', { email: 'agus@ficticio.test' }).firestore();
    const b = testEnv.authenticatedContext('org-b', { email: 'alfonso@ficticio.test' }).firestore();
    const ref = doc(a, 'expenses', 'e1');
    await assertSucceeds(setDoc(ref, EXPENSE));
    await assertFails(setDoc(doc(a, 'expenses', 'e-bad'), { ...EXPENSE, uid: 'org-b' }));
    await assertFails(setDoc(doc(a, 'expenses', 'e-zero'), { ...EXPENSE, amount: 0 }));
    await assertFails(setDoc(doc(a, 'expenses', 'e-empty'), { ...EXPENSE, description: '' }));
    await assertSucceeds(getDoc(ref));
    await assertFails(getDoc(doc(b, 'expenses', 'e1')));
    await assertFails(updateDoc(doc(b, 'expenses', 'e1'), { ...EXPENSE, description: 'Ajeno', updatedAt: 2 }));
    await assertFails(deleteDoc(doc(b, 'expenses', 'e1')));
    const own = await assertSucceeds(getDocs(query(collection(a, 'expenses'), where('uid', '==', 'org-a'))));
    assert.equal(own.size, 1);
    await assertFails(getDocs(query(collection(b, 'expenses'), where('uid', '==', 'org-a'))));
    await assertSucceeds(updateDoc(ref, { ...EXPENSE, description: 'Pelotas', updatedAt: 2 }));
    await assertFails(updateDoc(ref, { ...EXPENSE, description: 'Pelotas', uid: 'org-b', updatedAt: 3 }));
    await assertSucceeds(deleteDoc(ref));
    assert.equal((await getDoc(ref)).exists(), false);
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(anon, 'expenses', 'e2'), EXPENSE));
  } finally {
    await testEnv.cleanup();
  }
});
