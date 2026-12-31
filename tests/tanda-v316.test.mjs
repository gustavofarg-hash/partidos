// Tanda v316: el partido que pasa a visible les sella el shareToken a los ya anotados (Autoservicio los ve)
// y la barra deslizable «Filtros» + ventana de filtros y orden en Jugadores.
// Solo nombres y datos inventados (cero PII).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FirebaseStore } from '../js/store.js';
import { shareTokenStamps } from '../js/profile.js';
import {
  HISTORIC_FROM, LEVEL_OPS, LEVEL_SCORES, SORTS, activeFilterCount, applyRosterFilters, cleanRosterFilters, defaultRosterFilters,
  levelMatches, periodLabel, periodRange, playedCountsByRoster, playedLoadRange, sortRoster, sortsByLevel, sortsByPlayed,
} from '../js/roster-filters.js';
import { toEpoch } from '../js/dates.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const sw = read('sw.js');
const DOLLAR_BRACE = '$' + '{';

function installMemoryLocalStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
}

// ---------- Versión ----------
test('v316: la versión es f7c-v353 en sw, páginas y app', () => {
  for (const f of ['sw.js', 'index.html', 'c/index.html', 'confirmar.html', 'autoservicio/index.html', 'js/app.js']) {
    const s = read(f);
    assert.ok(s.includes('f7c-v353'), f + ' dice v316');
    assert.ok(!s.includes('f7c-v315'), f + ' ya no dice v315');
  }
  assert.ok(sw.includes("'js/roster-filters.js'"), 'el módulo nuevo está en el precache');
});

// ---------- 1. shareToken al pasar a visible ----------
const KEY = 'tokenFicticioDelOrganizador0001';
const OTHER = 'tokenFicticioDeOtroOrganizador02';

test('v316: shareTokenStamps solo sella filas del partido, con ficha y sin ese token', () => {
  const match = { id: 'm1', playerVisible: true, playerKey: KEY };
  const players = [
    { id: 'a', matchId: 'm1', rosterId: 'r-a' },
    { id: 'b', matchId: 'm1', rosterId: 'r-b', shareToken: KEY },
    { id: 'c', matchId: 'm1' },
    { id: 'd', matchId: 'm2', rosterId: 'r-d' },
    { id: 'e', matchId: 'm1', rosterId: 'r-e', shareToken: '' },
    { id: 'f', matchId: 'm1', rosterId: 'r-f', shareToken: 'viejo-token-de-un-enlace-reseteado' },
    { id: 'g', matchId: 'm1', rosterId: 'r-g', selfSignup: true, shareToken: OTHER },
    { id: 'h', matchId: 'm1', rosterId: 'r-h', selfSignup: true },
  ];
  assert.deepEqual(shareTokenStamps(match, players), [
    ['a', { shareToken: KEY }], ['e', { shareToken: KEY }], ['f', { shareToken: KEY }], ['h', { shareToken: KEY }],
  ]);
  assert.deepEqual(shareTokenStamps({ ...match, playerVisible: false }, players), [], 'oculto: no hay token');
  assert.deepEqual(shareTokenStamps({ ...match, playerKey: '' }, players), [], 'sin playerKey no se sella');
  assert.deepEqual(shareTokenStamps({ ...match, playerKey: 'corto' }, players), [], 'token inválido no se sella');
  assert.deepEqual(shareTokenStamps(null, players), []);
});

function fakeFirebase({ players, matches }) {
  const docs = new Map();
  for (const m of matches) docs.set('matches/' + m.id, { ...m });
  for (const p of players) docs.set('players/' + p.id, { ...p });
  const writes = [];
  const fs = {
    doc: (_db, col, id) => ({ col, id, path: col + '/' + id }),
    collection: (_db, col) => ({ col }),
    query: (c) => c,
    where: () => ({}),
    getDocs: async () => ({ empty: false, docs: [{ id: KEY }] }),
    setDoc: async (ref, data) => { docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data }); },
    updateDoc: async (ref, data) => { docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data }); },
    writeBatch: () => {
      const ops = [];
      return {
        update: (ref, data) => { ops.push([ref, data]); },
        set: (ref, data) => { ops.push([ref, data]); },
        commit: async () => {
          for (const [ref, data] of ops) {
            writes.push([ref.path, data]);
            docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
          }
        },
      };
    },
  };
  return { docs, writes, fs };
}

