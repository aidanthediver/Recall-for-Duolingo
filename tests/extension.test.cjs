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
  assert.deepEqual(spec.js, ['vocabulary.js', 'matcher.js', 'learning.js', 'content.js']);
  const files = [...spec.js, ...spec.css, ...Object.values(manifest.icons), manifest.action.default_popup];
  for (const file of files) assert.ok(existsSync(path.join(base, file)), file);
  for (const match of source('popup.html').matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(existsSync(path.join(base, match[1])), match[1]);
  }
});

test('scope is limited to Duolingo pages and local settings', () => {
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.background, undefined);
  assert.equal(manifest.content_scripts.length, 1);
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://www.duolingo.com/*', 'https://duolingo.com/*']);
  for (const file of ['content.js', 'vocabulary.js', 'matcher.js', 'learning.js', 'popup.js']) {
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
