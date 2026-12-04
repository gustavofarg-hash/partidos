// v292: reglas de los pendientes de confirmar (awaiting) con byUid y su cancelación.
// Reglas reales contra el emulador. No toca el proyecto futbol-partidos.
//   firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-cancelar-pendiente-v292.test.mjs"
// Datos ficticios: organizadores Luis y Ana.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const MATCH = '2026-12-10_2100';

test('el creador carga, cancela y reescribe pendientes con byUid; 5 pendientes siguen entrando en el presupuesto de las reglas', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('sin emulador de Firestore');
    return;
  }
  const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
  const { doc, setDoc, updateDoc, getDoc, deleteField, setLogLevel } = await import('firebase/firestore');
  setLogLevel('silent');

  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-f7c',
    firestore: {
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
      host: hostname,
      port: Number(portRaw),
    },
  });

  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const seed = ctx.firestore();
      await setDoc(doc(seed, 'users', 'luis-uid'), { role: 'organizer', name: 'Luis', email: 'luis@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(seed, 'users', 'ana-uid'), { role: 'organizer', name: 'Ana', email: 'ana@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(seed, 'matches', MATCH), { date: '2026-12-10', time: '21:00', note: '' });
    });
    const luis = testEnv.authenticatedContext('luis-uid', { email: 'luis@demo.local' }).firestore();
    const ana = testEnv.authenticatedContext('ana-uid', { email: 'ana@demo.local' }).firestore();
    const player = {
      matchId: MATCH, matchDate: '2026-12-10', name: 'Jugador Inventado',
      addedBy: 'Luis', createdAt: 1, updatedAt: 1,
    };
    const item = (n, extra = {}) => ({ id: `pend${n}`, kind: 'cash', amount: 1000 + n, to: 'Ana', toUid: 'ana-uid', at: 10 + n, byUid: 'luis-uid', ...extra });
    const five = Array.from({ length: 5 }, (_, i) => item(i + 1));

    // Un pendiente nuevo con byUid y uno viejo sin él. Se siembran sin reglas: el alta
    // completa de un jugador no lleva pendientes, lo que se prueba es la escritura de pago.
    const legacy = item(2); delete legacy.byUid;
    const luisOnly = { ...player, adders: ['luis-uid'] };
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const seed = ctx.firestore();
      await setDoc(doc(seed, 'players', 'p1'), { ...luisOnly, awaiting: [item(1)] });
      await setDoc(doc(seed, 'players', 'p2'), { ...luisOnly, name: 'Jugador Viejo', awaiting: [legacy] });
      await setDoc(doc(seed, 'players', 'p5'), { ...luisOnly, name: 'Jugador Cinco', awaiting: five });
      await setDoc(doc(seed, 'players', 'p3'), { ...luisOnly, name: 'Jugador Tres', awaiting: [item(1), item(2, { toUid: 'luis-uid', to: 'Luis' })] });
    });

    // byUid solo string de hasta 128; ninguna clave extra.
    await assertFails(updateDoc(doc(luis, 'players', 'p1'), { awaiting: [item(1, { byUid: 7 })] }));
    await assertFails(updateDoc(doc(luis, 'players', 'p1'), { awaiting: [item(1, { byUid: 'x'.repeat(129) })] }));
    await assertFails(updateDoc(doc(luis, 'players', 'p1'), { awaiting: [item(1, { creador: 'luis-uid' })] }));

    // Peor caso: 5 pendientes con byUid, los mismos que entraban antes de v292 en el presupuesto
    // de 1000 expresiones (con 6 o más ya fallaba sin byUid). Al escribir y al sacar uno.
    await assertSucceeds(updateDoc(doc(luis, 'players', 'p5'), { awaiting: five.slice(0, 4), updatedAt: 3 }));
    await assertSucceeds(updateDoc(doc(luis, 'players', 'p5'), { awaiting: five.slice(1, 5), updatedAt: 4 }));
    await assertSucceeds(updateDoc(doc(luis, 'players', 'p5'), { awaiting: five, updatedAt: 4 }));
    await assertFails(updateDoc(doc(luis, 'players', 'p5'), { awaiting: [...five, item(9), item(10), item(11), item(12)] }));

    // El creador cancela: con null y con deleteField.
    await assertSucceeds(updateDoc(doc(luis, 'players', 'p1'), { awaiting: null, updatedAt: 5 }));
    assert.equal((await getDoc(doc(luis, 'players', 'p1'))).data().awaiting, null);
    await assertSucceeds(updateDoc(doc(luis, 'players', 'p2'), { awaiting: deleteField(), updatedAt: 5 }));
    assert.equal('awaiting' in (await getDoc(doc(luis, 'players', 'p2'))).data(), false);

    // La cancelación de uno solo deja intactos los otros.
    await assertSucceeds(updateDoc(doc(luis, 'players', 'p5'), { awaiting: five.filter((row) => row.id !== 'pend3'), updatedAt: 6 }));
    const left = (await getDoc(doc(luis, 'players', 'p5'))).data().awaiting;
    assert.equal(left.length, 4);
    assert.equal(left.some((row) => row.id === 'pend3'), false);

    // Lo que ya existía sigue igual: la destinataria saca el pendiente que le toca (aceptar o rechazar).
    await assertSucceeds(updateDoc(doc(ana, 'players', 'p3'), { awaiting: [item(2, { toUid: 'luis-uid', to: 'Luis' })], updatedAt: 7 }));
  } finally {
    await testEnv.cleanup();
  }
});
