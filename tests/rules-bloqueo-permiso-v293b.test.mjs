// v293b: si el creador de un partido le dio permiso de anotar a otro organizador (en adders o con *),
// y ese organizador ya tiene jugadores en el partido, el creador no puede sacárselo: ni destildarlo,
// ni sacar el *, ni marcar «Solo yo». Vale en las dos direcciones (el creador es Ana o es Bruno).
// Las reglas de Firestore no pueden contar jugadores: lo frena el store (lo que usa la app) antes de escribir.
// Nombres inventados. Reglas reales en el emulador.
// firebase emulators:exec --project demo-f7c --only firestore "node --test tests/rules-bloqueo-permiso-v293b.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAccess } from '../js/access.js';

const ANA = 'orgAnaUid1234567890';
const BRUNO = 'orgBrunoUid123456789';
const ROOT = 'adminRootUid12345678';
const CARLA = 'orgCarlaUid123456789';
const SHARE_A = 'anaShareTokenAbcdefghij';
const SHARE_B = 'brunoShareTokenAbcdefghi';
// Jugadores: Tomás y Tina son de Ana; Rita y Raúl son de Bruno. Tina y Raúl tienen teléfono.
const TOMAS = 'RosterTomasAbcdef0001';
const TINA = 'RosterTinaAbcdefg0002';
const RITA = 'RosterRitaAbcdefg0003';
const RAUL = 'RosterRaulAbcdefg0004';
const K_TINA = 'a'.repeat(64);
const K_RAUL = 'b'.repeat(64);
const M_B = '2026-12-20_1900';        // lo creó Bruno, anotan todos (*)
const M_A = '2026-12-21_1900';        // lo creó Ana, anotan todos (*)
const M_B_LIST = '2026-12-22_1900';   // lo creó Bruno, anotan Bruno y Ana (lista)
const M_A_LIST = '2026-12-23_1900';   // lo creó Ana, anotan Ana y Bruno (lista)
const ORG_A = { uid: ANA, name: 'Ana', token: SHARE_A };
const ORG_B = { uid: BRUNO, name: 'Bruno', token: SHARE_B };

const matchDoc = (id, by, adders) => ({
  date: id.slice(0, 10), time: `${id.slice(11, 13)}:00`, venueName: 'Sede Ejemplo', capacity: 14,
  createdByUid: by, viewers: ['*'], adders, playerCount: 0, playerVisible: true,
});
const matchRow = (id, by, adders) => ({ id, ...matchDoc(id, by, adders) });
const MATCHES = {
  [M_B]: matchDoc(M_B, BRUNO, ['*']),
  [M_A]: matchDoc(M_A, ANA, ['*']),
  [M_B_LIST]: matchDoc(M_B_LIST, BRUNO, [BRUNO, ANA]),
  [M_A_LIST]: matchDoc(M_A_LIST, ANA, [ANA, BRUNO]),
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
    projectId: 'demo-bloqueo-permiso-v293b',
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
      await setDoc(doc(db, 'users', CARLA), { role: 'organizer', name: 'Carla', email: 'carla@demo.local', active: true, createdAt: 1 });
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

const STAFF = [{ uid: ANA, name: 'Ana' }, { uid: BRUNO, name: 'Bruno' }, { uid: CARLA, name: 'Carla' }];
const SIDES = {
  ana: { uid: ANA, name: 'Ana', org: ORG_A, rosters: [TOMAS, TINA], names: ['Tomás Ejemplo', 'Tina Ejemplo'] },
  bruno: { uid: BRUNO, name: 'Bruno', org: ORG_B, rosters: [RITA, RAUL], names: ['Rita Muestra', 'Raúl Muestra'] },
};
// Las dos direcciones: el creador es Bruno y anota Ana, o el creador es Ana y anota Bruno.
const DIRECTIONS = [
  { label: 'creó Bruno, anota Ana', creator: SIDES.bruno, other: SIDES.ana, open: M_B, list: M_B_LIST },
  { label: 'creó Ana, anota Bruno', creator: SIDES.ana, other: SIDES.bruno, open: M_A, list: M_A_LIST },
];

const everyone = STAFF.map((user) => user.uid);
const accessOf = (creator, { solo = false, viewerIds = everyone, adderIds = everyone } = {}) =>
  buildAccess({ solo, viewerIds, adderIds, limits: [], staff: STAFF, creator: { uid: creator.uid, name: creator.name } });
// Destildar al otro organizador (Ve y Anota): quedan el creador y Carla.
const uncheckOther = (creator, other) => accessOf(creator, {
  viewerIds: everyone.filter((uid) => uid !== other.uid), adderIds: everyone.filter((uid) => uid !== other.uid),
});
// Solo destildar «Anota» del otro: lo sigue viendo pero ya no anota.
const uncheckOtherAdd = (creator, other) => accessOf(creator, { adderIds: everyone.filter((uid) => uid !== other.uid) });
// Sacar el *: todos ven, anota solo el creador.
const dropStar = (creator) => accessOf(creator, { adderIds: [creator.uid] });
const solo = (creator) => accessOf(creator, { solo: true });

const blocked = (other, creator, kind) => (error) => {
  assert.equal(error.code, 'access-locked');
  assert.ok(error.message.includes(other.name), `el aviso nombra a ${other.name}: ${error.message}`);
  assert.ok(!error.message.includes(creator.name), 'el aviso no nombra al creador');
  assert.match(error.message, /ya tiene jugadores anotados/);
  assert.match(error.message, kind === 'solo' ? /^No se puede marcar «Solo yo»/ : /^No se puede destildar a /);
  return true;
};

async function playersOf(raw, fs, matchId) {
  return raw(async (db) => {
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'players'), fs.where('matchId', '==', matchId)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  });
}
const matchOf = (raw, fs, id) => raw(async (db) => (await fs.getDoc(fs.doc(db, 'matches', id))).data());

