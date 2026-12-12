// v300e: el saldo a favor de un sobrante queda siempre con el organizador que anotó al jugador, no con quien cobró.
// En «Cancelar primero las deudas más viejas» el sobrante es una fila verde al final de la lista, no un aviso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anotoOrganizer } from '../js/ledger.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('v300e: anotoOrganizer prefiere «se anotó con», después «agregó», y avisa cuando no hay', () => {
  assert.deepEqual(anotoOrganizer({ signedUpWith: 'u1', signedUpWithName: 'Gustavo', addedByUid: 'u2', addedBy: 'Martín' }), { uid: 'u1', name: 'Gustavo' });
  assert.deepEqual(anotoOrganizer({ signedUpWithName: 'Gustavo', addedByUid: 'u2', addedBy: 'Martín' }), { uid: '', name: 'Gustavo' });
  assert.deepEqual(anotoOrganizer({ addedByUid: 'u2', addedBy: 'Martín' }), { uid: 'u2', name: 'Martín' });
  assert.deepEqual(anotoOrganizer({ addedBy: 'Fabián' }), { uid: '', name: 'Fabián' });
  assert.deepEqual(anotoOrganizer({ name: 'Rita M.' }), { uid: '', name: '' });
  assert.deepEqual(anotoOrganizer(null), { uid: '', name: '' });
});

test('v300e: un Autoservicio sin organizador usa el dueño del enlace (o quien creó el partido), nunca el nombre del jugador', () => {
  const player = { name: 'Rita M.', selfSignup: true, shareToken: 'tok' };
  assert.deepEqual(anotoOrganizer(player, null, { tok: { uid: 'u3', name: 'Fabián' } }), { uid: 'u3', name: 'Fabián' });
  assert.deepEqual(anotoOrganizer(player, { createdByUid: 'u1' }), { uid: 'u1', name: '' });
  assert.deepEqual(anotoOrganizer(player, {}), { uid: '', name: '' });
});

test('v300e: el destinatario del saldo es quien anotó al jugador en todo el modal de pago', () => {
  assert.match(app, /function creditRecipient\(player, match = null\)/);
  // vista previa del pago dividido / confirmación del sobrante: todo con el mismo destinatario
  assert.match(app, /const leftoverNotes = \(plan\) => \{\n    const to = creditRecipient\(p, m\)\.name;/);
  assert.match(app, /cashTo: to, transferLeft: plan\.transferLeft, transferTo: to/);
  assert.doesNotMatch(app, /cashTo: form\.cashTo\.value,\n\s+transferLeft/);
  // pago normal: el texto del sobrante y el movimiento de crédito
  assert.match(app, /credits\.push\(\{ \.\.\.item, name: creditRecipient\(row\.player, row\.match\)\.name \|\| item\.name \}\)/);
  assert.match(app, /const found = creditRecipient\(row\.player, row\.match\);/);
  assert.doesNotMatch(app, /collectorIdentity\(item\.name\);\n\s+if \(!found\.uid\) \{ \$\('#pay-err'\)\.textContent = 'No encuentro al organizador que cobró lo que sobra\.'/);
  // quien confirma un cobro pendiente tampoco se queda con el saldo
  assert.match(app, /const owner = creditRecipient\(player\);\n\s+const organizerUid = owner\.uid \|\| item\.uid \|\| actor\(\)\.uid;/);
});

test('v300e: deudas más viejas: el sobrante es una fila verde y no hay avisos «Sobra … no entra» ni «Paga … de más»', () => {
  const body = app.slice(app.indexOf('const paintOldest = () => {'), app.indexOf('const paintOldest = () => {') + 3200);
  assert.match(body, /<li class="pay-credit-row"><span>Saldo a favor con \$\{esc\(savedNotes\[0\]\.name\)\}<\/span><b>\$\{esc\(formatARS\(saved\)\)\}<\/b><\/li>/);
  assert.match(body, /\.join\(''\) \+ creditRow;/);
  assert.match(body, /const notSaved = roundMoney\(\(plan\.pendingLeft \|\| 0\) \+ \(plan\.creditLeft \|\| 0\)\);/);
  assert.doesNotMatch(body, /Sobra \$\{esc\(formatARS\(plan\.left\)\)\}/);
  // el aviso de abajo no se muestra con este modo
  assert.match(app, /if \(oldestBox\?\.checked && debtsOf\(\)\.length >= 2\) \{\n\s+box\.hidden = true;\n\s+box\.textContent = '';\n\s+return;/);
  // fila verde fija (el tema redefine --green en azul) y en modo oscuro
  assert.match(css, /\.pay-split-preview \.pay-credit-row \{ color: #0f7a3d; \}/);
  assert.match(css, /html\.dark \.pay-split-preview \.pay-credit-row \{ color: #4ade80; \}/);
});

test("v300e: la versión anterior ya no queda en app.js", () => {
  assert.doesNotMatch(app, /f7c-v300d/);
});

test('v300e: versión', () => {
  assert.match(sw, /const VERSION = 'f7c-v300e'/);
  assert.match(app, /APP_VERSION = 'f7c-v300e'/);
});
