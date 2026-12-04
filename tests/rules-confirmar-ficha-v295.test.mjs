// v295: al confirmar una anotación del Autoservicio, la fila recibe la identidad de teléfono
// (hash y dueño) de su ficha. Las reglas no cambian: quien anotó la fila ya podía tocarlo.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-confirmar-ficha-v295.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { promoForPlayer } from '../js/prices.js';

const ANA = 'anaUidFicticia123456';
const BRUNO = 'brunoUidFicticio1234';
const SHARE = 'abcdefghijklmnopqrstuvwx';
const M18 = '2099-03-02_1800';
const M19 = '2099-03-02_1900';
const TOMAS = 'RosterTomasAbcdef0001';
const K1 = '1'.repeat(64);
const PRICES = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };

test('v295: confirmSelf copia phoneKey/hasPhone/phoneOwnerUid de la ficha y la promo junta las dos filas', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { doc, setDoc, getDoc, updateDoc } = fs;
  const { FirebaseStore } = await import('../js/store.js');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-confirmar-ficha',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    const mk = (id, time, by) => ({ date: '2099-03-02', time, venueName: 'Cancha de prueba', capacity: 14, createdByUid: by, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'users', ANA), { role: 'organizer', name: 'Ana', email: 'a@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', BRUNO), { role: 'organizer', name: 'Bruno', email: 'b@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'shareTokens', SHARE), { uid: ANA, name: 'Ana', createdAt: 1 });
      await setDoc(doc(db, 'settings', 'signup'), { maxMoves: 50, windowMinutes: 60 });
      await setDoc(doc(db, 'roster', TOMAS), { name: 'Tomás Ejemplo', holders: [ANA, BRUNO], createdByUid: ANA, phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA, createdAt: 1, updatedAt: 1 });
      await setDoc(doc(db, 'matches', M18), mk(M18, '18:00', ANA));
      await setDoc(doc(db, 'matches', M19), mk(M19, '19:00', BRUNO));
    });
    const match18 = { id: M18, ...mk(M18, '18:00', ANA) };
    const match19 = { id: M19, ...mk(M19, '19:00', BRUNO) };
    const quiet = (store) => {
      store._appendLogs = async () => {};
      store._writeSignupPing = async () => {};
      store._writeConfirmation = async () => {};
      store._emit = () => {};
      store.state.matches = [match18, match19];
      store.state.venues = [];
      store.state.suspensions = [];
    };
    const ficha = { id: TOMAS, name: 'Tomás Ejemplo', phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA, holders: [ANA, BRUNO] };
    const read = async (id) => { let d = null; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), 'players', id))).data(); }); return d; };

    // 1. Tomás se anota solo por el enlace de Ana en el de las 18 (fila sin teléfono, como siempre).
    const guest = new FirebaseStore();
    guest.fs = fs;
    guest.db = testEnv.unauthenticatedContext().firestore();
    quiet(guest);
    guest.state.players = [];
    guest.state.roster = [{ id: TOMAS, name: 'Tomás Ejemplo', phoneKey: K1 }];
    const pid = await guest.selfJoin(match18, { id: TOMAS, name: 'Tomás Ejemplo', phoneKey: K1 }, { organizer: { uid: ANA, name: 'Ana', token: SHARE } });
    const pending = await read(pid);
    assert.equal(pending.tentative, true);
    assert.equal(pending.phoneKey, '');
    assert.equal(pending.hasPhone, false);
    // El jugador no se puede poner el teléfono en su fila.
    await assertFails(updateDoc(doc(guest.db, 'players', pid), { phoneKey: K1, hasPhone: true }));

    // 2. Bruno lo anota a mano en el de las 19 (fila con teléfono).
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'players', 'hand19'), { matchId: M19, matchDate: '2099-03-02', name: 'Tomás Ejemplo', rosterId: TOMAS, phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA, addedByUid: BRUNO, addedBy: 'Bruno', viewers: ['*'], adders: ['*'], createdAt: 2, updatedAt: 2 });
    });
    const hand = await read('hand19');
    const promoOf = async (row, id) => promoForPlayer({ player: { id, ...row }, players: [{ id: pid, ...(await read(pid)) }, { id: 'hand19', ...hand }], matches: [match18, match19], prices: PRICES })?.share ?? null;
    // Antes de confirmar la promo no junta las dos filas por teléfono: solo la ficha (misma persona) las junta ahora.
    assert.equal(await promoOf(hand, 'hand19'), 4500);

    // 3. Quien no anotó la fila no puede tocar el teléfono de la fila (por eso el app lo salta).
    const bruno = new FirebaseStore();
    bruno.fs = fs;
    bruno.db = testEnv.authenticatedContext(BRUNO, { email: 'b@demo.local' }).firestore();
    await assertFails(updateDoc(doc(bruno.db, 'players', pid), { phoneKey: K1, hasPhone: true, phoneOwnerUid: ANA }));

    // 4. Ana (la del enlace) confirma: pasa por las reglas y la fila queda con la identidad de la ficha.
    const ana = new FirebaseStore();
    ana.fs = fs;
    ana.db = testEnv.authenticatedContext(ANA, { email: 'a@demo.local' }).firestore();
    ana.actor = { uid: ANA, name: 'Ana', role: 'organizer' };
    quiet(ana);
    ana.state.players = [{ id: pid, ...pending }];
    ana.state.roster = [ficha];
    await assertSucceeds(ana.confirmSelf(pid));
    const done = await read(pid);
    assert.equal(done.tentative, null);
    assert.equal(done.acceptedBy, 'Ana');
    assert.equal(done.phoneKey, K1);
    assert.equal(done.hasPhone, true);
    assert.equal(done.phoneOwnerUid, ANA);
    assert.equal('phone' in done && done.phone !== '', false);
    assert.equal(await promoOf(done, pid), 4500);
    assert.equal(await promoOf(hand, 'hand19'), 4500);
  } finally {
    await testEnv.cleanup();
  }
});

