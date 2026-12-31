// v350: cartel de Promo especial en el mismo lugar y con la misma forma que la promo normal;
// sin precio tachado; el buscador de «Agregar amigos» no marca el campo interno. Solo nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { promoForPlayer, hasSpecialPromo } from '../js/prices.js';
import { selfPayLines } from '../js/self-pay.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

function rules() {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ selector: m[1].trim(), body: m[2].trim() });
  return out;
}
function decls(body) {
  return Object.fromEntries(body.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf(':');
    return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
  }));
}

const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
const matches = [
  { id: 'm1', date: '2027-01-03', time: '19:00', price: 5000 },
  { id: 'm2', date: '2027-01-03', time: '20:00', price: 5000 },
];
const row = (id, matchId, extra = {}) => ({ id, matchId, matchDate: '2027-01-03', name: 'Dante Ferreyra', rosterId: 'r_dante', waiting: false, ...extra });

function context(players) {
  const state = { players, roster: [], matches, prices };
  const ctx = {
    esc: String,
    formatARS: (n) => '$' + Number(n).toLocaleString('es-AR'),
    hasSpecialPromo,
    promoOf: (player) => promoForPlayer({ player, ...state }),
  };
  vm.createContext(ctx);
  vm.runInContext(app.slice(app.indexOf('function promoBadgeHtml(promo) {'), app.indexOf('function sortedMatches()')), ctx);
  return ctx;
}

test('v350: la Promo especial de un solo partido se dibuja con el mismo cartel que la promo normal', () => {
  const special = row('p1', 'm1', { specialPrice: 4000 });
  const ctx = context([special]);
  assert.equal(ctx.promoBadge(special), '<div class="promo-badge special-badge">Promo especial · $4.000</div>');
  assert.equal(ctx.specialSlotExtra(special, matches[0]), '');

  const a = row('p1', 'm1');
  const b = row('p2', 'm2');
  const normal = context([a, b]);
  assert.equal(normal.promoBadge(a), '<div class="promo-badge">Promo 2 partidos por $9.000</div>');
});

test('v350: con varios partidos el mismo día se conserva el detalle del día', () => {
  const a = row('p1', 'm1', { specialPrice: 4000 });
  const b = row('p2', 'm2');
  const ctx = context([a, b]);
  assert.match(ctx.promoBadge(a), /special-badge">Promo especial</);
  assert.equal(ctx.promoBadge(b), '');
  assert.match(ctx.specialSlotExtra(a, matches[0]), /Total del día/);
});

test('v350: en la fila del partido el cartel va justo debajo de las líneas de pago', () => {
  const render = app.slice(app.indexOf('function renderMatch(id) {'), app.indexOf('function ', app.indexOf('function renderMatch(id) {') + 10));
  assert.match(render, /payMarkup\(p\)\}\s*\$\{promoBadge\(p\)\}\s*<\/div>/);
});

test('v350: el cartel de Promo especial solo cambia los colores', () => {
  const special = rules().filter((r) => /special-badge/.test(r.selector));
  assert.equal(special.length, 1);
  assert.deepEqual(decls(special[0].body), { background: 'var(--special)', color: 'var(--special-ink)' });

  const normal = decls(rules().find((r) => r.selector === '.promo-badge').body);
  const selfRules = rules().filter((r) => /special-self/.test(r.selector));
  assert.equal(selfRules.length, 1);
  const self = decls(selfRules[0].body);
  for (const k of ['padding', 'border-radius', 'font-size', 'font-weight']) assert.equal(self[k], normal[k], k);
  assert.equal(self.background, 'var(--special)');
  assert.equal(self.color, 'var(--special-ink)');
  const lines = selfPayLines({ paid: false, dueAmount: 4000, duePromo: 'Promo especial' }, { pending: true, promo: true });
  assert.ok(JSON.stringify(lines).includes('special-self'), JSON.stringify(lines));
});

test('v350: no queda el precio normal tachado junto a la Promo especial', () => {
  assert.doesNotMatch(app, /special-strike/);
  assert.doesNotMatch(css, /special-strike/);
});

test('v350: el buscador de Agregar amigos conserva el borde azul exterior y no marca el campo interno', () => {
  const all = rules();
  const inner = all.find((r) => r.selector.includes('.friends-searchbox #friends-search:focus'));
  assert.ok(inner);
  assert.deepEqual(decls(inner.body), { border: '0', outline: 'none', 'box-shadow': 'none', background: 'transparent' });
  const outer = all.find((r) => r.selector === '.friends-searchbox:focus-within');
  assert.equal(decls(outer.body)['border-color'], 'var(--accent, #2563eb)');
  assert.ok(all.some((r) => r.selector === '.friend-opt.sel' && /border-color:\s*#65a30d/.test(r.body)));
});

test('v350: versión', () => {
  assert.match(read('sw.js'), /f7c-v350/);
  assert.match(app, /APP_VERSION = 'f7c-v350'/);
});
