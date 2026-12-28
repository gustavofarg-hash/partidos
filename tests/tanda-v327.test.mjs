// v327: errores detallados de la base solo para el admin, y un doble toque en Guardar de la hoja de Pago no guarda dos veces.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('js/app.js');

test('v327: versión f7c-v327 en sw.js, js/app.js y HTMLs', () => {
  assert.match(read('sw.js'), /const VERSION = 'f7c-v327';/);
  assert.match(app, /const APP_VERSION = 'f7c-v327';/);
  for (const page of ['index.html', 'confirmar.html', 'c/index.html', 'autoservicio/index.html']) {
    assert.match(read(page), /f7c-v327/, page);
    assert.doesNotMatch(read(page), /f7c-v326/, page);
  }
});

test('v327: el Autoservicio no muestra el código ni el mensaje de Firebase', () => {
  assert.match(app, /app\.noticeError = writeFailureFor\(writeFailureText\(error\), isAdminUser\(\)\);/);
  assert.match(app, /msg\.textContent = writeFailureFor\(writeFailureText\(error\), isAdminUser\(\)\);/);
  assert.match(app, /return writeFailureFor\(writeFailureText\(error\), isAdminUser\(\)\)\.replace\('No se pudo guardar', verb\);/);
  assert.doesNotMatch(app, /noticeError = writeFailureText\(error\);/);
  assert.doesNotMatch(app, /textContent = writeFailureText\(error\);/);
});

test('v327: los avisos de guardado de organizadores pasan por saveErrorText', () => {
  assert.match(app, /function saveErrorText\(error, raw, generic = WRITE_GENERIC\)/);
  assert.match(app, /function loadErrorText\(error, raw\)/);
  assert.equal((app.match(/toast\(saveErrorText\(error, 'No se pudo guardar: ' \+ \(error\?\.code/g) || []).length, 6);
  assert.doesNotMatch(app, /toast\('No se pudo guardar: ' \+ \(error\?\.code/);
  assert.doesNotMatch(app, /toast\('No se pudo borrar: ' \+ \(err\?\.code/);
  assert.equal((app.match(/askNotice\(saveErrorText\(error, error\?\.message \|\| 'No se pudo guardar\.'\)\)/g) || []).length, 2);
  assert.match(app, /askNotice\(saveErrorText\(error, error\?\.message \|\| 'No se pudo cancelar el pendiente\.'\)\)/);
  assert.match(app, /askNotice\(saveErrorText\(error, error\?\.message \|\| 'No se pudo anular el pago\.'\)\)/);
  assert.equal((app.match(/saveErrorText\(error, error\?\.message \|\| 'No se pudo guardar'\)/g) || []).length, 2);
  assert.match(app, /loadErrorText\(error, error\?\.message \|\| 'No se pudo cargar el detalle de crédito\.'\)/);
  // «reglas de Firestore» / «colección behavior»: solo el admin.
  assert.equal((app.match(/\? \(isAdminUser\(\) \? '[^']*(reglas de Firestore|colección behavior)[^']*' : WRITE_GENERIC\)/g) || []).length, 4);
});

test('v327: saveErrorText deja el detalle al admin y los mensajes propios de la app a todos', () => {
  const from = app.indexOf('const FIREBASE_ERROR_CODES');
  const end = app.indexOf('function run(p, okMsg, deniedMsg) {');
  assert.ok(from > 0 && end > from);
  const src = app.slice(from, end);
  const { writeFailureText } = requireUsage();
  return Promise.all([import('../js/db-notice.js'), import('../js/usage.js')]).then(([notice, usage]) => {
    const make = (admin) => new Function('isAdminUser', 'writeFailureFor', 'writeFailureText', 'WRITE_GENERIC', 'DB_GENERIC',
      src + '\nreturn { saveErrorText, loadErrorText };')(() => admin, notice.writeFailureFor, usage.writeFailureText, notice.WRITE_GENERIC, notice.DB_GENERIC);
    const org = make(false);
    const adm = make(true);
    const fb = { code: 'unavailable', message: 'Failed to get document because the client is offline.' };
    assert.equal(org.saveErrorText(fb, 'No se pudo guardar: unavailable'), notice.WRITE_GENERIC);
    assert.equal(adm.saveErrorText(fb, 'No se pudo guardar: unavailable'), 'No se pudo guardar: unavailable');
    const own = { code: 'invalid-level', message: 'El nivel va de 1 a 10, con un solo decimal.' };
    assert.equal(org.saveErrorText(own, own.message), own.message);
    assert.equal(org.loadErrorText({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }, 'Missing or insufficient permissions.'), notice.DB_GENERIC);
    void writeFailureText;
  });
});

function requireUsage() { return {}; }

test('v327: doble toque en Guardar de la hoja de Pago no dispara dos guardados', () => {
  assert.match(app, /let paySaving = false;/);
  assert.match(app, /form\.onsubmit = async \(e\) => \{\n\s+if \(paySaving\) \{ e\.preventDefault\(\); return; \}\n\s+paySaving = true;/);
  assert.match(app, /if \(saveBtn\) saveBtn\.disabled = true;/);
  assert.match(app, /form\.dataset\.paySent = '1';/);
  assert.match(app, /Promise\.resolve\(job\)\.finally\(\(\) => \{\n\s+paySaving = false;/);
  // El cuerpo original sigue igual, con su guarda al entrar.
  assert.match(app, /const paySubmit = async \(e\) => \{\n\s+e\.preventDefault\(\);\n\s+if \(paySaving\) return;/);
});
