'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.join(__dirname, '..', 'extension');
const source = name => readFileSync(path.join(base, name), 'utf8');
const manifest = JSON.parse(source('manifest.json'));

test('all manifest assets exist and scripts load in the required order', () => {
  assert.equal(manifest.manifest_version, 3);
  const spec = manifest.content_scripts[0];
  assert.deepEqual(spec.js, ['vocabulary.js', 'matcher.js', 'learning.js', 'hints.js', 'adaptive.js', 'glossary.js', 'definitions.js', 'accents.js', 'voice.js', 'content.js']);
  const files = [...spec.js, ...spec.css, ...Object.values(manifest.icons), manifest.action.default_popup];
  for (const file of files) assert.ok(existsSync(path.join(base, file)), file);
  for (const match of source('popup.html').matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(existsSync(path.join(base, match[1])), match[1]);
  }
});

test('scope is limited to Duolingo learner sites, local settings and offscreen voice input', () => {
  assert.deepEqual(manifest.permissions, ['storage', 'offscreen']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.deepEqual(manifest.background, { service_worker: 'voice-service.js' });
  assert.equal(manifest.content_security_policy.extension_pages,
    "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; worker-src 'self'");
  assert.equal(manifest.content_scripts.length, 1);
  const [lesson] = manifest.content_scripts;
  // Site language links on www.duolingo.com and www.duolingo.cn, in display order.
  // Duolingo uses dn for Dutch and zs for Chinese.
  const locales = 'ar bn cs de el en es fr hi hu id it ja kn ko mr dn pa pl pt ro ru sv ta te th tl tr uk ur vi zs';
  assert.deepEqual([...lesson.matches].sort(), [
    'https://www.duolingo.com/*', 'https://duolingo.com/*',
    'https://www.duolingo.cn/*', 'https://duolingo.cn/*',
    ...locales.split(' ').map(code => `https://${code}.duolingo.com/*`)
  ].sort());
  assert.equal(lesson.run_at, 'document_start');
  for (const file of [...lesson.js, 'voice-service.js', 'listen.js', 'capture.js', 'segment.js', 'microphone.js', 'popup.js']) {
    assert.doesNotMatch(source(file), /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage)\b/);
  }
});

test('a delayed settings read respects changes made while the lesson loads', async () => {
  // Inspect the private settings in this isolated test context only.
  const script = source('content.js').replace(/\}\)\(\);\s*$/, 'return settings; })();');
  for (const strict of [true, false]) {
    let changed, finish;
    const storage = {
      onChanged: { addListener(fn) { changed = fn; } },
      local: { get: () => new Promise(resolve => { finish = resolve; }) }
    };
    const settings = vm.runInNewContext(script, {
      chrome: { storage }, document: {}, window: { addEventListener() {} },
      MutationObserver: class { observe() {} }, queueMicrotask() {}
    });
    changed({ strict: { newValue: strict } }, 'local');
    finish({ strict: !strict, accents: false });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settings.strict, strict);
    assert.equal(settings.accents, false);
  }
});

async function feedbackFixture() {
  // Seed an attempt inside the isolated closure. Exercise its real prompt
  // identity, visibility checks, and hand-off to the local hint store.
  const script = source('content.js').replace(/\}\)\(\);\s*$/, `
    return {
      settings, reviewPattern,
      release() {
        current = { host: { remove() {} }, masked: [] };
        unmount();
      },
      begin(root, context, answer) {
        pattern = { root, prompt: promptKey(root), generation: settings.hintGeneration, context, answer };
      }
    };
  })();`);
  const marker = { isConnected: true, getClientRects: () => [{}], visibility: 'visible' };
  const prompt = { textContent: 'Un caffè' };
  const root = { ...marker, getAttribute: () => 'challenge challenge-translate', querySelectorAll: () => [prompt] };
  const correct = [], incorrect = [], saves = [];
  const document = {
    querySelectorAll(selector) {
      if (selector === '[data-test~="blame-correct"]') return correct;
      if (selector === '[data-test~="blame-incorrect"]') return incorrect;
      if (selector === '[data-test~="challenge"]') return [root];
      return [];
    }
  };
  const local = { get: async () => ({ enabled: true, personalised: true, hintGeneration: 'original' }) };
  let changed;
  const { settings, begin, reviewPattern, release } = vm.runInNewContext(script, {
    chrome: { storage: { local, onChanged: { addListener(fn) { changed = fn; } } } },
    document, clearTimeout, getComputedStyle: el => el, window: { addEventListener() {} },
    MutationObserver: class { observe() {} }, queueMicrotask() {},
    RecallHints: { async save(...args) { saves.push(args); } }
  });
  await new Promise(resolve => setImmediate(resolve));
  const context = { prompt: prompt.textContent, source: 'it', target: 'en' };
  const answer = 'a coffee';
  begin(root, context, answer);
  return { root, prompt, marker, correct, incorrect, saves, settings, changed, reviewPattern, release, local, context, answer };
}

test('personalised hints wait for one visible correct grade and save the same attempt once', async () => {
  const f = await feedbackFixture();
  f.reviewPattern(f.root);
  f.correct.push({ ...f.marker, isConnected: false }, { ...f.marker, getClientRects: () => [] },
    { ...f.marker, visibility: 'hidden' });
  f.incorrect.push({ ...f.marker, visibility: 'hidden' });
  f.reviewPattern(f.root);
  assert.equal(f.saves.length, 0);
  f.correct.push(f.marker);
  f.reviewPattern(f.root);
  f.reviewPattern(f.root);
  assert.deepEqual(f.saves, [[f.local, f.context, f.answer, 'original']]);
});

