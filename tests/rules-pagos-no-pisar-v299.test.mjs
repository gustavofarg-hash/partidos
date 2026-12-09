// v299 (emulador): agregar un pago de otro organizador no toca lo ya cargado, y confirmar/rechazar un pendiente
// escribe solo ese pendiente. Reglas reales. No toca el proyecto futbol-partidos.
//   firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-pagos-no-pisar-v299.test.mjs"
// Datos inventados: jugador «Nahuel Ficticio»; organizadores Gustavo (admin), Martín y Fabián.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paymentRecord } from '../js/payments.js';
import { paymentLines } from '../js/log.js';

const MATCH = '2026-12-10_2100';

test('Martín suma una transferencia al pago de Gustavo y conserva un pendiente de Fabián; después Fabián rechaza solo el suyo', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const { initializeTestEnvironment, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, updateDoc, getDoc, setLogLevel } = await import('firebase/firestore');
  setLogLevel('silent');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const seed = ctx.firestore();
      await setDoc(doc(seed, 'users', 'gus-uid'), { role: 'admin', name: 'Gustavo', email: 'gustavo@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(seed, 'users', 'mar-uid'), { role: 'organizer', name: 'Martín', email: 'martin@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(seed, 'users', 'fab-uid'), { role: 'organizer', name: 'Fabián', email: 'fabian@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(seed, 'matches', MATCH), { date: '2026-12-10', time: '21:00', note: '', viewers: ['*'], adders: ['*'] });
      await setDoc(doc(seed, 'players', 'p1'), {
        matchId: MATCH, matchDate: '2026-12-10', name: 'Nahuel Ficticio', addedBy: 'Martín', addedByUid: 'mar-uid',
        signedUpWith: 'mar-uid', signedUpWithName: 'Martín', viewers: ['*'], adders: ['*'], createdAt: 1, updatedAt: 1,
        paid: true, amount: 4000, method: 'efectivo', cash: 4000, transfer: 0, cashTo: 'Gustavo', receivedBy: 'Gustavo',
        paidUpdatedBy: 'Gustavo', paidUpdatedAt: 2,
        awaiting: [{ id: 'prev1', kind: 'transfer', amount: 700, to: 'Fabián', toUid: 'fab-uid', at: 3, byUid: 'mar-uid' }],
      });
    });
    const mar = testEnv.authenticatedContext('mar-uid', { email: 'martin@demo.local' }).firestore();
    const fab = testEnv.authenticatedContext('fab-uid', { email: 'fabian@demo.local' }).firestore();
    const ref = (db) => doc(db, 'players', 'p1');
    const before = (await getDoc(ref(mar))).data();

    // Lo que guarda la app: el efectivo de Gustavo igual + la transferencia nueva de Martín; el pendiente de Fabián sigue.
    const rec = paymentRecord({
      paid: true, split: true, freePlay: false, cash: 4000, transfer: 1000, pendingTransfer: 0, fromCredit: 0,
      cashTo: 'Gustavo', transferTo: 'Martín', awaiting: before.awaiting,
    }, 'Martín', 10);
    assert.ok(rec.ok);
    await assertSucceeds(updateDoc(ref(mar), rec.patch));
    const after = (await getDoc(ref(mar))).data();
    assert.equal(after.cash, 4000);
    assert.equal(after.cashTo, 'Gustavo');
    assert.equal(after.transfer, 1000);
    assert.equal(after.transferTo, 'Martín');
    assert.deepEqual(after.awaiting.map((x) => x.id), ['prev1']);
    assert.deepEqual(paymentLines(before, after).map((l) => [l.type, l.amount, l.paidTo]), [['pago', 1000, 'Martín']]);

    // Fabián rechaza su pendiente: escribe solo `awaiting`; el pago y lo demás no cambian.
    await assertSucceeds(updateDoc(ref(fab), { awaiting: null }));
    const rejected = (await getDoc(ref(fab))).data();
    for (const key of ['cash', 'cashTo', 'transfer', 'transferTo', 'amount', 'paidUpdatedBy', 'signedUpWith', 'addedByUid']) assert.equal(rejected[key], after[key], key);
    assert.equal(rejected.awaiting ?? null, null);
  } finally {
    await testEnv.cleanup();
  }
});
