// v338: tocar un nombre de la lista de invitados lo elige.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as guests from '../js/self-guests.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('js/app.js');

test('v338: versión', () => {
  assert.match(read('sw.js'), /f7c-v345/);
  assert.match(app, /APP_VERSION = 'f7c-v345'/);
});

/* DOM mínimo para correr bindSelfGuests de verdad. */
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function matches(el, sel) {
  const m = /^([a-z]*)((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/.exec(sel);
  if (!m) throw new Error('selector ' + sel);
  if (m[1] && el.tag !== m[1]) return false;
  for (const c of m[2].split('.').filter(Boolean)) if (!el.cls.has(c)) return false;
  for (const a of m[3].match(/\[[^\]]+\]/g) || []) {
    const [k, v] = a.slice(1, -1).split('=');
    const key = camel(k.replace(/^data-/, ''));
    if (!(key in el.dataset)) return false;
    if (v !== undefined && el.dataset[key] !== v.replace(/"/g, '')) return false;
  }
  return true;
}
class Target {
  constructor() { this.ls = []; }
  addEventListener(type, fn, opt) { this.ls.push({ type, fn, cap: opt === true || !!opt?.capture }); }
  removeEventListener(type, fn) { this.ls = this.ls.filter((l) => !(l.type === type && l.fn === fn)); }
}
class El extends Target {
  constructor(tag, cls = '', dataset = {}) {
    super();
    this.tag = tag; this.cls = new Set(cls.split(' ').filter(Boolean)); this.dataset = dataset;
    this.kids = []; this.parent = null; this.value = '';
    this.classList = { toggle: (c, on) => (on ? this.cls.add(c) : this.cls.delete(c)), remove: (c) => this.cls.delete(c), add: (c) => this.cls.add(c) };
  }
  add(k) { k.parent = this; this.kids.push(k); return k; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n.root === true; }
  get nextElementSibling() { const s = this.parent.kids; return s[s.indexOf(this) + 1] || null; }
  matches(sel) { return matches(this, sel); }
  closest(sel) { for (let n = this; n; n = n.parent) if (n.matches(sel)) return n; return null; }
  all() { return this.kids.flatMap((k) => [k, ...k.all()]); }
  querySelector(sel) { return this.all().find((k) => k.matches(sel)) || null; }
  querySelectorAll(sel) { return this.all().filter((k) => k.matches(sel)); }
  remove() { if (this.parent) { this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; } }
  insertAdjacentHTML(_, html) {
    const box = parseBox(html);
    box.parent = this.parent;
    this.parent.kids.splice(this.parent.kids.indexOf(this) + 1, 0, box);
  }
  blur() { if (this.doc.activeElement === this) { this.doc.activeElement = this.doc.body; this.onBlur?.(); } }
}
function parseBox(html) {
  const box = new El('div', 'hitbox sg-pick');
  for (const m of html.matchAll(/data-sg-pick="([^"]*)" data-sg-index="(\d+)" data-match="([^"]*)"/g)) {
    box.add(new El('button', 'sg-pick-item', { sgPick: m[1], sgIndex: m[2], match: m[3] }));
  }
  return box;
}

function harness(names = ['Lautaro', '']) {
  const win = new Target();
  const doc = new Target();
  doc.body = new El('body'); doc.body.root = true; doc.activeElement = doc.body;
  doc.querySelector = (s) => doc.body.querySelector(s);
  const drafts = new Map([['m1', { names: [...names], open: false, errors: [], suggest: null, limitHit: false }]]);
  const book = ['Lautaro', 'Beto', 'Benja', 'Ciro'];
  const suggest = (match, d, i) => {
    const list = guests.guestPickList({ book, names: d.names, index: i, mode: d.suggest.mode });
    return list.length ? list.map((n) => '<button data-sg-pick="' + n + '" data-sg-index="' + i + '" data-match="m1">').join('') : '';
  };
  const paint = (d) => {
    const list = new El('ul');
    d.names.forEach((n, i) => {
      const row = list.add(new El('div', 'friend-row sg-row'));
      const wrap = row.add(new El('div', 'name-wrap'));
      const input = wrap.add(new El('input', 'friend-name', { sgName: String(i), match: 'm1' }));
      input.value = n; input.doc = doc;
      if (d.suggest?.index === i) { const h = suggest({ id: 'm1' }, d, i); if (h) row.add(parseBox(h)); }
    });
    doc.body.kids = []; doc.body.add(list); doc.activeElement = doc.body;
    return list;
  };
  const start = app.includes('let sgPickTap') ? app.indexOf('let sgPickTap') : app.indexOf('function bindSelfGuests(');
  const src = app.slice(start, app.indexOf('\nvar sgBooks;'));
  const env = {
    window: win, document: doc, CSS: { escape: (s) => s },
    $: (s) => (s === '#self-list' ? doc.body.kids[0] : doc.body.querySelector(s)),
    sgDrafts: drafts, sgDraft: (id) => drafts.get(id), sgSuggestHtml: suggest, matchById: (id) => ({ id }),
    createGuestPickTap: guests.createGuestPickTap,
    sgHasArrow: () => false, sgArrowHtml: () => '', sgArrowLabel: () => '', sgArrowTap: null, sgRefresher: null, sgShown: (d, i) => d.names[i], sgLabels: () => ({ view: { rosterIdOf: () => '' } }),
  };
  const keys = Object.keys(env);
  const api = new Function(...keys, 'paint', [
    "let viewHtml = '';",
    'function renderPlayerSignup(person) {',
    "  const d = sgDrafts.get('m1');",
    '  const html = JSON.stringify([d.names, d.suggest, d.limitHit]);',
    '  if (html === viewHtml) return;',
    '  viewHtml = html;',
    '  paint(d);',
    '  bindSelfGuests(person);',
    '}',
    src,
    'return { render: renderPlayerSignup };',
  ].join('\n'))(...keys.map((k) => env[k]), paint);
  const person = { id: 'r1' };
  api.render(person);
  const fire = (target, type, extra = {}) => {
    const ev = { type, target, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 50, clientY: 50, detail: 1, cancelable: true, defaultPrevented: false, stopped: false, ...extra };
    ev.preventDefault = () => { ev.defaultPrevented = true; };
    ev.stopPropagation = () => { ev.stopped = true; };
    const path = [];
    for (let n = target; n; n = n.parent) path.push(n);
    if (target.isConnected) path.push(doc, win);
    const run = (n, cap) => { for (const l of [...n.ls]) if (l.type === type && l.cap === cap) l.fn(ev); };
    for (const n of [...path].reverse()) { run(n, true); if (ev.stopped) return ev; }
    for (const n of path) { run(n, false); if (ev.stopped) return ev; }
    return ev;
  };
  const input = (i) => doc.body.all().find((e) => e.dataset.sgName === String(i));
  const item = (n) => doc.body.all().find((e) => e.dataset.sgPick === n);
  const focus = (i) => { const el = input(i); fire(el, 'pointerdown'); doc.activeElement = el; fire(el, 'focusin'); return el; };
  const type = (i, v) => { const el = doc.activeElement === input(i) ? input(i) : focus(i); el.value = v; fire(el, 'input'); return el; };
  const tap = (n, between = () => {}, extra = {}) => {
    const b = item(n);
    fire(b, 'pointerdown', extra);
    between();
    // El navegador sigue mandando el gesto aunque el botón se haya reemplazado.
    fire(b.isConnected ? b : doc.body, 'pointerup', extra);
    fire(b, 'touchend', extra);
    const under = b.isConnected ? b : (item(n) || doc.body);
    fire(under, 'mousedown', extra);
    fire(under, 'mouseup', extra);
    fire(under, 'click', extra);
  };
  const d = drafts.get('m1');
  const shown = () => d.names.map((_, i) => input(i).value);
  const open = () => !!doc.body.querySelector('.sg-pick');
  return { d, fire, input, item, focus, type, tap, shown, open, doc, render: () => api.render(person) };
}

test('v338: volver a elegir el mismo nombre repinta el campo', () => {
  const h = harness();
  h.type(1, 'B');
  h.tap('Beto');
  assert.deepEqual(h.shown(), ['Lautaro', 'Beto']);
  h.type(1, 'B');
  assert.ok(h.open());
  h.tap('Beto');
  assert.deepEqual(h.shown(), ['Lautaro', 'Beto']);
  assert.equal(h.open(), false);
});

test('v338: un input del teclado entre soltar y el click no pierde la elección', () => {
  const h = harness();
  const el = h.type(1, 'B');
  const b = h.item('Beto');
  h.fire(b, 'pointerdown');
  h.fire(b, 'pointerup');
  h.fire(b.isConnected ? b : h.doc.body, 'mousedown');
  h.fire(el, 'input');
  h.fire(b, 'mouseup');
  h.fire(b, 'click');
  assert.deepEqual(h.shown(), ['Lautaro', 'Beto']);
  assert.equal(h.open(), false);
});

test('v338: si la lista se corre mientras el dedo está apoyado, elige el nombre tocado', () => {
  const h = harness();
  h.type(1, 'B');
  const b = h.item('Beto');
  const other = h.item('Benja');
  h.fire(b, 'pointerdown');
  h.fire(other, 'pointerup');
  h.fire(other, 'mousedown');
  h.fire(other, 'mouseup');
  h.fire(other, 'click');
  assert.deepEqual(h.shown(), ['Lautaro', 'Beto']);
});

test('v338: blur, input y repintado mientras el dedo está apoyado', () => {
  for (const how of ['blur', 'input', 'render']) {
    const h = harness();
    const el = h.type(1, 'B');
    h.tap('Benja', () => {
      if (how === 'blur') el.blur();
      if (how === 'input') h.fire(el, 'input');
      if (how === 'render') { h.d.limitHit = true; h.render(); }
    });
    assert.deepEqual(h.shown(), ['Lautaro', 'Benja'], how);
    assert.equal(h.open(), false, how);
  }
});

test('v338: lo que manda el teclado al cerrarse o tarde no pisa la elección', () => {
  const h = harness();
  const el = h.type(1, 'B');
  el.onBlur = () => h.fire(el, 'input');
  h.tap('Beto');
  assert.deepEqual(h.d.names, ['Lautaro', 'Beto']);
  const now = h.input(1);
  now.value = 'B';
  h.fire(now, 'input');
  now.value = 'B';
  h.fire(now, 'compositionend');
  assert.deepEqual(h.d.names, ['Lautaro', 'Beto']);
  assert.deepEqual(h.shown(), ['Lautaro', 'Beto']);
  assert.equal(h.open(), false);
  h.type(1, 'Betox');
  assert.equal(h.d.names[1], 'Betox');
});

test('v338: deslizar la lista no elige', () => {
  const h = harness();
  h.d.suggest = { index: 1, mode: 'all' };
  h.render();
  const b = h.item('Ciro');
  h.fire(b, 'pointerdown');
  h.fire(b, 'pointermove', { clientY: 90 });
  h.fire(b, 'pointerup', { clientY: 90 });
  h.fire(b, 'click');
  assert.equal(h.d.names[1], '');
  h.fire(b, 'pointerdown');
  h.fire(b, 'pointercancel');
  assert.equal(h.d.names[1], '');
  h.tap('Ciro');
  assert.deepEqual(h.shown(), ['Lautaro', 'Ciro']);
});

test('v338: mouse y teclado siguen eligiendo en cualquier campo', () => {
  const h = harness(['', '']);
  h.type(0, 'c');
  h.tap('Ciro', () => {}, { pointerType: 'mouse', button: 0 });
  assert.deepEqual(h.shown(), ['Ciro', '']);
  h.type(1, 'b');
  h.fire(h.item('Benja'), 'keydown');
  h.fire(h.item('Benja'), 'click', { detail: 0 });
  assert.deepEqual(h.shown(), ['Ciro', 'Benja']);
  assert.equal(h.open(), false);
});
