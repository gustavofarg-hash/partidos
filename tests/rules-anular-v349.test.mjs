
// v349: quien cobró un pago puede borrar, al anularlo, el Guardar (payBatches) que hizo otro organizador,
// solo si en esa misma escritura cambia el pago de un jugador de ese Guardar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST || '';
const skip = !host ? 'requiere emulador de Firestore (FIRESTORE_EMULATOR_HOST)' : false;
const [emHost, emPort] = host ? host.split(':') : ['127.0.0.1', '8181'];
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const PABLO = 'org_pablo_v349';
const MARTIN = 'org_martin_v349';
const LUCAS = 'org_lucas_v349';
const PID = 'm349__r_tomas_v349';
const OTHER = 'm349__r_bruno_v349';
const BATCH = PABLO + '_1798700000000';

const snap = (transfer, to) => ({ playerId: PID, cash: 0, transfer, pending: 0, credit: 0, cashTo: '', transferTo: to, pendingTo: '', creditTo: '', transferParts: [], autoCredit: false, freePlay: false });

async function seed(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', PABLO), { role: 'organizer', name: 'Pablo', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', MARTIN), { role: 'organizer', name: 'Martín', active: true, createdAt: 1 });
    await setDoc(doc(db, 'users', LUCAS), { role: 'organizer', name: 'Lucas', active: true, createdAt: 1 });
    await setDoc(doc(db, 'matches', 'm349'), { date: '2027-01-06', time: '20:00', capacity: 14, viewers: ['*'], adders: ['*'], createdByUid: PABLO, createdBy: 'Pablo', playerCount: 2, playerVisible: true, price: 5000 });
    for (const [id, name] of [[PID, 'Tomás Rivas'], [OTHER, 'Bruno Ledesma']]) {
      await setDoc(doc(db, 'players', id), {
        matchId: 'm349', matchDate: '2027-01-06', name, rosterId: id.split('__')[1], waiting: false,
        addedByUid: PABLO, addedBy: 'Pablo', viewers: ['*'], adders: ['*'], createdAt: 1, updatedAt: 1,
        paid: true, split: true, cash: 0, transfer: 4000, transferTo: 'Martín', receivedBy: 'Martín', amount: 4000, method: 'transferencia', specialPrice: 4000,
      });
    }
    await setDoc(doc(db, 'payBatches', BATCH), {
      ownerUid: PABLO, at: 1798700000000,
      payload: JSON.stringify({ payments: [{ playerId: PID, before: snap(5000, 'Martín'), after: snap(4000, 'Martín') }], credits: [] }),
    });
    await setDoc(doc(db, 'credits', PABLO + '__r:r_tomas_v349'), { personKey: 'r:r_tomas_v349', organizerUid: PABLO, organizerName: 'Pablo', name: 'Tomás Rivas', amount: 1000, updatedAt: 1, updatedBy: 'Pablo' });
  });
}

const restore = { paid: true, split: true, cash: 0, transfer: 5000, transferTo: 'Martín', receivedBy: 'Martín', amount: 5000, method: 'transferencia', updatedAt: 5 };

test('v349: el cobrador borra el Guardar de otro organizador solo junto con el cambio de pago de ese jugador', { skip }, async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-annul-v349', firestore: { rules, host: emHost, port: Number(emPort) } });
  try {
    await env.clearFirestore();
    await seed(env);
    const martin = env.authenticatedContext(MARTIN).firestore();
    const lucas = env.authenticatedContext(LUCAS).firestore();
    const pablo = env.authenticatedContext(PABLO).firestore();

    // Solo, sin cambiar el pago: no.
    await assertFails(deleteDoc(doc(martin, 'payBatches', BATCH)));
    // Junto con el pago de OTRO jugador: no.
    {
      const b = writeBatch(martin);
      b.update(doc(martin, 'players', OTHER), restore);
      b.delete(doc(martin, 'payBatches', BATCH));
      await assertFails(b.commit());
    }
    // Un organizador que no figura como cobrador: no, aunque cambie el pago.
    {
      const b = writeBatch(lucas);
      b.update(doc(lucas, 'players', PID), restore);
      b.delete(doc(lucas, 'payBatches', BATCH));
      await assertFails(b.commit());
    }
    // Martín cobró la transferencia y cambia el pago de ese jugador en la misma escritura: sí.
    {
      const b = writeBatch(martin);
      b.update(doc(martin, 'players', PID), restore);
      b.delete(doc(martin, 'credits', PABLO + '__r:r_tomas_v349'));
      b.delete(doc(martin, 'payBatches', BATCH));
      await assertSucceeds(b.commit());
    }
    // El dueño sigue pudiendo borrar el suyo.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'payBatches', BATCH), { ownerUid: PABLO, at: 1798700000000, payload: '{"payments":[]}' });
    });
    await assertSucceeds(deleteDoc(doc(pablo, 'payBatches', BATCH)));
    // Otro organizador no puede borrar un Guardar ajeno donde no cobró.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'payBatches', BATCH), { ownerUid: PABLO, at: 1798700000000, payload: JSON.stringify({ payments: [{ playerId: PID, before: snap(5000, 'Martín'), after: snap(4000, 'Martín') }], credits: [] }) });
    });
    await assertFails(deleteDoc(doc(lucas, 'payBatches', BATCH)));
  } finally {
    await env.cleanup();
  }
});