test('v295: si la ficha no tiene teléfono, confirmar no escribe campos de teléfono y sigue andando', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { doc, setDoc, getDoc } = fs;
  const { FirebaseStore } = await import('../js/store.js');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-confirmar-ficha-sin',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    const match = { id: M18, date: '2099-03-02', time: '18:00', capacity: 14, createdByUid: ANA, viewers: ['*'], adders: ['*'], playerCount: 0, playerVisible: true };
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'users', ANA), { role: 'organizer', name: 'Ana', email: 'a@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'matches', M18), { ...match, venueName: 'Cancha de prueba' });
      await setDoc(doc(db, 'players', 'pend'), { matchId: M18, matchDate: '2099-03-02', name: 'Tomás Ejemplo', rosterId: TOMAS, selfSignup: true, tentative: true, tentativeAt: 1, addedByUid: ANA, addedBy: 'Ana', signedUpWith: ANA, phoneKey: '', hasPhone: false, phoneOwnerUid: '', viewers: ['*'], adders: ['*'], createdAt: 1, updatedAt: 1 });
    });
    const ana = new FirebaseStore();
    ana.fs = fs;
    ana.db = testEnv.authenticatedContext(ANA, { email: 'a@demo.local' }).firestore();
    ana.actor = { uid: ANA, name: 'Ana', role: 'organizer' };
    ana._appendLogs = async () => {};
    ana._writeSignupPing = async () => {};
    ana._emit = () => {};
    ana.state.matches = [match];
    ana.state.venues = [];
    ana.state.roster = [{ id: TOMAS, name: 'Tomás Ejemplo', holders: [ANA] }];
    ana.state.players = [{ id: 'pend', matchId: M18, selfSignup: true, tentative: true, addedByUid: ANA, rosterId: TOMAS, name: 'Tomás Ejemplo', phoneKey: '', hasPhone: false, phoneOwnerUid: '' }];
    await assertSucceeds(ana.confirmSelf('pend'));
    let row = null;
    await testEnv.withSecurityRulesDisabled(async (c) => { row = (await getDoc(doc(c.firestore(), 'players', 'pend'))).data(); });
    assert.equal(row.tentative, null);
    assert.equal(row.phoneKey, '');
    assert.equal(row.hasPhone, false);
  } finally {
    await testEnv.cleanup();
  }
});
