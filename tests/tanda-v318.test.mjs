// Tanda v318: barra fija en Jugadores, nombre en rojo del suspendido en su menú,
// rediseño de Historial (barra fija, modal de Filtros, importar en Ajustes solo admin),
// Caja → Jugadores sin texto, Registro sin desborde, sin texto y con más días al final.
// Solo nombres inventados (cero datos reales).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import { weekRange, LOG_DAYS } from '../js/log.js';
import { addDays } from '../js/dates.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const store = read('js/store.js');
const sw = read('sw.js');
const between = (src, start, end) => {
  const a = src.indexOf(start);
  assert.ok(a >= 0, 'falta ' + start);
  const b = src.indexOf(end, a + start.length);
  return src.slice(a, b < 0 ? undefined : b);
};

// ---------- Versión ----------
test('v318: la versión es f7c-v318 en sw, páginas y app', () => {
  for (const f of ['sw.js', 'index.html', 'c/index.html', 'confirmar.html', 'autoservicio/index.html', 'js/app.js']) {
    const s = read(f);
    assert.ok(s.includes('f7c-v318'), f + ' dice v318');
    assert.ok(!s.includes('f7c-v317'), f + ' ya no dice v317');
  }
  assert.ok(sw.includes('f7c-v318'));
});

test('v318: no cambian las reglas ni los índices de la base', () => {
  assert.ok(read('firestore.rules').includes('sanctionPings'));
});

// ---------- 1. Barra fija en Jugadores ----------
test('v318 ítem 1: buscador, «Filtros» y chips rápidos de Jugadores quedan fijos juntos', () => {
  const roster = between(app, 'function renderRoster() {', '/* ───────── v316');
  const stick = between(roster, '<div class="roster-stick" id="roster-stick">', '</div>\n    <div id="roster-body">');
  assert.ok(stick.includes('id="roster-q"'), 'el buscador está dentro del bloque fijo');
  assert.ok(stick.includes('rosterFilterBarHtml('), 'la barra de Filtros y chips está dentro del bloque fijo');
  assert.match(css, /\.roster-stick \{[^}]*position: sticky;[^}]*top: calc\(var\(--header-h, 64px\) \+ var\(--tabbar-h, 56px\)\);/);
  assert.match(css, /\.roster-stick \.roster-search \{ position: static;/);
});

// ---------- 2. Nombre en rojo ----------
test('v318 ítem 2: en el menú del jugador, el nombre de arriba va en rojo si está suspendido', () => {
  const menu = between(app, 'function openPlayerMenu(m, p) {', '\nfunction ');
  assert.ok(menu.includes('<h3 class="${suspendedClass(p).trim()}">${suspendedName(p, shownName(p))}</h3>'));
  assert.match(css, /\.sheet h3\.suspended,/);
  assert.match(css, /\.suspended \{ color: var\(--danger\); \}/);
});

// ---------- 3. Historial ----------
test('v318 ítem 3: Historial sin los textos, con barra fija «Filtros» + chip «Partidos con deudores»', () => {
  const hist = between(app, 'function renderHistory() {', 'function historyFiltersSheetHtml() {');
  assert.ok(!app.includes('Por defecto muestra los últimos 30 partidos'));
  assert.ok(!hist.includes('Partidos pasados, los más recientes primero.'));
  assert.ok(hist.includes('id="hist-stick"'));
  assert.ok(hist.includes('id="hist-filters-open"'));
  assert.ok(hist.includes('ICON.sliders'));
  assert.ok(hist.includes('Filtros' + String.fromCharCode(39) + ' + (filterCount ?'));
  assert.ok(hist.includes('id="hist-quick"'));
  assert.ok(hist.includes('id="hist-debtors"'));
  assert.ok(!hist.includes('id="btn-hist-import"'), 'el botón de importar ya no está en Historial');
  assert.ok(!hist.includes('id="hist-venues"'), 'las sedes pasaron al modal');
  assert.ok(!hist.includes('id="hist-day"'), 'las fechas pasaron al modal');
  assert.match(css, /\.history-stick \{[^}]*position: sticky;/);
  assert.match(css, /\.history-quick \{[^}]*overflow-x: auto;/);
});

test('v318 ítem 3: el modal de Filtros de Historial tiene Una fecha, Desde, Hasta y Sede, con Aplicar y Limpiar filtros', () => {
  const modal = between(app, 'function historyFiltersSheetHtml() {', 'function openHistoryFiltersSheet() {');
  for (const label of ['Una fecha', 'Desde', 'Hasta', 'Sede']) assert.ok(modal.includes('<span>' + label + '</span>'), label);
  assert.ok(modal.includes('id="hist-venues"'));
  assert.ok(modal.includes('Limpiar filtros'));
  assert.ok(modal.includes('>Aplicar</button>'));
  const open = between(app, 'function openHistoryFiltersSheet() {', 'function detailPlaceLine(m) {');
  assert.ok(open.includes('app.store.setHistoryFilter(next)'));
  assert.ok(open.includes('app.historyVenues = draft'));
  assert.ok(open.includes('app.historyVenues = null'));
});

