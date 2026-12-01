// v286: unir fichas compartidas. Reglas contra el emulador. Datos ficticios.
//   firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-unir-contactos-v286.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const GUS = 'gusFicticioV286';
const MAR = 'marFicticioV286';
const OTRO = 'otroFicticioV286';
const KEEP = 'fichaKeepV286aaaa';
const DROP = 'fichaDropV286aaaa';

test('v286: al unir, la ficha que queda suma holders y names del otro organizador', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const fsMod = await import('firebase/firestore');
  const { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, setLogLevel } = fsMod;
  setLogLevel('silent');
  const [hostname, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({
    projectId: 'demo-v286',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(port) },
  });

  const seed = async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', GUS), { role: 'organizer', name: 'Gus', email: 'gus@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', MAR), { role: 'organizer', name: 'Martín', email: 'martin@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', OTRO), { role: 'organizer', name: 'Otro', email: 'otro@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'roster', KEEP), {
        name: 'Gonzalo Pérez', shortName: 'Gonza', createdBy: 'Gus', createdByUid: GUS, createdAt: 1, updatedAt: 1,
        holders: [GUS], hasPhone: false, phoneKey: '', phoneOwnerUid: GUS, phoneShared: false,
      });
      await setDoc(doc(db, 'roster', DROP), {
        name: 'Gonzalu Pérez', shortName: 'Lu', createdBy: 'Gus', createdByUid: GUS, createdAt: 1, updatedAt: 1,
        holders: [GUS, MAR], hasPhone: false, phoneKey: '', phoneOwnerUid: GUS, phoneShared: false,
        names: { [MAR]: { name: 'Gonza Martín', shortName: 'Goni' } },
      });
    });
  };

  try {
    await seed();
    const gus = env.authenticatedContext(GUS, { email: 'gus@demo.local' }).firestore();
    const mar = env.authenticatedContext(MAR, { email: 'martin@demo.local' }).firestore();
    const otro = env.authenticatedContext(OTRO, { email: 'otro@demo.local' }).firestore();

    const batch = writeBatch(gus);
    batch.update(doc(gus, 'roster', KEEP), {
      holders: [GUS, MAR],
      names: { [MAR]: { name: 'Gonza Martín', shortName: 'Goni' } },
      mergeFrom: DROP,
      name: 'Gonzalo Pérez',
      updatedAt: 3,
    });
    batch.set(doc(gus, 'rosterRedirects', DROP), { intoId: KEEP });
    batch.delete(doc(gus, 'roster', DROP));
    await assertSucceeds(batch.commit());

    let keep = null;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'roster', KEEP));
      keep = snap.data();
    });
    assert.ok(keep && keep.holders.includes(GUS) && keep.holders.includes(MAR));
    assert.equal(keep.names[MAR].name, 'Gonza Martín');
    assert.equal(keep.mergeFrom, DROP);

    // Martín sigue viendo la ficha y puede actualizar su propio nombre.
    const seen = await assertSucceeds(getDoc(doc(mar, 'roster', KEEP)));
    assert.equal(seen.data().names[MAR].shortName, 'Goni');
    await assertSucceeds(updateDoc(doc(mar, 'roster', KEEP), { [`names.${MAR}`]: { name: 'Gonza Martín', shortName: 'Goni2' }, updatedAt: 4 }));

    // Un tercero no puede unir ni pisar el nombre de Martín.
    await seed();
    const bad = writeBatch(otro);
    bad.update(doc(otro, 'roster', KEEP), {
      holders: [GUS, MAR, OTRO],
      names: { [MAR]: { name: 'Pisado', shortName: '' } },
      mergeFrom: DROP,
      updatedAt: 5,
    });
    bad.set(doc(otro, 'rosterRedirects', DROP), { intoId: KEEP });
    await assertFails(bad.commit());
  } finally {
    await env.cleanup();
  }
});

test('v286: al unir se puede clonar el teléfono del duplicado conservando el dueño', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const fsMod = await import('firebase/firestore');
  const { doc, getDoc, setDoc, writeBatch, setLogLevel } = fsMod;
  setLogLevel('silent');
  const [hostname, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await initializeTestEnvironment({
    projectId: 'demo-v286-phone',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(port) },
  });
  const PHONE = '5491155550186';
  const KEY = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', GUS), { role: 'organizer', name: 'Gus', email: 'gus@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', MAR), { role: 'organizer', name: 'Martín', email: 'martin@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'roster', KEEP), {
        name: 'Gonzalo Pérez', createdBy: 'Gus', createdByUid: GUS, createdAt: 1, updatedAt: 1,
        holders: [GUS], hasPhone: false, phoneKey: '', phoneOwnerUid: GUS, phoneShared: false,
      });
      await setDoc(doc(db, 'roster', DROP), {
        name: 'Gonzalu Pérez', createdBy: 'Gus', createdByUid: GUS, createdAt: 1, updatedAt: 1,
        holders: [GUS, MAR], hasPhone: true, phoneKey: KEY, phoneOwnerUid: MAR, phoneShared: false,
        names: { [MAR]: { name: 'Gonza Martín', shortName: '' } },
      });
      await setDoc(doc(db, 'rosterContacts', DROP), {
        phone: PHONE, ownerUid: MAR, visibleToAll: false, phoneKey: KEY, readers: [MAR, GUS],
      });
    });
    const gus = env.authenticatedContext(GUS, { email: 'gus@demo.local' }).firestore();
    const batch = writeBatch(gus);
    batch.update(doc(gus, 'roster', KEEP), {
      holders: [GUS, MAR],
      names: { [MAR]: { name: 'Gonza Martín', shortName: '' } },
      mergeFrom: DROP,
      hasPhone: true,
      phoneKey: KEY,
      phoneOwnerUid: MAR,
      updatedAt: 2,
    });
    batch.set(doc(gus, 'rosterRedirects', DROP), { intoId: KEEP });
    await assertSucceeds(batch.commit());
    await assertSucceeds(setDoc(doc(gus, 'rosterContacts', KEEP), {
      phone: PHONE, ownerUid: MAR, visibleToAll: false, phoneKey: KEY, readers: [MAR, GUS],
    }));
    let contact = null;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'rosterContacts', KEEP));
      contact = snap.data();
    });
    assert.equal(contact && contact.ownerUid, MAR);
    assert.equal(contact.phone, PHONE);
  } finally {
    await env.cleanup();
  }
});
