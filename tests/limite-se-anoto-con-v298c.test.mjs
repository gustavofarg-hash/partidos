// v298c: «Se anotó con» manda. El límite por organizador y la plata del reparto («según quién anotó»)
// cuentan para el organizador de «Se anotó con» (signedUpWith), no para quien cargó al jugador.
// Las filas viejas, sin signedUpWith, siguen contando para quien las agregó. Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addedCount, limitBlock, limitMessage, signupRoomBlock } from '../js/access.js';
import { dayCompensation, matchCompensation, signedOwner } from '../js/compensate.js';
import { owesOrganizer } from '../js/ledger.js';
import { signupOrganizerUid } from '../js/stats.js';

const GUS = { uid: 'gus', name: 'Gustavo' };
const FAB = { uid: 'fab', name: 'Fabián' };
const MAR = { uid: 'mar', name: 'Martín' };
const staff = [GUS, FAB, MAR].map((u) => ({ ...u, active: true, role: u.uid === 'gus' ? 'admin' : 'organizer' }));
const match = (extra = {}) => ({ id: 'm1', date: '2099-03-05', time: '19:00', adders: ['*'], viewers: ['*'], splitMode: 'signed', price: 5000, limits: [], ...extra });
// Martín (MAR) anota; «Se anotó con» elige a quién cuenta.
const row = (id, by, withOrg, extra = {}) => ({
  id, matchId: 'm1', name: `Jugador ${id}`, waiting: false,
  addedBy: by.name, addedByUid: by.uid,
  ...(withOrg ? { signedUpWith: withOrg.uid, signedUpWithName: withOrg.name } : {}),
  ...extra,
});

test('el límite cuenta por «Se anotó con», no por quien cargó', () => {
  const players = [row('a', MAR, FAB), row('b', MAR, FAB, { waiting: true }), row('c', MAR, MAR)];
  assert.equal(addedCount(players, FAB), 2, 'Fabián: los dos que Martín anotó con él (titular y espera)');
  assert.equal(addedCount(players, MAR), 1, 'Martín: solo el que anotó con él mismo');
  assert.equal(addedCount(players, GUS), 0);
});

test('filas viejas sin signedUpWith: cuentan para quien las agregó (uid o nombre)', () => {
  const players = [
    { id: 'v1', matchId: 'm1', addedBy: 'Martín', addedByUid: 'mar' },
    { id: 'v2', matchId: 'm1', addedBy: 'Martín' },                       // sin uid: por nombre
    { id: 'v3', matchId: 'm1', addedBy: 'Fabián', addedByUid: 'fab', signedUpWith: 'fab', signedUpWithName: 'Fabián' },
  ];
  assert.equal(addedCount(players, MAR), 2);
  assert.equal(addedCount(players, FAB), 1);
  // Una fila con «Se anotó con» otro no cuenta para quien la agregó, aunque el nombre coincida.
  assert.equal(addedCount([row('x', MAR, FAB)], MAR), 0);
});

test('límite de Fabián lleno: Martín no puede anotar con Fabián, pero sí con él mismo', () => {
  const m = match({ limits: [{ uid: 'fab', max: 2 }] });
  const players = [row('a', MAR, FAB), row('b', GUS, FAB)];
  // Con Fabián: no entra otro, ni de a uno ni en grupo.
  assert.equal(limitBlock(m, players, FAB, 1, MAR), 'Fabián llegó a su límite de 2 jugadores en este partido');
  assert.equal(limitBlock(m, players, FAB, 3, MAR), 'Fabián llegó a su límite de 2 jugadores en este partido');
  // Con él mismo sí (no tiene límite), y el límite de Fabián no se gasta con lo que Martín anota con otros.
  assert.equal(limitBlock(m, players, MAR, 1, MAR), '');
  assert.equal(limitBlock(m, [...players, row('c', MAR, MAR), row('d', MAR, GUS)], FAB, 0, MAR), '');
  // Con lugar todavía: entra uno, no dos.
  const one = [row('a', MAR, FAB)];
  assert.equal(limitBlock(m, one, FAB, 1, MAR), '');
  assert.equal(limitBlock(m, one, FAB, 2, MAR), 'Fabián llegó a su límite de 2 jugadores en este partido');
  // El texto propio sigue siendo «Llegaste a tu límite…».
  assert.equal(limitBlock(match({ limits: [{ uid: 'mar', max: 1 }] }), [row('a', MAR, MAR)], MAR, 1, MAR), limitMessage(1));
  assert.equal(limitMessage(1), 'Llegaste a tu límite de 1 jugadores en este partido');
});

