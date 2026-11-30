// v277: mientras el mes/año carga, la tarjeta no muestra 0 partidos ni recuadros de $0 / Te quedaron en rojo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
const card = app.slice(app.indexOf('function statsPeriodCardHtml'), app.indexOf('function statsExpenseBlock'));
const periodFn = app.slice(app.indexOf('function statsPeriodBody'), app.indexOf('async function resolveAwaiting'));

test('si el período todavía carga, la tarjeta solo tiene el título y el aviso de carga', () => {
  assert.match(card, /if \(wait\) return statsCardWrap\(`\$\{name\}\$\{wait\}`/);
  assert.doesNotMatch(card.split('if (wait)')[1].split('const countId')[0], /periodCountLabel|stats-entitled|statsCardMoneyHtml|formatARS|Te correspondió|Te quedaron|Total gastado/);
  assert.match(card, /statsCardMoneyHtml\(grain, bucket\.key, entitled/);
  assert.match(periodFn, /Cargando el mes…/);
  assert.match(periodFn, /Sumando los meses…/);
  assert.match(periodFn, /grain === 'month' && !ready\(bucket\.key\) \? '<span class="hint">Cargando el mes…<\/span>'/);
  assert.match(periodFn, /\$\{wait \? '' : statsExpenseBlock\(grain, bucket\.key, entitled\)\}/);
});

test('no agrega lecturas de Firestore para este placeholder', () => {
  const load = store.slice(store.indexOf('async loadStatsRange'), store.indexOf('syncDay('));
  assert.doesNotMatch(load, /collection\(this\.db, 'expenses'\)|getDocs\([^)]*expenses/);
  const patchHasNewWatch = (store.match(/watch\('expenses'/g) || []).length;
  assert.equal(patchHasNewWatch, 1);
});
