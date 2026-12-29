// v334: invitados en Autoservicio. Lógica pura de los arreglos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rejectGroupCredits, staleGuestIds } from '../js/self-guests.js';

const who = (k) => ({ personKey: k, organizerUid: 'org1', organizerName: 'Pablo', name: 'Juan' });

test('v334: rechazar devuelve el crédito automático a su dueño y lo pagado al beneficiario', () => {
  const row = { paid: true, cash: 300, transfer: 200, fromCredit: 500, autoCredit: true, pendingTransfer: 100 };
  const out = rejectGroupCredits(row, { auto: who('g:leo'), paid: who('r:juan') });
  assert.deepEqual(out.map((m) => [m.kind, m.personKey, m.delta]), [['auto', 'g:leo', 500], ['paid', 'r:juan', 500]]);
  assert.deepEqual(rejectGroupCredits({ paid: true, fromCredit: 400 }, { auto: who('a'), paid: who('b') }).map((m) => [m.kind, m.delta]), [['paid', 400]]);
  assert.deepEqual(rejectGroupCredits({}, { auto: who('a'), paid: who('b') }), []);
});

test('v334: ids vencidos de un grupo', () => {
  const rows = { a: { matchId: 'm1', invitedBy: 'h' }, b: { matchId: 'm2', invitedBy: 'h' }, c: null, d: { matchId: 'm1', invitedBy: 'x' } };
  assert.deepEqual(staleGuestIds(['a', 'b', 'c', 'd'], rows, 'm1', 'h'), ['b', 'c', 'd']);
});
