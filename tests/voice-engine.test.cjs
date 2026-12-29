'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = file => readFileSync(require.resolve('../extension/' + file), 'utf8');
const event = () => ({ addListener(fn) { this.emit = fn; } });
const port = name => ({ name, onMessage: event(), onDisconnect: event() });

// Join the real service worker and offscreen controller with in-memory ports.
// Only the browser, microphone and model worker are simulated.
function setup(t, { audible = false, permission = 'granted' } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const timers = { setTimeout, clearTimeout };
  const service = port('recall-recorder'), recorder = port('recall-recorder');
  const lesson = port('recall-voice');
  const state = { lesson, captures: [], messages: [], prompts: [], permission };
  const runtime = { onConnect: event(), getURL: path => 'chrome-extension://recall/' + path,
    getContexts: async () => [], connect: () => recorder };
  const tabs = state.tabs = {
    onActivated: event(), onUpdated: event(), get: async () => ({ active: true, audible }),
    create: ({ url }) => state.prompts.push(url)
  };
  const storage = state.storage = { onChanged: event(), local: { get: async () => ({ enabled: true, voice: true }) } };
  lesson.sender = { tab: { id: 5, windowId: 1 }, frameId: 0 };
  lesson.postMessage = message => state.messages.push(message);
  lesson.disconnect = () => { state.stopped = true; };
  service.sender = { url: runtime.getURL('listen.html') };
  service.postMessage = message => queueMicrotask(() => recorder.onMessage.emit(message));
  recorder.postMessage = message => queueMicrotask(() => service.onMessage.emit(message));
  const offscreen = {
    async createDocument() {
      vm.runInNewContext(source('listen.js'), {
        ...timers, AbortController, chrome: { runtime },
        navigator: { permissions: { query: async () => ({ state: await state.permission }) } },
        RecallCapture: { async start(options) { state.captures.push(options); return true; } },
        Worker: class {
          constructor() { state.worker = this; }
          postMessage(data) { this.phrase = data; }
          emit(data) { this.onmessage({ data }); }
          terminate() { this.closed = true; }
        }
      });
      runtime.onConnect.emit(service);
    }
  };
  vm.runInNewContext(source('voice-service.js'), { ...timers, chrome: { runtime, tabs, storage, offscreen } });
  runtime.onConnect.emit(lesson);
  lesson.onMessage.emit({ type: 'ready', revision: 1, language: 'it' });
  state.tick = async (ms = 0) => {
    await new Promise(setImmediate);
    t.mock.timers.tick(ms);
    await new Promise(setImmediate);
  };
  return state;
}

test('lesson audio mutes capture and listening resumes only in the active, quiet tab', async t => {
  const f = setup(t, { audible: true });
  await f.tick(500);
  assert.equal(f.worker, undefined);
  f.tabs.onUpdated.emit(5, { audible: false });
  await f.tick(349);
  assert.equal(f.worker, undefined);
  await f.tick(1);
  f.worker.emit({ ready: true });
  await f.tick();
  assert.equal(f.messages.at(-1).state, 'listening');
  f.tabs.onUpdated.emit(5, { audible: true });
  await f.tick();
  assert.ok(f.captures[0].signal.aborted);
  assert.equal(f.messages.at(-1).state, 'audio');
  f.captures[0].onSpeech(new Float32Array(100));
  assert.equal(f.worker.phrase, undefined);
  f.tabs.onActivated.emit({ tabId: 8, windowId: 1 });
  f.tabs.onUpdated.emit(5, { audible: false });
  await f.tick(1000);
  assert.equal(f.captures.length, 1);
  f.tabs.onActivated.emit({ tabId: 5, windowId: 1 });
  await f.tick(350);
  assert.equal(f.captures.length, 2);
  f.lesson.onDisconnect.emit();
  await f.tick();
  assert.ok(f.captures[1].signal.aborted && f.worker.closed);
});

test('changing exercises rejects stale text and keeps audio inside the offscreen document', async t => {
  const f = setup(t);
  await f.tick(350);
  f.worker.emit({ ready: true });
  f.captures[0].onSpeech(new Float32Array(200));
  const old = f.worker.phrase;
  assert.equal(old.language, 'it');
  f.lesson.onMessage.emit({ type: 'ready', revision: 2, language: 'en' });
  await f.tick(350);
  f.worker.emit({ token: old.token, text: 'stale' });
  f.captures[1].onSpeech(new Float32Array(200));
  const { language, token } = f.worker.phrase;
  assert.equal(language, 'en');
  f.worker.emit({ token, text: 'new' });
  await f.tick();
  assert.deepEqual(f.messages.filter(m => m.text).map(m => [m.revision, m.text]), [[2, 'new']]);
  assert.ok(f.messages.every(m => !m.samples));
  assert.ok(f.captures[1].signal.aborted);
});

for (const permission of ['prompt', 'denied']) {
  test('microphone permission ' + permission + ' prevents recording and model loading', async t => {
    const f = setup(t, { permission });
    await f.tick(350);
    assert.deepEqual(f.prompts, permission === 'prompt' ? ['chrome-extension://recall/microphone.html'] : []);
    assert.ok(f.stopped && f.messages.at(-1).error);
    assert.equal(f.captures.length, 0);
    assert.equal(f.worker, undefined);
  });
}

test('a missing heartbeat releases the microphone and the model', async t => {
  const f = setup(t);
  await f.tick(350);
  f.worker.emit({ ready: true });
  await f.tick(25000);
  assert.ok(f.captures[0].signal.aborted && f.worker.closed && f.stopped);
});

test('a model finishing during an exercise change waits for the new permission check', async t => {
  const f = setup(t);
  await f.tick(350);
  let grant;
  f.permission = new Promise(resolve => { grant = resolve; });
  f.lesson.onMessage.emit({ type: 'ready', revision: 2, language: 'en' });
  await f.tick(350);
  f.worker.emit({ ready: true });
  await f.tick();
  assert.equal(f.captures.length, 0);
  grant('granted');
  await f.tick();
  assert.equal(f.captures.length, 1);
  f.storage.onChanged.emit({ voice: { newValue: false } }, 'local');
  await f.tick();
  assert.ok(f.captures[0].signal.aborted && f.worker.closed && f.stopped);
});
