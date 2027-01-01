// v354: el filtro «Transfiere después» de Jugadores muestra solo lo que se le debe al organizador con sesión.
// La dueña de la deuda sigue la regla de siempre, incluida la compensación del día.
// Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pendingTransferOwedTo } from '../js/ledger.js';

const match = { id: 'm1', date: '2026-12-30', time: '19:00' };
const martin = { uid: 'u-martin', name: 'Martín' };
const gus = { uid: 'u-gus', name: 'Gus' };

function row(extra = {}) {
  return {
    id: 'p1', matchId: 'm1', name: 'Pato',
    signedUpWith: 'u-martin', signedUpWithName: 'Martín', addedBy: 'Martín', addedByUid: 'u-martin',
    paid: true, split: true, cash: 0, transfer: 0, pendingTransfer: 4500, pendingTo: 'Gus',
    ...extra,
  };
}

test('v354: antes de la compensación, el «Transfiere después» es de «Se anotó con»', () => {
  const p = row();
  assert.equal(pendingTransferOwedTo(p, martin, match, 4500, new Set()), 4500);
  assert.equal(pendingTransferOwedTo(p, gus, match, 4500, new Set()), 0);
});

test('v354: después de la compensación, la parte «Transfiere después» pasa a quien la cobra', () => {
  const p = row();
  const done = new Set(['2026-12-30']);
  assert.equal(pendingTransferOwedTo(p, gus, match, 4500, done), 4500);
  assert.equal(pendingTransferOwedTo(p, martin, match, 4500, done), 0);
});

test('v354: si transfiere al mismo con quien se anotó, sigue siendo de ese organizador', () => {
  const p = row({ pendingTo: 'Martín' });
  const done = new Set(['2026-12-30']);
  assert.equal(pendingTransferOwedTo(p, martin, match, 4500, done), 4500);
  assert.equal(pendingTransferOwedTo(p, gus, match, 4500, done), 0);
});

test('v354: sin deuda calculada todavía, la compensación igual mueve el pendiente', () => {
  const p = row();
  assert.equal(pendingTransferOwedTo(p, gus, match, 0, new Set(['2026-12-30'])), 4500);
  assert.equal(pendingTransferOwedTo(p, martin, match, 0, new Set(['2026-12-30'])), 0);
});

test('v354: el filtro de Jugadores usa esa regla y no cambia la lista sin filtro', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /include: owedToMe/);
  assert.match(app, /pendingTransferOwedTo/);
  assert.match(app, /searchRoster\(transferOn \? rosterTransferRows\(\) : rosterForOrganizer\(app\.roster, actor\(\)\)/);
  assert.match(app, /canMarkTransferReceived\(p\)/);
  assert.match(app, /Solo quien recibe la transferencia puede marcarla como cobrada/);
});
