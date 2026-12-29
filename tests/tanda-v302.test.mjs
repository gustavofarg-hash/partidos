// v302: reintento de Pages (CDA-52), «(Inv. de …)» y orden en «Faltan pagar» (CDA-53), velocidad con mucho historial
// y lista que no se corre al cargar (CDA-54), monto propuesto al dividir con invitados (CDA-55) y promo en «Este mes
// jugó…» de la ficha (CDA-56). Todos los nombres y teléfonos son inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { toEpoch } from '../js/dates.js';
import { amountOwed, organizerMatchDebt, playerDebt } from '../js/ledger.js';
import { matchById, playerPromoKey, promoForPlayer } from '../js/prices.js';
import { personKey, playerMatchesPerson, rowById, rowsOfPerson, tickIndex } from '../js/roster.js';
import { phoneKey } from '../js/privacy.js';
import { monthPlayedStats } from '../js/profile.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const app = read('js/app.js');
const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const tick = () => new Promise((ok) => setTimeout(ok, 0));

/** Base grande inventada: muchos partidos (dos por día, misma gente en los dos), fichas, invitados y pagos. */
function bigData({ days = 120, people = 240 } = {}) {
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const roster = Array.from({ length: people }, (_, i) => ({ id: `r${i}`, name: `Persona ${i} Q.`, phoneKey: createHash('sha256').update(`inventado-${i}`).digest('hex') }));
  const matches = [];
  const players = [];
  let n = 0;
  const orgs = [{ uid: 'gus', name: 'Gustavo' }, { uid: 'mar', name: 'Martín' }, { uid: 'ter', name: 'Orga Tres' }];
  for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(2099, 0, 1 + d)).toISOString().slice(0, 10);
    const base = Math.floor(rnd() * people);
    for (const time of ['18:00', '19:00']) {
      const id = `${date}_${time}`;
      matches.push({ id, date, time, startsAt: toEpoch(date, time), price: 5000 });
      const used = new Set();
      for (let k = 0; k < 14; k++) {
        let idx = k < 7 ? (base + k) % people : Math.floor(rnd() * people);
        while (used.has(idx)) idx = (idx + 1) % people;
        used.add(idx);
        const who = orgs[Math.floor(rnd() * orgs.length)];
        const person = roster[idx];
        const row = { id: `p${n++}`, matchId: id, matchDate: date, name: person.name, signedUpWith: who.uid, signedUpWithName: who.name, waiting: false };
        // la mitad de las filas tiene el teléfono (hash) y la otra mitad solo la ficha (Autoservicio viejo)
        if (rnd() < 0.5) row.phoneKey = person.phoneKey;
        row.rosterId = person.id;
        if (rnd() < 0.6) Object.assign(row, { paid: true, amount: 4500, method: 'efectivo' });
        players.push(row);
        if (k === 0) players.push({ id: `p${n++}`, matchId: id, matchDate: date, name: 'Invitado 1', invitedBy: row.id, invitedByName: person.name, signedUpWith: who.uid, signedUpWithName: who.name, waiting: false });
      }
    }
  }
  return { roster, matches, players };
}

test('CDA-52: Pages reintenta publicar en la misma corrida sin volver a subir el artefacto', () => {
  const yml = read('.github/workflows/pages.yml');
  assert.equal((yml.match(/uses: actions\/upload-pages-artifact@/g) || []).length, 1, 'el sitio se sube una sola vez');
  assert.equal((yml.match(/uses: actions\/deploy-pages@v5/g) || []).length, 3, 'tres intentos de publicar');
  assert.match(yml, /id: deployment\n\s+continue-on-error: true\n\s+uses: actions\/deploy-pages@v5/);
  assert.match(yml, /id: deployment_retry\n\s+if: steps\.deployment\.outcome == 'failure'\n\s+continue-on-error: true/);
  assert.match(yml, /id: deployment_last\n\s+if: steps\.deployment\.outcome == 'failure' && steps\.deployment_retry\.outcome == 'failure'\n\s+uses:/);
  assert.match(yml, /if: steps\.deployment\.outcome == 'failure'\n\s+run: sleep \d+/);
  assert.match(yml, /url: \$\{\{ steps\.deployment\.outputs\.page_url \|\| steps\.deployment_retry\.outputs\.page_url \|\| steps\.deployment_last\.outputs\.page_url \}\}/);
  // Node 24
  assert.match(yml, /actions\/checkout@v5/);
  assert.match(yml, /actions\/configure-pages@v6/);
  assert.match(yml, /actions\/upload-pages-artifact@v5/);
  assert.doesNotMatch(yml, /deploy-pages@v4|configure-pages@v5|upload-pages-artifact@v4/);
  // sigue publicando main en la raíz y prueba en /prueba/
  assert.match(yml, /branches: \[main, prueba\]/);
  assert.match(yml, /cp _site\/prueba\/config\.prueba\.js _site\/prueba\/config\.js/);
});