function storeWith({ match, players }) {
  installMemoryLocalStorage();
  const fake = fakeFirebase({ players, matches: [match] });
  const store = new FirebaseStore();
  store.db = {};
  store.fs = fake.fs;
  store.actor = { uid: 'orgFicticio1', name: 'Organizador Ficticio', role: 'organizer' };
  store.state.matches = [{ ...match }];
  store.state.players = players.map((p) => ({ ...p }));
  return { store, fake };
}

// Lo que consulta la ficha del Autoservicio: shareToken == token y su rosterId.
const autoservicioSees = (docs, rosterId) => [...docs.entries()]
  .filter(([path, row]) => path.startsWith('players/') && row.shareToken === KEY && row.rosterId === rosterId)
  .map(([path]) => path.slice('players/'.length));

test('v316: jugador anotado con el partido oculto → al pasar a visible, updateMatch le sella el shareToken', async () => {
  const match = { id: 'mOculto1', date: '2099-12-27', time: '18:30', playerVisible: false, playerKey: '', createdByUid: 'orgFicticio1', viewers: ['orgFicticio1'], adders: ['orgFicticio1'], capacity: 14 };
  const players = [
    { id: 'pAngel', matchId: 'mOculto1', matchDate: '2099-12-27', name: 'Ángel Ficticio', rosterId: 'rAngel', waiting: false, viewers: ['orgFicticio1'], adders: ['orgFicticio1'] },
    { id: 'pSinFicha', matchId: 'mOculto1', matchDate: '2099-12-27', name: 'Invitado Ficticio', waiting: false, viewers: ['orgFicticio1'], adders: ['orgFicticio1'] },
    { id: 'pOtroPartido', matchId: 'mOtro', matchDate: '2099-12-28', name: 'Beto Ficticio', rosterId: 'rBeto', waiting: false },
  ];
  const { store, fake } = storeWith({ match, players });
  // Antes: el Autoservicio no lo ve (sin shareToken).
  assert.deepEqual(autoservicioSees(fake.docs, 'rAngel'), []);
  await store.updateMatch('mOculto1', { playerVisible: true }, 'Organizador Ficticio');
  assert.equal(fake.docs.get('matches/mOculto1').playerKey, KEY, 'el partido ya trae el token del enlace');
  assert.equal(fake.docs.get('matches/mOculto1').playerVisible, true);
  assert.equal(fake.docs.get('players/pAngel').shareToken, KEY, 'el jugador anotado oculto recibe el shareToken');
  assert.deepEqual(autoservicioSees(fake.docs, 'rAngel'), ['pAngel'], 'ahora el Autoservicio lo ve anotado');
  assert.equal(fake.docs.get('players/pSinFicha').shareToken, undefined, 'sin ficha no se toca');
  assert.equal(fake.docs.get('players/pOtroPartido').shareToken, undefined, 'otro partido no se toca');
  // Primero el partido, después los jugadores (la regla compara con el partido ya guardado).
  const order = fake.writes.map(([path]) => path.split('/')[0]);
  assert.ok(order.indexOf('matches') < order.indexOf('players'));
});

test('v316: un partido que sigue oculto no sella nada; ya sellados no se vuelven a escribir', async () => {
  const hidden = { id: 'mOculto2', date: '2099-12-27', time: '20:00', playerVisible: false, playerKey: '', createdByUid: 'orgFicticio1', capacity: 14 };
  const rows = [{ id: 'pAna', matchId: 'mOculto2', matchDate: '2099-12-27', name: 'Ana Ficticia', rosterId: 'rAna', waiting: false }];
  const a = storeWith({ match: hidden, players: rows });
  await a.store.updateMatch('mOculto2', { notes: 'Traer pelota' }, 'Organizador Ficticio');
  assert.equal(a.fake.docs.get('players/pAna').shareToken, undefined);
  assert.ok(!a.fake.writes.some(([path]) => path === 'players/pAna'));

  const visible = { id: 'mVisible1', date: '2099-12-27', time: '21:00', playerVisible: true, playerKey: KEY, createdByUid: 'orgFicticio1', capacity: 14 };
  const sealed = [{ id: 'pLuz', matchId: 'mVisible1', matchDate: '2099-12-27', name: 'Luz Ficticia', rosterId: 'rLuz', waiting: false, shareToken: KEY }];
  const b = storeWith({ match: visible, players: sealed });
  await b.store.updateMatch('mVisible1', { notes: 'Cancha 3' }, 'Organizador Ficticio');
  assert.ok(!b.fake.writes.some(([path]) => path === 'players/pLuz'), 'ya tenía el token: no hay escritura');
});

