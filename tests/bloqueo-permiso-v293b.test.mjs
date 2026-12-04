// v293b: el creador de un partido no puede sacarle el permiso de anotar a otro organizador que ya
// tiene jugadores ahí (destildarlo, sacar el *, «Solo yo»). Vale en las dos direcciones.
// Nombres inventados: organizadores Ana y Bruno (y Carla, sin jugadores).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  accessChangeBlock, accessLockText, buildAccess, organizersWithPlayers, playerOwnerUid,
} from '../js/access.js';
import { createDemoStore, refuseAccessLock } from '../js/store.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const ANA = { uid: 'anaUidFicticia123', name: 'Ana' };
const BRUNO = { uid: 'brunoUidFicticio12', name: 'Bruno' };
const CARLA = { uid: 'carlaUidFicticia12', name: 'Carla' };
const STAFF = [ANA, BRUNO, CARLA];
const all = STAFF.map((u) => u.uid);
const match = (creator, adders, extra = {}) => ({ id: 'm1', createdByUid: creator.uid, viewers: ['*'], adders, ...extra });
const player = (owner, extra = {}) => ({ id: `p-${Math.random()}`, matchId: 'm1', addedByUid: owner.uid, addedBy: owner.name, name: 'Alguien', ...extra });
const access = (creator, o = {}) => buildAccess({ solo: false, viewerIds: all, adderIds: all, limits: [], staff: STAFF, creator, ...o });
const uncheck = (creator, other) => access(creator, { viewerIds: all.filter((u) => u !== other.uid), adderIds: all.filter((u) => u !== other.uid) });
const dropStar = (creator) => access(creator, { adderIds: [creator.uid] });
const solo = (creator) => access(creator, { solo: true });

const DIRECTIONS = [[BRUNO, ANA], [ANA, BRUNO]];

test('playerOwnerUid: manda el uid; el viejo se atribuye por el nombre de quien lo anotó', () => {
  assert.equal(playerOwnerUid({ addedByUid: ANA.uid, addedBy: 'Bruno' }, STAFF), ANA.uid);
  assert.equal(playerOwnerUid({ signedUpWith: BRUNO.uid }, STAFF), BRUNO.uid);
  assert.equal(playerOwnerUid({ addedBy: 'bruno' }, STAFF), BRUNO.uid);
  assert.equal(playerOwnerUid({ addedBy: 'Desconocido' }, STAFF), '');
  assert.equal(playerOwnerUid({}, STAFF), '');
});

test('organizersWithPlayers: cuentan todos (a mano, enlace, confirmado, pendiente, espera) menos los del creador', () => {
  const m = match(BRUNO, ['*']);
  const rows = [
    player(ANA), player(ANA, { selfSignup: true, tentative: true, signedUpWith: ANA.uid }),
    player(ANA, { waiting: true }), player(BRUNO), player(CARLA, { matchId: 'otro' }),
  ];
  assert.deepEqual(organizersWithPlayers({ match: m, players: rows, staff: STAFF }), [{ uid: ANA.uid, name: 'Ana', count: 3 }]);
  assert.deepEqual(organizersWithPlayers({ match: m, players: [player(BRUNO)], staff: STAFF }), []);
  // Sin lista de staff, el nombre sale de quien anotó.
  assert.equal(organizersWithPlayers({ match: m, players: [player(ANA)], staff: [] })[0].name, 'Ana');
});

for (const [creator, other] of DIRECTIONS) {
  const who = `${creator.name} crea, ${other.name} anota`;
  const kinds = {
    'a mano': [player(other)],
    'del enlace confirmado': [player(other, { selfSignup: true, signedUpWith: other.uid })],
    'pendiente': [player(other, { selfSignup: true, tentative: true, signedUpWith: other.uid })],
    'en lista de espera': [player(other, { selfSignup: true, waiting: true, signedUpWith: other.uid })],
    'que no jugó pero pagó': [player(other, { noPlay: true })],
  };
  for (const [kind, players] of Object.entries(kinds)) {
    test(`${who}: con un jugador ${kind} no se puede destildar, sacar el * ni marcar Solo yo`, () => {
      const m = match(creator, ['*']);
      const a = accessChangeBlock({ match: m, access: uncheck(creator, other), players, staff: STAFF });
      assert.equal(a.kind, 'uncheck');
      assert.deepEqual(a.organizers.map((o) => o.uid), [other.uid]);
      assert.equal(a.text, `No se puede destildar a ${other.name}: ya tiene jugadores anotados en este partido.`);
      const star = accessChangeBlock({ match: m, access: dropStar(creator), players, staff: STAFF });
      assert.equal(star.kind, 'uncheck');
      const s = accessChangeBlock({ match: m, access: solo(creator), players, staff: STAFF });
      assert.equal(s.kind, 'solo');
      assert.equal(s.text, `No se puede marcar «Solo yo»: ${other.name} ya tiene jugadores anotados en este partido.`);
    });
  }

  test(`${who}: con permiso por lista pasa lo mismo, y sin jugadores se puede todo`, () => {
    const m = match(creator, [creator.uid, other.uid], { viewers: [creator.uid, other.uid] });
    const players = [player(other)];
    assert.ok(accessChangeBlock({ match: m, access: solo(creator), players, staff: STAFF }));
    assert.ok(accessChangeBlock({ match: m, access: access(creator, { viewerIds: [creator.uid], adderIds: [creator.uid] }), players, staff: STAFF }));
    // Se puede dejar al otro y destildar a un tercero.
    const keep = [creator.uid, other.uid];
    assert.equal(accessChangeBlock({ match: m, access: access(creator, { viewerIds: keep, adderIds: keep }), players, staff: STAFF }), null);
    // Sin jugadores del otro (solo los del creador): libre.
    for (const next of [solo(creator), uncheck(creator, other), dropStar(creator)]) {
      assert.equal(accessChangeBlock({ match: match(creator, ['*']), access: next, players: [player(creator)], staff: STAFF }), null);
    }
    assert.equal(accessChangeBlock({ match: match(creator, ['*']), access: solo(creator), players: [], staff: STAFF }), null);
  });

  test(`${who}: si el otro ya no tenía permiso, sus jugadores no frenan nada; y ver sin anotar también cuenta`, () => {
    const gone = match(creator, [creator.uid]);
    assert.equal(accessChangeBlock({ match: gone, access: solo(creator), players: [player(other)], staff: STAFF }), null);
    // Solo viewers (otro ve pero no anota): tampoco hay permiso que sacar.
    const sees = match(creator, [creator.uid], { viewers: ['*'] });
    assert.equal(accessChangeBlock({ match: sees, access: uncheck(creator, other), players: [player(other)], staff: STAFF }), null);
    // Dejarlo igual no es sacar nada.
    assert.equal(accessChangeBlock({ match: match(creator, ['*']), access: access(creator), players: [player(other)], staff: STAFF }), null);
  });
}

