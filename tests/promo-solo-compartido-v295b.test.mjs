// v295b: con «Solo» de organizadores distintos el mismo día, el partido compartido se junta
// con el Solo más temprano (por hora); el otro Solo queda a precio de partido. Dos Solo de
// organizadores distintos nunca quedan en el mismo grupo. Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { promoForPlayer, sameDayTitulars } from '../js/prices.js';
import { amountOwed } from '../js/ledger.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const ANA = 'anaUidFicticia123';
const BRUNO = 'brunoUidFicticio12';
const CARLA = 'carlaUidFicticia12';
const K1 = 'a'.repeat(64);
const PRICES = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const DAY = '2099-03-02';
const shared = (id, time, by = ANA) => ({ id, date: DAY, time, capacity: 14, createdByUid: by, viewers: ['*'], adders: ['*'] });
const solo = (id, time, by) => ({ id, date: DAY, time, capacity: 14, createdByUid: by, viewers: [by], adders: [by] });
const row = (matchId, extra = {}) => ({ id: `p-${matchId}`, matchId, matchDate: DAY, name: 'Tomás Ejemplo', rosterId: 'RosterTomasAbcdef0001', phoneKey: K1, hasPhone: true, ...extra });
const rowsFor = (ids) => ids.map((id) => row(id));
const share = (player, players, matches) => promoForPlayer({ player, players, matches, prices: PRICES })?.share ?? null;
const group = (player, players, matches) => sameDayTitulars({ player, players, matches }).map((r) => r.match.id);

test('Solo-A + Solo-B + compartido: el compartido hace promo con el Solo más temprano; el otro Solo, 5000', () => {
  const matches = [solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO), shared('c20', '20:00', CARLA)];
  const players = rowsFor(['a18', 'b19', 'c20']);
  assert.equal(share(players[0], players, matches), 4500);
  assert.equal(share(players[2], players, matches), 4500);
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
  assert.equal(amountOwed(players[1], { players, matches, prices: PRICES }), 5000);
  assert.deepEqual(group(players[2], players, matches), ['a18', 'c20']);
  assert.deepEqual(group(players[1], players, matches), ['b19']);
});

test('si el Solo de Bruno es el más temprano, el compartido se junta con ese y el de Ana queda suelto', () => {
  const matches = [solo('b17', '17:00', BRUNO), solo('a18', '18:00', ANA), shared('c20', '20:00', CARLA)];
  const players = rowsFor(['b17', 'a18', 'c20']);
  assert.deepEqual(group(players[2], players, matches), ['b17', 'c20']);
  assert.equal(share(players[0], players, matches), 4500);
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
});

test('el compartido puede ser más temprano que los dos Solo', () => {
  const matches = [shared('c17', '17:00'), solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO)];
  const players = rowsFor(['c17', 'a18', 'b19']);
  assert.deepEqual(group(players[0], players, matches), ['c17', 'a18']);
  assert.equal(share(players[0], players, matches), 4500);
  assert.equal(share(players[1], players, matches), 4500);
  assert.equal(promoForPlayer({ player: players[2], players, matches, prices: PRICES }), null);
});

test('el Solo más temprano manda aunque el compartido esté en el medio', () => {
  const matches = [solo('a17', '17:00', ANA), shared('c18', '18:00'), solo('b19', '19:00', BRUNO)];
  const players = rowsFor(['a17', 'c18', 'b19']);
  assert.deepEqual(group(players[1], players, matches), ['a17', 'c18']);
  assert.equal(promoForPlayer({ player: players[2], players, matches, prices: PRICES }), null);
});

test('dos compartidos + los dos Solo: promo de 3 con el Solo más temprano, el otro Solo suelto', () => {
  const matches = [shared('c17', '17:00'), solo('a18', '18:00', ANA), shared('c19', '19:00', BRUNO), solo('b20', '20:00', BRUNO)];
  const players = rowsFor(['c17', 'a18', 'c19', 'b20']);
  for (const i of [0, 1, 2]) {
    assert.equal(promoForPlayer({ player: players[i], players, matches, prices: PRICES }).label, 'Promo 3 partidos por $12.000');
    assert.equal(share(players[i], players, matches), 4000);
    assert.deepEqual(group(players[i], players, matches), ['c17', 'a18', 'c19']);
  }
  assert.equal(promoForPlayer({ player: players[3], players, matches, prices: PRICES }), null);
  assert.equal(amountOwed(players[3], { players, matches, prices: PRICES }), 5000);
});

