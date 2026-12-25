// Tanda v317: × en avisos de recordatorio, contador «Jugadores (N)», filtro «Sin teléfono»,
// sanciones de jugadores de otro organizador + aviso al titular, y filtro «Inactivos».
// Solo nombres y teléfonos inventados (cero datos reales).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import {
  INACTIVE_OPTIONS, activeFilterCount, applyRosterFilters, cleanRosterFilters, defaultRosterFilters,
  inactiveCutoff, lastSignupWithOrganizer, rosterWithoutPhone,
} from '../js/roster-filters.js';
import {
  buildSanctionPings, canSanctionPlayer, fichaForPlayer, mySanctionPings, pingSanctionText, pingTargets,
} from '../js/sanction-pings.js';
import { bajaPreview, formatSignedPoints } from '../js/behavior.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const rules = read('firestore.rules');
const sw = read('sw.js');

function installMemoryLocalStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
  return map;
}

const GUS = { uid: 'uid-gus-inventado', name: 'Gus', role: 'admin' };
const MAR = { uid: 'uid-mar-inventado', name: 'Mar', role: 'organizer' };

// ---------- Versión ----------
test('v317: la versión es f7c-v318 en sw, páginas y app', () => {
  for (const f of ['sw.js', 'index.html', 'c/index.html', 'confirmar.html', 'autoservicio/index.html', 'js/app.js']) {
    const s = read(f);
    assert.ok(s.includes('f7c-v318'), f + ' dice v317');
    assert.ok(!s.includes('f7c-v316'), f + ' ya no dice v316');
  }
  assert.ok(sw.includes("'js/sanction-pings.js'"), 'el módulo nuevo está en el precache');
});

// ---------- 1. × en avisos de recordatorio ----------
test('v317 ítem 1: × arriba a la derecha de cada aviso de recordatorio en Próximos, guardado por uid + partido', () => {
  assert.ok(app.includes('reminderBanners(next, { dismissible: true })'), 'solo Próximos lleva la ×');
  assert.ok(app.includes('${reminderBanners([m])}'), 'el detalle del partido sigue igual');
  assert.ok(app.includes('class="remind-x" data-remind-hide='));
  assert.ok(app.includes('f7c-remind-hide:${actor().uid || ' + String.fromCharCode(39, 39) + '}:${matchId}`'), 'clave por uid + matchId');
  assert.ok(app.includes("localStorage.setItem(remindHideKey(matchId), '1')"));
  assert.ok(app.includes('.filter((m) => !(dismissible && reminderHidden(m.id)))'), 'el aviso oculto no vuelve');
  assert.match(css, /\.remind-x \{[^}]*position: absolute; top: 4px; right: 4px;/);
});

// ---------- 2. Contador en el título ----------
test('v317 ítem 2: el título «Jugadores (N)» cuenta todos los que matchean, no solo los dibujados', () => {
  assert.ok(app.includes('<h2 class="section" id="roster-title">${esc(rosterTitleText())}</h2>'));
  assert.ok(app.includes('return `Jugadores (${rosterMatches().people.length})`;'));
  const paint = app.slice(app.indexOf('function paintRosterBody()'), app.indexOf('function rosterTitleText()'));
  assert.ok(paint.includes('paintRosterTitle();'), 'se actualiza al buscar o filtrar sin redibujar la pantalla');
});

// ---------- 3. Sin teléfono ----------
test('v317 ítem 3: «Sin teléfono» debajo de Suspendidos y chip a la derecha de Duplicados', () => {
  const sheet = app.slice(app.indexOf('function rosterFiltersSheetHtml()'), app.indexOf('function openRosterFiltersSheet()'));
  assert.ok(sheet.indexOf("check('suspended', 'Suspendidos'") < sheet.indexOf("check('noPhone', 'Sin teléfono'"));
  const bar = app.slice(app.indexOf('function rosterFilterBarHtml('), app.indexOf('function paintRosterFilterBar('));
  assert.ok(bar.indexOf('id="roster-dups">Duplicados') < bar.indexOf("'roster-no-phone', 'Sin teléfono'"));
  assert.ok(app.includes("chip.id === 'roster-no-phone'"));
});