test('v318 ítem 3: «Importar partidos desde texto» está en Ajustes y solo lo ve el admin', () => {
  const settings = between(app, 'function openSettings() {', '\nfunction ');
  assert.ok(settings.includes("${app.role === 'admin' ? '<button type=\"button\" class=\"btn\" id=\"set-hist-import\">Importar partidos desde texto</button>' : ''}"));
  assert.ok(settings.includes("if (histImportBtn) histImportBtn.onclick = () => { if (app.role === 'admin') openHistoryImport(); };"));
  assert.equal((app.match(/id="btn-hist-import"/g) || []).length, 0);
});

// ---------- 4. Caja → Jugadores ----------
test('v318 ítem 4: Caja → Jugadores ya no muestra «Buscá por nombre o teléfono.»', () => {
  assert.ok(!app.includes('Buscá por nombre o teléfono.'));
  assert.ok(app.includes('id="stats-q"'), 'el buscador sigue');
});

// ---------- 5. Registro sin desborde ----------
test('v318 ítem 5: Desde, Hasta y Ver de Registro entran en el ancho del teléfono; igual las fechas del modal de Historial', () => {
  assert.match(css, /\.log-range \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\); min-width: 0; max-width: 100%; \}/);
  assert.match(css, /\.log-range \.field \{ min-width: 0; max-width: 100%; \}/);
  assert.match(css, /\.log-range input\[type="date"\] \{ width: 100%; min-width: 0; max-width: 100%; box-sizing: border-box; \}/);
  assert.match(css, /\.history-filter \.row > \.field \{ flex: 1 1 0; min-width: 0; \}/);
  assert.match(css, /\.history-filter input\[type="date"\] \{ width: 100%; min-width: 0; max-width: 100%; box-sizing: border-box; \}/);
});

// ---------- 6. Registro: sin texto y más días al final ----------
test('v318 ítem 6: Registro sin el texto de los 20 días y con carga automática al llegar al final', () => {
  assert.ok(!app.includes('Últimos 20 días, hasta hoy'));
  const reg = between(app, 'function renderRegistro(r) {', 'function logOlderDone(section) {');
  assert.ok(reg.includes('id="log-more"'));
  assert.ok(reg.includes('logNearEnd()'));
  assert.ok(reg.includes('app.logOlderDone = {};'), '«Ver» vuelve a permitir cargar más días');
  const near = between(app, 'async function logNearEnd() {', '\nfunction renderUsers');
  assert.ok(near.includes('app.store.loadOlderLog(range, section)'));
  assert.ok(near.includes('remain >= 800'));
  assert.equal((store.match(/async loadOlderLog\(range, section\)/g) || []).length, 2, 'demo y firebase');
});

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('v318 ítem 6: loadOlderLog (demo) retrocede de a 20 días y termina cuando no hay registros anteriores', async () => {
  memoryStorage();
  const s = new LocalStore();
  s.actor = { uid: 'uid-inventado-gus', name: 'Gus' };
  const range = weekRange();
  const at = (iso) => Date.parse(iso + 'T12:00:00-03:00');
  const db = JSON.parse(localStorage.getItem(s.key) || '{}');
  db.log = {
    a: { at: at(addDays(range.from, -5)), actorUid: 'uid-inventado-gus', section: 'partidos', editors: ['uid-inventado-gus'] },
    b: { at: at(addDays(range.from, -50)), actorUid: 'uid-inventado-gus', section: 'partidos', editors: ['uid-inventado-gus'] },
    c: { at: at(addDays(range.from, -2)), actorUid: 'uid-inventado-gus', section: 'pagos', editors: ['uid-inventado-gus'] },
    d: { at: at(addDays(range.from, -3)), actorUid: 'uid-otro-inventado', section: 'partidos', editors: ['uid-otro-inventado'] },
  };
  db.matches ||= {};
  localStorage.setItem(s.key, JSON.stringify(db));
  assert.equal(LOG_DAYS, 20);
  const next = await s.loadOlderLog(range, 'partidos');
  assert.equal(next, addDays(range.from, -20), 'hay uno 5 días antes: retrocede 20');
  const far = await s.loadOlderLog({ from: next, to: range.to }, 'partidos');
  assert.equal(far, addDays(range.from, -50), 'el siguiente está más lejos: salta a su día');
  assert.equal(await s.loadOlderLog({ from: far, to: range.to }, 'partidos'), null, 'no hay más anteriores');
  assert.equal(await s.loadOlderLog(range, 'pagos'), addDays(range.from, -20), 'Pagos mira solo su sección');
  assert.equal(await s.loadOlderLog({ from: addDays(range.from, -20), to: range.to }, 'pagos'), null);
});
