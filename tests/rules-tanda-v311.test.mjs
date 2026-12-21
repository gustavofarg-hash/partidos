// Reglas de Firestore de la tanda v311:
//  - rosterDeletes: tombstones livianos al borrar una ficha (solo staff activo, en el mismo lote que borra roster/{id})
//  - query delta de roster por updatedAt >= floor y rosterDeletes por deletedAt >= floor
//
//   firebase emulators:exec --only firestore "node --test tests/rules-tanda-v311.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';

const ADMIN_UID = 'admin-v311';
const ORG_UID = 'org-v311';

async function openEnv() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.ok(host, 'Falta FIRESTORE_EMULATOR_HOST');
  const [hostname, portRaw] = host.split(':');
  const env = await initializeTestEnvironment({
    projectId: 'mis-partidos-v311-' + Date.now(),
    firestore: {
      host: hostname,
      port: Number(portRaw),
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', ADMIN_UID), {
      role: 'admin', name: 'Admin', email: 'gustavof.arg@gmail.com', active: true, createdAt: 1,
    });
    await setDoc(doc(db, 'users', ORG_UID), {
      role: 'organizer', name: 'Org', email: 'org@demo.local', active: true, createdAt: 2,
    });
    await setDoc(doc(db, 'roster', 'r-own'), {
      name: 'Jugador Demo', phone: '', createdBy: 'Org', createdByUid: ORG_UID,
      createdAt: 1000, updatedAt: 2000, holders: [ORG_UID], hasPhone: false, phoneKey: '', phoneOwnerUid: ORG_UID, phoneShared: false,
    });
    await setDoc(doc(db, 'roster', 'r-other'), {
      name: 'Jugador Ajeno', phone: '', createdBy: 'Admin', createdByUid: ADMIN_UID,
      createdAt: 1000, updatedAt: 3000, holders: [ADMIN_UID], hasPhone: false, phoneKey: '', phoneOwnerUid: ADMIN_UID, phoneShared: false,
    });
  });
  return env;
}

test('v311: staff activo puede consultar roster por updatedAt >= floor y rosterDeletes por deletedAt >= floor; anónimo no', async () => {
  const env = await openEnv();
  try {
    const orgDb = env.authenticatedContext(ORG_UID, { email: 'org@demo.local' }).firestore();
    const anonDb = env.unauthenticatedContext().firestore();

    const rosterSnap = await assertSucceeds(getDocs(query(collection(orgDb, 'roster'), where('updatedAt', '>=', 1500))));
    assert.equal(rosterSnap.size, 2);

    const delSnap = await assertSucceeds(getDocs(query(collection(orgDb, 'rosterDeletes'), where('deletedAt', '>=', 1000))));
    assert.equal(delSnap.size, 0);

    await assertFails(getDocs(collection(anonDb, 'rosterDeletes')));
    await assertFails(setDoc(doc(anonDb, 'rosterDeletes', 'r-own'), { deletedAt: Date.now() }));
  } finally {
    await env.cleanup();
  }
});

test('v311: organizador puede escribir rosterDeletes/{id} solo en el mismo lote que borra roster/{id}', async () => {
  const env = await openEnv();
  try {
    const orgDb = env.authenticatedContext(ORG_UID, { email: 'org@demo.local' }).firestore();

    // Tombstone falso sin borrar la ficha -> rechazado
    await assertFails(setDoc(doc(orgDb, 'rosterDeletes', 'r-own'), { deletedAt: Date.now() }));

    // Tombstone con campo extra -> rechazado incluso en lote
    const badBatch = writeBatch(orgDb);
    badBatch.delete(doc(orgDb, 'roster', 'r-own'));
    badBatch.set(doc(orgDb, 'rosterDeletes', 'r-own'), { deletedAt: Date.now(), extra: 'no' });
    await assertFails(badBatch.commit());

    // Lote válido: borra roster/r-own + escribe rosterDeletes/r-own { deletedAt }
    const goodBatch = writeBatch(orgDb);
    goodBatch.delete(doc(orgDb, 'roster', 'r-own'));
    goodBatch.set(doc(orgDb, 'rosterDeletes', 'r-own'), { deletedAt: 5000 });
    await assertSucceeds(goodBatch.commit());

    // Otro organizador / admin ve el tombstone por query delta
    const adminDb = env.authenticatedContext(ADMIN_UID, { email: 'gustavof.arg@gmail.com' }).firestore();
    const delSnap = await assertSucceeds(getDocs(query(collection(adminDb, 'rosterDeletes'), where('deletedAt', '>=', 4000))));
    assert.deepEqual(delSnap.docs.map((d) => d.id), ['r-own']);
  } finally {
    await env.cleanup();
  }
});
