// v337: lista de invitados anteriores, rechazo sin tarjeta y cupo en decideSignup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { guestPickList, GUEST_PICK_TITLE, GUEST_PICK_EMPTY } from '../js/self-guests.js';
import { FirebaseStore } from '../js/store.js';

const require = createRequire(import.meta.url);
const { rejectCountPatch, decideInTransaction } = require('../functions/logic.js');
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');

test('v337: versión', () => {
  assert.match(read('sw.js'), /f7c-v340/);
  assert.match(app, /APP_VERSION = 'f7c-v340'/);
});

test('v337: la lista oculta los ya anotados y los elegidos', () => {
  assert.equal(GUEST_PICK_TITLE, 'Seleccioná uno de la lista:');
  assert.equal(GUEST_PICK_EMPTY, 'No hay más invitados para elegir');
  const book = ['Toto', 'Leo', 'Nico', 'Martín'];
  assert.deepEqual(guestPickList({ book, names: [''], index: 0, own: [{ name: 'toto' }] }), ['Leo', 'Nico', 'Martín']);
  assert.deepEqual(guestPickList({ book, names: ['Leo', ''], index: 1, own: [{ name: 'Toto' }] }), ['Nico', 'Martín']);
  assert.deepEqual(guestPickList({ book, names: ['Leo'], index: 0 }), book);
  assert.deepEqual(guestPickList({ book: ['Toto'], names: [''], own: [{ name: 'Toto' }] }), []);
  assert.deepEqual(guestPickList({ book, names: ['ma'], mode: 'type' }), ['Martín']);
  assert.deepEqual(guestPickList({ book, names: ['to'], mode: 'type', own: [{ name: 'Toto' }] }), []);
});

test('v337: la lista se ve como lista y solo mira invitados propios', () => {
  const fn = app.slice(app.indexOf('function sgSuggestHtml('), app.indexOf('function sgLabelHtml('));
  assert.ok(fn.includes('guestsOfHost(all, host)'));
  assert.ok(!fn.includes('Ya anotado'));
  assert.ok(!fn.includes('roster-hit'));
  assert.ok(!app.includes('Tus invitados anteriores'));
  assert.ok(fn.includes("if (!book.length || !match) return '';"));
  assert.match(css, /#self-list \.sg-pick-item \{[^}]*min-height: 44px/);
  assert.match(css, /html\.dark #self-list \.sg-pick/);
  assert.ok(!css.includes('.sg-form .roster-hit.taken'));
});

function fakeStore(docs) {
  const s = new FirebaseStore();
  const ops = [];
  s.db = {};
  s.actor = { uid: 'orgA', name: 'Ana', role: 'organizer' };
  s.state = {
    ...s.state,
    players: Object.entries(docs).filter(([k]) => k.startsWith('players/')).map(([k, v]) => ({ id: k.slice(8), ...v })),
    matches: Object.entries(docs).filter(([k]) => k.startsWith('matches/')).map(([k, v]) => ({ id: k.slice(8), ...v })),
    roster: [],
  };
  s.fs = {
    doc: (_d, c, id) => c + '/' + id,
    getDoc: async (ref) => ({ exists: () => !!docs[ref], data: () => docs[ref] }),
    writeBatch: () => ({ delete() {}, update() {}, set() {}, commit: async () => {} }),
    runTransaction: async (_d, fn) => {
      let wrote = false;
      return fn({
        get: async (ref) => { assert.ok(!wrote, 'lecturas antes de escrituras'); return { exists: () => !!docs[ref], data: () => docs[ref] }; },
        delete: (ref) => { wrote = true; ops.push('delete ' + ref); },
        update: (ref) => { wrote = true; ops.push('update ' + ref); },
        set: (ref) => { wrote = true; ops.push('set ' + ref); },
      });
    },
  };
  s._appendLogs = async () => {};
  s._syncConfirmGroup = async () => {};
  s.refreshDueAfterExit = async () => {};
  return { s, ops };
}

test('v337: rechazar o borrar sin tarjeta no intenta borrarla', async () => {
  const token = 'tarjetaFicticia000001';
  const base = () => ({
    'matches/m1': { date: '2099-01-01', time: '20:00', playerCount: 1 },
    'players/p1': { matchId: 'm1', name: 'Juan', selfSignup: true, tentative: true, confirmToken: token, addedByUid: 'orgA' },
  });
  for (const run of [(s) => s.rejectSelf('p1'), (s) => s.deletePlayer('p1'), (s) => s.suspendRemoveWithCredit('p1', {})]) {
    const none = fakeStore(base());
    await run(none.s);
    assert.ok(none.ops.includes('delete players/p1'));
    assert.ok(!none.ops.includes('delete confirmations/' + token));
    const some = fakeStore({ ...base(), ['confirmations/' + token]: { playerId: 'p1' } });
    await run(some.s);
    assert.ok(some.ops.includes('delete confirmations/' + token));
  }
});

test('v337: decideSignup ajusta el cupo dentro de la transacción', async () => {
  assert.deepEqual(rejectCountPatch({ playerCount: 5 }, { tentative: true }), { playerCount: 4 });
  assert.deepEqual(rejectCountPatch({ playerCount: 5, waitCount: 2 }, { waiting: true, tentative: true }), { waitCount: 1 });
  assert.equal(rejectCountPatch({ playerCount: 5 }, { waiting: true }), null);
  assert.equal(rejectCountPatch({ playerCount: 5 }, { noPlay: true }), null);
  assert.equal(rejectCountPatch({ playerCount: 0 }, {}), null);

  const docs = {
    'signupActions/t': { playerId: 'p1', uid: 'orgA', used: false, expiresAt: Date.now() + 60000 },
    'users/orgA': { name: 'Ana' },
    'players/p1': { matchId: 'm1', name: 'Juan', tentative: true },
    'matches/m1': { playerCount: 3 },
  };
  const db = { doc: (p) => p, collection: () => ({ where: () => ({ query: true }) }) };
  const run = (decision) => {
    let wrote = false;
    return decideInTransaction(db, {
      get: async (ref) => { assert.ok(!wrote); if (ref.query) return { docs: [] }; return { exists: !!docs[ref], data: () => docs[ref] }; },
      update: (ref, p) => { wrote = true; Object.assign(docs[ref], p); },
      delete: (ref) => { wrote = true; delete docs[ref]; },
    }, 'signupActions/t', decision, 1);
  };
  assert.equal((await run('rechazar')).op, 'delete');
  assert.equal(docs['matches/m1'].playerCount, 2);
  assert.equal(docs['players/p1'], undefined);
  assert.equal((await run('rechazar')).ok, false);
  assert.equal(docs['matches/m1'].playerCount, 2);

  docs['signupActions/t'] = { playerId: 'p2', uid: 'orgA', used: false, expiresAt: Date.now() + 60000 };
  docs['players/p2'] = { matchId: 'm1', name: 'Leo', tentative: false };
  assert.equal((await run('rechazar')).ok, false);
  assert.equal(docs['matches/m1'].playerCount, 2);
  docs['players/p2'].tentative = true;
  assert.equal((await run('aceptar')).op, 'confirm');
  assert.equal(docs['matches/m1'].playerCount, 2);

  const src = read('functions/index.js');
  assert.match(src, /db\.runTransaction\(\(tx\) => decideInTransaction\(/);
  assert.doesNotMatch(src, /playerCount/);
});
