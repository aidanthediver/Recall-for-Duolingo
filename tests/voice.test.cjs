'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function fixture() {
  let button, description, target, receive, disconnected = false;
  const messages = [];
  const controls = new Map();
  const player = { paused: true, volume: 1 };
  const element = name => {
    const el = {
      isConnected: true, append() {}, setAttribute(key, value) { this[key] = value; },
      addEventListener(key, fn) { this[key] = fn; }, removeEventListener() {},
      attachShadow: () => element(), remove() { this.isConnected = false; }
    };
    if (name === 'button') button = el;
    if (name === 'span') description = el;
    return el;
  };
  const document = {
    hidden: false, createElement: element, createElementNS: () => element(),
    querySelectorAll: () => [player], addEventListener(key, fn) { controls.set(key, fn); }
  };
  const connect = () => ({
    postMessage: message => messages.push(message),
    onMessage: { addListener(fn) { receive = fn; } },
    onDisconnect: { addListener() {} }, disconnect() { disconnected = true; }
  });
  const context = {
    AbortController, chrome: { runtime: { connect } }, document, window: element(),
    InputEvent: class { constructor(type) { this.type = type; } }, setInterval() {}, clearInterval() {}
  };
  vm.runInNewContext(readFileSync(require.resolve('../extension/voice.js'), 'utf8'), context);
  const controller = context.RecallVoice.create(() => target);
  function lesson(language = 'it', text = '') {
    const field = {
      ...element(), value: text, selectionStart: text.length, selectionEnd: text.length, maxLength: 1500,
      after(host) { this.host = host; },
      setRangeText(insert, start, end) {
        this.value = this.value.slice(0, start) + insert + this.value.slice(end);
        this.selectionStart = this.selectionEnd = start + insert.length;
      },
      dispatchEvent(event) { this[event.type](); }
    };
    target = { field, editable: true, language, question: 'sample', space: (a, b) => a && b && !/\s$/.test(a) && !/^\s/.test(b) ? ' ' : '' };
    controller.sync();
    return field;
  }
  return {
    controller, messages, lesson, document, get target() { return target; },
    click(trusted = true) { button.click({ stopPropagation() {}, isTrusted: trusted }); },
    send(data) { receive({ revision: messages.at(-1).revision, ...data }); },
    audio(on) { player.paused = !on; controls.get(on ? 'play' : 'pause')(); },
    get status() { return description.textContent; }, get disconnected() { return disconnected; }
  };
}

test('the preference only exposes a control and listening remains a tab choice across exercises', () => {
  const f = fixture();
  const it = f.lesson();
  f.click(false);
  assert.deepEqual(f.messages, []);
  f.click();
  assert.equal(f.messages.at(-1).language, 'it');
  const first = f.messages.at(-1).revision;
  f.send({ state: 'listening' });
  assert.equal(f.status, 'Listening');
  f.send({ text: 'Ciao, come stai?' });
  assert.equal(it.value, 'Ciao, come stai?');
  f.target.editable = false;
  f.controller.sync();
  assert.equal(f.messages.at(-1).type, 'mute');
  const en = f.lesson('en', 'Good');
  assert.equal(f.messages.at(-1).language, 'en');
  f.send({ revision: first, text: 'in ritardo' });
  f.send({ text: 'morning' });
  assert.equal(en.value, 'Good morning');
  f.click();
  assert.ok(f.disconnected);
  f.send({ text: 'too late' });
  assert.equal(en.value, 'Good morning');
  const count = f.messages.length;
  f.lesson();
  assert.equal(f.messages.length, count);
  f.controller.destroy();
});

test('playback, a background tab and a manual edit invalidate pending speech', () => {
  const f = fixture();
  const field = f.lesson();
  f.click();
  const revision = f.messages.at(-1).revision;
  f.audio(true);
  assert.equal(f.messages.at(-1).type, 'mute');
  assert.equal(f.status, 'Muted during lesson audio');
  f.audio(false);
  assert.equal(f.messages.at(-1).type, 'ready');
  f.send({ text: 'echo', revision });
  assert.equal(field.value, '');
  f.document.hidden = true;
  f.controller.sync();
  assert.equal(f.messages.at(-1).type, 'mute');
  f.document.hidden = false;
  f.controller.sync();
  field.value = 'manual';
  f.send({ text: 'late' });
  assert.equal(field.value, 'manual');
  f.controller.destroy();
  assert.ok(f.disconnected && !field.host.isConnected);
});

test('movement of the caret, unsupported answers and a changed prompt cannot accept stale speech', () => {
  const f = fixture();
  const field = f.lesson('it', 'il gatto');
  f.click();
  field.selectionStart = 3;
  f.send({ text: 'cane' });
  assert.equal(field.value, 'il gatto');
  f.send({ text: 'cane' });
  assert.equal(field.value, 'il cane');
  f.target.question = 'new question';
  f.send({ text: 'late' });
  assert.equal(field.value, 'il cane');
  f.lesson('unknown');
  assert.equal(f.messages.at(-1).type, 'mute');
  f.controller.destroy();
});
