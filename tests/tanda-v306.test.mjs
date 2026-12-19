// v306: al cargar a un invitado automático el WhatsApp de un jugador ya agendado, se conserva el nombre agendado.
// Nombres y teléfonos inventados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createDemoStore, DEMO_STORAGE_KEY } from '../js/store.js';
import { rosterSeenBy } from '../js/roster.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const gus = { uid: 'org-gus', name: 'Gustavo', role: 'organizer' };
const tin = { uid: 'org-tin', name: 'Martín', role: 'organizer' };

function memStore() {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = DEMO_STORAGE_KEY + '-v306-' + Math.random().toString(36).slice(2);
  store.setActor(gus);
  return { store, load: () => JSON.parse(mem.get(store.key)) };
}

async function guestInMatch(store, load, hostName = 'Anfitrión Ficticio') {
  const hostId = await store.addRoster({ name: hostName, phone: '11 5555-0170' }, 'Gustavo');
  const matchId = await store.addMatch({ date: '2026-12-19', time: '20:00', price: 5000 }, 'Gustavo');
  const match = () => ({ id: matchId, date: '2026-12-19', ...load().matches[matchId] });
  const hostPlayer = await store.addPlayer(match(), { name: hostName, phone: '11 5555-0170', rosterId: hostId }, 'Gustavo');
  const guestName = 'Invitado 1 (' + hostName + ')';
  const guestPlayer = await store.addPlayer(match(), { name: guestName, invitedBy: hostPlayer, guestAuto: true }, 'Gustavo');
  const guestRoster = await store.addRoster({ name: guestName, phone: '' }, 'Gustavo');
  await store.updatePlayer(guestPlayer, { rosterId: guestRoster });
  return { guestName, guestPlayer, guestRoster };
}

test('v306: invitado automático + WhatsApp de un jugador de mi agenda: conserva nombre y apodo, y el partido toma el nombre agendado', async () => {
  const { store, load } = memStore();
  await store.init();
  const knownId = await store.addRoster({ name: 'Contacto Agendado Ficticio', shortName: 'Agendado', phone: '11 5555-0181' }, 'Gustavo');
  const { guestName, guestPlayer, guestRoster } = await guestInMatch(store, load);
  const kept = await store.updateRoster(guestRoster, { name: guestName, phone: '11 5555-0181' });
  assert.equal(kept, knownId);
  const db = load();
  assert.equal(db.roster[guestRoster], undefined);
  assert.equal(db.roster[knownId].name, 'Contacto Agendado Ficticio');
  assert.equal(db.roster[knownId].shortName, 'Agendado');
  const player = db.players[guestPlayer];
  assert.equal(player.rosterId, knownId);
  assert.equal(player.name, 'Contacto Agendado Ficticio');
  assert.equal(player.guestAuto, false);
});

test('v306: invitado automático + WhatsApp de un jugador de otro organizador (link): toma el nombre real, no «Invitado 1 (…)»', async () => {
  const { store, load } = memStore();
  await store.init();
  store.setActor(tin);
  const foreignId = await store.addRoster({ name: 'Jugador Ajeno Ficticio', shortName: 'Ajeno', phone: '11 5555-0182', phoneShared: false }, 'Martín');
  store.setActor(gus);
  const { guestName, guestPlayer, guestRoster } = await guestInMatch(store, load);
  const kept = await store.updateRoster(guestRoster, { name: guestName, phone: '11 5555-0182' });
  assert.equal(kept, foreignId);
  const db = load();
  assert.equal(db.roster[foreignId].name, 'Jugador Ajeno Ficticio');
  assert.equal(db.roster[foreignId].shortName, 'Ajeno');
  assert.ok((db.roster[foreignId].holders || []).includes('org-gus'));
  const own = db.roster[foreignId].names?.['org-gus'];
  assert.ok(!own || !/^Invitado/i.test(own.name || ''), 'no guarda «Invitado 1 (…)» como nombre propio');
  assert.equal(rosterSeenBy({ id: foreignId, ...db.roster[foreignId] }, gus).name, 'Jugador Ajeno Ficticio');
  assert.ok((db.contacts?.roster?.[foreignId]?.readers || []).includes('org-gus'));
  const player = db.players[guestPlayer];
  assert.equal(player.rosterId, foreignId);
  assert.equal(player.name, 'Jugador Ajeno Ficticio');
  assert.equal(player.guestAuto, false);
});

test('v306: si se escribió a mano un nombre real al unir, se sigue respetando', async () => {
  const { store, load } = memStore();
  await store.init();
  store.setActor(tin);
  const foreignId = await store.addRoster({ name: 'Jugador Ajeno Ficticio', phone: '11 5555-0183' }, 'Martín');
  store.setActor(gus);
  const mine = await store.addRoster({ name: 'Nombre Escrito A Mano', phone: '' }, 'Gustavo');
  const kept = await store.updateRoster(mine, { name: 'Nombre Escrito A Mano', phone: '11 5555-0183' });
  assert.equal(kept, foreignId);
  assert.equal(load().roster[foreignId].names['org-gus'].name, 'Nombre Escrito A Mano');
  assert.equal(load().roster[foreignId].name, 'Jugador Ajeno Ficticio');
});

test('v306: openPhoneForm no vuelve a pisar el nombre agendado del anotado', () => {
  const app = read('js/app.js');
  assert.match(app, /const keptName = keptPerson && isAutoGuestName\(name\) && !isAutoGuestName\(keptPerson\.name\)/);
  assert.match(app, /await app\.store\.updatePlayer\(player\.id, \{ phone: parsed\.wa, rosterId: kept, \.\.\.rename \}\);/);
  const store = read('js/store.js');
  assert.match(store, /function keptMergeData\(dup, data, actor\)/);
});

test('v306: versión f7c-v307', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v307';/);
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v307';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) assert.match(read(page), /f7c-v307/, page);
});