test('dos compartidos + dos Solo, uno de ellos a mano y otro por el Autoservicio (sin teléfono): igual', () => {
  const matches = [shared('c17', '17:00'), solo('a18', '18:00', ANA), shared('c19', '19:00'), solo('b20', '20:00', BRUNO)];
  const players = rowsFor(['c17', 'a18', 'c19', 'b20']).map((r, i) => (i === 1 ? { ...r, phoneKey: '', hasPhone: false, selfSignup: true } : r));
  assert.deepEqual(group(players[1], players, matches), ['c17', 'a18', 'c19']);
  assert.equal(share(players[1], players, matches), 4000);
});

test('dos Solo del mismo organizador + el Solo de otro, sin compartido: los del mismo se juntan, el otro queda suelto', () => {
  const matches = [solo('a17', '17:00', ANA), solo('b18', '18:00', BRUNO), solo('a19', '19:00', ANA)];
  const players = rowsFor(['a17', 'b18', 'a19']);
  assert.deepEqual(group(players[0], players, matches), ['a17', 'a19']);
  assert.equal(share(players[0], players, matches), 4500);
  assert.equal(share(players[2], players, matches), 4500);
  // El Solo más temprano es el de Ana (17:00): el de Bruno queda suelto.
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
});

test('tres organizadores con Solo y un compartido: el compartido va con el Solo más temprano, los otros dos sueltos', () => {
  const matches = [solo('c16', '16:00', CARLA), solo('a17', '17:00', ANA), solo('b18', '18:00', BRUNO), shared('s19', '19:00')];
  const players = rowsFor(['c16', 'a17', 'b18', 's19']);
  assert.deepEqual(group(players[3], players, matches), ['c16', 's19']);
  for (const i of [1, 2]) assert.equal(promoForPlayer({ player: players[i], players, matches, prices: PRICES }), null);
});

test('invariantes: dos Solo de organizadores distintos nunca comparten grupo y el grupo es el mismo para todos sus miembros', () => {
  const pool = [
    solo('s1', '16:00', ANA), solo('s2', '17:00', BRUNO), solo('s3', '18:00', ANA), solo('s4', '19:00', CARLA),
    shared('h1', '16:30'), shared('h2', '18:30', BRUNO), shared('h3', '20:00', CARLA),
  ];
  const ownerOf = (id) => { const x = pool.find((p) => p.id === id); return x.viewers[0] === '*' ? '' : x.createdByUid; };
  for (let mask = 1; mask < 1 << pool.length; mask += 1) {
    const matches = pool.filter((_, i) => mask & (1 << i));
    const players = matches.map((x) => row(x.id));
    for (const p of players) {
      const ids = group(p, players, matches);
      assert.ok(ids.includes(p.matchId), 'el jugador está en su propio grupo');
      assert.equal(new Set(ids.map(ownerOf).filter(Boolean)).size <= 1, true, `mezcla de Solo en ${ids}`);
      for (const other of ids) {
        const q = players.find((x) => x.matchId === other);
        assert.deepEqual(group(q, players, matches), ids, 'grupo simétrico');
      }
      // Un compartido siempre hace promo si hay algún otro partido del día (con o sin Solo).
      if (!ownerOf(p.matchId) && matches.length >= 2) assert.ok(ids.length >= 2, `compartido sin pareja en ${matches.map((x) => x.id)}`);
    }
  }
});

test('v295 sin cambios: Solo+Solo de organizadores distintos, sin compartido, siguen sin promo; Solo+compartido sí', () => {
  let matches = [solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO)];
  let players = rowsFor(['a18', 'b19']);
  assert.equal(promoForPlayer({ player: players[0], players, matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
  matches = [solo('a18', '18:00', ANA), shared('c19', '19:00', BRUNO)];
  players = rowsFor(['a18', 'c19']);
  assert.equal(share(players[0], players, matches), 4500);
});

test('versión f7c-v295b; las reglas no cambian', () => {
  assert.match(sw, /const VERSION = 'f7c-v295b';/);
  assert.doesNotMatch(sw, /CACHE_REV/);
  assert.match(app, /const APP_VERSION = 'f7c-v295b';/);
  assert.match(rules, /\(playerPhoneMetaSame\(\) \|\| isPlayerCreator\(\) \|\| legacyPhoneMoveOk\(\)\)/);
});
