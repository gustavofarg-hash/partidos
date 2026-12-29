// v322: ❌ sobre un anfitrión «a confirmar» con invitados: avisa, saca al anfitrión y a todos sus invitados,
// y lo pagado pasa a saldo a favor del anfitrión, salvo lo pagado por un invitado agendado con WhatsApp,
// que queda como saldo a favor propio de ese invitado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalStore } from '../js/store.js';
import { isAutoGuestName, joinNames } from '../js/guests.js';
import { personKey } from '../js/roster.js';
import { paidAmountToCredit } from '../js/credit.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');

function sliceFn(name) {
  const start = app.indexOf(`function ${name}(`);
  assert.ok(start > 0, name);
  const end = app.indexOf('\n}\n', start);
  return app.slice(start, end + 3);
}

function memoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

const roster = [
  { id: 'r-agus', name: 'Agus Agenda', phone: '11 5555-0191', hasPhone: true },
  { id: 'r-sin', name: 'Beto Sintel', phone: '', hasPhone: false },
];
const host = { id: 'h', name: 'Hugo Anfitrion', cash: 5000 };
const common = { id: 'g1', name: 'Invitado 1 (Hugo Anfitrion)', guestAuto: true, invitedBy: 'h', transfer: 3000 };
const scheduled = { id: 'g2', name: 'Agus Agenda', rosterId: 'r-agus', guestAuto: false, invitedBy: 'h', cash: 4000 };
const linkedNoPhone = { id: 'g3', name: 'Beto Sintel', rosterId: 'r-sin', guestAuto: false, invitedBy: 'h' };
const typed = { id: 'g4', name: 'Caro Escrita', guestAuto: false, invitedBy: 'h' };

const state = { roster };
const helpers = new Function('app', 'isAutoGuestName', 'shownName', 'paidAmountToCredit', 'joinNames', `
  ${sliceFn('guestScheduledWithWhatsApp')}
  ${sliceFn('rejectCreditBeneficiary')}
  ${sliceFn('rejectHostAskText')}
  return { guestScheduledWithWhatsApp, rejectCreditBeneficiary, rejectHostAskText };
`)(state, isAutoGuestName, (p) => p.name, paidAmountToCredit, joinNames);

test('versión f7c-v343', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v343'/);
  assert.match(app, /const APP_VERSION = 'f7c-v343'/);
  assert.match(read('index.html'), /f7c-v343/);
});

test('invitado agendado con WhatsApp: ficha con teléfono y no automático', () => {
  assert.equal(helpers.guestScheduledWithWhatsApp(scheduled), true);
  assert.equal(helpers.guestScheduledWithWhatsApp(common), false);
  assert.equal(helpers.guestScheduledWithWhatsApp(linkedNoPhone), false);
  assert.equal(helpers.guestScheduledWithWhatsApp(typed), false);
  assert.equal(helpers.guestScheduledWithWhatsApp({ ...common, rosterId: 'r-agus' }), false);
});

test('lo pagado por el anfitrión y el invitado común va al anfitrión; el agendado con WhatsApp a su propio crédito', () => {
  assert.equal(helpers.rejectCreditBeneficiary(host, host).id, 'h');
  assert.equal(helpers.rejectCreditBeneficiary(common, host).id, 'h');
  assert.equal(helpers.rejectCreditBeneficiary(linkedNoPhone, host).id, 'h');
  assert.equal(helpers.rejectCreditBeneficiary(scheduled, host).id, 'g2');
});