// Cómo queda cargado el jugador del otro organizador.
const KINDS = {
  'a mano (confirmado)': async ({ other, matchId, row, guestStore, organizerStore }) => {
    const store = organizerStore(other.uid, other.name, [], [row]);
    await store.addPlayer(row, { name: other.names[0], rosterId: other.rosters[0] }, other.name);
  },
  'del enlace, confirmado': async ({ other, matchId, row, guestStore, raw, fs }) => {
    const pid = await guestStore([row]).selfJoin(row, { id: other.rosters[0], name: other.names[0] }, { organizer: other.org });
    await raw(async (db) => fs.updateDoc(fs.doc(db, 'players', pid), { tentative: false, tentativeAt: null }));
  },
  'del enlace, pendiente': async ({ other, row, guestStore }) => {
    await guestStore([row]).selfJoin(row, { id: other.rosters[0], name: other.names[0] }, { organizer: other.org });
  },
  'del enlace, en lista de espera': async ({ other, row, guestStore }) => {
    await guestStore([row]).selfJoin(row, { id: other.rosters[0], name: other.names[0] }, { organizer: other.org, waiting: true });
  },
};

for (const dir of DIRECTIONS) {
  for (const [kind, load] of Object.entries(KINDS)) {
    test(`${dir.label}: con un jugador ${kind}, el creador no le saca el permiso (destildar, sacar el *, Solo yo)`, async (t) => {
      await withEnv(t, async (ctx) => {
        const { fs, raw, organizerStore } = ctx;
        const row = matchRow(dir.open, dir.creator.uid, ['*']);
        await load({ ...ctx, other: dir.other, matchId: dir.open, row });
        const mine = await playersOf(raw, fs, dir.open);
        assert.equal(mine.length, 1);
        assert.equal(mine[0].addedByUid, dir.other.uid, 'el jugador es del otro organizador');
        const creator = organizerStore(dir.creator.uid, dir.creator.name, mine, [row]);
        const before = await matchOf(raw, fs, dir.open);
        await assert.rejects(creator.updateMatch(dir.open, { access: uncheckOther(dir.creator, dir.other) }, dir.creator.name), blocked(dir.other, dir.creator, 'uncheck'));
        await assert.rejects(creator.updateMatch(dir.open, { access: uncheckOtherAdd(dir.creator, dir.other) }, dir.creator.name), blocked(dir.other, dir.creator, 'uncheck'));
        await assert.rejects(creator.updateMatch(dir.open, { access: dropStar(dir.creator) }, dir.creator.name), blocked(dir.other, dir.creator, 'uncheck'));
        await assert.rejects(creator.updateMatch(dir.open, { access: solo(dir.creator) }, dir.creator.name), blocked(dir.other, dir.creator, 'solo'));
        assert.deepEqual(await matchOf(raw, fs, dir.open), before, 'el partido quedó igual');
      });
    });
  }

  test(`${dir.label}: el permiso por lista (sin *) tampoco se saca, y destildar a un tercero sin jugadores sí se puede`, async (t) => {
    await withEnv(t, async (ctx) => {
      const { fs, raw, organizerStore, guestStore } = ctx;
      const row = matchRow(dir.list, dir.creator.uid, [dir.creator.uid, dir.other.uid]);
      await guestStore([row]).selfJoin(row, { id: dir.other.rosters[0], name: dir.other.names[0] }, { organizer: dir.other.org });
      const creator = organizerStore(dir.creator.uid, dir.creator.name, await playersOf(raw, fs, dir.list), [row]);
      await assert.rejects(creator.updateMatch(dir.list, { access: accessOf(dir.creator, { viewerIds: [dir.creator.uid], adderIds: [dir.creator.uid] }) }, dir.creator.name), blocked(dir.other, dir.creator, 'uncheck'));
      await assert.rejects(creator.updateMatch(dir.list, { access: solo(dir.creator) }, dir.creator.name), blocked(dir.other, dir.creator, 'solo'));
      // Carla no tiene jugadores: se la puede destildar si el otro organizador sigue con permiso.
      const keep = [dir.creator.uid, dir.other.uid];
      await creator.updateMatch(dir.list, { access: accessOf(dir.creator, { viewerIds: keep, adderIds: keep }) }, dir.creator.name);
      const after = await matchOf(raw, fs, dir.list);
      assert.deepEqual([...after.adders].sort(), [...keep].sort());
      assert.equal(after.solo, false);
    });
  });

  test(`${dir.label}: sin jugadores del otro organizador se puede sacar el permiso, el * y marcar Solo yo`, async (t) => {
    await withEnv(t, async (ctx) => {
      const { fs, raw, organizerStore, guestStore } = ctx;
      const row = matchRow(dir.open, dir.creator.uid, ['*']);
      // Los jugadores del propio creador no cuentan.
      await guestStore([row]).selfJoin(row, { id: dir.creator.rosters[0], name: dir.creator.names[0] }, { organizer: dir.creator.org });
      const creator = organizerStore(dir.creator.uid, dir.creator.name, await playersOf(raw, fs, dir.open), [row]);
      await creator.updateMatch(dir.open, { access: dropStar(dir.creator) }, dir.creator.name);
      assert.deepEqual((await matchOf(raw, fs, dir.open)).adders, [dir.creator.uid]);
      await creator.updateMatch(dir.open, { access: uncheckOther(dir.creator, dir.other) }, dir.creator.name);
      const mid = await matchOf(raw, fs, dir.open);
      assert.ok(!mid.adders.includes(dir.other.uid) && !mid.viewers.includes(dir.other.uid));
      await creator.updateMatch(dir.open, { access: solo(dir.creator) }, dir.creator.name);
      const last = await matchOf(raw, fs, dir.open);
      assert.equal(last.solo, true);
      assert.deepEqual(last.viewers, [dir.creator.uid]);
    });
  });

  test(`${dir.label}: si el otro organizador ya no tenía permiso, sus jugadores viejos no frenan un cambio`, async (t) => {
    await withEnv(t, async (ctx) => {
      const { fs, raw, organizerStore } = ctx;
      const row = matchRow(dir.list, dir.creator.uid, [dir.creator.uid]);
      // Un jugador viejo del otro organizador, de cuando todavía tenía permiso.
      await raw(async (db) => fs.setDoc(fs.doc(db, 'players', `${dir.list}__viejo`), {
        matchId: dir.list, matchDate: dir.list.slice(0, 10), name: 'Viejo', addedByUid: dir.other.uid, addedBy: dir.other.name,
        waiting: false, createdAt: 1, updatedAt: 1, viewers: ['*'], adders: ['*'], confirmToken: 'confirmTokenValue1234',
      }));
      const creator = organizerStore(dir.creator.uid, dir.creator.name, await playersOf(raw, fs, dir.list), [row]);
      await creator.updateMatch(dir.list, { access: solo(dir.creator) }, dir.creator.name);
      assert.equal((await matchOf(raw, fs, dir.list)).solo, true);
      assert.ok(fs);
    });
  });
}
