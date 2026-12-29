// v335: el organizador escribe su propio libro de nombres de invitados.
import test from 'node:test';
import { readFileSync } from 'node:fs';

const skip = !process.env.FIRESTORE_EMULATOR_HOST ? 'sin emulador de Firestore' : false;
const R = 'FichaPruebaV33500001';
const R2 = 'FichaAjenaV335000002';
const ORG = 'orgV335aaaaaaaaaaaa';
const OTHER = 'orgV335bbbbbbbbbbbb';
const SHARE = 'tokenV335abcdefghijklmn';

test('v335: libro de invitados del organizador', { skip }, async () => {
  const { initializeTestEnvironment, assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, getDoc, getDocs, collection, runTransaction } = await import('firebase/firestore');
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-invitados-v335', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) } });
  await env.clearFirestore();
  const raw = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
  await raw(async (db) => {
    for (const u of [ORG, OTHER]) await setDoc(doc(db, 'users', u), { role: 'organizer', name: 'Org', email: u + '@demo.local', active: true, createdAt: 1 });
    await setDoc(doc(db, 'roster', R), { name: 'Juan Prueba', holders: [ORG], createdByUid: ORG, createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'roster', R2), { name: 'Otro Prueba', holders: [OTHER], createdByUid: OTHER, createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, 'shareTokens', SHARE), { uid: ORG, name: 'Org', createdAt: 1 });
  });
  const org = env.authenticatedContext(ORG, { email: ORG + '@demo.local' }).firestore();
  const other = env.authenticatedContext(OTHER, { email: OTHER + '@demo.local' }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const id = R + '__' + ORG;
  const body = { rosterId: R, organizerUid: ORG, shareToken: '', names: ['Leo'], updatedAt: 1 };
  await assertSucceeds(getDoc(doc(org, 'selfGuestBooks', id)));
  await assertSucceeds(runTransaction(org, async (tx) => { const ref = doc(org, 'selfGuestBooks', id); await tx.get(ref); tx.set(ref, body); }));
  await assertSucceeds(setDoc(doc(org, 'selfGuestBooks', id), { ...body, names: ['Leo', 'Nico'] }));
  await assertFails(setDoc(doc(org, 'selfGuestBooks', id), { ...body, phone: '5491100000000' }));
  await assertFails(setDoc(doc(org, 'selfGuestBooks', id), { ...body, names: Array.from({ length: 41 }, (_, i) => 'N' + i) }));
  await assertFails(setDoc(doc(org, 'selfGuestBooks', R2 + '__' + ORG), { ...body, rosterId: R2 }));
  await assertFails(setDoc(doc(org, 'selfGuestBooks', R + '__' + OTHER), { ...body, organizerUid: OTHER }));
  await assertFails(getDoc(doc(other, 'selfGuestBooks', R2 + '__' + ORG)));
  await assertFails(setDoc(doc(other, 'selfGuestBooks', id), body));
  await assertFails(getDocs(collection(org, 'selfGuestBooks')));
  // Un jugador en v334 sigue leyendo y escribiendo su libro.
  await assertSucceeds(getDoc(doc(anon, 'selfGuestBooks', id)));
  await assertSucceeds(setDoc(doc(anon, 'selfGuestBooks', id), { ...body, shareToken: SHARE, names: ['Facu', 'Leo'] }));
  await assertFails(getDocs(collection(anon, 'selfGuestBooks')));
  await raw((db) => setDoc(doc(db, 'rosterLocks', R), { key: 'claveNuevaDelLink0001', updatedAt: 1 }));
  await assertFails(getDoc(doc(other, 'selfGuestBooks', id)));
  await assertFails(setDoc(doc(org, 'selfGuestBooks', id), body));
  await assertSucceeds(setDoc(doc(org, 'selfGuestBooks', id), { ...body, linkKey: 'claveNuevaDelLink0001' }));
  await env.cleanup();
});
