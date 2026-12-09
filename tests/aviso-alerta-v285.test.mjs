// v285: el aviso de nombre parecido arranca con «⚠️ ATENCIÓN ‼️» y suena/vibra al aparecer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  playAlertCue,
  similarPlayerAsk,
  splitAlertMessage,
  SIMILAR_NAME_ALERT,
} from '../js/similar-names.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('el texto del aviso empieza con ⚠️ ATENCIÓN ‼️ y sigue el texto actual', () => {
  assert.equal(SIMILAR_NAME_ALERT, '⚠️ ATENCIÓN ‼️');
  const text = similarPlayerAsk('Gonzalu Pérez', ['Gonzalo Pérez']);
  assert.ok(text.startsWith('⚠️ ATENCIÓN ‼️\n\n'));
  assert.match(text, /Ya hay un jugador con un nombre parecido en este partido: Gonzalo Pérez\. ¿Querés agregar igual a Gonzalu Pérez\?$/);
  const parts = splitAlertMessage(text);
  assert.equal(parts.lead, '⚠️ ATENCIÓN ‼️');
  assert.equal(
    parts.body,
    'Ya hay un jugador con un nombre parecido en este partido: Gonzalo Pérez. ¿Querés agregar igual a Gonzalu Pérez?',
  );
});

test('el diálogo de Agregar jugador pide el modo alerta y reproduce la señal', () => {
  const add = app.slice(app.indexOf('const hostLabel = usePick'), app.indexOf('function friendRowValues'));
  assert.match(add, /askConfirm\(similarPlayerAsk\(incomingName, similar\), \{ okText: 'Agregar igual', alert: true \}\)/);
  assert.match(app, /function askConfirm\(message, \{ danger = false, notice = false, okText = 'Aceptar', alert = false \} = \{\}\)/);
  assert.match(app, /class="ask-alert-lead"/);
  assert.match(app, /splitAlertMessage\(message\)/);
  assert.match(app, /playAlertCue\(\)/);
  // Solo en el camino del aviso, no en todos los askConfirm.
  const fn = app.slice(app.indexOf('function askConfirm'), app.indexOf('function askYesNo'));
  assert.match(fn, /if \(alert\)/);
  assert.match(fn, /playAlertCue\(\)/);
});

test('playAlertCue vibra [200, 100, 200] y no tira si no hay audio', () => {
  const patterns = [];
  const oscillators = [];
  playAlertCue({
    navigator: { vibrate(pattern) { patterns.push(pattern); return true; } },
    window: {},
  });
  assert.deepEqual(patterns, [[200, 100, 200]]);

  class FakeAudioContext {
    constructor() { this.currentTime = 0; this.closed = false; }
    createOscillator() {
      const osc = {
        type: '',
        frequency: { setValueAtTime(freq, at) { oscillators.push({ freq, at }); } },
        connect() {},
        start() {},
        stop() {},
      };
      return osc;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      };
    }
    close() { this.closed = true; return Promise.resolve(); }
  }
  const patterns2 = [];
  playAlertCue({
    navigator: { vibrate(pattern) { patterns2.push(pattern); return true; } },
    window: { AudioContext: FakeAudioContext },
  });
  assert.deepEqual(patterns2, [[200, 100, 200]]);
  assert.equal(oscillators.length, 2);
  assert.equal(oscillators[0].freq, 880);
  assert.equal(oscillators[1].freq, 698.46);
});

test('playAlertCue falla en silencio si vibrate o AudioContext tiran', () => {
  assert.doesNotThrow(() => playAlertCue({
    navigator: { vibrate() { throw new Error('blocked'); } },
    window: { AudioContext: class { constructor() { throw new Error('blocked'); } } },
  }));
  assert.doesNotThrow(() => playAlertCue({}));
  assert.doesNotThrow(() => playAlertCue());
});

test('el título del cartel es visible en claro y en html.dark, sin prefers-color-scheme', () => {
  const block = css.slice(css.indexOf('/* v285:'));
  assert.match(block, /\.ask-card \.ask-alert-lead/);
  assert.match(block, /font-weight: 800/);
  assert.match(block, /html\.dark \.ask-card \.ask-alert-lead/);
  assert.doesNotMatch(block, /prefers-color-scheme/);
});

test('versión f7c-v299c y reglas/funciones intactas', () => {
  assert.match(sw, /const VERSION = 'f7c-v299c'/);
  assert.match(app, /const APP_VERSION = 'f7c-v299c'/);
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.doesNotMatch(rules, /playAlertCue|ATENCIÓN|similarPlayerNames/);
});
