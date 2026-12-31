// v324: 2 puntos de tanda:
// 1. Ajustes › check local «Mostrar nivel de juego» (tildado por defecto, cualquier organizador):
//    destildado oculta solo el cartelito de nivel de cada jugador dentro de un partido.
// 2. Jugadores › chip «Transfiere después» a la derecha de «Con deuda»: todos los que tienen
//    transferencia pendiente en partidos donde participa el organizador con sesión (agendados,
//    no agendados e invitados), con el monto igual que «Con deuda» y detalle que abre sin errores.
// Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pendingTransferPeople } from '../js/ledger.js';
import { canAdd } from '../js/access.js';
import { rosterHeldBy } from '../js/roster.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const ledger = read('js/ledger.js');

function between(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, 'falta ' + start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(b > a, 'falta ' + end);
  return src.slice(a, b);
}

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    map,
  };
}

function loadLevelPref() {
  const src = between(app, "const SHOW_LEVEL_KEY = 'f7c-show-level';", 'function levelBadge(player) {');
  return new Function(src + '\nreturn { SHOW_LEVEL_KEY, readShowLevel, saveShowLevel };')();
}

// ---------- 1. Mostrar nivel de juego ----------
test('v324 ítem 1: por defecto (sin nada guardado) «Mostrar nivel de juego» está tildado', () => {
  const { readShowLevel } = loadLevelPref();
  assert.equal(readShowLevel(memoryStorage()), true);
  assert.equal(readShowLevel(null), true);
  const broken = { getItem() { throw new Error('privado'); } };
  assert.equal(readShowLevel(broken), true);
});

test('v324 ítem 1: se guarda en localStorage y se lee al volver a abrir', () => {
  const { SHOW_LEVEL_KEY, readShowLevel, saveShowLevel } = loadLevelPref();
  const st = memoryStorage();
  saveShowLevel(false, st);
  assert.equal(st.map.get(SHOW_LEVEL_KEY), '0');
  assert.equal(readShowLevel(st), false);
  saveShowLevel(true, st);
  assert.equal(readShowLevel(st), true);
  assert.equal(readShowLevel(memoryStorage({ [SHOW_LEVEL_KEY]: 'false' })), false);
});

test('v324 ítem 1: el check está en Ajustes para cualquier organizador (fuera de los bloques solo admin)', () => {
  const settings = between(app, 'function openSettings() {', "$('#price-form').onsubmit");
  assert.ok(settings.includes('<span>Mostrar nivel de juego</span>'), 'texto exacto');
  assert.ok(settings.includes('<input type="checkbox" id="set-show-level-on"' + '$' + '{' + "readShowLevel() ? ' checked' : ''" + '}>'), 'tildado según lo guardado (por defecto sí)');
  const at = settings.indexOf('id="set-show-level"');
  assert.ok(at > settings.indexOf('id="theme-field"'), 'después de Tema');
  assert.ok(at < settings.indexOf('id="set-sections"'));
  // Entre el cierre del bloque solo-admin de Autoservicio y el check no hay otra condición de rol.
  const adminEnd = settings.indexOf("</section>` : ''}");
  assert.ok(adminEnd > 0 && adminEnd < at, 'después del bloque admin');
  assert.ok(!settings.slice(adminEnd, at).includes('admin'), 'sin condición de admin');
  const handler = between(app, "const showLevelToggle = $('#set-show-level-on');", 'const venuesBtn');
  assert.ok(handler.includes('saveShowLevel(showLevelToggle.checked === true);'));
  assert.ok(handler.includes("viewHtml = '';") && handler.includes('render();'), 'impacta al toque');
  assert.ok(!handler.includes('admin'), 'sin restricción de rol');
});

test('v324 ítem 1: destildado solo se oculta el cartelito de nivel de cada jugador dentro del partido', () => {
  const badge = between(app, 'function levelBadge(player) {', 'function inviteClass');
  assert.ok(badge.includes("if (!readShowLevel()) return '';"));
  const uses = app.split('levelBadge(').length - 1;
  assert.equal(uses, 2, 'definición + uso en nameRow');
  assert.ok(between(app, 'function nameRow(p) {', '\n}').includes('${levelBadge(p)}'));
  const extra = between(app, 'function rosterExtraHtml(', 'function rosterRowsHtml');
  assert.ok(!extra.includes('readShowLevel'));
  assert.ok(extra.includes('data-roster-level'));
  const profile = between(app, 'function renderProfile(id) {', 'const positions');
  assert.ok(!profile.includes('readShowLevel'));
  assert.ok(!between(app, 'function renderTeams(id) {', '\nfunction ').includes('readShowLevel'));
});

