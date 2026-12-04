// v293: el enlace de Autoservicio de un organizador muestra y deja anotar a SUS jugadores en
// cualquier partido donde ese organizador puede anotar (lo creó, está en adders o adders tiene *),
// sin importar quién lo creó. Solo el dueño del enlace confirma o rechaza esa anotación.
// Nombres inventados. Reglas reales en el emulador.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-autoservicio-otro-organizador-v293.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ANA = 'orgAnaUid1234567890';
const BRUNO = 'orgBrunoUid123456789';
const ROOT = 'adminRootUid12345678';
const SHARE_A = 'anaShareTokenAbcdefghij';
const SHARE_B = 'brunoShareTokenAbcdefghi';
// Jugadores: Tomás y Tina son de Ana; Rita y Raúl son de Bruno. Tina y Raúl tienen teléfono.
const TOMAS = 'RosterTomasAbcdef0001';
const TINA = 'RosterTinaAbcdefg0002';
const RITA = 'RosterRitaAbcdefg0003';
const RAUL = 'RosterRaulAbcdefg0004';
const K_TINA = 'a'.repeat(64);
const K_RAUL = 'b'.repeat(64);
const M_B_OPEN = '2026-12-10_1900';      // creó Bruno, anota todos (*)
const M_B_ONLY = '2026-12-10_2000';      // creó Bruno, solo anota Bruno
const M_B_BOTH = '2026-12-10_2100';      // creó Bruno, anotan Bruno y Ana
const M_B_OPEN2 = '2026-12-11_1900';     // creó Bruno, anota todos (*)
const M_A_OPEN = '2026-12-12_1800';      // creó Ana, anota todos (*)
const M_A_ONLY = '2026-12-12_1900';      // creó Ana, solo anota Ana
const ORG_A = { uid: ANA, name: 'Ana', token: SHARE_A };
const ORG_B = { uid: BRUNO, name: 'Bruno', token: SHARE_B };

const matchDoc = (id, by, adders) => ({
  date: id.slice(0, 10), time: `${id.slice(11, 13)}:00`, venueName: 'Sede Ejemplo', capacity: 14,
  createdByUid: by, viewers: ['*'], adders, playerCount: 0, playerVisible: true,
});
const matchRow = (id, by, adders) => ({ id, ...matchDoc(id, by, adders) });
const MATCHES = {
  [M_B_OPEN]: matchDoc(M_B_OPEN, BRUNO, ['*']),
  [M_B_ONLY]: matchDoc(M_B_ONLY, BRUNO, [BRUNO]),
  [M_B_BOTH]: matchDoc(M_B_BOTH, BRUNO, [BRUNO, ANA]),
  [M_B_OPEN2]: matchDoc(M_B_OPEN2, BRUNO, ['*']),
  [M_A_OPEN]: matchDoc(M_A_OPEN, ANA, ['*']),
  [M_A_ONLY]: matchDoc(M_A_ONLY, ANA, [ANA]),
};

function rawPayload(matchId, rosterId, name, org, { waiting = false } = {}) {
  const now = Date.now();
  return {
    matchId, matchDate: matchId.slice(0, 10), name, rosterId, selfSignup: true, waiting,
    waitOrder: waiting ? 1 : null, tentative: !waiting, tentativeAt: waiting ? null : now, rosterAt: waiting ? null : now,
    addedByUid: org.uid, addedBy: org.name, signedUpWith: org.uid, signedUpWithName: org.name, shareToken: org.token,
    createdAt: now, updatedAt: now, phone: '', hasPhone: false, phoneKey: '', phoneOwnerUid: '', phoneShared: false,
    confirmToken: 'confirmTokenValue1234', viewers: ['*'], adders: ['*'],
  };
}