test('v316: si no se puede sellar a un jugador, el partido igual queda guardado (no corta)', async () => {
  const match = { id: 'mOculto3', date: '2099-12-27', time: '19:00', playerVisible: false, playerKey: '', createdByUid: 'orgFicticio1', capacity: 14 };
  const players = [{ id: 'pCeci', matchId: 'mOculto3', matchDate: '2099-12-27', name: 'Ceci Ficticia', rosterId: 'rCeci', waiting: false }];
  const { store, fake } = storeWith({ match, players });
  const real = fake.fs.writeBatch;
  let calls = 0;
  fake.fs.writeBatch = () => {
    const batch = real();
    calls += 1;
    if (calls === 2) batch.commit = async () => { throw Object.assign(new Error('denegado'), { code: 'permission-denied' }); };
    return batch;
  };
  const prev = console.error;
  console.error = () => {};
  try { await store.updateMatch('mOculto3', { playerVisible: true }, 'Organizador Ficticio'); } finally { console.error = prev; }
  assert.equal(fake.docs.get('matches/mOculto3').playerVisible, true);
});

test('v316: updateMatch guarda el partido, luego sella, y recién después reescribe la confirmación', () => {
  const store = read('js/store.js');
  const start = store.indexOf('  async updateMatch(id, data, who) {\n    const { doc, writeBatch } = this.fs;');
  const body = store.slice(start, store.indexOf('  async deleteMatch(id) {\n    const local'));
  const commitAt = body.indexOf('await batch.commit();');
  const stampAt = body.indexOf('shareTokenStamps(next, this.state.players)');
  const confirmAt = body.indexOf('this._writeConfirmation(player.confirmToken');
  assert.ok(commitAt > 0 && stampAt > commitAt && confirmAt > stampAt);
});

// ---------- 2. Filtros y orden ----------
const roster = [
  { id: 'r1', name: 'Zoe Ficticia', level: 9 },
  { id: 'r2', name: 'Álvaro Ficticio', level: 7 },
  { id: 'r3', name: 'Beto Ficticio', level: 7.5 },
  { id: 'r4', name: 'Carla Ficticia' },
  { id: 'r5', name: 'Dante Ficticio', level: 3 },
  { id: 'r6', name: 'Emi Ficticio', level: 10 },
  { id: 'r7', name: 'Fede Ficticio', level: 'abc' },
];
const names = (list) => list.map((p) => p.name.split(' ')[0]);

test('v316: nivel — mayor o igual, menor o igual e igual; sin nivel no entra', () => {
  assert.equal(levelMatches(7, 'gte', 7), true);
  assert.equal(levelMatches(6.9, 'gte', 7), false);
  assert.equal(levelMatches(7, 'lte', 7), true);
  assert.equal(levelMatches(7.1, 'lte', 7), false);
  assert.equal(levelMatches(7, 'eq', 7), true);
  assert.equal(levelMatches(7.5, 'eq', 7), false);
  assert.equal(levelMatches(undefined, 'gte', 1), false);
  assert.equal(levelMatches(null, 'lte', 10), false);
  assert.equal(levelMatches('', 'eq', 5), false);
  assert.equal(levelMatches(undefined, '', 5), true, 'sin condición todos pasan');
  const f = (levelOp, levelScore) => names(applyRosterFilters(roster, { filters: { levelOp, levelScore } }));
  assert.deepEqual(f('gte', 7), ['Álvaro', 'Beto', 'Emi', 'Zoe']);
  assert.deepEqual(f('lte', 7), ['Álvaro', 'Dante']);
  assert.deepEqual(f('eq', 7), ['Álvaro']);
  assert.deepEqual(f('', 7), ['Álvaro', 'Beto', 'Carla', 'Dante', 'Emi', 'Fede', 'Zoe'], 'Sin filtro trae a todos');
});

