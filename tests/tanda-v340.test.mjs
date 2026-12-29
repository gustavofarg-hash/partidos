// v340: la × afuera del campo del invitado y el texto del máximo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUEST_LIMIT_TEXT } from '../js/self-guests.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');

test('v340: versión', () => {
  assert.match(read('sw.js'), /f7c-v340/);
  assert.match(app, /APP_VERSION = 'f7c-v340'/);
});

test('v340: texto del máximo de invitados', () => {
  assert.equal(GUEST_LIMIT_TEXT, 'Llegaste al máximo de invitados');
  for (const f of ['js/app.js', 'js/self-guests.js', 'js/store.js']) assert.ok(!read(f).includes('límite de jugadores permitido'), f);
});

test('v340: la × queda fuera del recuadro del campo', () => {
  const fn = app.slice(app.indexOf('function sgFormHtml('), app.indexOf('function sgPayHtml('));
  const start = fn.indexOf('<div class="name-wrap');
  const wrap = fn.slice(start, fn.indexOf('</div>', start));
  assert.ok(wrap.includes('data-sg-name') && wrap.includes('data-sg-search'));
  assert.ok(!wrap.includes('data-sg-remove'));
  assert.equal(fn.split('data-sg-remove').length, 2);
  assert.match(css, /#self-list \.sg-form \.sg-row \{ display: grid; grid-template-columns: minmax\(0, 1fr\) 44px; column-gap: 7px;/);
  assert.match(css, /#self-list \.sg-form \.sg-row > \.gx \{\s*grid-column: 2; grid-row: 1;/);
});