async function withEnv(t, fn) {
  if (!process.env.FIRESTORE_EMULATOR_HOST) { t.skip('sin emulador de Firestore'); return; }
  const rt = await import('@firebase/rules-unit-testing');
  const fs = await import('firebase/firestore');
  const { FirebaseStore } = await import('../js/store.js');
  const [hostname, portRaw] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const env = await rt.initializeTestEnvironment({
    projectId: 'demo-otro-organizador-v293',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: hostname, port: Number(portRaw) },
  });
  try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const { doc, setDoc } = fs;
      await setDoc(doc(db, 'users', ROOT), { role: 'admin', name: 'Raíz', email: 'raiz@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', ANA), { role: 'admin', name: 'Ana', email: 'ana@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'users', BRUNO), { role: 'organizer', name: 'Bruno', email: 'bruno@demo.local', active: true, createdAt: 1 });
      await setDoc(doc(db, 'shareTokens', SHARE_A), { uid: ANA, name: 'Ana', createdAt: 1 });
      await setDoc(doc(db, 'shareTokens', SHARE_B), { uid: BRUNO, name: 'Bruno', createdAt: 1 });
      await setDoc(doc(db, 'settings', 'signup'), { maxMoves: 50, windowMinutes: 60 });
      const roster = (id, name, by, extra = {}) => setDoc(doc(db, 'roster', id), { name, holders: [by], createdByUid: by, createdAt: 1, updatedAt: 1, ...extra });
      await roster(TOMAS, 'Tomás Ejemplo', ANA);
      await roster(TINA, 'Tina Ejemplo', ANA, { phoneKey: K_TINA, hasPhone: true });
      await roster(RITA, 'Rita Muestra', BRUNO);
      await roster(RAUL, 'Raúl Muestra', BRUNO, { phoneKey: K_RAUL, hasPhone: true });
      for (const [id, data] of Object.entries(MATCHES)) await setDoc(doc(db, 'matches', id), data);
    });
    const anon = env.unauthenticatedContext().firestore();
    const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@demo.local` }).firestore();
    const quiet = (store, matches) => {
      store._appendLogs = async () => {};
      store._writeSignupPing = async () => {};
      store._writeConfirmation = async () => {};
      store._emit = () => {};
      store.state.matches = matches;
      store.state.venues = [];
      store.state.suspensions = [];
    };
    const guestStore = (matches) => {
      const store = new FirebaseStore();
      store.fs = fs;
      store.db = anon;
      quiet(store, matches);
      store.state.players = [];
      store.state.roster = [];
      return store;
    };
    const organizerStore = (uid, name, players, matches) => {
      const store = new FirebaseStore();
      store.fs = fs;
      store.db = as(uid);
      store.actor = { uid, name, role: 'organizer' };
      quiet(store, matches);
      store.state.players = players;
      store.state.roster = [];
      return store;
    };
    const raw = async (fn) => {
      let out;
      await env.withSecurityRulesDisabled(async (context) => { out = await fn(context.firestore()); });
      return out;
    };
    // Pasado el rato (ventana del contador), la fila deja de ser «el último movimiento» de la ficha:
    // así se prueba el camino del organizador y no el de bajarse el propio jugador.
    const settle = () => raw(async (db) => {
      for (const id of [TOMAS, TINA, RITA, RAUL]) await fs.setDoc(fs.doc(db, 'signupRates', id), { windowStart: new Date(Date.now() - 3600e3 * 5), count: 1, lastId: 'movimiento-viejo' });
    });
    const getPlayer = (id) => raw(async (db) => { const s = await fs.getDoc(fs.doc(db, 'players', id)); return s.exists() ? s.data() : null; });
    await fn({ rt, fs, env, anon, as, guestStore, organizerStore, raw, getPlayer, settle });
  } finally {
    await env.cleanup();
  }
}

const denied = (error) => /permission-denied/.test(String(error?.code || ''));

test('los jugadores de Ana se anotan, pendiente o en espera, en un partido de Bruno que anota a todos', async (t) => {
  await withEnv(t, async ({ fs, guestStore, getPlayer }) => {
    const matches = [matchRow(M_B_OPEN, BRUNO, ['*']), matchRow(M_B_OPEN2, BRUNO, ['*'])];
    // Sin teléfono, pendiente y en espera.
    const tomas = guestStore(matches);
    const pid = await tomas.selfJoin(matches[0], { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A });
    assert.equal(pid, `${M_B_OPEN}__${TOMAS}`);
    const pend = await getPlayer(pid);
    assert.equal(pend.tentative, true);
    assert.equal(pend.addedByUid, ANA);
    assert.equal(pend.signedUpWith, ANA);
    const wid = await tomas.selfJoin(matches[1], { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A, waiting: true });
    assert.equal((await getPlayer(wid)).waiting, true);
    // Con teléfono (guardia de teléfono): el peor caso para el tope de 1000 expresiones.
    const tina = guestStore(matches);
    const tid = await tina.selfJoin(matches[0], { id: TINA, name: 'Tina Ejemplo', phoneKey: K_TINA }, { organizer: ORG_A });
    assert.equal((await getPlayer(tid)).tentative, true);
    const tina2 = guestStore(matches);
    const tw = await tina2.selfJoin(matches[1], { id: TINA, name: 'Tina Ejemplo', phoneKey: K_TINA }, { organizer: ORG_A, waiting: true });
    assert.equal((await getPlayer(tw)).waiting, true);
    assert.ok(fs);
  });
});

test('el caso inverso: los jugadores de Bruno se anotan en un partido de Ana que anota a todos, por el enlace de Bruno', async (t) => {
  await withEnv(t, async ({ guestStore, getPlayer }) => {
    const matches = [matchRow(M_A_OPEN, ANA, ['*'])];
    const rita = guestStore(matches);
    const pid = await rita.selfJoin(matches[0], { id: RITA, name: 'Rita Muestra' }, { organizer: ORG_B });
    const row = await getPlayer(pid);
    assert.equal(row.tentative, true);
    assert.equal(row.addedByUid, BRUNO);
    const raul = guestStore(matches);
    const wid = await raul.selfJoin(matches[0], { id: RAUL, name: 'Raúl Muestra', phoneKey: K_RAUL }, { organizer: ORG_B, waiting: true });
    assert.equal((await getPlayer(wid)).waiting, true);
  });
});

test('un partido donde el organizador del enlace no puede anotar no se puede usar: ni la app ni las reglas, y no gasta movimientos', async (t) => {
  await withEnv(t, async ({ fs, anon, guestStore, raw }) => {
    const { assertFails } = await import('@firebase/rules-unit-testing');
    const { doc, setDoc, getDoc } = fs;
    const rateOf = (rosterId) => raw(async (db) => { const s = await getDoc(doc(db, 'signupRates', rosterId)); return s.exists() ? s.data() : null; });
    // Bruno creó el partido y solo anota él: Ana no está en adders y no hay *.
    const closed = matchRow(M_B_ONLY, BRUNO, [BRUNO]);
    const tomas = guestStore([closed]);
    await assert.rejects(
      tomas.selfJoin(closed, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A }),
      (error) => error.code === 'match-not-open' && /no está abierto/.test(error.message),
    );
    await assert.rejects(
      tomas.selfJoin(closed, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A, waiting: true }),
      (error) => error.code === 'match-not-open',
    );
    assert.equal(await rateOf(TOMAS), null, 'la anotación negada de antemano no gasta un movimiento');
    // Las reglas, aunque alguien salte la app: ni pendiente ni espera.
    const id = `${M_B_ONLY}__${TOMAS}`;
    await raw(async (db) => setDoc(doc(db, 'signupRates', TOMAS), { windowStart: new Date(), count: 1, lastId: id }));
    await assertFails(setDoc(doc(anon, 'players', id), rawPayload(M_B_ONLY, TOMAS, 'Tomás Ejemplo', ORG_A)));
    await assertFails(setDoc(doc(anon, 'players', id), rawPayload(M_B_ONLY, TOMAS, 'Tomás Ejemplo', ORG_A, { waiting: true })));
    // Con Ana en adders, entra.
    const both = matchRow(M_B_BOTH, BRUNO, [BRUNO, ANA]);
    const ok = await guestStore([both]).selfJoin(both, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A });
    assert.equal(ok, `${M_B_BOTH}__${TOMAS}`);
  });
});

test('el inverso del inverso: Bruno tampoco entra en un partido de Ana donde él no anota', async (t) => {
  await withEnv(t, async ({ anon, guestStore, raw, fs }) => {
    const { assertFails } = await import('@firebase/rules-unit-testing');
    const { doc, setDoc, getDoc } = fs;
    const closed = matchRow(M_A_ONLY, ANA, [ANA]);
    await assert.rejects(
      guestStore([closed]).selfJoin(closed, { id: RITA, name: 'Rita Muestra' }, { organizer: ORG_B }),
      (error) => error.code === 'match-not-open',
    );
    assert.equal((await raw(async (db) => getDoc(doc(db, 'signupRates', RITA)))).exists(), false);
    const id = `${M_A_ONLY}__${RITA}`;
    await raw(async (db) => setDoc(doc(db, 'signupRates', RITA), { windowStart: new Date(), count: 1, lastId: id }));
    await assertFails(setDoc(doc(anon, 'players', id), rawPayload(M_A_ONLY, RITA, 'Rita Muestra', ORG_B)));
  });
});

test('una ficha que no es del organizador del enlace no se anota por ese enlace', async (t) => {
  await withEnv(t, async ({ anon, guestStore, raw, fs }) => {
    const { assertFails } = await import('@firebase/rules-unit-testing');
    const { doc, setDoc, getDoc } = fs;
    const open = matchRow(M_B_OPEN, BRUNO, ['*']);
    // Tomás es solo de Ana: con el enlace de Bruno, aunque Bruno creó el partido, no.
    await assert.rejects(
      guestStore([open]).selfJoin(open, { id: TOMAS, name: 'Tomás Ejemplo', holders: [ANA] }, { organizer: ORG_B }),
      (error) => error.code === 'roster-not-of-organizer',
    );
    assert.equal((await raw(async (db) => getDoc(doc(db, 'signupRates', TOMAS)))).exists(), false);
    const id = `${M_B_OPEN}__${TOMAS}`;
    await raw(async (db) => setDoc(doc(db, 'signupRates', TOMAS), { windowStart: new Date(), count: 1, lastId: id }));
    await assertFails(setDoc(doc(anon, 'players', id), rawPayload(M_B_OPEN, TOMAS, 'Tomás Ejemplo', ORG_B)));
  });
});

test('control: los jugadores de cada uno siguen anotándose en los partidos que ellos mismos crearon', async (t) => {
  await withEnv(t, async ({ guestStore, getPlayer }) => {
    const own = matchRow(M_A_OPEN, ANA, ['*']);
    const id = await guestStore([own]).selfJoin(own, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A });
    assert.equal((await getPlayer(id)).tentative, true);
    const mine = matchRow(M_B_ONLY, BRUNO, [BRUNO]);
    const rid = await guestStore([mine]).selfJoin(mine, { id: RITA, name: 'Rita Muestra' }, { organizer: ORG_B });
    assert.equal((await getPlayer(rid)).tentative, true);
  });
});

test('solo el dueño del enlace confirma o rechaza: el creador del partido no (aunque sea admin)', async (t) => {
  await withEnv(t, async ({ fs, guestStore, organizerStore, as, raw, getPlayer, settle }) => {
    const { assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
    const { doc, updateDoc, deleteDoc, deleteField } = fs;
    // Partido de Bruno (creador, no admin) que anota a todos. Los de Ana entran por el enlace de Ana.
    const open = matchRow(M_B_OPEN, BRUNO, ['*']);
    const pid = await guestStore([open]).selfJoin(open, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A });
    const wid = await guestStore([open]).selfJoin(open, { id: RITA, name: 'Rita Muestra' }, { organizer: ORG_B });
    const second = matchRow(M_B_OPEN2, BRUNO, ['*']);
    const pid2 = await guestStore([second]).selfJoin(second, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A });
    await settle();
    const mk = async (id) => ({ id, ...(await getPlayer(id)) });
    // Bruno (creador) no puede confirmar la de Ana: ni por la app ni directo.
    const bruno = organizerStore(BRUNO, 'Bruno', [await mk(pid)], [open]);
    await assert.rejects(bruno.confirmSelf(pid), denied);
    await assertFails(updateDoc(doc(as(BRUNO), 'players', pid), { tentative: deleteField(), tentativeAt: null }));
    // Ni rechazarla (borrarla).
    await assert.rejects(bruno.rejectSelf(pid), denied);
    await assertFails(deleteDoc(doc(as(BRUNO), 'players', pid)));
    // Ni siquiera el admin, si el enlace es de otro.
    await assertFails(updateDoc(doc(as(ROOT), 'players', pid), { tentative: deleteField(), tentativeAt: null }));
    await assertFails(deleteDoc(doc(as(ROOT), 'players', pid)));
    assert.equal((await getPlayer(pid)).tentative, true, 'la anotación sigue pendiente');
    // Lo que no es confirmar ni rechazar (por ejemplo, marcar el recordatorio enviado) no se toca.
    await assertSucceeds(updateDoc(doc(as(BRUNO), 'players', pid), { reminderSentAt: Date.now(), updatedAt: Date.now() }));
    // Ana, dueña del enlace, confirma y rechaza.
    const ana = organizerStore(ANA, 'Ana', [await mk(pid), await mk(pid2)], [open, second]);
    await ana.confirmSelf(pid);
    const done = await getPlayer(pid);
    assert.notEqual(done.tentative, true);
    assert.equal(done.acceptedBy, 'Ana');
    await ana.rejectSelf(pid2);
    assert.equal(await getPlayer(pid2), null);
    // El caso inverso: la de Bruno en el mismo partido. Bruno confirma; Ana (admin, pero no es su enlace) no.
    await assertFails(updateDoc(doc(as(ANA), 'players', wid), { tentative: deleteField(), tentativeAt: null }));
    await assertFails(deleteDoc(doc(as(ANA), 'players', wid)));
    const bruno2 = organizerStore(BRUNO, 'Bruno', [await mk(wid)], [open]);
    await bruno2.confirmSelf(wid);
    assert.notEqual((await getPlayer(wid)).tentative, true);
    assert.ok(raw);
  });
});

test('el inverso con el creador admin: la de Bruno en un partido de Ana solo la confirma Bruno', async (t) => {
  await withEnv(t, async ({ fs, guestStore, organizerStore, as, getPlayer, settle }) => {
    const { assertFails } = await import('@firebase/rules-unit-testing');
    const { doc, updateDoc, deleteDoc, deleteField } = fs;
    const open = matchRow(M_A_OPEN, ANA, ['*']);
    const pid = await guestStore([open]).selfJoin(open, { id: RITA, name: 'Rita Muestra' }, { organizer: ORG_B });
    await settle();
    const ana = organizerStore(ANA, 'Ana', [{ id: pid, ...(await getPlayer(pid)) }], [open]);
    await assert.rejects(ana.confirmSelf(pid), denied);
    await assert.rejects(ana.rejectSelf(pid), denied);
    await assertFails(updateDoc(doc(as(ANA), 'players', pid), { tentative: deleteField(), tentativeAt: null }));
    await assertFails(deleteDoc(doc(as(ANA), 'players', pid)));
    const bruno = organizerStore(BRUNO, 'Bruno', [{ id: pid, ...(await getPlayer(pid)) }], [open]);
    await bruno.confirmSelf(pid);
    assert.notEqual((await getPlayer(pid)).tentative, true);
  });
});

test('quien no puede anotar en el partido no confirma nada ahí', async (t) => {
  await withEnv(t, async ({ fs, as, raw, getPlayer }) => {
    const { assertFails } = await import('@firebase/rules-unit-testing');
    const { doc, setDoc, updateDoc, deleteDoc, deleteField } = fs;
    // Una anotación pendiente (de Bruno) en el partido que solo anota Bruno. Ana no entra.
    const id = `${M_B_ONLY}__${RITA}`;
    await raw(async (db) => setDoc(doc(db, 'players', id), { ...rawPayload(M_B_ONLY, RITA, 'Rita Muestra', ORG_B), adders: [BRUNO] }));
    await assertFails(updateDoc(doc(as(ANA), 'players', id), { tentative: deleteField(), tentativeAt: null }));
    await assertFails(deleteDoc(doc(as(ANA), 'players', id)));
    assert.equal((await getPlayer(id)).tentative, true);
    // Ni una reserva a mano del creador.
    const hold = `${M_B_ONLY}__hold1`;
    await raw(async (db) => setDoc(doc(db, 'players', hold), { ...rawPayload(M_B_ONLY, RITA, 'Rita Muestra', ORG_B), adders: [BRUNO], selfSignup: false }));
    await assertFails(updateDoc(doc(as(ANA), 'players', hold), { tentative: deleteField(), tentativeAt: null }));
  });
});

test('los lugares reservados a mano (sin Autoservicio) se confirman como siempre', async (t) => {
  await withEnv(t, async ({ fs, as, raw, getPlayer }) => {
    const { assertSucceeds } = await import('@firebase/rules-unit-testing');
    const { doc, setDoc, updateDoc, deleteField } = fs;
    const hold = `${M_B_OPEN}__hold2`;
    await raw(async (db) => setDoc(doc(db, 'players', hold), {
      matchId: M_B_OPEN, matchDate: '2026-12-10', name: 'Reserva Ejemplo', addedByUid: ANA, addedBy: 'Ana', tentative: true,
      tentativeAt: 1, waiting: false, createdAt: 1, updatedAt: 1, viewers: ['*'], adders: ['*'], confirmToken: 'confirmTokenValue1234',
    }));
    await assertSucceeds(updateDoc(doc(as(BRUNO), 'players', hold), { tentative: deleteField(), tentativeAt: null, updatedAt: Date.now() }));
    assert.notEqual((await getPlayer(hold)).tentative, true);
  });
});

test('el jugador se sigue pudiendo bajar de su anotación pendiente por su enlace', async (t) => {
  await withEnv(t, async ({ guestStore, getPlayer }) => {
    const open = matchRow(M_B_OPEN, BRUNO, ['*']);
    const store = guestStore([open]);
    const pid = await store.selfJoin(open, { id: TOMAS, name: 'Tomás Ejemplo' }, { organizer: ORG_A });
    store.state.players = [{ id: pid, ...(await getPlayer(pid)) }];
    await store.selfCancel(pid);
    assert.equal(await getPlayer(pid), null);
  });
});
