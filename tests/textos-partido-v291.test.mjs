// v291: textos del formulario de partido y filas tocables del detalle del mes.
// Datos ficticios solo en aserciones de código, sin teléfonos ni nombres reales nuevos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const ACCESS_HINT = "Marcar qué organizadores pueden ver el partido y anotar jugadores. 'Límite' es el máximo de jugadores (titulares + espera) que puede anotar ese organizador. Si se deja vacío no hay límite.";

test('versión f7c-v291 y reglas intactas respecto de esta entrega', () => {
  assert.match(sw, /const VERSION = 'f7c-v291'/);
  assert.match(app, /const APP_VERSION = 'f7c-v291'/);
  assert.equal(createHash('sha256').update(rules).digest('hex'), '5597a4694739ffa85f83bba289fd8be5a6b0f0db5056ad87b8df4ae3c8fead35');
});

test('el formulario de partido ya no tiene la ayuda del valor ni un ejemplo en Nota', () => {
  const formAt = app.indexOf('function openMatchForm');
  const formEnd = app.indexOf('function openImport', formAt);
  const form = app.slice(formAt, formEnd);
  assert.equal(form.includes('Por jugador. Arranca con el valor de Ajustes y se puede cambiar en este partido.'), false);
  assert.match(form, /<span>Nota \(opcional\)<\/span>/);
  assert.equal(/name="note"[^>]*placeholder=/.test(form), false);
  assert.equal(form.toLowerCase().includes('cancha 2'), false);
  assert.match(form, /<span>Visible para los jugadores en Autoservicio<\/span>/);
  assert.equal(form.includes('<span>Visible para los jugadores</span>'), false);
});

test('el texto de Quién entra es exactamente el pedido', () => {
  const accessAt = app.indexOf('function accessEditor');
  const accessEnd = app.indexOf('function readAccessForm', accessAt);
  const block = app.slice(accessAt, accessEnd);
  assert.equal(block.includes(ACCESS_HINT), true);
  assert.equal(block.includes('Quién puede ver este partido y quién puede anotar. El límite cuenta titulares y lista de espera. Vacío = sin límite.'), false);
});

test('cada fila del detalle del mes abre el partido con el mismo hash del Historial', () => {
  const from = app.indexOf('const list = items.map((item) => {');
  const to = app.indexOf('detail = `<ul class="played-list stats-month-detail"', from);
  const block = app.slice(from, to);
  assert.match(block, /href="#\/partido\/\$\{encodeURIComponent\(id\)}"/);
  assert.match(block, /if \(!id\) return `<li class="played-item">\$\{body\}<\/li>`/);
  assert.match(css, /a\.played-item \{ text-decoration: none; color: inherit; cursor: pointer; \}/);
  // Misma apertura que la lista del Historial.
  assert.match(app, /href="#\/partido\/\$\{encodeURIComponent\(m\.id\)}"/);
});