test('v316: las opciones de la ventana: condiciones, puntajes 1 a 10, cinco órdenes', () => {
  assert.deepEqual(LEVEL_OPS.map((o) => o.label), ['Sin filtro', 'Mayor o igual a', 'Menor o igual a', 'Igual a']);
  assert.deepEqual(LEVEL_SCORES, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(SORTS.map((o) => o.label), ['Alfabéticamente', 'Más partidos jugados', 'Menos partidos jugados', 'Mayor nivel de juego', 'Menor nivel de juego']);
  assert.deepEqual(cleanRosterFilters(null), defaultRosterFilters());
  assert.equal(cleanRosterFilters({ sort: 'raro', levelOp: 'x', levelScore: 99, period: 'z' }).sort, 'alpha');
  assert.equal(cleanRosterFilters({ levelOp: 'x' }).levelOp, '');
  assert.equal(cleanRosterFilters({ levelScore: 99 }).levelScore, 7);
  assert.equal(cleanRosterFilters({ from: '2026-13', to: '2026-12-01' }).from, '');
});

test('v316: ordenar por nivel: los sin nivel siempre al final y desempate alfabético', () => {
  const desc = names(sortRoster(roster, { sort: 'levelDesc' }));
  assert.deepEqual(desc, ['Emi', 'Zoe', 'Beto', 'Álvaro', 'Dante', 'Carla', 'Fede']);
  const asc = names(sortRoster(roster, { sort: 'levelAsc' }));
  assert.deepEqual(asc, ['Dante', 'Álvaro', 'Beto', 'Zoe', 'Emi', 'Carla', 'Fede']);
  const tie = [{ id: 'x2', name: 'Bruno Ficticio', level: 5 }, { id: 'x1', name: 'Ana Ficticia', level: 5 }, { id: 'x3', name: 'Cami Ficticia' }];
  assert.deepEqual(names(sortRoster(tie, { sort: 'levelDesc' })), ['Ana', 'Bruno', 'Cami']);
  assert.deepEqual(names(sortRoster(tie, { sort: 'levelAsc' })), ['Ana', 'Bruno', 'Cami']);
  assert.deepEqual(names(sortRoster(roster, { sort: 'alpha' })), ['Álvaro', 'Beto', 'Carla', 'Dante', 'Emi', 'Fede', 'Zoe'], 'alfabético sin tildes');
  assert.equal(sortsByLevel({ sort: 'levelAsc' }), true);
  assert.equal(sortsByPlayed({ sort: 'most' }), true);
  assert.equal(sortsByPlayed({ sort: 'alpha' }), false);
});

test('v316: Con deuda, Con crédito, Suspendidos, nivel, búsqueda y orden se combinan', () => {
  const debt = new Map([['r1', 500], ['r2', 0], ['r3', 1200], ['r6', 300]]);
  const credit = new Map([['r1', 100], ['r3', 50], ['r5', 10]]);
  const suspended = new Set(['r1', 'r3', 'r4']);
  const ctx = {
    debt: (p) => debt.get(p.id) || 0,
    credit: (p) => credit.get(p.id) || 0,
    suspended: (p) => suspended.has(p.id),
    played: (p) => ({ r1: 4, r3: 9, r6: 1 }[p.id] || 0),
  };
  const run = (opts) => names(applyRosterFilters(roster, { ctx, ...opts }));
  assert.deepEqual(run({ debt: true }), ['Beto', 'Emi', 'Zoe']);
  assert.deepEqual(run({ credit: true }), ['Beto', 'Dante', 'Zoe']);
  assert.deepEqual(run({ debt: true, credit: true }), ['Beto', 'Zoe']);
  assert.deepEqual(run({ filters: { suspended: true } }), ['Beto', 'Carla', 'Zoe']);
  assert.deepEqual(run({ debt: true, credit: true, filters: { suspended: true } }), ['Beto', 'Zoe']);
  assert.deepEqual(run({ debt: true, filters: { levelOp: 'gte', levelScore: 8 } }), ['Emi', 'Zoe']);
  assert.deepEqual(run({ debt: true, filters: { levelOp: 'gte', levelScore: 7, sort: 'most' } }), ['Beto', 'Zoe', 'Emi']);
  assert.deepEqual(run({ debt: true, filters: { suspended: true, levelOp: 'lte', levelScore: 9, sort: 'levelAsc' } }), ['Beto', 'Zoe']);
  assert.deepEqual(run({ filters: { levelOp: 'gte', levelScore: 10, suspended: true } }), []);
  assert.deepEqual(run({ filters: { sort: 'least' } }).slice(-2), ['Zoe', 'Beto'], 'menos partidos: los que más jugaron al final');
});

test('v316: cartel «Filtros (n)»: cuenta filtros y orden no alfabético; Duplicados no cuenta', () => {
  assert.equal(activeFilterCount({}), 0);
  assert.equal(activeFilterCount({ debt: true }), 1);
  assert.equal(activeFilterCount({ debt: true, credit: true, filters: { suspended: true, levelOp: 'eq', sort: 'most' } }), 5);
  assert.equal(activeFilterCount({ filters: { sort: 'alpha', levelOp: '' } }), 0);
  assert.equal(activeFilterCount({ filters: { sort: 'levelAsc' } }), 1);
});

// Partidos de prueba. «Hoy» = martes 22/12/2026, 16:30 (Buenos Aires).
const NOW = new Date('2026-12-22T16:30:00-03:00').getTime();
const TODAY = '2026-12-22';
const matches = [
  { id: 'mNov', date: '2026-11-10', time: '21:00' },
  { id: 'mDic1', date: '2026-12-01', time: '20:00' },
  { id: 'mDic2', date: '2026-12-15', time: '20:00' },
  { id: 'mDic3', date: '2026-12-20', time: '19:00' },
  { id: 'mHoyPasado', date: TODAY, time: '10:00' },
  { id: 'mHoyFuturo', date: TODAY, time: '21:00' },
  { id: 'mFuturo', date: '2026-12-27', time: '18:30' },
  { id: 'mCancelado', date: '2026-12-10', time: '20:00', cancelled: true },
];
const rosterP = [
  { id: 'rA', name: 'Ana Ficticia', phone: '5491100000001' },
  { id: 'rB', name: 'Bruno Ficticio', phone: '5491100000002' },
  { id: 'rC', name: 'Cami Ficticia' },
];
const row = (id, matchId, extra = {}) => ({ id, matchId, name: 'x', ...extra });
const playersP = [
  row('1', 'mNov', { rosterId: 'rA' }),
  row('2', 'mDic1', { rosterId: 'rA' }),
  row('3', 'mDic2', { rosterId: 'rA' }),
  row('4', 'mDic3', { rosterId: 'rA' }),
  row('5', 'mDic3', { rosterId: 'rA', name: 'duplicado mismo partido' }),
  row('6', 'mHoyPasado', { rosterId: 'rA' }),
  row('7', 'mHoyFuturo', { rosterId: 'rA' }),
  row('8', 'mFuturo', { rosterId: 'rA' }),
  row('9', 'mCancelado', { rosterId: 'rA' }),
  row('10', 'mDic1', { rosterId: 'rA', waiting: true }),
  row('11', 'mDic2', { rosterId: 'rB', noPlay: true }),
  row('12', 'mDic1', { rosterId: 'rB' }),
  row('13', 'mDic2', { phone: '5491100000002' }),
  row('14', 'mNov', { name: 'Cami Ficticia' }),
  row('15', 'mDic3', { name: 'Cami Ficticia', isGuest: true, invitedBy: 'x' }),
];

test('v316: partidos jugados — Histórico cuenta jugados, sin espera, «no jugó», cancelados ni futuros', () => {
  const counts = playedCountsByRoster({ roster: rosterP, players: playersP, matches, range: null, now: NOW });
  // Ana: mNov, mDic1, mDic2, mDic3 (una sola vez), mHoyPasado = 5. No: espera, hoy 21:00, futuro, cancelado.
  assert.equal(counts.get('rA'), 5);
  // Bruno: mDic1 (por ficha) + mDic2 (por teléfono); el «no jugó» no cuenta.
  assert.equal(counts.get('rB'), 2);
  // Cami (sin teléfono): por nombre solo la fila sin ficha ni teléfono: mNov (el invitado nombrado no cuenta).
  assert.equal(counts.get('rC'), 1);
});

test('v316: partidos jugados — Mes actual y Rango de fechas', () => {
  const month = periodRange({ period: 'month' }, TODAY);
  assert.deepEqual(month, { from: '2026-12-01', to: TODAY });
  const m = playedCountsByRoster({ roster: rosterP, players: playersP, matches, range: month, now: NOW });
  assert.equal(m.get('rA'), 4); // sin mNov
  assert.equal(m.get('rB'), 2);
  assert.equal(m.get('rC'), 0);
  const range = periodRange({ period: 'range', from: '2026-12-10', to: '2026-12-20' }, TODAY);
  const r = playedCountsByRoster({ roster: rosterP, players: playersP, matches, range, now: NOW });
  assert.equal(r.get('rA'), 2); // mDic2 y mDic3
  assert.equal(r.get('rB'), 1);
  assert.deepEqual(periodRange({ period: 'range', from: '2026-12-20', to: '2026-12-10' }, TODAY), { from: '2026-12-10', to: '2026-12-20' }, 'invertido se acomoda');
  assert.deepEqual(periodRange({ period: 'range', from: '2026-12-10' }, TODAY), { from: '2026-12-10', to: '2026-12-10' });
  assert.equal(periodRange({ period: 'range' }, TODAY), null);
  assert.equal(periodRange({ period: 'all' }, TODAY), null);
  assert.equal(periodLabel({ period: 'all' }), 'en total');
  assert.equal(periodLabel({ period: 'month' }), 'este mes');
  assert.equal(periodLabel({ period: 'range', from: '2026-12-10', to: '2026-12-20' }, TODAY), 'del 2026-12-10 al 2026-12-20');
});

test('v316: ordenar por partidos jugados (más / menos) con cada período', () => {
  const ctxFor = (range) => {
    const counts = playedCountsByRoster({ roster: rosterP, players: playersP, matches, range, now: NOW });
    return { played: (p) => counts.get(p.id) || 0 };
  };
  const all = ctxFor(null);
  assert.deepEqual(names(sortRoster(rosterP, { sort: 'most' }, all)), ['Ana', 'Bruno', 'Cami']);
  assert.deepEqual(names(sortRoster(rosterP, { sort: 'least' }, all)), ['Cami', 'Bruno', 'Ana']);
  const mes = ctxFor(periodRange({ period: 'month' }, TODAY));
  assert.deepEqual(names(sortRoster(rosterP, { sort: 'most' }, mes)), ['Ana', 'Bruno', 'Cami']);
  assert.deepEqual(names(sortRoster(rosterP, { sort: 'least' }, mes)), ['Cami', 'Bruno', 'Ana']);
  const rango = ctxFor({ from: '2026-11-01', to: '2026-11-30' });
  // En noviembre juegan Ana (1) y Cami (1); Bruno 0: más → empate alfabético, luego Bruno.
  assert.deepEqual(names(sortRoster(rosterP, { sort: 'most' }, rango)), ['Ana', 'Cami', 'Bruno']);
  assert.deepEqual(names(sortRoster(rosterP, { sort: 'least' }, rango)), ['Bruno', 'Ana', 'Cami']);
});

test('v316: qué hay que cargar para contar: Histórico pide todo hasta hoy; el rango, solo lo suyo', () => {
  assert.deepEqual(playedLoadRange({ period: 'all' }, TODAY), { from: HISTORIC_FROM, to: TODAY });
  assert.deepEqual(playedLoadRange({ period: 'month' }, TODAY), { from: '2026-12-01', to: TODAY });
  assert.deepEqual(playedLoadRange({ period: 'range', from: '2026-10-01', to: '2027-01-31' }, TODAY), { from: '2026-10-01', to: TODAY });
  assert.equal(playedLoadRange({ period: 'range', from: '2027-01-01', to: '2027-01-31' }, TODAY), null, 'todo en el futuro: nada que pedir');
  assert.equal(playedLoadRange({ period: 'range' }, TODAY), null);
  assert.ok(toEpoch(TODAY, '10:00') < NOW);
});

// ---------- UI (código fuente) ----------
test('v316: Jugadores tiene la barra deslizable con «Filtros», Con deuda, Con crédito, Suspendidos y Duplicados', () => {
  const bar = app.slice(app.indexOf('function rosterFilterBarHtml('), app.indexOf('/** Actualiza la barra sin volver a dibujarla'));
  const order = ['id="roster-filters-open"', "chip('roster-debtors', 'Con deuda'", "chip('roster-creditors', 'Con crédito'", "chip('roster-suspended', 'Suspendidos'", 'id="roster-dups">Duplicados</button>'].map((s) => bar.indexOf(s));
  assert.ok(order.every((at) => at > 0), 'están los cinco botones');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'en ese orden, «Filtros» primero');
  assert.ok(bar.includes(DOLLAR_BRACE + 'ICON.sliders}<span id="roster-filters-label">Filtros'));
  assert.ok(!bar.includes('Jugadores con'), 'sin la palabra «Jugadores»');
  assert.ok(!app.includes('Jugadores con deuda</button>'));
  assert.ok(!app.includes('Buscar jugadores duplicados</button>'));
  assert.ok(app.includes('<circle cx="15" cy="6" r="2.4"/>'), 'ícono de sliders con perillas');
  const render = app.slice(app.indexOf('function renderRoster() {'), app.indexOf('/* ───────── v316: barra de filtros'));
  assert.ok(render.includes(DOLLAR_BRACE + 'rosterFilterBarHtml({ debtOn, creditOn, filters })}'));
  assert.ok(render.includes("location.hash = '#/jugadores/duplicados'"), 'Duplicados abre su vista como antes');
});