// ---------- 2. Transfiere después ----------
const ORG = { uid: 'uid-org-a', name: 'OrgA' };
const matches = [
  { id: 'm1', date: '2026-12-20', time: '21:00', createdByUid: 'uid-org-a' },
  { id: 'm2', date: '2026-12-22', time: '20:00', createdByUid: 'uid-org-b', viewers: ['uid-org-b'], adders: ['uid-org-b'] },
  { id: 'm3', date: '2026-12-23', time: '22:00', createdByUid: 'uid-org-a', cancelled: true },
  { id: 'm4', date: '2026-12-27', time: '19:00', createdByUid: 'uid-org-b', viewers: ['uid-org-a', 'uid-org-b'] },
];
const roster = [
  { id: 'r-agendado', name: 'Agendado Uno', phone: '1155550101', holders: ['uid-org-a'], createdByUid: 'uid-org-a' },
  { id: 'r-ajeno', name: 'No Agendado Dos', phone: '1155550102', holders: ['uid-org-b'], createdByUid: 'uid-org-b' },
  { id: 'r-pagado', name: 'Pagado Tres', phone: '1155550103', holders: ['uid-org-a'], createdByUid: 'uid-org-a' },
];
const players = [
  { id: 'p1', matchId: 'm1', name: 'Agendado Uno', phone: '1155550101', rosterId: 'r-agendado', pendingTransfer: 3000, cash: 0 },
  { id: 'p2', matchId: 'm1', name: 'No Agendado Dos', phone: '1155550102', rosterId: 'r-ajeno', pendingTransfer: 1500 },
  { id: 'p3', matchId: 'm1', name: 'Invitado 1', invitedBy: 'p1', pendingTransfer: 2000 },
  { id: 'p4', matchId: 'm1', name: 'Sin Ficha Cuatro', pendingTransfer: 1000 },
  { id: 'p5', matchId: 'm1', name: 'Pagado Tres', phone: '1155550103', rosterId: 'r-pagado', transfer: 5000, paid: true },
  { id: 'p6', matchId: 'm1', name: 'Espera Cinco', waiting: true, pendingTransfer: 5000 },
  { id: 'p7', matchId: 'm2', name: 'Otro Partido Seis', pendingTransfer: 4000 },
  { id: 'p8', matchId: 'm3', name: 'Cancelado Siete', pendingTransfer: 4000 },
  { id: 'p9', matchId: 'm4', name: 'Compartido Ocho', pendingTransfer: 2500 },
  { id: 'p10', matchId: 'm4', name: 'Agendado Uno', phone: '1155550101', rosterId: 'r-agendado', pendingTransfer: 500 },
];
const participates = (m) => canAdd(m, ORG.uid);

test('v324 ítem 2: lista agendados, no agendados e invitados con Transfiere después en partidos del organizador', () => {
  const rows = pendingTransferPeople({ players, matches, roster, participates });
  const nameOf = (r) => r.person?.name || r.player.name;
  assert.deepEqual(rows.map(nameOf).sort(), ['Agendado Uno', 'Compartido Ocho', 'Invitado 1', 'No Agendado Dos', 'Sin Ficha Cuatro']);
  const byName = (n) => rows.find((r) => nameOf(r) === n);
  assert.equal(byName('Agendado Uno').total, 3500, 'suma los partidos de la misma persona');
  assert.equal(byName('Agendado Uno').rows.length, 2);
  assert.equal(byName('Agendado Uno').rosterId, 'r-agendado');
  assert.equal(byName('No Agendado Dos').rosterId, 'r-ajeno', 'no agendado con ficha de otro organizador');
  assert.equal(rosterHeldBy(byName('No Agendado Dos').person, ORG), false);
  assert.equal(byName('Invitado 1').rosterId, '', 'invitado sin ficha');
  assert.equal(byName('Invitado 1').total, 2000);
  assert.equal(byName('Sin Ficha Cuatro').total, 1000);
  assert.equal(byName('Compartido Ocho').total, 2500, 'partido compartido donde participa');
});

