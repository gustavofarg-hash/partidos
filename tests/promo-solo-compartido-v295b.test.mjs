// v295c: si hay al menos un partido compartido ese día, todos los partidos del jugador
// forman un solo grupo de promo (también los «Solo» de organizadores distintos).
// Solo si no hay ningún compartido, dos «Solo» de organizadores distintos no se juntan.
// Nombres inventados. Este archivo nació en v295b y ahora cubre la regla corregida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { promoForPlayer, promoOffer, sameDayTitulars } from '../js/prices.js';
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
const labelOf = (player, players, matches) => promoForPlayer({ player, players, matches, prices: PRICES })?.label ?? null;

test('Solo-A + Solo-B + compartido (cualquier orden de hora): promo 3x12000, 4000 en cada uno', () => {
  const orders = [
    [solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO), shared('c20', '20:00', CARLA)],
    [solo('b17', '17:00', BRUNO), solo('a18', '18:00', ANA), shared('c20', '20:00', CARLA)],
    [shared('c17', '17:00'), solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO)],
    [solo('a17', '17:00', ANA), shared('c18', '18:00'), solo('b19', '19:00', BRUNO)],
  ];
  for (const matches of orders) {
    const players = matches.map((x) => row(x.id));
    const ids = matches.map((x) => x.id);
    for (const p of players) {
      assert.deepEqual(group(p, players, matches), ids);
      assert.equal(labelOf(p, players, matches), 'Promo 3 partidos por $12.000');
      assert.equal(share(p, players, matches), 4000);
      assert.equal(amountOwed(p, { players, matches, prices: PRICES }), 4000);
    }
  }
});

test('Solo-A + Solo-B, sin compartido: 5000 en cada uno, sin promo', () => {
  const matches = [solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO)];
  const players = rowsFor(['a18', 'b19']);
  assert.equal(promoForPlayer({ player: players[0], players, matches, prices: PRICES }), null);
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
  assert.equal(amountOwed(players[0], { players, matches, prices: PRICES }), 5000);
  assert.equal(amountOwed(players[1], { players, matches, prices: PRICES }), 5000);
  assert.deepEqual(group(players[0], players, matches), ['a18']);
  assert.deepEqual(group(players[1], players, matches), ['b19']);
});

test('dos compartidos + los dos Solo: grupo de 4, 17.000 (promo 3 + un partido), 4.250 cada uno', () => {
  const matches = [shared('c17', '17:00'), solo('a18', '18:00', ANA), shared('c19', '19:00', BRUNO), solo('b20', '20:00', BRUNO)];
  const players = rowsFor(['c17', 'a18', 'c19', 'b20']);
  assert.equal(promoOffer(4, PRICES).total, 17000);
  for (const p of players) {
    assert.deepEqual(group(p, players, matches), ['c17', 'a18', 'c19', 'b20']);
    assert.equal(labelOf(p, players, matches), 'Promo 3 partidos por $12.000');
    assert.equal(share(p, players, matches), 4250);
  }
});

test('Autoservicio sin teléfono en un Solo, más el Solo del otro y un compartido: igual, grupo de 3', () => {
  const matches = [solo('a18', '18:00', ANA), solo('b19', '19:00', BRUNO), shared('c20', '20:00')];
  const players = rowsFor(['a18', 'b19', 'c20']).map((r, i) => (i === 0 ? { ...r, phoneKey: '', hasPhone: false, selfSignup: true } : r));
  for (const p of players) {
    assert.deepEqual(group(p, players, matches), ['a18', 'b19', 'c20']);
    assert.equal(share(p, players, matches), 4000);
  }
});

