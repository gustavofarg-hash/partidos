// v326: al abrir una hoja (sobre todo la de Pago), si el contenido de .sheet-body desborda su alto máximo,
// el navegador le da el foco a .sheet-body. Como la animación de entrada «up» lo corre 40px hacia abajo,
// el diálogo se desplazaba 40px aunque tuviera overflow: hidden, y volvía a 0 durante la animación.
// Con overflow: clip el diálogo no se puede desplazar ni por código, y la hoja entra siempre igual.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('styles.css');

function rule(selector) {
  const start = css.indexOf(selector + ' {');
  assert.ok(start >= 0, 'falta la regla ' + selector);
  const end = css.indexOf('}', start);
  return css.slice(start, end);
}

test('v326: el diálogo de las hojas no se puede desplazar al abrir (overflow: clip)', () => {
  const body = rule('dialog.sheet[open]');
  assert.match(body, /overflow:\s*clip\s*;/);
  // La declaración clip va después de overflow: hidden, así gana en los navegadores que la entienden.
  assert.ok(body.indexOf('overflow: clip') > body.indexOf('overflow: hidden'), 'clip debe ir después de hidden');
});

test('v326: la animación de entrada de la hoja sigue siendo la misma', () => {
  assert.match(css, /@keyframes up \{ from \{ transform: translateY\(40px\); opacity: \.6; \} to \{ transform: none; opacity: 1; \} \}/);
  assert.match(rule('.sheet-body'), /animation: up \.2s ease-out;/);
});

test('v326: versión f7c-v332 en sw.js, js/app.js y HTMLs', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v332';/);
  assert.match(read('js/app.js'), /const APP_VERSION = 'f7c-v332';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v332/, page);
    assert.doesNotMatch(read(page), /f7c-v325/, page);
  }
});
