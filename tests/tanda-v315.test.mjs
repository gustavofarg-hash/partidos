// Tanda v315: «Marcar como a confirmar» en el menú principal del jugador, mensaje corto al subir
// desde la lista de espera y autocorrección de matches.playerCount al abrir un partido.
// Solo nombres inventados (cero PII).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import { promotionDayText, promotionMessage } from '../js/reminders.js';
import { playerCountRepairTarget, realSpotCount } from '../js/self-signup.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function installMemoryLocalStorage() {
  const map = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
  return () => { globalThis.localStorage = prev; };
}

// ---------- Versión ----------
test('v315: la versión es f7c-v318 en sw, páginas y app', () => {
  for (const f of ['sw.js', 'index.html', 'c/index.html', 'confirmar.html', 'autoservicio/index.html', 'js/app.js']) {
    const s = read(f);
    assert.ok(s.includes('f7c-v318'), f + ' dice v315');
    assert.ok(!s.includes('f7c-v314'), f + ' no dice v314');
  }
});

// ---------- 1. Botón «Marcar como a confirmar» ----------
test('v315: «Marcar como a confirmar» está en el menú principal, entre «Ver perfil» y «Confirmar lugar»', () => {
  const app = read('js/app.js');
  const menu = app.slice(app.indexOf('function openPlayerMenu('), app.indexOf("$('#pm-profile').onclick"));
  const profileAt = menu.indexOf('<button class="btn" id="pm-profile">Ver perfil</button>');
  const holdAt = menu.indexOf('<button class="btn" id="pm-mark-hold">Marcar como a confirmar</button>');
  const spotAt = menu.indexOf('id="pm-confirm-spot">Confirmar lugar');
  const attendanceAt = menu.indexOf('id="pm-attendance"');
  assert.ok(profileAt > 0, 'está «Ver perfil»');
  assert.ok(holdAt > profileAt, '«Marcar como a confirmar» va después de «Ver perfil»');
  assert.ok(spotAt > holdAt, '«Confirmar lugar» va después de «Marcar como a confirmar»');
  assert.ok(attendanceAt > spotAt);
  const between = menu.slice(profileAt, spotAt);
  assert.equal((between.match(/<button/g) || []).length, 3, 'entre «Ver perfil» y «Confirmar lugar» solo está el botón nuevo');
  assert.ok(menu.includes(`\${canAnnotate && canMarkHold(p) && !isForeignPendingSignup(p, actor().uid) ? '<button class="btn" id="pm-mark-hold">Marcar como a confirmar</button>' : ''}`), 'misma condición de visibilidad que en v314');
  assert.ok(app.includes("markHold.onclick = () => markPlayerHold("), 'el botón llama a markPlayerHold');
});

test('v315: la opción ya no está en los tres puntitos de arriba (al lado de compartir)', () => {
  const app = read('js/app.js');
  assert.ok(!app.includes("'mark-hold'"));
  assert.ok(!app.includes("kind === 'mark-hold'"));
  assert.ok(app.includes("${playerMoreControl('pm-more', panel, shareRosterId(p))}"));
});

// ---------- 2. Mensaje corto al subir desde la espera ----------
const NOW = new Date('2026-12-22T16:30:00-03:00'); // martes 22/12/2026 en Buenos Aires

test('v315: el día del aviso de espera dice HOY, mañana Miércoles o el Jueves 24/12', () => {
  assert.equal(promotionDayText('2026-12-22', NOW), 'HOY');
  assert.equal(promotionDayText('2026-12-23', NOW), 'mañana Miércoles');
  assert.equal(promotionDayText('2026-12-24', NOW), 'el Jueves 24/12');
  assert.equal(promotionDayText('2026-12-27', NOW), 'el Domingo 27/12');
  // Pasada la medianoche en Buenos Aires cambia «hoy» aunque en UTC ya sea otro día.
  assert.equal(promotionDayText('2026-12-23', new Date('2026-12-23T01:00:00-03:00')), 'HOY');
  assert.equal(promotionDayText('2026-12-23', new Date('2026-12-22T23:30:00-03:00')), 'mañana Miércoles');
});

test('v315: mensaje corto al subir desde la espera', () => {
  const player = { name: 'Migue Inventado' };
  const link = 'https://demo.local/c?x=1';
  const base = { player, venue: 'Cancha Norte', confirmUrl: link, now: NOW };
  assert.equal(
    promotionMessage({ ...base, match: { date: '2026-12-22', time: '18:00' } }),
    `¡Hola Migue! ¡Se hizo un lugar HOY a las 18:00! ¿Confirmás tu presencia? Respondé en este link: ${link}`,
  );
  assert.equal(
    promotionMessage({ ...base, match: { date: '2026-12-23', time: '18:00' } }),
    `¡Hola Migue! ¡Se hizo un lugar mañana Miércoles a las 18:00! ¿Confirmás tu presencia? Respondé en este link: ${link}`,
  );
  const later = promotionMessage({ ...base, match: { date: '2026-12-24', time: '18:00', perTeam: 7, toConfirm: true } });
  assert.equal(later, `¡Hola Migue! ¡Se hizo un lugar el Jueves 24/12 a las 18:00! ¿Confirmás tu presencia? Respondé en este link: ${link}`);
  assert.ok(!later.includes('fútbol'));
  assert.ok(!later.includes('Cancha'));
  assert.ok(!later.includes('hs.'));
  assert.ok(!later.includes('¿Querés que te deje anotado?'));
  assert.ok(!later.includes('(partido a confirmar)'));
});

