// v293: Autoservicio con partidos de otro organizador. Nombres inventados: los organizadores
// son Ana y Bruno; sus jugadores, Tomás (de Ana) y Rita (de Bruno).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canConfirmSpot, guestMatchForOrganizer, isForeignPendingSignup, organizerCanAddToMatch, pendingSelfSignups,
  rosterBelongsToOrganizer, selfJoinDenial, selfSignupRows, MATCH_NOT_OPEN_TEXT, ROSTER_NOT_OF_ORGANIZER_TEXT, SIGNUP_DENIED_TEXT,
} from '../js/self-signup.js';
import { createDemoStore } from '../js/store.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');

const ANA = 'anaUidFicticia123';
const BRUNO = 'brunoUidFicticio12';
const NOW = Date.parse('2099-03-01T12:00:00-03:00');
const match = (id, by, adders, extra = {}) => ({ id, date: '2099-03-02', time: '19:00', capacity: 14, createdByUid: by, viewers: ['*'], adders, playerCount: 0, playerVisible: true, ...extra });
const TOMAS = { id: 'RosterTomasAbcdef0001', name: 'Tomás Ejemplo', holders: [ANA] };
const RITA = { id: 'RosterRitaAbcdefg0003', name: 'Rita Muestra', holders: [BRUNO] };

test('organizerCanAddToMatch: creador, adders o *; nadie más', () => {
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, [BRUNO]), BRUNO), true);
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, [BRUNO]), ANA), false);
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, [BRUNO, ANA]), ANA), true);
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, ['*']), ANA), true);
  // El creador anota siempre, aunque no figure en adders.
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, [ANA]), BRUNO), true);
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, []), ANA), false);
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, undefined), ANA), false);
  assert.equal(organizerCanAddToMatch(match('m1', BRUNO, ['*']), ''), false);
  assert.equal(organizerCanAddToMatch(null, ANA), false);
});

test('el enlace de Ana muestra el partido de Bruno solo si Ana puede anotar ahí', () => {
  const open = match('m-open', BRUNO, ['*']);
  const both = match('m-both', BRUNO, [BRUNO, ANA]);
  const only = match('m-only', BRUNO, [BRUNO]);
  const mine = match('m-mine', ANA, [ANA]);
  assert.equal(guestMatchForOrganizer(open, { uid: ANA }), true);
  assert.equal(guestMatchForOrganizer(both, { uid: ANA }), true);
  // Compartido para verlo (viewers *) pero Ana no puede anotar: no entra en su enlace.
  assert.equal(guestMatchForOrganizer(only, { uid: ANA }), false);
  assert.equal(guestMatchForOrganizer(mine, { uid: ANA }), true);
  // Cancelado y oculto a jugadores siguen sin verse.
  assert.equal(guestMatchForOrganizer(match('c', BRUNO, ['*'], { cancelled: true }), { uid: ANA }), false);
  assert.equal(guestMatchForOrganizer(match('h', BRUNO, ['*'], { playerVisible: false }), { uid: ANA }), false);
  assert.equal(guestMatchForOrganizer(open, { uid: '' }), false);
});

test('el caso inverso: el enlace de Bruno muestra los partidos de Ana que lo dejan anotar', () => {
  assert.equal(guestMatchForOrganizer(match('a-open', ANA, ['*']), { uid: BRUNO }), true);
  assert.equal(guestMatchForOrganizer(match('a-only', ANA, [ANA]), { uid: BRUNO }), false);
  assert.equal(guestMatchForOrganizer(match('a-both', ANA, [ANA, BRUNO]), { uid: BRUNO }), true);
});

test('selfSignupRows con enlace: Tomás ve los partidos de Bruno que dejan anotar a Ana, y nada más', () => {
  const matches = [match('m-open', BRUNO, ['*']), match('m-only', BRUNO, [BRUNO]), match('m-mine', ANA, [ANA])];
  const rows = selfSignupRows({ person: TOMAS, matches, players: [], now: NOW, organizerUid: ANA, organizerName: 'Ana', scoped: true });
  assert.deepEqual(rows.map((row) => row.match.id).sort(), ['m-mine', 'm-open']);
  assert.ok(rows.every((row) => row.action === 'join'));
  // Rita, por el enlace de Bruno, ve los de Bruno y no el de Ana donde Bruno no anota.
  const bruno = selfSignupRows({ person: RITA, matches, players: [], now: NOW, organizerUid: BRUNO, organizerName: 'Bruno', scoped: true });
  assert.deepEqual(bruno.map((row) => row.match.id).sort(), ['m-only', 'm-open']);
});