test('v316: la barra es una sola fila con scroll horizontal táctil, sin cortar', () => {
  const start = css.indexOf('.roster-filterbar {');
  const block = css.slice(start, css.indexOf('}', start));
  assert.match(block, /flex-wrap: nowrap/);
  assert.match(block, /overflow-x: auto/);
  assert.match(block, /-webkit-overflow-scrolling: touch/);
  assert.match(block, /scroll-behavior: smooth/);
  assert.match(css, /\.roster-filterbar \.chip \{ flex: 0 0 auto; white-space: nowrap; \}/);
  assert.match(css, /\.chip\.on \{ background: var\(--green\)/, 'el chip activo usa el verde del tema');
});

test('v316: la ventana «Filtros» tiene todos los filtros, Ordenar por, Aplicar y Limpiar filtros', () => {
  const sheet = app.slice(app.indexOf('function rosterFiltersSheetHtml()'), app.indexOf('function openRosterFiltersSheet()'));
  for (const piece of ["check('debt', 'Con deuda'", "check('credit', 'Con crédito'", "check('suspended', 'Suspendidos'", 'Nivel de juego', 'name="levelOp"', 'name="levelScore"', 'Ordenar por', 'name="sort"', 'name="period"', 'Desde', 'Hasta', 'id="rf-clear">Limpiar filtros', 'type="submit" id="rf-apply">Aplicar']) {
    assert.ok(sheet.includes(piece), piece);
  }
  assert.ok(sheet.includes('id="rf-period-box"' + DOLLAR_BRACE + "sortsByPlayed(f) ? '' : ' hidden'}"), 'el período solo se ve al ordenar por partidos jugados');
  const open = app.slice(app.indexOf('function openRosterFiltersSheet()'), app.indexOf('function rosterFormError('));
  assert.ok(open.includes("$('#rf-level-score').hidden = !form.levelOp.value;"));
  assert.ok(open.includes('app.rosterFilters = defaultRosterFilters();'), 'Limpiar filtros vuelve todo a lo de fábrica');
  assert.ok(open.includes('ensureRosterPlayedData();'));
});

test('v316: la lista usa filtros + orden juntos, pide el historial para contar y muestra el dato en el renglón', () => {
  assert.ok(app.includes('const people = applyRosterFilters(base, {'));
  assert.ok(app.includes("suspended: (person) => fichaSuspended(person) !== '',"), 'Suspendidos = la misma marca roja de la app (suspensión vigente)');
  assert.ok(app.includes('const counts = sortsByPlayed(filters) ? rosterPlayedCounts(filters) : null;'));
  assert.ok(app.includes("(r.name === 'roster' && (app.rosterDebtors === true || app.rosterTransferLater === true || sortsByPlayed(app.rosterFilters)))) app.store.ensureData('history');"));
  assert.ok(app.includes('load.call(app.store, range.from, range.to)'), 'reusa loadStatsRange de Estadísticas');
  assert.ok(app.includes('data-roster-played="'));
  assert.ok(app.includes("'Cargando partidos jugados… el orden puede cambiar.'"));
});

test('v316: firestore.rules y firestore.indexes.json no se tocan (el sello usa la regla de update vigente)', () => {
  const rules = read('firestore.rules');
  assert.ok(rules.includes('allow update: if isActiveStaff()'));
  assert.ok(!rules.includes('v316'));
  assert.ok(!read('firestore.indexes.json').includes('v316'));
});
