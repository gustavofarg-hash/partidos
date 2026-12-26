// Tanda v319: barras fijas de Historial y Jugadores debajo del cartel de prueba,
// Registro paginado con cursor de a 50, nombre en rojo del suspendido en su ficha,
// y nivel de juego que vuelve a «sin especificar» al dejarlo vacío.
// Solo nombres inventados (cero datos reales).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import { weekRange, LOG_PAGE } from '../js/log.js';
import { addDays } from '../js/dates.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const store = read('js/store.js');
const between = (src, start, end) => {
  const a = src.indexOf(start);
  assert.ok(a >= 0, 'falta ' + start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(b > a, 'falta ' + end);
  return src.slice(a, b);
};

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('v319: la versión es f7c-v320 en sw, páginas y app', () => {
  for (const f of ['sw.js', 'index.html', 'c/index.html', 'confirmar.html', 'autoservicio/index.html', 'js/app.js']) {
    const s = read(f);
    assert.ok(s.includes('f7c-v320'), f + ' dice v319');
    assert.ok(!s.includes('f7c-v318'), f + ' ya no dice v318');
  }
});

test('v319 ítem 1: las barras fijas de Historial y Jugadores suman el alto del cartel de prueba', () => {
  const top = /top: calc\(var\(--trial-banner-h, 0px\) \+ var\(--header-h, 64px\) \+ var\(--tabbar-h, 56px\)\);/;
  for (const sel of ['.history-stick', '.roster-stick']) {
    const a = css.indexOf(sel + ' {');
    assert.ok(a >= 0, 'falta ' + sel);
    const block = css.slice(a, css.indexOf('}', a));
    assert.match(block, /position: sticky;/);
    assert.match(block, top, sel + ' se pega debajo del cartel de prueba y del encabezado');
  }
  assert.match(css, /html\.trial \.topstack \{ top: var\(--trial-banner-h, 40px\); \}/);
  assert.ok(app.includes('<div class="history-stick" id="hist-stick">'));
  assert.ok(app.includes('<div class="roster-stick" id="roster-stick">'));
});

test('v319 ítem 2: Registro pide de a 50 con startAfter y no agranda el límite', () => {
  assert.equal(LOG_PAGE, 50);
  const fb = between(store, 'async loadOlderLog() {\n    const uid', '\n  async _appendLogs');
  assert.ok(fb.includes('startAfter(cursor)'), 'usa el cursor startAfter');
  assert.ok(fb.includes('limit(LOG_PAGE)'), 'pide una página de 50');
  assert.ok(!fb.includes('_logLimit'), 'no agranda el límite de la tanda inicial');
  assert.ok(fb.includes("where('editors', 'array-contains-any', [uid, '*'])"));
  assert.ok(fb.includes("orderBy('at', 'desc')"));
  assert.ok(!store.includes('this._logLimit = (this._logLimit || LOG_LIMIT) + LOG_LIMIT'), 'ya no relee con límite +200');
  const near = between(app, 'async function logNearEnd() {', '\nfunction renderUsers');
  assert.ok(!near.includes('setLogRange'), 'cargar más no cambia el rango (no reabre la escucha)');
  assert.ok(near.includes('res.done'));
});

test('v319 ítem 2: demo suma de a 50 registros anteriores y termina al no haber más', async () => {
  memoryStorage();
  const s = new LocalStore();
  s.actor = { uid: 'uid-inventado-gus', name: 'Gus' };
  const range = weekRange();
  s.setLogRange(range);
  const at = (iso, h = 12) => Date.parse(iso + 'T' + String(h).padStart(2, '0') + ':00:00-03:00');
  const db = JSON.parse(localStorage.getItem(s.key) || '{}');
  db.log = {};
  db.matches ||= {};
  for (let i = 0; i < 3; i++) db.log['in' + i] = { at: at(range.to, 8 + i), actorUid: 'uid-inventado-gus', section: 'partidos', editors: ['uid-inventado-gus'] };
  for (let i = 1; i <= 120; i++) {
    const day = addDays(range.from, -1 - Math.floor(i / 6));
    db.log['old' + String(i).padStart(3, '0')] = { at: at(day, i % 6), actorUid: 'uid-inventado-gus', section: i % 2 ? 'partidos' : 'pagos', editors: ['uid-inventado-gus'] };
  }
  db.log.ajeno = { at: at(addDays(range.from, -2)), actorUid: 'uid-otro-inventado', section: 'partidos', editors: ['uid-otro-inventado'] };
  localStorage.setItem(s.key, JSON.stringify(db));
  let shown = [];
  s.listeners.add((state) => { shown = state.log; });
  s._emit();
  assert.equal(shown.length, 3, 'arranca con los del rango');
  assert.deepEqual(await s.loadOlderLog(), { added: 50, done: false });
  assert.equal(shown.length, 53);
  assert.deepEqual(await s.loadOlderLog(), { added: 50, done: false });
  assert.equal(shown.length, 103);
  assert.deepEqual(await s.loadOlderLog(), { added: 20, done: true });
  assert.equal(shown.length, 123);
  assert.ok(!shown.some((row) => row.id === 'ajeno'), 'no muestra registros ajenos');
  const ids = shown.map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length, 'sin repetidos');
  for (let i = 1; i < shown.length; i++) assert.ok((shown[i - 1].at || 0) >= (shown[i].at || 0), 'orden descendente');
  assert.deepEqual(await s.loadOlderLog(), { added: 0, done: true }, 'sin más registros, termina');
  s.setLogRange({ from: addDays(range.from, -3), to: range.to });
  s._emit();
  assert.ok(shown.length < 123, 'al cambiar el rango se descartan las páginas anteriores');
});