test('una ficha de otro organizador no ve partidos por este enlace', () => {
  const matches = [match('m-open', BRUNO, ['*'])];
  assert.deepEqual(selfSignupRows({ person: TOMAS, matches, players: [], now: NOW, organizerUid: BRUNO, scoped: true }), []);
  assert.equal(rosterBelongsToOrganizer(TOMAS, BRUNO), false);
  assert.equal(rosterBelongsToOrganizer(TOMAS, ANA), true);
  assert.equal(rosterBelongsToOrganizer({ id: 'x', holders: [ANA, BRUNO] }, BRUNO), true);
  // Sin titulares en el dato no se descarta nada: las reglas deciden.
  assert.equal(rosterBelongsToOrganizer({ id: 'x' }, BRUNO), true);
});

test('selfJoinDenial avisa antes de gastar un movimiento y no frena lo permitido', () => {
  const open = match('m-open', BRUNO, ['*']);
  const only = match('m-only', BRUNO, [BRUNO]);
  assert.equal(selfJoinDenial({ match: open, person: TOMAS, organizerUid: ANA }), null);
  const closed = selfJoinDenial({ match: only, person: TOMAS, organizerUid: ANA });
  assert.equal(closed.code, 'match-not-open');
  assert.equal(closed.message, MATCH_NOT_OPEN_TEXT);
  const other = selfJoinDenial({ match: open, person: TOMAS, organizerUid: BRUNO });
  assert.equal(other.code, 'roster-not-of-organizer');
  assert.equal(other.message, ROSTER_NOT_OF_ORGANIZER_TEXT);
  assert.equal(selfJoinDenial({ match: only, person: TOMAS, organizerUid: '' }), null);
});

test('solo el dueño del enlace ve y confirma la anotación pendiente; el creador del partido no', () => {
  // Tomás se anotó por el enlace de Ana en el partido de Bruno.
  const row = { id: 'p1', matchId: 'm-open', selfSignup: true, tentative: true, waiting: false, addedByUid: ANA, signedUpWith: ANA, signedUpWithName: 'Ana' };
  const matches = [match('m-open', BRUNO, ['*'])];
  const seenBy = (uid, admin = false) => pendingSelfSignups({ players: [row], matches, uid, admin }).map((item) => item.player.id);
  assert.deepEqual(seenBy(ANA), ['p1']);
  assert.deepEqual(seenBy(BRUNO), [], 'Bruno, que creó el partido, no la ve');
  assert.deepEqual(seenBy('rootUidFicticio1234', true), [], 'ni el admin si el enlace es de otro');
  assert.equal(canConfirmSpot(row, ANA), true);
  assert.equal(canConfirmSpot(row, BRUNO), false);
  assert.equal(isForeignPendingSignup(row, BRUNO), true);
  assert.equal(isForeignPendingSignup(row, ANA), false);
  // El inverso: Rita por el enlace de Bruno en un partido de Ana.
  const reverse = { ...row, id: 'p2', matchId: 'a-open', addedByUid: BRUNO, signedUpWith: BRUNO, signedUpWithName: 'Bruno' };
  const aMatches = [match('a-open', ANA, ['*'])];
  assert.deepEqual(pendingSelfSignups({ players: [reverse], matches: aMatches, uid: BRUNO }).map((item) => item.player.id), ['p2']);
  assert.deepEqual(pendingSelfSignups({ players: [reverse], matches: aMatches, uid: ANA, admin: true }), []);
  assert.equal(canConfirmSpot(reverse, ANA), false);
  // Un lugar reservado a mano (no es del Autoservicio) lo confirma quien tenga el partido, como antes.
  const hold = { id: 'p3', matchId: 'm-open', tentative: true, addedByUid: ANA };
  assert.equal(canConfirmSpot(hold, BRUNO), true);
  assert.equal(isForeignPendingSignup(hold, BRUNO), false);
});

