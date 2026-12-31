// v348: las deudas vuelven a mostrar nombre, «transf. después» y monto en una sola línea.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

function rules(selector) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map((s) => s.trim()).includes(selector)) out.push(m[2]);
  }
  return out;
}

test('v348: nombre, transf. después y monto en una línea, como en v345', () => {
  const player = rules('.owe-list .owe-player');
  const name = rules('.owe-list .owe-name');
  assert.equal(player.length, 1);
  assert.match(player[0], /display:\s*flex;\s*justify-content:\s*space-between;\s*align-items:\s*center;\s*gap:\s*8px;/);
  assert.doesNotMatch(player[0], /flex-wrap:\s*wrap/);
  assert.deepEqual(name.map((s) => s.trim()), ['flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;']);
  assert.doesNotMatch(css, /calc\(100% - 88px\)/);
});

test('v348: solo la fila con promo normal suma el cartel debajo', () => {
  assert.match(rules('.owe-list .owe-player:has(> .owe-detail)').join(';'), /flex-wrap:\s*wrap/);
  assert.match(rules('.owe-detail').join(';'), /flex:\s*0 0 100%/);
});

test('v348: versión', () => {
  assert.match(read('sw.js'), /f7c-v350/);
  assert.match(read('js/app.js'), /APP_VERSION = 'f7c-v350'/);
});
