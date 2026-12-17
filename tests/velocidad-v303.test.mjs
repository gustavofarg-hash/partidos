// v303: velocidad con muchos datos (5 años inventados). Lo que cambió se comporta igual que antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contactForRoster, followRosterRedirect } from '../js/privacy.js';
import { rowByPhone, rosterForOrganizer, visibleRosterOf, ownRosterOf, phoneIdentity, rosterByPhone, rosterByIdentity, visibleRosterPhone } from '../js/roster.js';
import { payBatchFloor } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// La versión de antes, para comparar.
function oldContactForRoster(rosterId, contacts, redirects, uid) {
  const target = followRosterRedirect(rosterId, redirects) || String(rosterId || '');
  const mapped = [];
  for (const [id, contact] of Object.entries(contacts || {})) {
    if (!contact) continue;
    const into = followRosterRedirect(id, redirects) || id;
    if (id !== rosterId && id !== target && into !== target) continue;
    mapped.push({ id, contact, exact: id === rosterId || id === target });
  }
  const pick = (rows) => (rows.find((row) => row.exact) || rows[0])?.contact || null;
  const mine = (row) => uid && (row.contact.ownerUid === uid || (Array.isArray(row.contact.readers) && row.contact.readers.includes(uid)));
  const owned = mapped.filter((row) => uid && row.contact.ownerUid === uid);
  if (owned.length) return pick(owned);
  const readable = mapped.filter(mine);
  if (readable.length) return pick(readable);
  if (contacts?.[rosterId]) return contacts[rosterId];
  return pick(mapped.filter((row) => !row.exact)) || contacts?.[target] || null;
}

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const hex = (n) => String(n).padStart(64, 'a').slice(-64).replace(/[^0-9a-f]/g, 'b');

test('v303: contactForRoster con índice da lo mismo que antes (redirecciones, dueños, lectores)', () => {
  for (let round = 0; round < 40; round++) {
    const contacts = {};
    const redirects = {};
    for (let i = 0; i < 40; i++) {
      if (rnd() < 0.7) contacts['r' + i] = { ownerUid: rnd() < 0.5 ? 'gus' : 'otro', readers: rnd() < 0.3 ? ['gus'] : [], phone: '54911' + i };
      if (rnd() < 0.25) redirects['r' + i] = { intoId: 'r' + Math.floor(rnd() * 40) };
    }
    for (let i = 0; i < 40; i++) {
      for (const uid of ['gus', 'otro', '']) {
        assert.equal(contactForRoster('r' + i, contacts, redirects, uid), oldContactForRoster('r' + i, contacts, redirects, uid));
      }
    }
  }
  assert.equal(contactForRoster('x', null, {}, 'gus'), null);
});

test('v303: búsquedas por teléfono con índice = la primera que encontraba find', () => {
  const roster = [];
  for (let i = 0; i < 60; i++) roster.push({ id: i % 9 === 0 ? '' : 'r' + i, phoneKey: hex(i % 13), ownView: rnd() < 0.5, ownName: rnd() < 0.3, holders: [rnd() < 0.5 ? 'gus' : 'otro'] });
  roster.push(null);
  for (let k = 0; k < 15; k++) {
    const key = hex(k);
    assert.equal(rowByPhone(roster, key), roster.find((p) => phoneIdentity(p) === key) || null);
    assert.equal(rowByPhone(roster, key, 'id'), roster.find((p) => p?.id && phoneIdentity(p) === key) || null);
    assert.equal(rowByPhone(roster, key, 'visible'), roster.find((p) => p?.id && (p.ownView === true || p.ownName === true) && phoneIdentity(p) === key) || null);
    assert.equal(rowByPhone(roster, key, 'own'), roster.find((p) => p?.id && p.ownView === true && phoneIdentity(p) === key) || null);
    assert.equal(rosterByIdentity(roster, key), roster.find((p) => phoneIdentity(p) === key) || null);
    const player = { phoneKey: key };
    assert.equal(visibleRosterOf(player, roster), roster.find((p) => p?.id && (p.ownView === true || p.ownName === true) && phoneIdentity(p) === key) || null);
    assert.equal(ownRosterOf(player, roster), roster.find((p) => p?.id && p.ownView === true && phoneIdentity(p) === key) || null);
  }
  assert.equal(rowByPhone(roster, ''), null);
  assert.equal(rosterByPhone(roster, ''), null);
});

