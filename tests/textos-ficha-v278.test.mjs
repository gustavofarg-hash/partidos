// v278: ficha del jugador, bloque para anotarlo en próximos partidos: título y ayuda nuevos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const section = app.slice(app.indexOf('function partidosSection'), app.indexOf('function signupButtonLabel'));

test('el bloque de anotarlo se titula «Próximos partidos:» con la ayuda nueva', () => {
  assert.match(section, /<h2>Próximos partidos:<\/h2>/);
  assert.ok(section.includes('<p class="hint">Para anotarlo marcá los partidos y al final tocá el botón Anotar. Si el partido está completo lo agrega a la lista de espera.</p>'));
  assert.doesNotMatch(section, /<h2>Partidos<\/h2>/);
  assert.doesNotMatch(app, /Elegí los próximos y anotalo de una/);
});

test('el botón del final no cambia: «Anotar en N partidos»', () => {
  const label = app.slice(app.indexOf('function signupButtonLabel'), app.indexOf('function bindPartidos'));
  assert.match(label, /'Anotar en 1 partido'/);
  assert.match(label, /`Anotar en \$\{count\} partidos`/);
  assert.match(section, /id="btn-signup"/);
});

test('el bloque de anotarlo no depende de «Partidos jugados»', () => {
  assert.match(section, /<h2>Próximos partidos:<\/h2>/);
});
