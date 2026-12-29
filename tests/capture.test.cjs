'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = file => readFileSync(require.resolve('../extension/' + file), 'utf8');

function microphone() {
  const phrases = [];
  let processor;
  vm.runInNewContext(source('segment.js'), {
    sampleRate: 16000,
    AudioWorkletProcessor: class {
      port = { postMessage: (phrase, transfer) => phrases.push(structuredClone(phrase, { transfer })) };
    },
    registerProcessor(name, Processor) {
      assert.equal(name, 'recall-segment');
      processor = new Processor();
    }
  });
  function play(ms, volume, size = 128) {
    for (let left = ms * 16; left > 0; left -= size) {
      const samples = new Float32Array(Math.min(left, size)).fill(volume);
      if (!processor.process([[samples]])) return;
    }
  }
  return { play, phrases };
}

test('silence, quiet room noise, and isolated clicks produce no dictation', () => {
  const { play, phrases } = microphone();
  play(24000, 0);
  play(1000, 0.002);
  play(16, 0.4);
  play(1100, 0);
  assert.equal(phrases.length, 0);
});

test('one phrase keeps its onset and short pauses, and ends after 900 ms of silence', () => {
  const { play, phrases } = microphone();
  play(2350, 0);
  play(25, 0.004);
  play(160, 0.1, 64);
  play(600, 0, 256);
  play(180, 0.05);
  play(899, 0);
  assert.equal(phrases.length, 0);
  play(1, 0);
  play(1000, 0.1);
  assert.equal(phrases.length, 1);
  const [phrase] = phrases;
  assert.ok(phrase instanceof Float32Array);
  assert.equal(phrase.filter(value => value > 0).length, (25 + 160 + 180) * 16);
  assert.ok(phrase.length < 2 * 16000);
});

test('continuous input stops at twenty seconds', () => {
  const { play, phrases } = microphone();
  play(21000, 0.05, 192);
  assert.equal(phrases.length, 1);
  assert.equal(phrases[0].length, 20 * 16000);
});

function capture() {
  const controller = new AbortController();
  const track = { stop() { this.stopped = true; } };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const errors = [], phrases = [];
  const fixture = { controller, track, stream, errors, phrases, request: () => stream };
  const scope = {
    navigator: { mediaDevices: { getUserMedia({ audio, video }) {
      assert.equal(audio.channelCount, 1);
      assert.equal(video, undefined);
      return fixture.request();
    } } },
    AudioContext: class {
      constructor({ sampleRate }) {
        assert.equal(sampleRate, 16000);
        fixture.context = this;
      }
      audioWorklet = { addModule: file => assert.equal(file, 'segment.js') };
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      async resume() {}
      async close() { this.closed = true; }
    },
    AudioWorkletNode: class {
      constructor() { fixture.node = this; }
      port = { close() { this.closed = true; } };
      connect() {}
      disconnect() {}
    }
  };
  vm.runInNewContext(source('capture.js'), scope);
  fixture.start = () => scope.RecallCapture.start({
    signal: controller.signal, onError: error => errors.push(error),
    onSpeech(data) {
      assert.ok(track.stopped && fixture.context.closed);
      phrases.push(data);
    }
  });
  return fixture;
}

test('cancelling during a permission prompt releases a late microphone without starting audio', async () => {
  const f = capture();
  const pending = f.start();
  f.controller.abort();
  assert.equal(await pending, false);
  assert.ok(f.track.stopped);
  assert.equal(f.context, undefined);
  assert.equal(f.errors.length, 0);
});

test('pause releases capture immediately and ignores queued audio from that exercise', async () => {
  const f = capture();
  assert.equal(await f.start(), true);
  const late = f.node.port.onmessage;
  f.controller.abort();
  assert.ok(f.track.stopped && f.context.closed && f.node.port.closed);
  late({ data: new Float32Array(16000) });
  assert.equal(f.phrases.length + f.errors.length, 0);
});

test('a phrase is delivered once after capture stops', async () => {
  const f = capture();
  await f.start();
  const deliver = f.node.port.onmessage;
  const data = new Float32Array(16000);
  deliver({ data });
  deliver({ data });
  assert.deepEqual(f.phrases, [data]);
  assert.equal(f.errors.length, 0);
});

test('permission failures and unexpected disconnections are reported once', async () => {
  const denied = capture();
  denied.request = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  assert.equal(await denied.start(), false);
  assert.deepEqual(denied.errors.map(e => e.name), ['NotAllowedError']);
  const f = capture();
  await f.start();
  const end = f.track.onended;
  end();
  end();
  assert.ok(f.track.stopped && f.context.closed);
  assert.equal(f.errors.length, 1);
  assert.equal(f.phrases.length, 0);
});