test('v317 ítem 3: filtra fichas sin WhatsApp cargado y se combina con los demás filtros', () => {
  const people = [
    { id: 'a', name: 'Aurora Inventada', phone: '5491100000001' },
    { id: 'b', name: 'Bruno Inventado', phone: '' },
    { id: 'c', name: 'Celia Inventada', phone: '', hasPhone: true, phonePrivate: true },
    { id: 'd', name: 'Dario Inventado' },
  ];
  assert.equal(rosterWithoutPhone(people[0]), false);
  assert.equal(rosterWithoutPhone(people[1]), true);
  assert.equal(rosterWithoutPhone(people[2]), false, 'un WhatsApp privado de otro organizador está cargado');
  assert.equal(rosterWithoutPhone(people[3]), true);
  const ids = (list) => list.map((p) => p.id).join(',');
  assert.equal(ids(applyRosterFilters(people, { filters: { noPhone: true } })), 'b,d');
  assert.equal(ids(applyRosterFilters(people, { filters: { noPhone: true, suspended: true }, ctx: { suspended: (p) => p.id !== 'd' } })), 'b');
  assert.equal(ids(applyRosterFilters(people, { filters: {} })), 'a,b,c,d');
  assert.equal(cleanRosterFilters({ noPhone: 'si' }).noPhone, false);
  assert.equal(activeFilterCount({ filters: { noPhone: true } }), 1);
  assert.equal(activeFilterCount({ debt: true, filters: { noPhone: true, suspended: true } }), 3);
});

// ---------- 4. Sanciones de jugadores de otro organizador ----------
const roster = [
  { id: 'f-gus', name: 'Aurora Inventada', holders: [GUS.uid] },
  { id: 'f-mar', name: 'Bruno Inventado', holders: [MAR.uid] },
  { id: 'f-ambos', name: 'Celia Inventada', holders: [GUS.uid, MAR.uid] },
  { id: 'f-vieja', name: 'Dario Inventado', createdByUid: MAR.uid },
];

