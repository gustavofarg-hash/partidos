// v325: en Historial, con «Partidos con deudores» marcado, aparecían y desaparecían un par de veces
// «Cargando jugadores…» y el botón «Cargar más». Con el filtro activo ya no se muestran, y las páginas
// siguientes se siguen trayendo solas para no perder partidos con deudores más viejos.
// Sin el filtro, el Historial sigue igual. Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');

function between(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, 'falta ' + start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(b > a, 'falta ' + end);
  return src.slice(a, b);
}

const history = [
  { id: 'p1', date: '2099-05-10', venueName: 'Cancha Inventada' },
  { id: 'p2', date: '2099-05-09', venueName: 'Cancha Inventada' },
  { id: 'p3', date: '2099-05-08', venueName: 'Cancha Inventada' },
];

/** Arma renderHistory + historyNearEnd reales con el resto simulado. */
function harness(state) {
  const src = between(app, 'function historyNearEnd() {', 'function pastRosterPending(match) {')
    + '\n' + between(app, 'function renderHistory() {', '/** v318: modal «Filtros» de Historial');
  const out = { html: '', loads: 0, frames: [] };
  const appState = {
    history,
    historyFilter: null,
    historyMeta: {},
    historyDebtors: false,
    historyHasMore: true,
    historyLoading: false,
    historyError: '',
    historyReady: true,
    players: [],
    roster: [],
    store: { mode: 'firebase', loadMoreHistory: () => { out.loads += 1; } },
    ...state,
  };
  const shownCount = state.shownCount ?? history.length;
  const debtIds = new Set(state.debtIds ?? ['p2']);
  const deps = {
    app: appState,
    filterHistoryByVenues: (list) => list,
    historyVenueState: () => ({ all: true, selected: [], options: [] }),
    historyShown: (list) => list.slice(0, shownCount),
    knownMatches: () => history,
    actor: () => ({ uid: 'org-inventado', name: 'Organizador Inventado' }),
    livePrices: () => ({}),
    rosterGate: () => ({}),
    organizerMatchDebt: ({ match }) => ({ total: debtIds.has(match.id) ? 5000 : 0 }),
    historyWithCompensation: (list) => list.map((m) => '<li data-match="' + m.id + '">' + m.id + '</li>').join(''),
    loadingHtml: (id) => '<div id="' + id + '"></div>',
    esc: (s) => String(s ?? ''),
    replaceView: (html) => { out.html = html; return true; },
    $: () => ({}),
    bindCompensation: () => {},
    openHistoryFiltersSheet: () => {},
    route: () => ({ name: 'history' }),
    requestAnimationFrame: (fn) => { out.frames.push(fn); },
    window: { addEventListener: () => {} },
    document: { scrollingElement: { scrollHeight: 5000, scrollTop: 0, clientHeight: 800 } },
    ICON: { sliders: '' },
  };
  const names = Object.keys(deps);
  const fn = new Function(...names, src + '\nreturn { renderHistory, historyNearEnd };')(...names.map((n) => deps[n]));
  return { ...fn, out, appState };
}

const hasLoading = (html) => html.includes('id="hist-loading"');
const hasMore = (html) => html.includes('id="hist-more"');

test('v325: con «Partidos con deudores», mientras cargan jugadores de otros partidos no aparece «Cargando jugadores…»', () => {
  const h = harness({ historyDebtors: true, shownCount: 2 });
  h.renderHistory();
  assert.ok(h.out.html.includes('data-match="p2"'), 'muestra el partido con deudores');
  assert.ok(!h.out.html.includes('data-match="p1"'));
  assert.equal(hasLoading(h.out.html), false);
  assert.equal(hasMore(h.out.html), false);
});

test('v325: con «Partidos con deudores» no aparece el botón «Cargar más» aunque queden páginas', () => {
  for (const extra of [{}, { historyLoading: true }, { shownCount: 2 }]) {
    const h = harness({ historyDebtors: true, historyHasMore: true, ...extra });
    h.renderHistory();
    assert.equal(hasMore(h.out.html), false, JSON.stringify(extra));
    assert.equal(hasLoading(h.out.html), false, JSON.stringify(extra));
    assert.ok(h.out.html.includes('data-match="p2"'));
  }
});

test('v325: con «Partidos con deudores» y todavía sin deudores encontrados, no dice «Nada en ese filtro.» mientras falta cargar', () => {
  const pending = harness({ historyDebtors: true, debtIds: [], historyHasMore: true });
  pending.renderHistory();
  assert.ok(!pending.out.html.includes('Nada en ese filtro.'));
  assert.equal(hasLoading(pending.out.html), false);
  assert.equal(hasMore(pending.out.html), false);
  const done = harness({ historyDebtors: true, debtIds: [], historyHasMore: false });
  done.renderHistory();
  assert.ok(done.out.html.includes('Nada en ese filtro.'), 'terminada la carga, sí avisa que no hay');
});

test('v325: con «Partidos con deudores» las páginas siguientes se traen solas aunque la lista sea larga', () => {
  const h = harness({ historyDebtors: true });
  h.historyNearEnd();
  assert.equal(h.out.loads, 1);
  const failed = harness({ historyDebtors: true, historyError: 'No se pudieron cargar más partidos.' });
  failed.historyNearEnd();
  assert.equal(failed.out.loads, 0, 'si falló, no reintenta en loop');
  const waiting = harness({ historyDebtors: true, rosterWatch: ['2099-05-08'], rosterCovered: ['p1'] });
  waiting.historyNearEnd();
  assert.equal(waiting.out.loads, 0, 'espera a que lleguen los jugadores, como antes');
});

test('v325: sin el filtro, el Historial sigue mostrando «Cargando jugadores…» y «Cargar más» como antes', () => {
  const loading = harness({ historyDebtors: false, shownCount: 2 });
  loading.renderHistory();
  assert.equal(hasLoading(loading.out.html), true);
  assert.equal(hasMore(loading.out.html), true);
  const more = harness({ historyDebtors: false });
  more.renderHistory();
  assert.equal(hasLoading(more.out.html), false);
  assert.equal(hasMore(more.out.html), true);
  // lejos del final no carga solo; cerca del final sí
  more.historyNearEnd();
  assert.equal(more.out.loads, 0);
  more.appState.historyHasMore = true;
});

test('v325: versión f7c-v348 en sw.js, js/app.js y HTMLs', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v348';/);
  assert.match(app, /const APP_VERSION = 'f7c-v348';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v348/, page);
  }
});
