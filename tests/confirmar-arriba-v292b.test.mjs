// v292b: «Tenés N pagos para confirmar» arriba, en todas las pestañas. Unidad (sin navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js');
const css = read('styles.css');
const index = read('index.html');
const sw = read('sw.js');
const rules = read('firestore.rules');
const fn = (name, next) => {
  const from = app.indexOf(name);
  assert.ok(from >= 0, name);
  return app.slice(from, app.indexOf(next, from));
};

test('el aviso vive en la zona de avisos de arriba, fuera de la vista de cada pestaña', () => {
  assert.match(index, /id="activity-banner"[^>]*><\/button>\s*<div class="confirm-top" id="confirm-top" hidden><\/div>\s*<main id="view"/);
  // renderHome ya no lo pinta dentro de Próximos: si no, saldría dos veces.
  assert.equal(/confirmBanner\(\)/.test(app), false);
  assert.match(app, /paintActivity\(\);\n  paintConfirmTop\(\);/);
});

test('el aviso es un botón: flecha ▾ cerrado, ▴ abierto, y no es un link a Registro', () => {
  const top = fn('function confirmTopHtml', 'function paintConfirmTop');
  assert.match(top, /<button type="button" class="remind-banner pay-confirm-toggle" id="confirm-banner"/);
  assert.equal(/href=/.test(top), false);
  assert.match(top, /\$\{open \? '▴' : '▾'\}/);
  assert.equal(top.includes('▸'), false);
  assert.match(top, /Tenés \$\{n\} \$\{n === 1 \? 'pago' : 'pagos'\} para confirmar/);
});

test('arriba de la primera fila: tildar todos y, a su derecha, Confirmar seleccionados', () => {
  const top = fn('function confirmTopHtml', 'function paintConfirmTop');
  const toolbar = top.indexOf('pay-confirm-toolbar');
  const all = top.indexOf('id="confirm-all"');
  const many = top.indexOf('id="confirm-many"');
  const list = top.indexOf('id="confirm-list"');
  assert.ok(toolbar >= 0 && toolbar < all && all < many && many < list);
});

test('cada fila: tilde a la izquierda, texto que abre la hoja de pago, ✅ y ❌ a la derecha', () => {
  const whole = fn('function confirmRowHtml', 'function confirmTopHtml');
  const row = whole.slice(whole.indexOf('return `<li'));
  assert.match(row, /data-open-pay=/);
  assert.ok(row.indexOf('data-confirm-pick') < row.indexOf('confirm-text') && row.indexOf('confirm-text') < row.indexOf('${attrs}'));
  assert.match(whole, /data-confirm-ok="\$\{esc\(row\.id\)\}" data-player=/);
  assert.match(whole, /data-confirm-no="\$\{esc\(row\.id\)\}" data-player=/);
  assert.match(row, /\$\{attrs\}[^>]*>✅<\/button>/);
  assert.match(row, /\$\{attrsNo\}[^>]*>❌<\/button>/);
  assert.equal(/Rechazar<|>Confirmar</.test(row), false);
  // El texto no está dentro del label del tilde: tocarlo abre la hoja y no marca la casilla.
  const label = row.slice(row.indexOf('<label'), row.indexOf('</label>'));
  assert.equal(label.includes('confirm-text'), false);
  assert.match(whole, /fmtWhen\(row\.match\)/);
});

test('✅ y ❌ usan la lógica de siempre (resolveAwaiting); Confirmar seleccionados suma solo lo tildado', () => {
  const rows = fn('async function resolveConfirmRows', 'function openConfirmPay');
  assert.match(rows, /resolveAwaiting\(playerId, \[id\], accept\)/);
  const bind = fn('function bindConfirmTop', 'async function resolveAwaiting');
  assert.match(bind, /resolveConfirmRows\(\[\[ok\.dataset\.player, ok\.dataset\.confirmOk\]\], true\)/);
  assert.match(bind, /resolveConfirmRows\(\[\[no\.dataset\.player, no\.dataset\.confirmNo\]\], false\)/);
  assert.match(bind, /\[data-confirm-pick\]:checked/);
  assert.match(bind, /if \(event\.target\.closest\('input, label'\)\) return;/);
});

test('tocar la fila abre la hoja de pago; quien no puede anotar ve una hoja solo para confirmar', () => {
  const open = fn('function openConfirmPay', 'function bindConfirmTop');
  assert.match(open, /canAdd\(match, actor\(\)\.uid\)\) openPaymentForm\(match, player\)/);
  assert.match(open, /else openAwaitingSheet\(match, player\)/);
});

test('hoja de pago: el receptor ve ✅❌ y no la ❌ de cancelar; quien lo cargó mantiene la ❌ de v292', () => {
  const list = fn('function awaitingSheetList', 'function bindAwaitingCancel');
  assert.match(list, /item\.toUid === uid/);
  assert.match(list, /data-sheet-confirm="ok"[^>]*>✅/);
  assert.match(list, /data-sheet-confirm="no"[^>]*>❌/);
  assert.match(list, /else if \(canCancelAwaiting\(item, uid\)\)/);
  assert.match(list, /class="pay-pending-row"/);
  const sheet = fn('async function resolveAwaitingInSheet', 'function openAwaitingSheet');
  assert.match(sheet, /resolveAwaiting\(playerId, \[itemId\], accept\)/);
});

test('Registro > Pagos ya no trae la sección de confirmar', () => {
  const registro = fn('function renderRegistro', 'function renderUsers');
  assert.equal(/confirm-queue|confirm-list|confirm-many|data-confirm-ok|confirmQueueHtml/.test(registro), false);
  assert.equal(app.includes('function confirmQueueHtml'), false);
});

test('el aviso se esconde sin sesión, con el candado del enlace y en la pantalla de alta', () => {
  assert.match(css, /html\.signed-out #confirm-top,/);
  assert.match(css, /html\.anon-lock #confirm-top,/);
  assert.match(css, /html:has\(#player-signup\) #confirm-top,/);
});

test('el worker conserva CACHE_REV (v293b: c, antes b en v292b), así los teléfonos con la versión anterior bajan lo nuevo', () => {
  assert.match(sw, /const VERSION = 'f7c-v293';/);
  assert.match(sw, /const CACHE_REV = 'c';/);
  assert.match(sw, /const CACHE = \(TRIAL \? 'prueba-' : ''\) \+ VERSION \+ '-' \+ CACHE_REV;/);
  assert.match(app, /const APP_VERSION = 'f7c-v293';/);
});

test('las reglas no cambian en v292b', () => {
  assert.match(rules, /hasOnly\(\['id', 'kind', 'amount', 'to', 'toUid', 'at', 'byUid'\]\)/);
});