test('el demo anota por el enlace de otro organizador y no gasta un movimiento si el partido no lo deja', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const demo = createDemoStore();
  demo.key = 'f7c-v295-otro-organizador';
  demo.setActor({ uid: BRUNO, name: 'Bruno', role: 'organizer' });
  const openId = await demo.addMatch({ date: '2099-03-02', time: '19:00', capacity: 14, price: 5000 }, 'Bruno');
  const raw = JSON.parse(globalThis.localStorage.getItem(demo.key));
  const stored = raw.matches[openId];
  const closed = { ...match(openId, BRUNO, [BRUNO]), id: openId };
  const open = { ...match(openId, BRUNO, ['*']), id: openId, date: stored.date, time: stored.time };
  const rate = () => JSON.parse(globalThis.localStorage.getItem(demo.key)).signupRates?.[TOMAS.id];
  demo.setActor({ uid: '', name: '', role: 'player' });
  await assert.rejects(
    demo.selfJoin(closed, TOMAS, { organizer: { uid: ANA, name: 'Ana', token: 'tokenAnaFicticio1234567890' } }),
    (error) => error.code === 'match-not-open',
  );
  assert.equal(rate(), undefined, 'sin movimiento gastado');
  const id = await demo.selfJoin(open, TOMAS, { organizer: { uid: ANA, name: 'Ana', token: 'tokenAnaFicticio1234567890' } });
  assert.ok(id);
  assert.equal(rate().count, 1);
});

test('la app dice qué pasó cuando las reglas igual lo niegan, sin el texto genérico de Firebase', () => {
  assert.equal(SIGNUP_DENIED_TEXT, 'No pudiste anotarte en este partido. Avisale al organizador.');
  const from = app.indexOf('function selfSignupFailureText');
  const fn = app.slice(from, app.indexOf('\n}\n', from));
  assert.match(fn, /code === 'match-not-open' \|\| code === 'roster-not-of-organizer'/);
  assert.match(fn, /code === 'permission-denied' && kind !== 'cancel'\) return SIGNUP_DENIED_TEXT/);
  // El de bajarse sigue con el texto de siempre.
  assert.match(fn, /No se pudo anular/);
});

test('el alta del enlace revisa antes del contador y el menú del creador no deja decidir lo de otro enlace', () => {
  const from = store.indexOf('async _guestSelfJoin');
  const guest = store.slice(from, store.indexOf('async _guestSelfCancel', from));
  assert.ok(guest.indexOf('selfJoinDenial(') > 0 && guest.indexOf('selfJoinDenial(') < guest.indexOf('_chargeSignupRate('));
  const menu = app.slice(app.indexOf("id=\"pm-wait\""), app.indexOf("id=\"pm-wait\"") + 100);
  assert.ok(menu.length);
  assert.match(app, /isForeignPendingSignup\(p, actor\(\)\.uid\)\s*\n?\s*\?/);
  assert.match(app, /id="foreign-pending-hint"/);
  assert.match(app, /const del = \$\('#pm-del'\);/);
});

test('reglas: el enlace usa guestLinkHoldsRoster y solo el dueño del enlace decide la pendiente', () => {
  assert.match(rules, /function guestLinkHoldsRoster\(d\) \{[^}]*d\.addedByUid == ''[^}]*selfMatchForHolder\(d\.matchId, d\.rosterId\)[^}]*rosterHolders\(d\.rosterId\)\.hasAny\(\[d\.addedByUid\]\)/);
  const shape = rules.slice(rules.indexOf('function guestSignupShape'), rules.indexOf('function guestPlayerFields'));
  assert.ok(shape.includes('guestLinkHoldsRoster(d)'));
  assert.equal(shape.includes('selfMatchForHolder'), false);
  assert.match(rules, /function foreignPendingSignup\(\)/);
  assert.match(rules, /allow update: if isActiveStaff\(\)\s*\n\s*&& \(!foreignPendingSignup\(\) \|\| request\.resource\.data\.get\('tentative', false\) == true\)/);
  assert.match(rules, /allow delete: if !foreignPendingSignup\(\)/);
  // El permiso de anotar sigue siendo el de guestLinkOwnerOk: creador, adders o *.
  assert.match(rules, /\(m\.get\('adders', null\) is list && m\.adders\.hasAny\(\[d\.addedByUid, '\*'\]\)\)/);
});

test('v293: versión, la caché y el aviso de pagos de arriba (v292b) no se mezclan con los pendientes de anotación', () => {
  assert.match(sw, /const VERSION = 'f7c-v300e'/);
  assert.match(app, /const APP_VERSION = 'f7c-v300e'/);
  const from = app.indexOf('function paintConfirmTop');
  const paint = app.slice(from, app.indexOf('\n}\n', from));
  assert.equal(/pendingSelfSignups|isSelfPending/.test(paint), false, 'el aviso de arriba es de pagos por confirmar');
  // Las anotaciones pendientes salen de pendingSelfSignups, que ya filtra por el dueño del enlace.
  assert.match(app, /function myPendingSignups\(\) \{\s*\n\s*return pendingSelfSignups\(/);
});
