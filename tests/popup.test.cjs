'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.join(__dirname, '..', 'extension');
const source = name => readFileSync(path.join(base, name), 'utf8');
const options = ['translations', 'guided', 'choices', 'syncDrafts', 'contractions', 'typos', 'grammar', 'synonyms'];

async function openPopup(fail, initial = {}) {
  const controls = {};
  const writes = [];
  const timers = new Set();
  const values = { native: false, ...initial };
  function element() {
    return {
      children: [], disabled: true,
      get lastElementChild() { return this.children.at(-1); },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren() { this.children = []; },
      addEventListener(name, callback) { this[name] = callback; },
      setAttribute(name, value) { this[name] = value; },
      getAttribute(name) { return this[name]; },
      focus() { this.focused = true; }
    };
  }
  for (const key of ['status', 'voice', 'native', 'enabled', 'accents', 'strict', 'learning', 'edits', 'saved',
    'tab-typing', 'tab-matching', 'tab-learning', 'typing', 'matching', 'learning-panel', 'preferences', 'tip',
    'review', 'history', 'back', 'pages', 'previous', 'next', 'page',
    'forget-all', 'hints', 'personalised', 'paused', 'clear-hints', ...options]) {
    assert.ok(source('popup.html').includes('id="' + key + '"'));
    controls[key] = element();
  }
  for (const [, key, contents] of source('popup.html').matchAll(/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    controls[key] = element();
    controls[key].options = Array.from(contents.matchAll(/<option value="([^"]+)"/g), match => ({ value: match[1] }));
  }
  for (const id of ['typing', 'matching', 'learning']) {
    controls.tip.append(element());
    controls['tab-' + id]['aria-controls'] = id === 'learning' ? 'learning-panel' : id;
  }
  let changed;
  const storage = {
    get: async defaults => structuredClone({ ...defaults, ...values }),
    set: async diff => {
      if (fail) throw new Error('Simulated storage error');
      writes.push(structuredClone(diff));
      Object.assign(values, diff);
    }
  };
  await vm.runInNewContext(source('popup.js'), {
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
    chrome: { storage: { local: storage, onChanged: { addListener(fn) { changed = fn; } } } },
    crypto: { randomUUID: () => '437b0c25-9c98-4c0a-8d9e-c1f853ea85cf' },
    document: { getElementById: key => controls[key], createElement: element }
  });
  return { controls, writes, changed, values, timers };
}

test('toolbar loads saved preferences and saves only the changed setting', async () => {
  const { controls, writes } = await openPopup(false);
  assert.ok(controls.enabled.checked && controls.accents.checked);
  assert.equal(controls.native.checked, false);
  controls.accents.checked = false;
  await controls.accents.change();
  assert.deepEqual(writes, [{ accents: false }]);
  assert.equal(controls.accents.disabled, false);
});

test('voice mode is opt-in and saves only the preference for showing the microphone', async () => {
  const { controls, writes, values } = await openPopup(false);
  assert.equal(controls.voice.checked, false);
  assert.equal(controls.voice.disabled, false);
  controls.voice.checked = true;
  await controls.voice.change();
  assert.deepEqual(writes, [{ voice: true }]);
  const reopened = await openPopup(false, values);
  assert.equal(reopened.controls.voice.checked, true);
  reopened.changed({ voice: {} }, 'local');
  assert.equal(reopened.controls.voice.checked, false);
  assert.deepEqual(reopened.writes, []);
});

test('the accent shortcut and button size persist independently of button visibility', async () => {
  const { controls, writes, values } = await openPopup(false, { accents: false });
  const { accentKey, accentSize } = controls;
  assert.equal(accentKey.value, '`');
  assert.equal(accentSize.value, '32');
  assert.equal(accentKey.disabled, false);
  assert.equal(accentSize.disabled, false);
  assert.deepEqual(accentKey.options.map(o => o.value), ['`', '\\', '[', ']', ';', '/', '=', 'F2', 'off']);
  assert.deepEqual(accentSize.options.map(o => Number(o.value)), [28, 32, 36, 40, 44, 48]);
  assert.deepEqual(writes, []);
  accentKey.value = 'F2';
  accentSize.value = '48';
  await Promise.all([accentKey.change(), accentSize.change()]);
  assert.deepEqual(writes, [{ accentKey: 'F2' }, { accentSize: 48 }]);
  const reopened = await openPopup(false, values);
  assert.equal(reopened.controls.accentKey.value, 'F2');
  assert.equal(reopened.controls.accentSize.value, '48');
  assert.equal(reopened.controls.accents.checked, false);
  reopened.controls.accentKey.value = 'off';
  await reopened.controls.accentKey.change();
  assert.deepEqual(reopened.writes, [{ accentKey: 'off' }]);
});

test('the popup follows local accent changes and ignores invalid or removed preferences', async () => {
  const { controls, writes, changed } = await openPopup(false, { accentKey: 'Enter', accentSize: 400 });
  assert.equal(controls.accentKey.value, '`');
  assert.equal(controls.accentSize.value, '32');
  const external = { accentKey: { newValue: '\\' }, accentSize: { newValue: 28 } };
  changed(external, 'sync');
  assert.equal(controls.accentKey.value, '`');
  changed(external, 'local');
  assert.equal(controls.accentKey.value, '\\');
  assert.equal(controls.accentSize.value, '28');
  changed({ accentKey: {}, accentSize: { newValue: '40' } }, 'local');
  assert.equal(controls.accentKey.value, '`');
  assert.equal(controls.accentSize.value, '32');
  assert.deepEqual(writes, []);
});

test('failed accent changes restore the most recent stored choice', async () => {
  const { controls, writes, changed } = await openPopup(true, { accentKey: '/', accentSize: 36 });
  controls.accentKey.value = 'off';
  controls.accentSize.value = '44';
  const saving = Promise.all([controls.accentKey.change(), controls.accentSize.change()]);
  changed({ accentSize: { newValue: 40 } }, 'local');
  await saving;
  assert.equal(controls.accentKey.value, '/');
  assert.equal(controls.accentSize.value, '40');
  assert.equal(controls.accentKey.disabled, false);
  assert.equal(controls.accentSize.disabled, false);
  assert.deepEqual(writes, []);
  assert.match(controls.status.textContent, /Could not save/);
});

test('exercise types, draft transfers, and matching preferences default on and persist independently', async () => {
  const { controls, writes, values } = await openPopup(false);
  for (const key of options) {
    assert.equal(controls[key].checked, true, key);
    assert.equal(controls[key].disabled, false, key);
    controls[key].checked = false;
    await controls[key].change();
    assert.deepEqual(writes.at(-1), { [key]: false });
  }
  const reopened = await openPopup(false, values);
  for (const key of options) assert.equal(reopened.controls[key].checked, false, key);
  reopened.changed({ syncDrafts: {}, grammar: {}, choices: { newValue: true } }, 'local');
  assert.equal(reopened.controls.syncDrafts.checked, true);
  assert.equal(reopened.controls.grammar.checked, true);
  assert.equal(reopened.controls.choices.checked, true);
  assert.equal(reopened.controls.typos.checked, false);
});

test('skipping clear vocabulary mistakes is opt-in and reversible', async () => {
  const { controls, writes } = await openPopup(false);
  assert.equal(controls.strict.checked, false);
  assert.deepEqual(writes, []);
  controls.strict.checked = true;
  await controls.strict.change();
  assert.equal((await openPopup(false, { strict: true })).controls.strict.checked, true);
  controls.strict.checked = false;
  await controls.strict.change();
  assert.deepEqual(writes, [{ strict: true }, { strict: false }]);
});

test('only the latest save notice restores the footer tip', async () => {
  const { controls, timers } = await openPopup(false);
  controls.accents.checked = false;
  await controls.accents.change();
  assert.match(controls.status.textContent, /Setting saved/);
  const [first] = timers;
  controls.hints.checked = false;
  await controls.hints.change();
  assert.match(controls.status.textContent, /paused/);
  assert.equal(timers.has(first), false);
  assert.equal(timers.size, 1);
  const [restore] = timers;
  restore();
  assert.equal(controls.status.textContent, '');
});

test('toolbar rolls back a failed save and keeps the error visible', async () => {
  const { controls, writes, timers } = await openPopup(true);
  controls.enabled.checked = false;
  await controls.enabled.change();
  assert.equal(controls.enabled.checked, true);
  assert.equal(controls.enabled.disabled, false);
  assert.equal(writes.length, 0);
  assert.match(controls.status.textContent, /Could not save/);
  assert.equal(timers.size, 0);
});

const edit = { from: 'in', to: 'at', before: '', after: 'a school' };
const other = { ...edit, after: 'the station' };

test('keyboard navigation and paging keep correction history separate by direction', async () => {
  const first = { ...edit, source: 'en', target: 'it', scope: 'a' };
  const edits = [first, { ...first, source: 'de' }, { ...first, target: 'de' }, { ...first, scope: 'b' }];
  const { controls, values, writes } = await openPopup(false, { edits });
  controls['tab-typing'].keydown({ key: 'ArrowLeft', preventDefault() {} });
  assert.ok(controls['tab-learning'].focused && controls.typing.hidden && !controls['learning-panel'].hidden);
  controls.review.click();
  assert.ok(controls.preferences.hidden && !controls.history.hidden && !controls.pages.hidden);
  assert.equal(controls.edits.children.length, 3);
  assert.equal(controls.edits.children[0].children[0].children[0].textContent, 'English → Italian');
  controls.next.click();
  assert.equal(controls.page.textContent, 'Page 2 of 2');
  assert.equal(writes.length, 0);
  await controls.edits.children[0].lastElementChild.click();
  assert.deepEqual(values.edits, edits.slice(0, 3));
  assert.ok(controls.pages.hidden);
  controls.back.click();
  assert.ok(controls.history.hidden && controls.review.focused);
  controls['tab-learning'].keydown({ key: 'Home', preventDefault() {} });
  assert.equal(controls['tab-typing']['aria-selected'], 'true');
});

test('learning is opt-in and switching it off keeps corrections available for review', async () => {
  const { controls, writes, changed } = await openPopup(false);
  assert.equal(controls.learning.checked, false);
  assert.equal(controls.saved.hidden, true);
  assert.equal(writes.length, 0);
  controls.learning.checked = true;
  await controls.learning.change();
  changed({ edits: { newValue: [edit] } }, 'sync');
  assert.equal(controls.saved.hidden, true);
  changed({ edits: { newValue: [edit] } }, 'local');
  controls.learning.checked = false;
  await controls.learning.change();
  assert.equal(controls.saved.hidden, false);
  assert.equal(controls.edits.children[0].children[0].textContent, 'in a school → at a school');
  assert.deepEqual(writes, [{ learning: true }, { learning: false }]);
});

test('the popup forgets the chosen correction by context and can clear all edits', async () => {
  const { controls, writes, values, changed } = await openPopup(false, { edits: [edit, other] });
  const [label, button] = controls.edits.children[0].children;
  assert.equal(button['aria-describedby'], label.id);
  const recent = { from: '<b>in</b>', to: 'at', before: 'arrive', after: '' };
  values.edits.unshift(recent);
  await button.click();
  assert.deepEqual(writes, [{ edits: [recent, other] }]);
  assert.equal(controls.edits.children[0].children[0].textContent, 'arrive <b>in</b> → arrive at');
  assert.doesNotMatch(source('popup.js'), /innerHTML/);
  changed({ edits: { newValue: values.edits } }, 'local');
  assert.equal(controls.edits.children[0].lastElementChild.focused, true);
  await controls['forget-all'].click();
  assert.deepEqual(writes[1], { edits: [] });
  assert.equal(controls.saved.hidden, true);
  assert.equal(controls.learning.focused, true);
});

test('failed deletion leaves saved corrections visible', async () => {
  const { controls, writes } = await openPopup(true, { edits: [edit] });
  await controls.edits.children[0].lastElementChild.click();
  assert.equal(writes.length, 0);
  assert.equal(controls.edits.children.length, 1);
  assert.match(controls.status.textContent, /Could not forget/);
});

const hintModel = [['ab39c517e2a1cd45', 3]];

test('word hints pause personalisation without changing unrelated preferences', async () => {
  const { controls, values, writes } = await openPopup(false, {
    learning: true, strict: true, personalised: true, hintModel, edits: [edit]
  });
  assert.equal(controls.hints.checked, true);
  assert.equal(controls.personalised.disabled, false);
  controls.hints.checked = false;
  await controls.hints.change();
  assert.deepEqual(writes, [{ hints: false }]);
  assert.equal(controls.personalised.disabled, true);
  assert.equal(controls.personalised.checked, true);
  assert.equal(controls.paused.hidden, false);
  assert.match(controls.status.textContent, /paused/);
  const reopened = await openPopup(false, values);
  assert.equal(reopened.controls.personalised.disabled, true);
  assert.equal(reopened.controls['clear-hints'].disabled, false);
  await reopened.controls['clear-hints'].click();
  assert.equal(reopened.controls.hints.focused, true);
  assert.equal(reopened.values.hintModel.length, 0);
  assert.deepEqual(reopened.values.edits, [edit]);
  reopened.controls.hints.checked = true;
  await reopened.controls.hints.change();
  assert.equal(reopened.controls.personalised.disabled, false);
  assert.equal(reopened.controls.paused.hidden, true);
  for (const key of ['strict', 'learning', 'personalised']) assert.equal(reopened.values[key], true, key);
  reopened.changed({ hints: { newValue: false } }, 'local');
  assert.equal(reopened.controls.personalised.disabled, true);
  reopened.changed({ hints: {} }, 'local');
  assert.equal(reopened.controls.personalised.disabled, false);
});

test('personalised hints start off and pausing retains this profile’s history', async () => {
  const { controls, values, writes, changed } = await openPopup(false, { learning: true });
  const clear = controls['clear-hints'];
  assert.equal(controls.personalised.checked, false);
  assert.equal(clear.hidden, true);
  assert.deepEqual(writes, []);
  controls.personalised.checked = true;
  await controls.personalised.change();
  changed({ hintModel: { newValue: hintModel } }, 'sync');
  assert.equal(clear.hidden, true);
  values.hintModel = hintModel;
  changed({ hintModel: { newValue: hintModel } }, 'local');
  assert.equal(clear.hidden, false);
  controls.personalised.checked = false;
  await controls.personalised.change();
  assert.deepEqual(writes, [{ personalised: true }, { personalised: false }]);
  assert.equal(controls.learning.checked, true);
  assert.equal(clear.hidden, false);
  assert.deepEqual(values.hintModel, hintModel);
  assert.match(controls.status.textContent, /paused/);
  changed({ hintModel: {} }, 'local');
  assert.equal(clear.hidden, true);
});

test('clearing paused hints resets the generation and keeps corrections intact', async () => {
  const { controls, values, writes } = await openPopup(false, { edits: [edit], hintModel, hintGeneration: 'old' });
  const clear = controls['clear-hints'];
  assert.equal(clear.hidden, false);
  await Promise.all([clear.click(), clear.click()]);
  assert.deepEqual(writes, [{ hintModel: [], hintGeneration: '437b0c25-9c98-4c0a-8d9e-c1f853ea85cf' }]);
  assert.deepEqual(values.edits, [edit]);
  assert.equal(clear.hidden, true);
  assert.equal(controls.personalised.focused, true);
  assert.match(controls.status.textContent, /history cleared/);
});

test('failed hint updates preserve the previous setting and allow another reset', async () => {
  const { controls, values, writes } = await openPopup(true, { personalised: true, hintModel });
  const clear = controls['clear-hints'];
  controls.hints.checked = false;
  await controls.hints.change();
  assert.equal(controls.hints.checked, true);
  assert.equal(controls.personalised.disabled, false);
  controls.personalised.checked = false;
  await controls.personalised.change();
  assert.equal(controls.personalised.checked, true);
  assert.match(controls.status.textContent, /Could not save/);
  await clear.click();
  assert.deepEqual(writes, []);
  assert.deepEqual(values.hintModel, hintModel);
  assert.equal(clear.hidden, false);
  assert.equal(clear.disabled, false);
  assert.match(controls.status.textContent, /Could not clear hint history/);
});