test('el aviso nombra a varios organizadores', () => {
  const rows = [{ name: 'Ana' }, { name: 'Bruno' }, { name: 'Carla' }];
  assert.equal(accessLockText('uncheck', rows), 'No se puede destildar a Ana, Bruno y Carla: ya tienen jugadores anotados en este partido.');
  assert.equal(accessLockText('solo', rows.slice(0, 2)), 'No se puede marcar «Solo yo»: Ana y Bruno ya tienen jugadores anotados en este partido.');
});

test('refuseAccessLock tira access-locked con el aviso; sin access o sin bloqueo no hace nada', () => {
  const m = match(BRUNO, ['*']);
  assert.throws(() => refuseAccessLock(m, { access: solo(BRUNO) }, [player(ANA)]), (e) => e.code === 'access-locked' && /Ana/.test(e.message));
  assert.doesNotThrow(() => refuseAccessLock(m, {}, [player(ANA)]));
  assert.doesNotThrow(() => refuseAccessLock(m, { access: solo(BRUNO) }, [player(BRUNO)]));
  assert.doesNotThrow(() => refuseAccessLock({}, { access: solo(BRUNO) }, [player(ANA)]));
});

test('el store local también frena (modo demo): updateMatch no escribe', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const demo = createDemoStore();
  await demo.init();
  demo.setActor({ uid: BRUNO.uid, name: BRUNO.name, role: 'organizer' });
  const db = JSON.parse(mem.get(demo.key));
  db.matches.mx = { date: '2099-01-01', time: '19:00', capacity: 14, createdByUid: BRUNO.uid, viewers: ['*'], adders: ['*'] };
  db.players.px = { matchId: 'mx', matchDate: '2099-01-01', name: 'Tomás Ejemplo', addedByUid: ANA.uid, addedBy: 'Ana', waiting: true };
  mem.set(demo.key, JSON.stringify(db));
  await assert.rejects(demo.updateMatch('mx', { access: solo(BRUNO) }, 'Bruno'), (e) => e.code === 'access-locked' && /Ana/.test(e.message));
  assert.equal(JSON.parse(mem.get(demo.key)).matches.mx.solo, undefined);
  // Sin el jugador de Ana, se puede.
  const db2 = JSON.parse(mem.get(demo.key)); delete db2.players.px; mem.set(demo.key, JSON.stringify(db2));
  await demo.updateMatch('mx', { access: solo(BRUNO) }, 'Bruno');
  assert.equal(JSON.parse(mem.get(demo.key)).matches.mx.solo, true);
});

test('la app: formulario con aviso, nota por organizador, validación al guardar; los dos stores llaman a la guardia', () => {
  assert.match(app, /accessChangeBlock/);
  assert.match(app, /function accessLockedOrganizers\(m\)/);
  assert.match(app, /id="access-lock-msg" role="alert" hidden/);
  assert.match(app, /data-lock-note=/);
  assert.match(app, /no se le puede sacar el permiso/);
  assert.match(app, /bindAccessForm\(m\);/);
  assert.match(app, /target\.checked = !target\.checked;/);
  assert.match(app, /const lockBlock = editingAccess \? accessFormBlock\(m\) : null;\s*\n\s*if \(lockBlock\) \{ \$\('#mf-err'\)\.textContent = lockBlock\.text; return; \}/);
  assert.equal((store.match(/refuseAccessLock\(/g) || []).length, 3, 'definición + local + Firebase');
  assert.match(css, /#access-lock-msg\[hidden\]/);
});

test('versión: VERSION queda en f7c-v293 y CACHE_REV pasa a c; las reglas no se tocaron para esto', () => {
  assert.match(sw, /const VERSION = 'f7c-v293';/);
  assert.match(sw, /const CACHE_REV = 'c';/);
  assert.doesNotMatch(rules, /v293b/);
});