test('v317 ítem 4: solo el titular de la ficha puede sancionar (sin excepción para admin)', () => {
  assert.equal(canSanctionPlayer(roster, { id: 'p1', rosterId: 'f-gus', name: 'Aurora Inventada' }, GUS), true);
  assert.equal(canSanctionPlayer(roster, { id: 'p1', rosterId: 'f-gus', name: 'Aurora Inventada' }, MAR), false);
  // Gus es admin, pero la ficha es de Mar: no sanciona.
  assert.equal(canSanctionPlayer(roster, { id: 'p2', rosterId: 'f-mar', name: 'Bruno Inventado' }, GUS), false);
  assert.equal(canSanctionPlayer(roster, { id: 'p3', rosterId: 'f-ambos', name: 'Celia Inventada' }, MAR), true);
  assert.equal(canSanctionPlayer(roster, { id: 'p4', rosterId: 'f-vieja', name: 'Dario Inventado' }, GUS), false, 'sin holders, titular es quien la creó');
  assert.equal(canSanctionPlayer(roster, { id: 'p4', rosterId: 'f-vieja', name: 'Dario Inventado' }, MAR), true);
  assert.equal(canSanctionPlayer(roster, { id: 'p5', name: 'Sin Ficha Inventado' }, MAR), true, 'sin ficha no hay titular');
  assert.equal(fichaForPlayer(roster, { id: 'x', rosterId: 'f-gus' }).id, 'f-gus');
  assert.deepEqual(pingTargets(roster[2], GUS.uid), [MAR.uid]);
  assert.ok(app.includes("${canAnnotate && !isWaiting(p) && !isNoPlay(p) && canSanctionPlayer(app.roster, p, actor()) ? `<button class=\"btn\" id=\"pm-falta\">"));
  assert.ok(!app.includes('askBajaPoints(m, p'), 'las bajas pasan por askBajaOrPing');
  assert.equal((app.match(/await askBajaOrPing\(m, p/g) || []).length, 3, 'quitar, bajar a espera y quitar «No jugó pero pagó»');
});

test('v317 ítem 4: el aviso lleva quién bajó, partido y sanción prefijada; nada si quien baja es titular', () => {
  const preview = bajaPreview({ name: 'Aurora Inventada', date: '2026-12-24', time: '21:00', now: new Date('2026-12-24T22:00:00-03:00') });
  const player = { id: 'pl-1', rosterId: 'f-gus', name: 'Aurora Inventada' };
  const match = { id: 'm-1', date: '2026-12-24', time: '21:00' };
  const pings = buildSanctionPings({ roster, player, match, actor: MAR, matchLabel: 'Jueves 24/12 · 21:00 hs', preview, now: 1000 });
  assert.equal(pings.length, 1);
  assert.equal(pings[0].id, 'f-gus_pl-1_uid-gus-inventado');
  assert.deepEqual(pings[0].data, {
    targetUid: GUS.uid, rosterId: 'f-gus', playerId: 'pl-1', playerName: 'Aurora Inventada',
    matchId: 'm-1', matchLabel: 'Jueves 24/12 · 21:00 hs', byUid: MAR.uid, byName: 'Mar',
    reason: preview.reason, points: Math.min(0, preview.points), suggestSuspend: preview.suggestSuspend === true, createdAt: 1000,
  });
  assert.ok(pings[0].data.points < 0, 'partido ya empezado: corresponde descontar');
  assert.equal(buildSanctionPings({ roster, player, match, actor: GUS, preview }).length, 0);
  const both = buildSanctionPings({ roster, player: { id: 'pl-3', rosterId: 'f-ambos', name: 'Celia Inventada' }, match, actor: { uid: 'uid-otro', name: 'Otro' }, preview });
  assert.deepEqual(both.map((x) => x.data.targetUid).sort(), [GUS.uid, MAR.uid].sort());
  assert.equal(buildSanctionPings({ roster, player: { id: 'pl-5', name: 'Sin Ficha Inventado' }, match, actor: MAR, preview }).length, 0);
  const mine = mySanctionPings([{ id: 'x', targetUid: MAR.uid }, { id: 'a', targetUid: GUS.uid, createdAt: 1 }, { id: 'b', targetUid: GUS.uid, createdAt: 5 }], GUS.uid);
  assert.deepEqual(mine.map((x) => x.id), ['b', 'a']);
  assert.equal(pingSanctionText({ points: -1, reason: 'Baja el mismo día' }, formatSignedPoints), '−1 (Baja el mismo día)');
});

test('v317 ítem 4: en modo demo el aviso llega solo al titular, y «Aplicar sanción» registra en behavior', async () => {
  installMemoryLocalStorage();
  const store = new LocalStore();
  const views = [];
  store.subscribe((v) => views.push(v));
  store.setActor(MAR);
  const ping = {
    id: 'f-gus_pl-1_' + GUS.uid,
    data: {
      targetUid: GUS.uid, rosterId: 'f-gus', playerId: 'pl-1', playerName: 'Aurora Inventada', matchId: 'm-1',
      matchLabel: 'Jueves 24/12 · 21:00 hs', byUid: MAR.uid, byName: 'Mar', reason: 'Baja el mismo día', points: -1,
      suggestSuspend: false, createdAt: 1000,
    },
  };
  await store.addSanctionPings([ping]);
  assert.equal((views.at(-1).sanctionPings || []).length, 0, 'quien bajó no ve el aviso');
  store.setActor(GUS);
  assert.equal(views.at(-1).sanctionPings.length, 1);
  assert.equal(views.at(-1).sanctionPings[0].byName, 'Mar');
  // El titular aplica la sanción prefijada y cierra el aviso.
  const rosterId = await store.addRoster({ name: 'Aurora Inventada', phone: '' }, GUS);
  await store.addBehavior(rosterId, { type: 'baja', points: -1, reason: 'Baja el mismo día', matchId: 'm-1' });
  await store.deleteSanctionPing(ping.id);
  assert.equal(views.at(-1).sanctionPings.length, 0);
  assert.ok(views.at(-1).behavior.some((row) => row.rosterId === rosterId && row.points === -1));
  // Otro organizador no puede cerrar un aviso ajeno.
  await store.addSanctionPings([]);
  const key = Object.keys(localStorage).length ? null : null;
  const db = JSON.parse(localStorage.getItem('f7c-demo-db')) || {};
  db.sanctionPings = { [ping.id]: ping.data };
  localStorage.setItem('f7c-demo-db', JSON.stringify(db));
  store.setActor(MAR);
  await assert.rejects(() => store.deleteSanctionPing(ping.id), (e) => e.code === 'permission-denied');
});

test('v317 ítem 4: la tarjeta en Próximos tiene «Aplicar sanción» y «Descartar»', () => {
  assert.ok(app.includes('${pendingSignupBlock()}${sanctionPingsHtml()}${reminderBanners(next, { dismissible: true })}'));
  assert.ok(app.includes('>Aplicar sanción</button>'));
  assert.ok(app.includes('>Descartar</button>'));
  assert.ok(app.includes("bajó a ${esc(ping.playerName || 'un jugador')} de tu lista"));
  assert.ok(app.includes('app.sanctionPings = view.sanctionPings || [];'));
  assert.ok(app.includes('app.behavior, app.sanctionPings, app.organizers'), 'un aviso nuevo redibuja Próximos');
  const apply = app.slice(app.indexOf('async function applySanctionPing('), app.indexOf('function bindSanctionPings('));
  assert.ok(apply.includes('await app.store.addBehavior(rosterId'));
  assert.ok(apply.includes('await app.store.deleteSanctionPing(ping.id)'));
});

test('v317 ítem 4: reglas de sanctionPings', () => {
  const block = rules.slice(rules.indexOf('match /sanctionPings/{pingId}'), rules.indexOf('match /rosterRedirects/{fromId}'));
  assert.ok(block.includes("allow get, list: if isActiveStaff() && resource.data.targetUid == request.auth.uid;"));
  assert.ok(block.includes('rosterHolders(request.resource.data.rosterId).hasAny([request.resource.data.targetUid])'));
  assert.ok(block.includes('!rosterHolders(request.resource.data.rosterId).hasAny([request.auth.uid])'));
  assert.ok(block.includes("allow delete: if isActiveStaff() && resource.data.targetUid == request.auth.uid;"));
  assert.ok(block.includes('allow update: if false;'));
  assert.ok(rules.includes('d.byUid == request.auth.uid'));
});

// ---------- 5. Inactivos ----------
test('v317 ítem 5: desplegable «Inactivos» justo debajo de «Nivel de juego»', () => {
  assert.deepEqual(INACTIVE_OPTIONS.map((o) => o.label), ['Cualquiera', '3 meses', '6 meses', '9 meses', '1 año']);
  const sheet = app.slice(app.indexOf('function rosterFiltersSheetHtml()'), app.indexOf('function openRosterFiltersSheet()'));
  const level = sheet.indexOf('<span>Nivel de juego</span>');
  const inactive = sheet.indexOf('<span>Inactivos</span>');
  const sort = sheet.indexOf('<span>Ordenar por</span>');
  assert.ok(level < inactive && inactive < sort);
  assert.equal(defaultRosterFilters().inactive, '');
  assert.equal(cleanRosterFilters({ inactive: '5' }).inactive, '');
  assert.equal(cleanRosterFilters({ inactive: 6 }).inactive, '6');
  assert.equal(activeFilterCount({ filters: { inactive: '9' } }), 1);
});

test('v317 ítem 5: corte de N meses (fin de mes incluido)', () => {
  assert.equal(inactiveCutoff('3', '2026-12-24'), '2026-09-24');
  assert.equal(inactiveCutoff('12', '2026-12-24'), '2025-12-24');
  assert.equal(inactiveCutoff('3', '2026-05-31'), '2026-02-28');
  assert.equal(inactiveCutoff('6', '2026-03-15'), '2025-09-15');
});

test('v317 ítem 5: última inscripción con este organizador (Se anotó con, agregó, Autoservicio con su link)', () => {
  const people = [
    { id: 'a', name: 'Aurora Inventada', phone: '5491100000011' },
    { id: 'b', name: 'Bruno Inventado' },
    { id: 'c', name: 'Celia Inventada' },
    { id: 'd', name: 'Dario Inventado' },
    { id: 'e', name: 'Elena Inventada' },
  ];
  const matches = [
    { id: 'm1', date: '2026-03-10', createdByUid: GUS.uid },
    { id: 'm2', date: '2026-11-20', createdByUid: MAR.uid },
    { id: 'm3', date: '2026-06-01', createdByUid: MAR.uid },
    { id: 'm4', date: '2026-08-08', createdByUid: GUS.uid },
  ];
  const players = [
    // Aurora: por teléfono, anotada con Gus en marzo; en noviembre con Mar (no cuenta para Gus).
    { id: 'p1', matchId: 'm1', rosterId: 'a', phone: '5491100000011', name: 'Aurora Inventada', signedUpWith: GUS.uid, signedUpWithName: 'Gus' },
    { id: 'p2', matchId: 'm2', rosterId: 'a', phone: '5491100000011', name: 'Aurora Inventada', signedUpWith: MAR.uid, signedUpWithName: 'Mar' },
    // Bruno: otro organizador cargó que se anotó con Gus.
    { id: 'p3', matchId: 'm3', rosterId: 'b', name: 'Bruno Inventado', addedByUid: MAR.uid, addedBy: 'Mar', signedUpWith: GUS.uid, signedUpWithName: 'Gus' },
    // Celia: viejo, sin «Se anotó con», agregada por Gus, en espera: igual se anotó.
    { id: 'p4', matchId: 'm4', rosterId: 'c', name: 'Celia Inventada', addedByUid: GUS.uid, addedBy: 'Gus', waiting: true },
    // Dario: Autoservicio sin organizador con el link de Gus (dueño: creador del partido).
    { id: 'p5', matchId: 'm1', rosterId: 'd', name: 'Dario Inventado', selfSignup: true, addedBy: 'Dario Inventado' },
    // Elena: solo se anotó con Mar.
    { id: 'p6', matchId: 'm2', rosterId: 'e', name: 'Elena Inventada', signedUpWith: MAR.uid, signedUpWithName: 'Mar' },
  ];
  const last = lastSignupWithOrganizer({ roster: people, players, matches, actor: GUS });
  assert.equal(last.get('a'), '2026-03-10');
  assert.equal(last.get('b'), '2026-06-01');
  assert.equal(last.get('c'), '2026-08-08');
  assert.equal(last.get('d'), '2026-03-10');
  assert.equal(last.has('e'), false);
  const lastMar = lastSignupWithOrganizer({ roster: people, players, matches, actor: MAR });
  assert.equal(lastMar.get('a'), '2026-11-20');
  assert.equal(lastMar.get('e'), '2026-11-20');
  assert.equal(lastMar.has('b'), false);
});

test('v317 ítem 5: muestra inactivos hace más de N meses y deja al final a los que nunca se anotaron', () => {
  const people = [
    { id: 'nunca1', name: 'Zulema Inventada' },
    { id: 'reciente', name: 'Aurora Inventada' },
    { id: 'viejo', name: 'Bruno Inventado' },
    { id: 'nunca2', name: 'Carla Inventada' },
    { id: 'justo', name: 'Dario Inventado' },
  ];
  const lastSignup = new Map([['reciente', '2026-11-01'], ['viejo', '2026-02-01'], ['justo', '2026-09-24']]);
  const out = applyRosterFilters(people, { filters: { inactive: '3' }, ctx: { lastSignup, today: '2026-12-24' } });
  assert.deepEqual(out.map((p) => p.id), ['viejo', 'carla'.replace('carla', 'nunca2'), 'nunca1']);
  const year = applyRosterFilters(people, { filters: { inactive: '12' }, ctx: { lastSignup, today: '2026-12-24' } });
  assert.deepEqual(year.map((p) => p.id), ['nunca2', 'nunca1'], 'hace menos de un año no entra; nunca anotados al final');
  const all = applyRosterFilters(people, { filters: {}, ctx: { lastSignup, today: '2026-12-24' } });
  assert.equal(all.length, 5);
  // Combinado con Sin teléfono.
  const combo = applyRosterFilters(people.map((p) => (p.id === 'viejo' ? { ...p, phone: '5491100000022' } : p)), { filters: { inactive: '3', noPhone: true }, ctx: { lastSignup, today: '2026-12-24' } });
  assert.deepEqual(combo.map((p) => p.id), ['nunca2', 'nunca1']);
});
