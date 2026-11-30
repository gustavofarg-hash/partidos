// v276: Ingresar gasto y Seleccionar mes quedan centrados, sin estirarse a todo el ancho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Ingresar gasto y Seleccionar mes se centran y no ocupan todo el ancho', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const add = css.slice(css.indexOf('.stats-expenses #expense-add {'), css.indexOf('.btn.stats-action {'));
  assert.match(add, /align-self:\s*center/);
  assert.doesNotMatch(add, /align-self:\s*flex-start|width:\s*100%/);
  const pick = css.slice(css.indexOf('#stats-pick-wrap {'), css.indexOf('.btn.stats-action {'));
  assert.match(pick, /text-align:\s*center/);
  assert.doesNotMatch(pick, /width:\s*100%/);
  const expense = css.slice(css.indexOf('.btn.stats-expense {'), css.indexOf('.stats-spent,'));
  assert.doesNotMatch(expense, /width:\s*100%/);
  const action = css.slice(css.indexOf('.btn.stats-action {'), css.indexOf('.btn.stats-expense {'));
  assert.doesNotMatch(action, /width:\s*100%/);
  assert.doesNotMatch(css, /#stats-more-wrap\s*\{[^}]*text-align:\s*center/s);
});