test('incorrect or conflicting feedback cannot teach a pattern, even if the grade changes', async () => {
  for (const conflicting of [false, true]) {
    const f = await feedbackFixture();
    f.incorrect.push(f.marker);
    if (conflicting) f.correct.push({ ...f.marker });
    f.reviewPattern(f.root);
    f.incorrect.length = 0;
    if (!conflicting) f.correct.push(f.marker);
    f.reviewPattern(f.root);
    assert.equal(f.saves.length, 0);
  }
  const f = await feedbackFixture();
  f.correct.push(f.marker, { ...f.marker });
  f.reviewPattern(f.root);
  f.correct.pop();
  f.reviewPattern(f.root);
  assert.equal(f.saves.length, 0, 'Two visible grades were attributed to one answer');
});

test('changing the exercise or opting out discards an ungraded hint attempt', async () => {
  for (const change of ['hints', 'missing root', 'replacement root', 'new prompt', 'enabled', 'personalised', 'reset']) {
    const f = await feedbackFixture();
    let active = f.root;
    if (change === 'missing root') active = null;
    if (change === 'replacement root') active = { ...f.root };
    if (change === 'new prompt') f.prompt.textContent = 'Un tè';
    if (change === 'enabled' || change === 'personalised' || change === 'hints') f.settings[change] = false;
    if (change === 'reset') f.settings.hintGeneration = 'new';
    f.reviewPattern(active);
    f.prompt.textContent = 'Un caffè';
    f.settings.hints = f.settings.enabled = f.settings.personalised = true;
    f.settings.hintGeneration = 'original';
    f.correct.push(f.marker);
    f.reviewPattern(f.root);
    assert.equal(f.saves.length, 0, change);
  }
});

test('a manual grade after the editor closes cannot confirm an earlier attempt', async () => {
  const f = await feedbackFixture();
  f.release();
  f.correct.push(f.marker);
  f.reviewPattern(f.root);
  assert.equal(f.saves.length, 0);
});

test('pausing personalised hints between grades invalidates an attempt even after resuming', async () => {
  for (const field of ['hints', 'personalised']) {
    const f = await feedbackFixture();
    f.changed({ [field]: { newValue: false } }, 'local');
    f.changed({ [field]: { newValue: true } }, 'local');
    f.correct.push(f.marker);
    f.reviewPattern(f.root);
    assert.equal(f.saves.length, 0);
  }
});

test('only the latest draft is reviewed in spare time, never on a busy submit', () => {
  const content = source('content.js');
  const prepare = content.slice(content.indexOf('  function prepareHint(s)'), content.indexOf('  function reviewPattern('));
  const current = { bank: {}, input: { value: 'T' }, labels: ['their', 'book'] };
  const tasks = [], checked = [];
  const settings = { personalised: true, hints: true };
  const run = vm.runInNewContext(prepare + '; prepareHint', {
    settings, current, performance: { now: () => 0 }, hintContext: () => ({}),
    requestIdleCallback: task => tasks.push(task),
    RecallHints: {
      active: () => [[1, 1]],
      reviewDraft(model, context, draft) { checked.push(draft); return { word: 'Their' }; }
    }
  });
  settings.hints = false;
  run(current);
  assert.equal(tasks.length, 0);
  settings.hints = true;
  run(current);
  current.input.value = 'Their book';
  run(current);
  assert.equal(tasks.length, 1);
  assert.deepEqual(checked, []);
  tasks.shift()({ timeRemaining: () => 10 });
  assert.equal(current.preview.draft, 'Their book');
  current.input.value = 'There';
  run(current);
  assert.equal(current.preview, null);
  tasks.shift()({ timeRemaining: () => 1 });
  run(current);
  current.busy = true;
  tasks.shift()({ timeRemaining: () => 10 });
  assert.deepEqual(checked, ['Their book']);
  assert.equal(current.preview, null);
});

test('Norwegian Bokmål retains its own course when the bank uses a regional tag', () => {
  const content = source('content.js');
  const start = content.indexOf('  function hintContext(s)');
  const tags = content.slice(start, content.indexOf('  function prepareHint(s)', start));
  const line = { getAttribute: () => 'es', innerText: 'Un café', closest: () => null };
  const context = vm.runInNewContext(tags + '; hintContext', {
    RecallHints: require('../extension/hints.js'), RecallMatch: require('../extension/matcher.js'),
    store: { local: {} }, settings: { personalised: true, hints: true },
    all: (el, query) => query === '[lang]' ? [] : [line], visible: () => true,
    matchingLanguage: () => 'nb', questionText: () => line.innerText, clean: text => text
  });
  const state = { bank: { getAttribute: () => 'nb-NO' }, root: { matches: () => true }, lang: 'no' };
  assert.equal(context(state).target, 'nb-NO');
  state.bank.getAttribute = () => 'fr';
  assert.equal(context(state), null);
  line.getAttribute = () => '';
  state.bank.getAttribute = () => 'nb-NO';
  assert.equal(context(state), null);
});
