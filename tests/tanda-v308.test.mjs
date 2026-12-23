// v308: «Cancelar» del aviso de suspensión muestra «Próximos partidos:», texto nuevo del aviso,
// + y − del nivel en el perfil, y filtro «Jugadores con crédito». Nombres inventados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { creditPanelRows } from '../js/credit.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');

test('v308: Cancelar en el aviso de suspensión cierra diálogos, saca el foco y lleva a «Próximos partidos:» con resaltado', () => {
  assert.ok(app.includes('revealPartidosAfterSuspendCancel();'));
  assert.ok(!app.includes("sec.scrollIntoView({ behavior: 'smooth', block: 'start' });"));
  const fn = app.slice(app.indexOf('function revealPartidosAfterSuspendCancel()'), app.indexOf('function openSuspensionNote(card)'));
  assert.ok(fn.includes('closeSheet()'));
  assert.ok(fn.includes('active.blur()'));
  assert.ok(fn.includes('window.scrollTo('));
  assert.ok(fn.includes("sec.classList.add('partidos-flash')"));
  assert.ok(fn.includes('setTimeout(() => go(false), 450)'));
  assert.ok(read('styles.css').includes('#partidos.partidos-flash'));
  assert.ok(app.includes('<section class="profile-block" id="partidos">'));
});

test('v308: el aviso de suspensión dice «próximos partidos en los que está anotado»', () => {
  assert.ok(app.includes('hay que quitarlo de los próximos partidos en los que está anotado.'));
  assert.ok(!app.includes('próximos partidos donde participás'));
  assert.ok(app.includes('¿Querés quitarlo de todos los partidos y suspenderlo?'));
});

test('v308: + y − del nivel escriben el nuevo valor en el campo del perfil', () => {
  const start = app.indexOf('const nudgeLevel = (dir) => {');
  const body = app.slice(start, app.indexOf('if (levelInput && levelOk)', start));
  const setAt = body.indexOf('levelInput.value = formatted;');
  assert.ok(setAt > 0);
  assert.ok(setAt < body.indexOf('saveLevel(next);'));
  assert.ok(body.includes('syncLevelButtons();'));
});

test('v308: filtro «Jugadores con crédito» al lado de «Jugadores con deuda», solo crédito con este organizador', () => {
  // v316: los chips pasaron a la barra deslizable («Con deuda», «Con crédito»); el filtro vive en roster-filters.js.
  assert.ok(app.includes("chip('roster-debtors', 'Con deuda', debtOn)"));
  assert.ok(app.includes("chip('roster-creditors', 'Con crédito', creditOn)"));
  assert.ok(app.includes('credit: (person) => rosterPersonCredit(person),'));
  assert.ok(read('js/roster-filters.js').includes('if (credit) list = list.filter((person) => Number(ctx.credit?.(person)) > 0);'));
  assert.ok(app.includes('item.organizerUid === me.uid'));
  // Mismo jugador: crédito con otro organizador no cuenta para el logueado.
  const credits = [
    { personKey: 'r:jugDemo1', organizerUid: 'org-alfa', organizerName: 'Org Alfa', amount: 3000 },
    { personKey: 'r:jugDemo2', organizerUid: 'org-beta', organizerName: 'Org Beta', amount: 5000 },
  ];
  const mine = (key) => creditPanelRows(credits, [key], { uid: 'org-alfa', name: 'Org Alfa' }).find((row) => row.organizerUid === 'org-alfa')?.amount || 0;
  assert.equal(mine('r:jugDemo1'), 3000);
  assert.equal(mine('r:jugDemo2'), 0);
});

test('v308: versión f7c-v316', () => {
  assert.ok(read('sw.js').includes("const VERSION = 'f7c-v316';"));
  assert.ok(read('js/app.js').includes("const APP_VERSION = 'f7c-v316';"));
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) assert.ok(read(page).includes('f7c-v316'), page);
});
