import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'js/app.js'), 'utf8');
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const cssBlock = css.slice(css.indexOf('/* v282:'));

const slotTpl = (() => {
  const start = app.indexOf('slots.push(`');
  const end = app.indexOf('</li>`);', start);
  return app.slice(start, end);
})();

test('en la lista del partido, ✅❌ van en la misma línea que el chip, en la columna de texto', () => {
  assert.match(slotTpl, /confirmTag\(p, \{ buttons: !readOnly \}\)/);
  assert.doesNotMatch(slotTpl, /\$\{readOnly \? '' : holdButtons\(p\)\}/);
  assert.match(slotTpl, /<div class="who" data-profile=/);
  assert.doesNotMatch(slotTpl, /<button type="button" class="who" data-profile=/);
  assert.match(app, /class="hold-line"/);
  assert.match(app, /const actions = buttons \? holdButtons\(p\) : ''/);
  // El clic en ✅❌ no abre la ficha: onRow corta el handler de la lista.
  const onRow = app.slice(app.indexOf('const onRow = (e) => {'), app.indexOf('const noPlayAdd'));
  assert.match(onRow, /return true;/);
  const slotsClick = app.slice(app.indexOf("$('#slots').onclick"), app.indexOf("$('#btn-copy').onclick"));
  assert.match(slotsClick, /if \(onRow\(e\)\) return;/);
});

test('el chip «A Confirmar» es violeta en claro y en html.dark, no naranja', () => {
  assert.match(cssBlock, /\.tag\.hold/);
  assert.match(cssBlock, /html\.dark \.tag\.hold/);
  assert.doesNotMatch(cssBlock, /@media\s*\(\s*prefers-color-scheme/);
  // v281 era naranja (#92400e / #fef3c7 / #f5c518); ahora violeta.
  assert.doesNotMatch(cssBlock, /#92400e|#fef3c7|#f5c518|#fde68a|#3a3118|#b45309/);
  assert.match(css, /\.tag\.hold\s*\{[^}]*#5b21b6[^}]*#ede9fe[^}]*#7c3aed/s);
  assert.match(css, /html\.dark \.tag\.hold\s*\{[^}]*#f3e8ff[^}]*#3b2460[^}]*#c4b5fd/s);
  assert.match(cssBlock, /#slots \.hold-line \.pending-icon/);
  assert.doesNotMatch(css, /#slots \.pending-actions \{ flex: none; align-self: center/);
});