// ---------- 3. Autocorrección de playerCount ----------
test('v315: playerCountRepairTarget detecta desfasajes y cuenta solo titulares', () => {
  const players = [
    { id: 'a', matchId: 'm1' },
    { id: 'b', matchId: 'm1', tentative: true },
    { id: 'c', matchId: 'm1', selfPending: true },
    { id: 'd', matchId: 'm1', waiting: true },
    { id: 'e', matchId: 'm1', noPlay: true },
    { id: 'f', matchId: 'm2' },
  ];
  assert.equal(realSpotCount(players, 'm1'), 3, 'titular, a confirmar y pendiente ocupan lugar; espera y no jugó no');
  assert.equal(playerCountRepairTarget({ id: 'm1', playerCount: 3 }, players), null, 'coincide: no corrige');
  assert.equal(playerCountRepairTarget({ id: 'm1', playerCount: 1 }, players), 3, 'desfasado por debajo');
  assert.equal(playerCountRepairTarget({ id: 'm1', playerCount: 5 }, players), 3, 'desfasado por arriba');
  assert.equal(playerCountRepairTarget({ id: 'm1' }, players), 3, 'sin playerCount');
  assert.equal(playerCountRepairTarget({ id: 'm3' }, players), 0);
  assert.equal(playerCountRepairTarget(null, players), null);
});

test('v315: repairPlayerCount (demo) corrige el contador desfasado y no escribe si coincide', async () => {
  const restore = installMemoryLocalStorage();
  try {
    const store = new LocalStore('test-v315-count');
    store.actor = { uid: 'org_a', name: 'Organizador A', role: 'admin' };
    const db = store._load();
    db.matches = { m1: { date: '2026-12-23', time: '19:00', viewers: ['*'], adders: ['*'], playerCount: 1 } };
    const base = { matchId: 'm1', matchDate: '2026-12-23' };
    db.players = {
      p1: { ...base, name: 'Lucas Inventado' },
      p2: { ...base, name: 'Marina Inventada', tentative: true },
      p3: { ...base, name: 'Tomás Inventado' },
      pw: { ...base, name: 'Bruno Inventado', waiting: true },
    };
    localStorage.setItem(store.key, JSON.stringify(db));
    const first = await store.repairPlayerCount('m1');
    assert.deepEqual(first, { repaired: true, count: 3 });
    assert.equal(store._load().matches.m1.playerCount, 3);
    const second = await store.repairPlayerCount('m1');
    assert.equal(second.repaired, false, 'si ya coincide no vuelve a escribir');
    assert.equal((await store.repairPlayerCount('nope')).repaired, false);
  } finally { restore(); }
});

test('v315: la app corrige playerCount solo al abrir un partido, con sesión, permiso y jugadores cargados', () => {
  const app = read('js/app.js');
  const fn = app.slice(app.indexOf('function schedulePlayerCountRepair('), app.indexOf('function renderMatch(id) {'));
  assert.ok(fn.length > 100);
  assert.ok(fn.includes('if (!app.session?.user || app.guestPlayer) return;'), 'nunca sin sesión ni en vista de jugador');
  assert.ok(fn.includes('app.playersReady !== true'), 'espera a que terminen de cargar los jugadores');
  assert.ok(fn.includes('app.fromCache === true || app.pendingWrites === true'), 'solo con datos del servidor');
  assert.ok(fn.includes('pastRosterPending(m)'), 'no corre mientras cargan los jugadores de un partido pasado');
  assert.ok(fn.includes('isAdminUser() || canAdd(m, who.uid)'), 'solo quien puede editar el partido');
  assert.ok(fn.includes('occupiesSpot(p)'), 'cuenta titulares reales');
  assert.ok(fn.includes('playerCountRepairTried.has('), 'una sola vez por desfasaje');
  assert.ok(fn.includes("current.name !== 'match'"), 'solo con el partido abierto');
  const rm = app.slice(app.indexOf('function renderMatch(id) {'));
  const call = rm.indexOf('schedulePlayerCountRepair(m);');
  const pending = rm.indexOf('if (pastRosterPending(m)) {');
  assert.ok(call > pending && pending > 0, 'se llama en renderMatch después de esperar la carga');
  assert.equal((app.match(/schedulePlayerCountRepair\(m\);/g) || []).length, 1, 'solo al abrir un partido, sin barrido general');
});

test('v315: repairPlayerCount en Firestore cuenta en el servidor y no pisa altas o bajas simultáneas', () => {
  const store = read('js/store.js');
  const fn = store.slice(store.indexOf('async repairPlayerCount(matchId) {', store.indexOf('export class FirebaseStore')));
  const body = fn.slice(0, fn.indexOf('/** v310: actualiza playerCount'));
  assert.ok(body.includes("where('matchId', '==', matchId)"));
  assert.ok(body.includes('runTransaction'));
  assert.ok(body.includes('fresh.data()?.playerCount !== matchSnap.data()?.playerCount'));
  assert.ok(body.indexOf('const matchSnap = await readDoc(matchRef);') > body.indexOf('const [star, mine] = await Promise.all(['));
});

test('v315: firestore.rules y firestore.indexes.json sin cambios respecto de v314', () => {
  const rules = read('firestore.rules');
  assert.ok(rules.includes('v314: la consulta pública de partidos compartidos'));
  assert.ok(!rules.includes('v315'));
  assert.ok(!read('firestore.indexes.json').includes('v315'));
});