test('v303: rosterForOrganizer se arma una vez por tarea y respeta al organizador', () => {
  const roster = [{ id: 'a', holders: ['gus'] }, { id: 'b', holders: ['otro'] }, { id: 'c', createdByUid: 'gus' }];
  const gus = rosterForOrganizer(roster, { uid: 'gus', name: 'Gus' });
  assert.deepEqual(gus.map((p) => p.id), ['a', 'c']);
  assert.equal(rosterForOrganizer(roster, { uid: 'gus', name: 'Gus' }), gus);
  assert.deepEqual(rosterForOrganizer(roster, { uid: 'otro', name: 'Otro' }).map((p) => p.id), ['b']);
  assert.equal(visibleRosterPhone({ rosterId: 'a' }, [{ id: 'a', holders: ['gus'], phone: '5491100' }], { uid: 'gus' }), '5491100');
});

test('v303: un Guardar se busca desde el alta del jugador (un día de margen)', () => {
  assert.equal(payBatchFloor({ createdAt: 10 * 864e5, rosterAt: 12 * 864e5 }), 9 * 864e5);
  assert.equal(payBatchFloor({}), 0);
  assert.equal(payBatchFloor({ createdAt: 1000 }), 0);
});

test('v303: al abrir ya no se escuchan enteros payBatches ni playerContacts', () => {
  const store = read('js/store.js');
  assert.doesNotMatch(store, /watch\('pay-batches', collection\(this\.db, 'payBatches'\)/);
  assert.match(store, /async loadPayBatchesFor\(player\)/);
  assert.match(store, /_syncPlayerContacts\(\)/);
  assert.match(store, /where\(documentId\(\), 'in', chunk\)/);
  assert.match(store, /const PLAYER_CONTACT_CHUNK = 30;/);
  // Sin or()/documentId() vuelve a lo de antes.
  assert.match(store, /if \(!canOr\) \{/);
  // Si una consulta nueva falla en Firestore, vuelve a las consultas de antes (no se pierden teléfonos).
  assert.match(store, /const fallsBack = \(e\) => !!e;/);
  assert.match(store, /if \(!fallsBack\(e\)\) \{ contactErr\(e\); return; \}[\s\S]*?legacyRoster\(\);/);
  assert.match(store, /this\._pcErr = \(e\) => \{[\s\S]*?legacyPlayers\(\);/);
  // Los rosterContacts en una sola consulta.
  assert.match(store, /or\(\s*where\('ownerUid', '==', uid\),\s*where\('visibleToAll', '==', true\),\s*where\('readers', 'array-contains', uid\),?\s*\)/);
  const app = read('js/app.js');
  assert.match(app, /await loadPayBatchesFor\(fresh\);\n\s*const grouped = onlyPending/);
  assert.match(app, /await loadPayBatchesFor\(current\);\n\s*const peers = pendingPeersOf\(current\)\.peers;/);
});

test('v303: las copias de links ya escritas no se reescriben en cada apertura', () => {
  const store = read('js/store.js');
  assert.match(store, /f7c-link-mirrors:/);
  assert.match(store, /if \(stored\.map\[id\] === stamp\) continue;/);
});

test('v303: Jugadores se muestra de a 60 y suma más sola al llegar al final, como Historial', () => {
  const app = read('js/app.js');
  assert.match(app, /const ROSTER_PAGE = 60;/);
  assert.match(app, /id="roster-more">Cargar más<\/button>/);
  assert.match(app, /function rosterNearEnd\(\) \{[\s\S]*?remain < 800\) showMoreRoster\(\);/);
  assert.match(app, /window\.addEventListener\('scroll', \(\) => rosterNearEnd\(\), \{ passive: true \}\);/);
});

test('v303: versión f7c-v303', () => {
  assert.match(read('sw.js'), /f7c-v303/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v303/, page);
    assert.doesNotMatch(read(page), /f7c-v302/, page);
  }
});
