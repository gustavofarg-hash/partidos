// v346: reglas de Firestore para specialPrice (solo organizadores; clientes v345 siguen andando).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST || '';
const skip = !host ? 'requiere emulador de Firestore (FIRESTORE_EMULATOR_HOST)' : false;
const [emHost, emPort] = host ? host.split(':') : ['127.0.0.1', '8181'];

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

async function seed(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'org1'), { role: 'organizer', name: 'Pablo', active: true, createdAt: 1 });
    await setDoc(doc(db, 'matches', 'm1'), {
      date: '2027-01-03', time: '19:00', capacity: 14, viewers: ['*'], adders: ['*'],
      createdByUid: 'org1', createdBy: 'Pablo', playerCount: 1, playerVisible: true, price: 5000,
    });
    await setDoc(doc(db, 'players', 'p1'), {
      matchId: 'm1', matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante',
      waiting: false, addedByUid: 'org1', addedBy: 'Pablo', viewers: ['*'], adders: ['*'],
      createdAt: 1, updatedAt: 1,
    });
  });
}

test('v346: solo organizador puede escribir/quitar specialPrice y rechaza valores inválidos', { skip }, async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-promo-v346', firestore: { rules, host: emHost, port: Number(emPort) } });
  try {
    await env.clearFirestore();
    await seed(env);
    const orgDb = env.authenticatedContext('org1').firestore();
    const anonDb = env.unauthenticatedContext().firestore();

    await assertSucceeds(updateDoc(doc(orgDb, 'players', 'p1'), { specialPrice: 2000, freePlay: false, paidUpdatedBy: 'Pablo', paidUpdatedAt: 2, updatedAt: 2 }));
    await assertSucceeds(updateDoc(doc(orgDb, 'players', 'p1'), { specialPrice: 0, paidUpdatedBy: 'Pablo', paidUpdatedAt: 3, updatedAt: 3 }));
    await assertSucceeds(updateDoc(doc(orgDb, 'players', 'p1'), { specialPrice: null, paidUpdatedBy: 'Pablo', paidUpdatedAt: 4, updatedAt: 4 }));

    // Valores inválidos rechazados
    await assertFails(updateDoc(doc(orgDb, 'players', 'p1'), { specialPrice: -100, updatedAt: 5 }));
    await assertFails(updateDoc(doc(orgDb, 'players', 'p1'), { specialPrice: 12.5, updatedAt: 6 }));
    await assertFails(updateDoc(doc(orgDb, 'players', 'p1'), { specialPrice: '2000', updatedAt: 7 }));

    // Jugador sin sesión no puede escribir specialPrice
    await assertFails(updateDoc(doc(anonDb, 'players', 'p1'), { specialPrice: 0, updatedAt: 8 }));

    // Cliente v345 (sin specialPrice) sigue pudiendo guardar pago normalmente
    await assertSucceeds(updateDoc(doc(orgDb, 'players', 'p1'), { paid: true, cash: 5000, cashTo: 'Pablo', paidUpdatedBy: 'Pablo', paidUpdatedAt: 9, updatedAt: 9 }));
  } finally {
    await env.cleanup();
  }
});