test('el cartel avisa que saca a los invitados y cómo quedan los pagos', () => {
  const text = helpers.rejectHostAskText(host, [common, scheduled]);
  assert.equal(text, [
    '¿Seguro que lo rechazás?',
    'También se sacan del partido todos sus invitados (Invitado 1 (Hugo Anfitrion) y Agus Agenda).',
    'Lo pagado por Hugo Anfitrion e Invitado 1 (Hugo Anfitrion) queda como saldo a favor de Hugo Anfitrion.',
    'Lo pagado por Agus Agenda (agendado con WhatsApp) queda como saldo a favor propio de Agus Agenda.',
  ].join('\n'));
  const unpaid = helpers.rejectHostAskText({ id: 'h', name: 'Hugo Anfitrion' }, [{ ...common, transfer: 0 }]);
  assert.doesNotMatch(unpaid, /saldo a favor/);
  assert.match(unpaid, /todos sus invitados/);
});

test('el ❌ solo cambia para un anfitrión a confirmar con invitados; «Quitar del partido» no cambia', () => {
  assert.match(app, /const guests = rejectHostGuests\(player\);\n\s+if \(guests\.length\) return rejectPendingHostWithGuests\(player, guests\);\n\s+if \(!\(await askConfirm\(REJECT_HOLD_ASK\)\)\) return;/);
  assert.match(app, /if \(!player \|\| player\.invitedBy\) return \[\];/);
  assert.match(app, /¿Quitar también a sus invitados/);
});

test('demo: se sacan anfitrión e invitados y los créditos quedan repartidos', async () => {
  memoryStorage();
  const store = new LocalStore();
  await store.init();
  const db = () => JSON.parse(localStorage.getItem('f7c-demo-db') || '{}');
  const mid = await store.addMatch({ date: '2099-12-03', time: '19:00', capacity: 14, price: 5000 }, 'Org');
  const match = () => ({ id: mid, ...db().matches[mid] });
  const rid = await store.addRoster({ name: 'Agus Agenda', phone: '11 5555-0191' }, 'Org');
  const h = await store.addPlayer(match(), { name: 'Hugo Anfitrion' }, 'Org');
  const g1 = await store.addPlayer(match(), { name: 'Invitado 1 (Hugo Anfitrion)', invitedBy: h, invitedByName: 'Hugo Anfitrion', guestAuto: true }, 'Org');
  const g2 = await store.addPlayer(match(), { name: 'Agus Agenda', rosterId: rid, invitedBy: h, invitedByName: 'Hugo Anfitrion', guestAuto: false }, 'Org');
  const pay = (id, amount) => store.setPayment(id, { paid: true, split: true, freePlay: false, cash: amount, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: 'Org' }, 'Org');
  await pay(h, 5000); await pay(g1, 3000); await pay(g2, 4000);
  await store.markHold(h);
  state.roster = Object.entries(db().roster || {}).map(([id, r]) => ({ id, ...r }));
  const players = () => Object.entries(db().players || {}).map(([id, p]) => ({ id, ...p }));
  const byId = (id) => players().find((p) => p.id === id);
  const hostNow = byId(h);
  assert.equal(hostNow.tentative, true);
  const all = players();
  const group = [byId(g1), byId(g2), hostNow];
  for (const person of group) {
    const beneficiary = helpers.rejectCreditBeneficiary(person, hostNow);
    const amount = paidAmountToCredit(person);
    const creditInput = amount > 0 ? {
      personKey: personKey(beneficiary, all),
      organizerUid: 'org-uid',
      organizerName: 'Org',
      name: beneficiary.name,
      rosterId: beneficiary.rosterId || '',
      delta: amount,
      reason: 'Rechazo de a confirmar (pago a crédito)',
      match: match(),
    } : null;
    await store.suspendRemoveWithCredit(person.id, { match: match(), creditInput, who: 'Org' });
  }
  assert.equal(byId(h), undefined);
  assert.equal(byId(g1), undefined);
  assert.equal(byId(g2), undefined);
  const credits = Object.values(db().credits || {});
  const sum = (name) => credits.filter((c) => c.name === name).reduce((a, c) => a + Number(c.amount), 0);
  assert.equal(sum('Hugo Anfitrion'), 8000);
  assert.equal(sum('Agus Agenda'), 4000);
});
