// v341: flecha para abrir y cerrar la lista de invitados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as guests from '../js/self-guests.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const { guestPickAvailable } = guests;

test('v341: versión', () => {
  assert.match(read('sw.js'), /f7c-v345/);
  assert.match(app, /APP_VERSION = 'f7c-v345'/);
});

test('v341: la flecha aparece solo si queda algo para elegir', () => {
  const book = ['Leo', 'Nico', 'Tomi'];
  assert.equal(guestPickAvailable({ book: [], names: [''] }), false);
  assert.equal(guestPickAvailable({ book, names: [''] }), true);
  assert.equal(guestPickAvailable({ book, names: ['Zzz'] }), true);
  assert.equal(guestPickAvailable({ book, names: ['Leo', 'Nico', ''] , index: 2 }), true);
  assert.equal(guestPickAvailable({ book, names: ['Leo', 'Nico', 'tomi'], index: 2 }), false);
  assert.equal(guestPickAvailable({ book, names: ['Leo', 'Nico', 'Tomi'], index: 0 }), false);
  assert.equal(guestPickAvailable({ book, names: ['Leo', 'Nico', 'Tom'], index: 2 }), true);
  assert.equal(guestPickAvailable({ book, names: [''], own: book.map((name) => ({ name })) }), false);
  assert.equal(guestPickAvailable({ book, names: ['Leo', ''], index: 1, own: [{ name: 'Nico' }, { name: 'Tomi' }] }), false);
});

test('v341: flecha SVG con su estado y sin el aviso vacío', () => {
  const fn = app.slice(app.indexOf('const SG_ARROW'), app.indexOf('function sgSuggestHtml('));
  assert.match(fn, /<svg viewBox="0 0 24 24"/);
  assert.match(fn, /'Cerrar la lista' : 'Ver invitados anteriores'/);
  assert.match(fn, /aria-expanded=/);
  assert.ok(!app.includes('🔍'));
  assert.equal(guests.GUEST_PICK_EMPTY, undefined);
  assert.ok(!app.includes('sg-pick-empty') && !css.includes('sg-pick-empty'));
  assert.match(css, /\.search\[aria-expanded="true"\] svg \{ transform: rotate\(180deg\); \}/);
});

test('v341: una sola lista abierta, Escape y foco conservado', () => {
  const bind = app.slice(app.indexOf('function bindSelfGuests('), app.indexOf('\nvar sgBooks;'));
  assert.match(bind, /for \(const \[id, other\] of sgDrafts\) if \(id !== matchId\) other\.suggest = null;/);
  assert.match(bind, /if \(sgShown\(d, i\) === input\.value\) return;/);
  assert.match(bind, /event\.key !== 'Escape'/);
  assert.match(bind, /selector: '\[data-sg-search\]'/);
  assert.match(app, /sgRefreshForms\(person\)\) return;/);
  assert.match(app, /sgRestoreFocus\(sgFocus\);/);
});
