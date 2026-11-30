// v281: chip «A Confirmar» + ✅❌ en ficha, lista del partido e inicio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDemoStore } from '../js/store.js';
import { isPendingHold, isSelfPending, PENDING_HOLD_LABEL, canConfirmSpot } from '../js/self-signup.js';
import { matchSignupState } from '../js/profile.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const startCss = css.indexOf('/* v281:');
const cssBlock = startCss >= 0 ? css.slice(startCss) : '';

const match = { id: 'm1', date: '2026-12-01', time: '17:00', capacity: 14 };
const person = { rosterId: 'ros-diego', name: 'Diego Molina' };

function memStore() {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-v281-test';
  store.actor = { uid: 'gus', name: 'Gustavo' };
  return store;
}

test('el chip de un pendiente es «A Confirmar»; al confirmar, «Anotado»', () => {
  assert.equal(PENDING_HOLD_LABEL, 'A Confirmar');
  const pending = {
    id: 'p1', matchId: 'm1', name: 'Diego Molina', rosterId: 'ros-diego',
    waiting: false, tentative: true, selfSignup: true,
  };
  const held = matchSignupState({ ...person, match, players: [pending] });
  assert.equal(held.state, 'pendiente');
  assert.equal(held.label, 'A Confirmar');
  assert.equal(held.existing, true);
  assert.equal(held.tentative, true);
  assert.equal(held.playerId, 'p1');
  const ok = matchSignupState({ ...person, match, players: [{ ...pending, tentative: null }] });
  assert.equal(ok.state, 'anotado');
  assert.equal(ok.label, 'Anotado');
  assert.equal(ok.tentative, false);
  const orgHold = matchSignupState({
    ...person, match,
    players: [{ ...pending, selfSignup: false, tentative: true }],
  });
  assert.equal(orgHold.state, 'pendiente');
  assert.equal(orgHold.label, 'A Confirmar');
});

test('isPendingHold cubre Autoservicio y la reserva del organizador', () => {
  assert.equal(isPendingHold({ tentative: true, selfSignup: true, waiting: false }), true);
  assert.equal(isPendingHold({ tentative: true, waiting: false }), true);
  assert.equal(isSelfPending({ tentative: true, waiting: false }), false);
  assert.equal(isPendingHold({ tentative: true, waiting: true }), false);
  assert.equal(isPendingHold({ tentative: null }), false);
  assert.equal(canConfirmSpot({ tentative: true, selfSignup: true, addedByUid: 'mar' }, 'gus'), false);
  assert.equal(canConfirmSpot({ tentative: true, addedByUid: 'mar' }, 'gus'), true);
});

test('rejectSelf saca del partido también un pendiente anotado por el organizador', async () => {
  const store = memStore();
  await store.init();
  const matchId = await store.addMatch({ date: '2026-12-08', time: '17:00', capacity: 14 }, 'Gustavo');
  const m = store._load().matches[matchId];
  const pid = await store.addPlayer(m, { name: 'Diego Molina', rosterId: 'ros-diego' }, 'Gustavo', { tentative: true });
  const before = store._load().players[pid];
  assert.equal(isPendingHold(before), true);
  assert.equal(isSelfPending(before), false);
  await store.rejectSelf(pid);
  assert.equal(store._load().players[pid], undefined);
});

test('la ficha, el partido y el inicio usan ✅❌ y preguntan lo mismo al rechazar', () => {
  assert.match(app, /const REJECT_HOLD_ASK = '¿Seguro que lo rechazás\?';/);
  assert.match(app, /async function rejectPendingSpot/);
  assert.match(app, /await askConfirm\(REJECT_HOLD_ASK\)/);
  const partidos = app.slice(app.indexOf('function partidosSection'), app.indexOf('function signupButtonLabel'));
  assert.match(partidos, /state\.tentative === true/);
  assert.match(partidos, /holdButtons\(player\)/);
  assert.doesNotMatch(partidos, /data-signup-remove.*hold|hold.*data-signup-remove/);
  assert.match(partidos, /class="\$\{chip\}"/);
  const bind = app.slice(app.indexOf('function bindPartidos'), app.indexOf('function openNoteForm'));
  assert.match(bind, /confirmPlayerPlace\(player, 'Aceptado'\)/);
  assert.match(bind, /rejectPendingSpot\(/);
  const home = app.slice(app.indexOf('function renderHome'), app.indexOf('function renderTeams'));
  assert.match(home, /return rejectPendingSpot\(player\);/);
  assert.doesNotMatch(home, /run\(app\.store\.rejectSelf/);
  assert.match(app, /function holdButtons\(/);
  assert.match(app, /confirmTag\(p, \{ buttons: !readOnly \}\)/);
  assert.doesNotMatch(app, /Confirmar lugar<\/button>`;/);
  assert.match(app, /<span class="tag hold">\$\{esc\(PENDING_HOLD_LABEL\)\}<\/span>/);
  const matchOn = app.slice(app.indexOf('const onRow = (e) => {'), app.indexOf('const noPlayAdd'));
  assert.match(matchOn, /rejectPendingSpot\(/);
  assert.match(matchOn, /confirmPlayerPlace\(player, 'Lugar confirmado'\)/);
});

test('el chip en claro y en oscuro usa html.dark, no prefers-color-scheme', () => {
  assert.match(cssBlock, /\.tag\.hold/);
  assert.match(cssBlock, /html\.dark \.tag\.hold/);
  assert.doesNotMatch(cssBlock, /@media\s*\(\s*prefers-color-scheme/);
});