test('v324 ítem 2: no incluye pagados, espera, cancelados ni partidos donde no participa', () => {
  const rows = pendingTransferPeople({ players, matches, roster, participates });
  const all = rows.flatMap((r) => r.rows.map((x) => x.playerId));
  for (const id of ['p5', 'p6', 'p7', 'p8']) assert.ok(!all.includes(id), id + ' no debe estar');
  assert.deepEqual(pendingTransferPeople({ players: [], matches, roster }), []);
});

test('v324 ítem 2: dos invitados distintos con el mismo nombre no se mezclan', () => {
  const ps = [
    { id: 'h1', matchId: 'm1', name: 'Anfitrion A' },
    { id: 'h2', matchId: 'm1', name: 'Anfitrion B' },
    { id: 'g1', matchId: 'm1', name: 'Invitado 1', invitedBy: 'h1', pendingTransfer: 1000 },
    { id: 'g2', matchId: 'm1', name: 'Invitado 1', invitedBy: 'h2', pendingTransfer: 2000 },
  ];
  const rows = pendingTransferPeople({ players: ps, matches, roster, participates });
  assert.equal(rows.length, 2);
});

test('v324 ítem 2: chip «Transfiere después» justo a la derecha de «Con deuda», también en la ventana Filtros', () => {
  const bar = between(app, 'function rosterFilterBarHtml(', 'function paintRosterFilterBar');
  assert.ok(bar.includes("${chip('roster-debtors', 'Con deuda', debtOn)}${chip('roster-transfer-later', 'Transfiere después', transferOn)}${chip('roster-creditors', 'Con crédito', creditOn)}"));
  const sheet = between(app, 'function rosterFiltersSheetHtml()', 'function openRosterFiltersSheet');
  assert.ok(sheet.includes("${check('debt', 'Con deuda', app.rosterDebtors === true)}${check('transferLater', 'Transfiere después', app.rosterTransferLater === true)}${check('credit'"));
  assert.ok(app.includes("} else if (chip.id === 'roster-transfer-later') {"));
  assert.ok(app.includes('app.rosterTransferLater = form.transferLater?.checked === true;'));
  assert.ok(app.includes("(r.name === 'roster' && (app.rosterDebtors === true || app.rosterTransferLater === true ||"), 'carga el historial como Con deuda');
});

test('v324 ítem 2: el filtro usa los partidos donde participa el organizador y muestra el monto como Con deuda', () => {
  const rowsFn = between(app, 'function rosterTransferRows() {', 'function rosterTransferBox');
  assert.ok(rowsFn.includes('participates: (match) => canAdd(match, me.uid)'));
  assert.ok(rowsFn.includes('transferSynthetic: true'));
  const box = between(app, 'function rosterTransferBox(person) {', 'function rosterMatches');
  assert.ok(box.includes('Transfiere después: <b>${esc(formatARS(info.total))}</b>'));
  assert.ok(box.includes('class="owe-box'), 'misma caja que «Me debe»');
  const debtBox = between(app, 'function rosterDebtBox(person) {', 'function rosterQuery');
  assert.ok(debtBox.includes('class="owe-box'));
  const matchesFn = between(app, 'function rosterMatches() {', 'return { q, debtOn');
  assert.ok(matchesFn.includes('searchRoster(transferOn ? rosterTransferRows() : rosterForOrganizer(app.roster, actor()), q)'));
  assert.ok(app.includes("${app.rosterTransferLater === true ? rosterTransferBox(person) : ''}"));
});

test('v324 ítem 2: tocar un jugador (no agendado o invitado) abre el detalle sin romperse', () => {
  const click = between(app, "const open = e.target.closest('[data-roster-open]');", 'function paintRosterBody');
  assert.ok(click.includes("if (String(id).startsWith('xfer:')) {"));
  assert.ok(click.includes('void openPlayerProfile(player,'), 'sin ficha: igual que abrir desde el partido');
  assert.ok(click.includes('if (app.rosterTransferLater === true && person && !rosterHeldBy(person, actor())) app.profileViaMatchId = id;'), 'ficha no agendada: se ve el detalle');
  assert.ok(app.includes("${synthetic ? '' : `<button type=\"button\" class=\"more-btn\" data-roster-edit"), 'fila provisoria sin editar/borrar');
});

test('v324: versión f7c-v347 en sw.js, js/app.js y HTMLs', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v347';/);
  assert.match(app, /const APP_VERSION = 'f7c-v347';/);
  for (const f of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) assert.ok(read(f).includes('f7c-v347'), f);
  assert.ok(ledger.includes('export function pendingTransferPeople'));
});