test('CDA-53: «Faltan pagar» usa el nombre con «(Inv. de …)» y pone al invitado debajo de quien lo invitó', () => {
  assert.match(app, /function oweName\(player\) \{[\s\S]*?friendHostLabel\(player\)[\s\S]*?guestListedName\(plain, host\)/);
  assert.match(app, /const rows = oweRowsOrdered\(debt\.rows, m\.id\)\.map/);
  assert.match(app, /const name = player \? oweName\(player\) : row\.name;/);
  assert.match(app, /function oweRowsOrdered\(rows, matchId\) \{[\s\S]*?rootInviterId\(player, byId\)[\s\S]*?ids\.has\(id\)/);
  const css = read('styles.css');
  assert.match(css, /\.owe-list \.owe-name \{[^}]*text-overflow: ellipsis; white-space: nowrap;/);
});

test('CDA-54: la promo del día con índice da lo mismo que contarla a mano', () => {
  const { roster, matches, players } = bigData({ days: 30, people: 80 });
  const byId = new Map(matches.map((m) => [m.id, m]));
  const fichaPhone = new Map(roster.map((r) => [r.id, r.phoneKey]));
  const keyOf = (row) => row.phoneKey || fichaPhone.get(row.rosterId) || personKey(row, players);
  for (const player of players.filter((row) => !row.invitedBy).slice(0, 400)) {
    const promo = promoForPlayer({ player, players, matches, prices, roster });
    const date = byId.get(player.matchId).date;
    const same = new Set(players.filter((row) => !row.waiting && keyOf(row) === keyOf(player) && byId.get(row.matchId).date === date).map((row) => row.matchId));
    assert.equal(promo ? promo.rows.length : 1, same.size, player.id);
    if (same.size === 2) assert.equal(promo.share, 4500);
  }
  // con una copia nueva de la lista (otro índice) da exactamente lo mismo
  const copy = players.slice();
  for (const player of players.slice(0, 300)) {
    assert.deepEqual(amountOwed(player, { players: copy, matches, prices, roster }), amountOwed(player, { players, matches, prices, roster }));
    assert.equal(playerPromoKey(player, copy, roster), playerPromoKey(player, players, roster));
  }
});

test('CDA-54: rowsOfPerson es lo mismo que filtrar con playerMatchesPerson', () => {
  const { roster, players } = bigData({ days: 10, people: 40 });
  players.push({ id: 'n1', matchId: 'x', name: 'Ñandú Sin Ficha' }, { id: 'n2', matchId: 'y', name: 'ñandu sin ficha' });
  const people = [...roster.slice(0, 20), { id: 'r5', name: 'Persona 5 Q.' }, { id: '', name: 'Nandu Sin Ficha' }, { id: 'zz', name: 'Nadie', phoneKey: roster[3].phoneKey }];
  for (const person of people) {
    assert.deepEqual(rowsOfPerson(players, person).map((row) => row.id), players.filter((row) => playerMatchesPerson(row, person)).map((row) => row.id), person.name);
  }
});

test('CDA-54: el índice se tira al terminar la tarea y se rearma si la lista cambia de largo', async () => {
  const list = [{ id: 'a', v: 1 }];
  let builds = 0;
  const build = () => { builds += 1; return new Map(list.map((row) => [row.id, row])); };
  tickIndex('prueba-v302', list, build);
  tickIndex('prueba-v302', list, build);
  assert.equal(builds, 1, 'en la misma tarea se arma una vez');
  list.push({ id: 'b' });
  assert.ok(tickIndex('prueba-v302', list, build).has('b'), 'otro largo: se rearma');
  assert.equal(builds, 2);
  await tick();
  list[0] = { id: 'c' };
  assert.ok(tickIndex('prueba-v302', list, build).has('c'), 'en la tarea siguiente se rearma');
  assert.equal(builds, 3);
  // rowById: la primera fila con ese id, como find
  const rows = [{ id: 'x', n: 1 }, { id: 'x', n: 2 }];
  assert.equal(rowById(rows, 'x').n, 1);
  assert.equal(rowById(rows, 'nada'), null);
  assert.equal(matchById(undefined, 'x'), null);
  // un cambio de un pago entre tareas se ve (amountOwed no queda viejo)
  const matches = [{ id: 'm', date: '2099-03-01', time: '18:00', price: 5000 }];
  const players = [{ id: 'p', matchId: 'm', name: 'Teo Inventado', phoneKey: 'b'.repeat(64) }];
  assert.equal(amountOwed(players[0], { players, matches, prices }), 5000);
  await tick();
  players[0] = { ...players[0], paid: true, amount: 5000, method: 'efectivo' };
  assert.equal(amountOwed(players[0], { players, matches, prices }), 0);
  players.push({ id: 'q', matchId: 'm2', name: 'Teo Inventado', phoneKey: 'b'.repeat(64) });
  matches.push({ id: 'm2', date: '2099-03-01', time: '19:00', price: 5000 });
  assert.equal(amountOwed(players[1], { players, matches, prices }), 4500, 'la fila nueva entra en la promo en la misma tarea');
});

test('CDA-54: con mucho historial, «Partidos con deudores» y las fichas no tardan segundos', () => {
  const { roster, matches, players } = bigData({ days: 180, people: 360 });
  assert.ok(players.length > 5000);
  const organizer = { uid: 'gus', name: 'Gustavo' };
  let t = performance.now();
  for (const match of matches.slice(-60)) organizerMatchDebt({ match, players, roster, matches, prices, organizer });
  const debtors = performance.now() - t;
  t = performance.now();
  for (const person of roster) playerDebt({ person, players, roster, matches, prices, organizer, playedOnly: true });
  const sheet = performance.now() - t;
  // v301: ~1.800 ms y ~9.000 ms en la misma máquina; v302: decenas de ms.
  assert.ok(debtors < 600, `deudores: ${debtors.toFixed(0)} ms`);
  assert.ok(sheet < 1500, `jugadores: ${sheet.toFixed(0)} ms`);
});

test('CDA-54: el hash del teléfono se calcula una vez por número y da lo mismo', () => {
  const a = phoneKey('+54 9 11 5555-0190');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(phoneKey('+54 9 11 5555-0190'), a);
  assert.equal(phoneKey('11 5555-0190'), a);
  assert.equal(phoneKey(''), '');
});

test('CDA-54: el historial no se corre mientras cargan los jugadores', () => {
  assert.match(app, /function historyShown\(matches\) \{[\s\S]*?if \(!covered\.has\(match\.id\)\) break;[\s\S]*?dayMoneyReady\(match\.date, all, covered, settled\)\) break;/);
  assert.match(app, /if \(app\.rosterError\) return list\.filter\(\(match\) => covered\.has\(match\.id\)\);/);
  // «Cargando jugadores…» va debajo de la lista, no arriba
  const list = app.indexOf('<ul class="match-list" id="list-history">');
  const hint = app.indexOf('<p class="hint" id="hist-loading">Cargando jugadores…</p>');
  assert.ok(list > 0 && hint > list);
  // fixOverflow agrupa las filas una vez
  assert.match(app, /async function fixOverflow\(\) \{[\s\S]*?const byMatch = new Map\(\);[\s\S]*?const all = byMatch\.get\(m\.id\) \|\| \[\];/);
});

test('CDA-55: con «Dividir…», Efectivo/Transferencia vacío propone lo que falta del grupo', () => {
  assert.match(app, /const guestSplitDefault = \(input\) => \{[\s\S]*?promoForPlayer\(\{ player: person[\s\S]*?amountOwed\(person, opts\) > 0 \? realPrice\(person\) : 0[\s\S]*?field !== input[\s\S]*?return left > 0 \? left : null;/);
  assert.match(app, /if \(\(input === form\.cash \|\| input === form\.transfer \|\| input === form\.pending\) && splitBox\?\.checked && guestsOf\(m\.id, p\.id\)\.length\) return guestSplitDefault\(input\);/);
  assert.match(app, /const price = typeof amountFor === 'function' \? amountFor\(input\) : priceOfMatch\(m, livePrices\(\)\);\n\s+\/\/ v302[^\n]*\n\s+if \(price == null\) return;/);
});

test('CDA-56: «Este mes jugó…» con la parte de la promo y su cartel; los totales también', () => {
  const now = Date.parse('2099-05-20T23:00:00-03:00');
  const mk = (id, date, time) => ({ id, date, time, startsAt: toEpoch(date, time), price: 5000, venueName: 'Cancha Inventada' });
  const matches = [mk('a', '2099-05-20', '18:00'), mk('b', '2099-05-20', '19:00'), mk('c', '2099-05-10', '18:30')];
  const base = { rosterId: 'F9', name: 'Lalo Inventado', phoneKey: 'c'.repeat(64), waiting: false, signedUpWith: 'gus', signedUpWithName: 'Gus' };
  const players = [{ ...base, id: '1', matchId: 'a' }, { ...base, id: '2', matchId: 'b' }, { ...base, id: '3', matchId: 'c' }];
  const out = monthPlayedStats({ rosterId: 'F9', name: 'Lalo Inventado', phoneKey: 'c'.repeat(64), players, matches, prices, venues: [], staff: [{ uid: 'gus', name: 'Gus' }], roster: [], now });
  assert.deepEqual(out.rows.map((row) => [row.matchId, row.price, row.promo]), [
    ['b', 4500, 'Promo 2 partidos por $9.000'],
    ['a', 4500, 'Promo 2 partidos por $9.000'],
    ['c', 5000, ''],
  ]);
  assert.equal(out.rows[0].meta, 'Cancha Inventada · $4.500');
  assert.equal(out.totals[0].text, 'Con Gus: 3 partidos $14.000');
  assert.equal(out.totalText, 'Total general: 3 partidos $14.000');
  assert.match(app, /\$\{row\.promo \? `<div class="promo-badge played-promo">\$\{esc\(row\.promo\)\}<\/div>` : ''\}/);
  assert.match(app, /venues: app\.venues,\n\s+staff: [^\n]+\n\s+roster: app\.roster,\n\s+\}\);/);
});

test('versión f7c-v340; reglas y funciones sin cambios', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v340';/);
  assert.match(app, /const APP_VERSION = 'f7c-v340';/);
  for (const f of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) assert.doesNotMatch(read(f), /f7c-v301/, f);
});