test('v319 ítem 3: el nombre del suspendido en su ficha va en rojo por encima de html:root h2.section', () => {
  assert.ok(app.includes('<h2 class="section$' + '{fichaSuspended(person)}">$' + '{fichaName(person, person.name)}</h2>'));
  assert.match(css, /html:root h2\.section \{[^}]*color: var\(--text\);/);
  assert.match(css, /html:root h2\.section\.suspended,[^{]*\{ color: var\(--danger\); \}/);
  assert.ok(css.indexOf('html:root h2.section.suspended') > css.indexOf('html:root h2.section {'), 'la regla roja va después');
});

test('v319 ítem 4: dejar vacío el nivel de la ficha lo borra', async () => {
  const change = between(app, "levelInput.addEventListener('change', () => {", "for (const id of ['level-down', 'level-up'])");
  assert.ok(change.includes('parsed.ok && parsed.level == null && !levelPrivate'));
  assert.ok(change.includes('if (level != null) saveLevel(null);'));
  assert.equal((store.match(/if \(patch\.level == null \|\| patch\.level === ''\) clearLevel = true;/g) || []).length, 2, 'demo y firebase');
  assert.ok(store.includes('if (clearLevel) delete cur.level;'), 'demo borra el campo');
  assert.ok(store.includes('if (clearLevel) next.level = deleteField();'), 'firebase borra el campo');
  const rules = read('firestore.rules');
  assert.ok(rules.includes("(!('level' in d) || (d.level is number && d.level >= 1 && d.level <= 10))"), 'las reglas aceptan la ficha sin nivel');

  memoryStorage();
  const s = new LocalStore();
  s.setActor({ uid: 'uid-inventado-gus', name: 'Gus', role: 'admin' });
  const id = await s.addRoster({ name: 'Tito Ficticio' }, 'Gus');
  await s.patchRoster(id, { level: 6.5 });
  let raw = JSON.parse(localStorage.getItem(s.key)).roster[id];
  assert.equal(raw.level, 6.5);
  await s.patchRoster(id, { level: null });
  raw = JSON.parse(localStorage.getItem(s.key)).roster[id];
  assert.ok(!('level' in raw), 'null borra el nivel');
  await s.patchRoster(id, { level: 7 });
  await s.patchRoster(id, { level: '' });
  raw = JSON.parse(localStorage.getItem(s.key)).roster[id];
  assert.ok(!('level' in raw), 'vacío borra el nivel');
  await assert.rejects(() => s.patchRoster(id, { level: 42 }), /nivel/i, 'un nivel inválido sigue rechazado');
});
