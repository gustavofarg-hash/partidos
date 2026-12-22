// v309: consultas de la ficha por token del enlace y créditos propios por organizador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guestListenPlan } from '../js/profile.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const TOKEN = 'abcdefghijklmnopqrstuvwx';

test('v309: la ficha con token pide partidos por playerKey, nunca por createdByUid', () => {
  for (const organizerUid of ['', 'orgGustavoUid123456']) {
    const plan = guestListenPlan({ rosterId: 'RosterJuanAbcdef0001', today: '2026-12-20', organizerUid, shareToken: TOKEN });
    assert.deepEqual(plan.matches.filters[0], { field: 'playerKey', op: '==', value: TOKEN });
    assert.deepEqual(plan.linkMatches.filters[0], { field: 'viewers', op: 'array-contains', value: '*' });
    assert.equal(JSON.stringify(plan).includes('createdByUid'), false);
  }
  const plain = guestListenPlan({ rosterId: 'RosterJuanAbcdef0001', today: '2026-12-20' });
  assert.deepEqual(plain.matches.filters[0], { field: 'viewers', op: 'array-contains', value: '*' });
  assert.equal(plain.linkMatches, null);
  assert.equal(read('js/store.js').includes("'createdByUid', op: '==', value: organizerUid"), false);
});

test('v309: reglas sin createdByListed ni get anónimo por playerKey; créditos listados por organizador', () => {
  const rules = read('firestore.rules');
  assert.equal(rules.includes('createdByListed'), false);
  assert.equal(rules.includes('allow get: if playerLinkListed();'), false);
  assert.match(rules, /allow list: if isActiveStaff\(\) && resource\.data\.organizerUid == request\.auth\.uid;/);
  const store = read('js/store.js');
  assert.match(store, /query\(collection\(this\.db, 'credits'\), where\('organizerUid', '==', uid\)\)/);
  assert.equal(store.includes("where('personKey', '==', from)"), false);
});

test('v309: versión f7c-v315', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v315';/);
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v315';/);
});
