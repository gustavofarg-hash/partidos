// v305: 4 arreglos (invitado sin WhatsApp sin flash de acceso, Faltan pagar en celular angosto,
// WhatsApp propio en Historial sin ficha en Jugadores, y rosterContacts + vínculo entre organizadores).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rosterPhoneAction } from '../js/roster.js';
import { attachPhone, canSeePhone, followRosterRedirect } from '../js/privacy.js';
import { createDemoStore } from '../js/store.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('v305 punto 1: renderProfile sigue rosterRedirects y openPhoneForm protege mergingRosterId', () => {
  const app = read('js/app.js');
  assert.match(app, /import \{ PRIVATE_WA_TEXT, followRosterRedirect \} from '\.\/privacy\.js';/);
  assert.match(app, /app\.rosterRedirects = view\.rosterRedirects \|\| \{\};/);
  assert.match(app, /const targetId = followRosterRedirect\(id, app\.rosterRedirects\) \|\| id;/);
  assert.match(app, /if \(!person && app\.mergingRosterId && \(app\.mergingRosterId === id \|\| app\.mergingRosterId === targetId\)\) \{\s*showGuestLoading\(\);\s*return;\s*\}/);
  assert.match(app, /app\.mergingRosterId = person\.id;[\s\S]*?const kept = await app\.store\.updateRoster\(person\.id, \{ name, phone: parsed\.wa \}\) \|\| person\.id;\s*if \(kept !== person\.id && location\.hash\.includes\(encodeURIComponent\(person\.id\)\)\)/);
  assert.equal(followRosterRedirect('inv_1', { inv_1: { intoId: 'ficha_real' } }), 'ficha_real');
});

test('v305 punto 2: .owe-list usa minmax(0, 1fr) y el nombre se trunca antes que transf. después y el importe', () => {
  const css = read('styles.css');
  assert.match(css, /\.owe-list\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(css, /\.owe-list li\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
  assert.match(css, /\.owe-list \.owe-player\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
  assert.match(css, /\.owe-list b\s*\{[^}]*flex:\s*none;[^}]*white-space:\s*nowrap;/);
  assert.match(css, /\.owe-list \.owe-name\s*\{[^}]*flex:\s*1 1 (?:auto|0%);[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/);
  assert.match(css, /\.owe-list \.owe-mark\s*\{[^}]*flex:\s*none;[^}]*white-space:\s*nowrap;/);
});

test('v305 punto 3: _listenDated(players) escucha metadatos y _syncPlayerContacts no se traba con caché caliente', () => {
  const store = read('js/store.js');
  assert.match(store, /kind === 'players'\s*\?\s*onSnapshot\(q,\s*\{\s*includeMetadataChanges:\s*true\s*\},\s*onNext,\s*onErr\)/);
  assert.match(store, /if \(!wasReady && this\.state\.playersReady\) \{\s*this\._emit\(\);\s*this\._syncPlayerContacts\(\);\s*\}/);
  assert.match(store, /if \(!this\.state\.matchesReady \|\| !this\.state\.rosterReady \|\| \(!this\.state\.playersReady && !\(this\.state\.players \|\| \[\]\)\.length\)\)/);
});

test('v305 punto 4: rosterPhoneAction permite vincular si otro organizador es dueño y el número se ve privado (incluso estando en holders)', () => {
  const actorA = { uid: 'org_a', name: 'OrgA' };
  const actorB = { uid: 'org_b', name: 'OrgB' };
  const actorC = { uid: 'org_c', name: 'OrgC' };

  assert.equal(rosterPhoneAction(null, actorB), 'create');

  const fichaAjena = { id: 'r1', holders: ['org_a'], hasPhone: true, phoneOwnerUid: 'org_a', phoneShared: false };
  assert.equal(rosterPhoneAction(fichaAjena, actorB, null), 'link');

  const fichaConBPrivado = { id: 'r1', holders: ['org_a', 'org_b'], hasPhone: true, phoneOwnerUid: 'org_a', phoneShared: false, phonePrivate: true };
  assert.equal(rosterPhoneAction(fichaConBPrivado, actorB, null), 'link');
  assert.equal(rosterPhoneAction(fichaConBPrivado, actorB, { ownerUid: 'org_a', visibleToAll: false, readers: ['org_a'], phone: '5491155550101' }), 'link');

  const contactConB = { ownerUid: 'org_a', visibleToAll: false, readers: ['org_a', 'org_b'], phone: '5491155550101' };
  assert.equal(rosterPhoneAction(fichaConBPrivado, actorB, contactConB), 'duplicate');
  assert.equal(canSeePhone(contactConB, 'org_b', fichaConBPrivado), true);

  assert.equal(rosterPhoneAction(fichaAjena, actorA, contactConB), 'duplicate');

  const vistaC = attachPhone(fichaConBPrivado, contactConB, 'org_c');
  assert.equal(vistaC.phone, '');
  assert.equal(vistaC.phonePrivate, true);
  assert.equal(rosterPhoneAction(fichaConBPrivado, actorC, contactConB), 'link');
});

test('v305 punto 4: LocalStore deja vincular con nombre/apodo propio y desbloquea WhatsApp sin abrirlo a un tercero', async () => {
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = memoryStorage();
  try {
    const store = createDemoStore();
    store.setActor({ uid: 'org_a', name: 'OrgA', role: 'organizer' });
    const id = await store.addRoster({ name: 'Jugador Ficticio Uno', shortName: 'Fic1', phone: '5491155550199', phoneShared: false }, 'OrgA');

    const raw = store._load();
    raw.roster[id].holders = ['org_a', 'org_b'];
    raw.contacts.roster[id].readers = ['org_a'];
    store._save(raw);

    store.setActor({ uid: 'org_b', name: 'OrgB', role: 'organizer' });
    const linkedId = await store.addRoster({ name: 'Mi Nombre Propio', shortName: 'MNP', phone: '5491155550199' }, 'OrgB');
    assert.equal(linkedId, id);

    const after = store._load();
    assert.ok(after.contacts.roster[id].readers.includes('org_b'));
    assert.equal(after.roster[id].names.org_b.name, 'Mi Nombre Propio');
    assert.equal(after.roster[id].names.org_b.shortName, 'MNP');
    assert.equal(after.roster[id].name, 'Jugador Ficticio Uno');

    const viewC = attachPhone(after.roster[id], after.contacts.roster[id], 'org_c');
    assert.equal(viewC.phone, '');
    assert.equal(viewC.phonePrivate, true);
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
  }
});

test('v305 punto 4: store.js usa consultas directas de rosterContacts y _claimRoster respeta alreadyHeld', () => {
  const store = read('js/store.js');
  assert.match(store, /legacyRoster\(\);/);
  assert.doesNotMatch(store, /query\(collection\(this\.db, 'rosterContacts'\), or\(/);
  assert.match(store, /const alreadyHeld = rosterHeldBy\(existing, this\.actor\);\s*const next = \{ updatedAt: Date\.now\(\) \};\s*if \(!alreadyHeld\) next\.holders = withHolder\(existing, uid\);/);
});

test('v305: versión f7c-v322 en sw.js, js/app.js y HTMLs', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v322';/);
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v322';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v322/, page);
  }
});