test('abrir el alta: solo se frena si ningún organizador del partido tiene lugar', () => {
  const m = match({ limits: [{ uid: 'mar', max: 1 }, { uid: 'fab', max: 1 }, { uid: 'gus', max: 1 }] });
  const full = [row('a', MAR, MAR), row('b', MAR, FAB), row('c', MAR, GUS)];
  assert.equal(signupRoomBlock(m, full, staff, MAR), limitMessage(1), 'todos llenos: el mensaje propio');
  // Martín lleno pero Fabián no: el alta abre (se elige «Se anotó con: Fabián»).
  assert.equal(signupRoomBlock(m, [row('a', MAR, MAR), row('c', MAR, GUS)], staff, MAR), '');
  // Un partido sin límites siempre abre.
  assert.equal(signupRoomBlock(match(), full, staff, MAR), '');
  // Un organizador que no anota en ese partido no cuenta como lugar disponible.
  const onlyMartin = match({ viewers: ['mar'], adders: ['mar'], createdByUid: 'mar', limits: [{ uid: 'mar', max: 1 }] });
  assert.equal(signupRoomBlock(onlyMartin, [row('a', MAR, MAR)], staff, MAR), limitMessage(1));
});

test('la plata del reparto «según quién anotó» va a quien se anotó con, no a quien lo cargó', () => {
  const m = match({ splitMode: 'signed' });
  const cash = (to, amount) => ({ paid: true, split: true, cash: amount, cashTo: to, transfer: 0, fromCredit: 0 });
  // Martín cargó a Dino «Se anotó con Fabián» y Martín mismo cobró los 5.000; Dina se anotó con Martín.
  const players = [
    row('dino', MAR, FAB, cash('Martín', 5000)),
    row('dina', MAR, MAR, cash('Martín', 5000)),
  ];
  const one = matchCompensation(m, players, staff);
  const entitled = (uid) => one.rows.find((r) => r.uid === uid)?.entitled;
  const collected = (uid) => one.rows.find((r) => r.uid === uid)?.collected;
  assert.equal(one.total, 10000);
  assert.equal(entitled('fab'), 5000, 'lo de Dino le corresponde a Fabián');
  assert.equal(entitled('mar'), 5000, 'y lo de Dina a Martín');
  assert.equal(collected('mar'), 10000, 'Martín lo cobró todo');
  const day = dayCompensation([m], players, staff);
  assert.deepEqual(day.transfers.map((t) => [t.fromName, t.toName, t.amount]), [['Martín', 'Fabián', 5000]]);
  // Quien lo cargó no se lleva lo de otro: si Dino fuera «con Martín», Fabián no recibiría nada.
  const mine = matchCompensation(m, [row('dino', MAR, MAR, cash('Martín', 5000))], staff);
  assert.equal(mine.rows.find((r) => r.uid === 'fab')?.entitled || 0, 0);
  // Fila vieja, sin «Se anotó con»: sigue siendo de quien la agregó.
  const old = matchCompensation(m, [row('viejo', FAB, null, cash('Fabián', 5000))], staff);
  assert.equal(old.rows.find((r) => r.uid === 'fab').entitled, 5000);
  assert.equal(old.rows.find((r) => r.uid === 'mar')?.entitled || 0, 0);
});

test('la deuda y la ficha también van a «Se anotó con»; el viejo, a quien lo agregó', () => {
  const dino = row('dino', MAR, FAB);
  assert.equal(signedOwner(dino, match(), staff).uid, 'fab');
  assert.equal(owesOrganizer(dino, FAB), true);
  assert.equal(owesOrganizer(dino, MAR), false);
  assert.equal(signupOrganizerUid(dino), 'fab');
  const viejo = row('viejo', MAR, null);
  assert.equal(signedOwner(viejo, match(), staff).uid, 'mar');
  assert.equal(owesOrganizer(viejo, MAR), true);
  assert.equal(owesOrganizer(viejo, FAB), false);
  assert.equal(signupOrganizerUid(viejo), 'mar');
});

test('la app usa el organizador elegido en cada camino que anota o cambia «Se anotó con»', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  // Alta con el formulario, mismo día y edición (menú, formulario bloqueado y formulario completo).
  assert.match(app, /limitBlock\(m, matesOf\(m\.id\), signupOwner\(signup\), people\.length, actor\(\)\)/);
  assert.match(app, /limitBlock\(match, matesOf\(match\.id\), signupOwner\(match\.id === source\?\.id \? signup : signupForMatch\(match, signup, actor\(\)\)\), todo\.length, actor\(\)\)/);
  assert.equal((app.match(/signupMoveBlock\(/g) || []).length, 3, 'los 3 caminos de edición');
  // Ya no queda ningún conteo por quien cargó.
  assert.doesNotMatch(app, /addedCount\(/);
});