test('dos Solo del mismo organizador + el Solo de otro, sin compartido: los del mismo se juntan, el otro queda suelto', () => {
  const matches = [solo('a17', '17:00', ANA), solo('b18', '18:00', BRUNO), solo('a19', '19:00', ANA)];
  const players = rowsFor(['a17', 'b18', 'a19']);
  assert.deepEqual(group(players[0], players, matches), ['a17', 'a19']);
  assert.equal(share(players[0], players, matches), 4500);
  assert.equal(share(players[2], players, matches), 4500);
  assert.equal(promoForPlayer({ player: players[1], players, matches, prices: PRICES }), null);
  assert.equal(amountOwed(players[1], { players, matches, prices: PRICES }), 5000);
});

test('tres organizadores con Solo y un compartido: los cuatro forman un solo grupo (promo 3 + un partido)', () => {
  const matches = [solo('c16', '16:00', CARLA), solo('a17', '17:00', ANA), solo('b18', '18:00', BRUNO), shared('s19', '19:00')];
  const players = rowsFor(['c16', 'a17', 'b18', 's19']);
  const ids = ['c16', 'a17', 'b18', 's19'];
  for (const p of players) {
    assert.deepEqual(group(p, players, matches), ids);
    assert.equal(share(p, players, matches), 4250);
  }
});

test('invariantes: con un compartido, todos juntos; sin compartido, dos Solo de organizadores distintos no se mezclan; el grupo es simétrico', () => {
  const pool = [
    solo('s1', '16:00', ANA), solo('s2', '17:00', BRUNO), solo('s3', '18:00', ANA), solo('s4', '19:00', CARLA),
    shared('h1', '16:30'), shared('h2', '18:30', BRUNO), shared('h3', '20:00', CARLA),
  ];
  const ownerOf = (id) => { const x = pool.find((p) => p.id === id); return x.viewers[0] === '*' ? '' : x.createdByUid; };
  for (let mask = 1; mask < 1 << pool.length; mask += 1) {
    const matches = pool.filter((_, i) => mask & (1 << i));
    const players = matches.map((x) => row(x.id));
    const hasShared = matches.some((x) => !ownerOf(x.id));
    for (const p of players) {
      const ids = group(p, players, matches);
      assert.ok(ids.includes(p.matchId), 'el jugador está en su propio grupo');
      for (const other of ids) {
        const q = players.find((x) => x.matchId === other);
        assert.deepEqual(group(q, players, matches), ids, 'grupo simétrico');
      }
      if (hasShared) {
        assert.deepEqual([...ids].sort(), [...matches.map((x) => x.id)].sort(), 'con un compartido, todos los del día se juntan');
      } else {
        assert.equal(new Set(ids.map(ownerOf).filter(Boolean)).size <= 1, true, `mezcla de Solo sin compartido en ${ids}`);
      }
      if (!ownerOf(p.matchId) && matches.length >= 2) assert.ok(ids.length >= 2, `compartido sin pareja en ${matches.map((x) => x.id)}`);
    }
  }
});

test('v295 sin cambios: Solo+compartido sigue con promo; Solo+Solo del mismo organizador también', () => {
  let matches = [solo('a18', '18:00', ANA), shared('c19', '19:00', BRUNO)];
  let players = rowsFor(['a18', 'c19']);
  assert.equal(share(players[0], players, matches), 4500);
  matches = [solo('a18', '18:00', ANA), solo('a19', '19:00', ANA)];
  players = rowsFor(['a18', 'a19']);
  assert.equal(share(players[0], players, matches), 4500);
});

test('versión f7c-v295c; las reglas no cambian', () => {
  assert.match(sw, /const VERSION = 'f7c-v295c';/);
  assert.doesNotMatch(sw, /CACHE_REV/);
  assert.match(app, /const APP_VERSION = 'f7c-v295c';/);
  assert.match(rules, /\(playerPhoneMetaSame\(\) \|\| isPlayerCreator\(\) \|\| legacyPhoneMoveOk\(\)\)/);
  const prices = readFileSync(new URL('../js/prices.js', import.meta.url), 'utf8');
  assert.doesNotMatch(prices, /const anchor = soloOwner/);
});
