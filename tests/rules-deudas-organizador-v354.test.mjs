// v354: solo quien recibe el «Transfiere después» puede marcarlo como cobrado.
// Otro organizador puede cargarlo y puede cancelar el pendiente que cargó.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { receivePendingTransfer, paymentRecord } from '../js/payments.js';

const host = process.env.FIRESTORE_EMULATOR_HOST || '';
const skip = !host ? 'requiere emulador de Firestore (FIRESTORE_EMULATOR_HOST)' : false;

const GUS = 'gus-uid-v354';
const MARTIN = 'martin-uid-v354';
const PID = 'm354__pato';

const pending = {
  matchId: 'm354', matchDate: '2026-12-30', name: 'Pato', rosterId: 'r_pato', waiting: false,
  addedByUid: MARTIN, addedBy: 'Martín', signedUpWith: MARTIN, signedUpWithName: 'Martín',
  viewers: ['*'], adders: ['*'], createdAt: 1, updatedAt: 1,
  paid: true, split: true, cash: 0, transfer: 0, pendingTransfer: 4500,
  cashTo: null, transferTo: null, pendingTo: 'Gus', amount: null, method: null,
  paidUpdatedBy: 'Martín', paidUpdatedAt: 2,
};

async function seed(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', GUS), { role: 'admin', name: 'Gus', email: 'gustavof.arg@gmail.com', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', MARTIN), { role: 'organizer', name: 'Martín', active: true, createdAt: 1 });
    await setDoc(doc(db, 'matches', 'm354'), { date: '2026-12-30', time: '19:00', capacity: 14, viewers: ['*'], adders: ['*'], createdByUid: GUS, createdBy: 'Gus', playerCount: 1, playerVisible: true, price: 4500 });
    await setDoc(doc(db, 'players', PID), pending);
  });
}

test('v354: otro organizador no marca cobrada la transferencia de Gus; Gus sí', { skip }, async () => {
  const [emHost, emPort] = host.split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-v354-receipt', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: emHost, port: Number(emPort) } });
  try {
    await env.clearFirestore();
    await seed(env);
    const martin = env.authenticatedContext(MARTIN).firestore();
    const gus = env.authenticatedContext(GUS, { email: 'gustavof.arg@gmail.com' }).firestore();
    const rec = receivePendingTransfer(pending, 'Martín', 50);
    assert.equal(rec.ok, true);
    await assertFails(updateDoc(doc(martin, 'players', PID), { ...rec.patch, updatedAt: 50 }));
    const ok = receivePendingTransfer(pending, 'Gus', 51);
    await assertSucceeds(updateDoc(doc(gus, 'players', PID), { ...ok.patch, updatedAt: 51 }));
  } finally {
    await env.cleanup();
  }
});

test('v354: otro organizador puede cargar y cancelar «Transfiere después a Gus»', { skip }, async () => {
  const [emHost, emPort] = host.split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-v354-set', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: emHost, port: Number(emPort) } });
  try {
    await env.clearFirestore();
    await seed(env);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'players', PID), { ...pending, paid: false, split: false, pendingTransfer: null, pendingTo: null, paidUpdatedBy: null });
    });
    const martin = env.authenticatedContext(MARTIN).firestore();
    const set = paymentRecord({
      paid: true, split: true, freePlay: false, cash: 0, transfer: 0, pendingTransfer: 4500,
      cashTo: null, transferTo: null, pendingTo: 'Gus',
    }, 'Martín', 20);
    assert.equal(set.ok, true);
    await assertSucceeds(updateDoc(doc(martin, 'players', PID), { ...set.patch, updatedAt: 20 }));
    const clear = paymentRecord({ paid: false, split: true, cash: 0, transfer: 0, pendingTransfer: 0 }, 'Martín', 21);
    assert.equal(clear.ok, true);
    await assertSucceeds(updateDoc(doc(martin, 'players', PID), { ...clear.patch, updatedAt: 21 }));
  } finally {
    await env.cleanup();
  }
});
