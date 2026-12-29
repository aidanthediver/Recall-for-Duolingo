'use strict';

// Keep the model warm across exercises, independently of microphone access.
const port = chrome.runtime.connect({ name: 'recall-recorder' });
let worker, ready, active, release, watchdog;

function send(data) {
  if (active) port.postMessage({ ...data, token: active.token });
}

function mute() {
  active?.abort.abort();
  active = null;
  clearTimeout(watchdog);
}

function dispose() {
  mute();
  worker?.terminate();
  worker = null;
  ready = false;
}

async function listen(session) {
  const signal = session.abort.signal;
  const onError = error => {
    if (!signal.aborted) {
      send({ error: error.name === 'NotAllowedError' ? 'Allow microphone access for Recall.' : 'Check your microphone.' });
      dispose();
    }
  };
  const recording = await RecallCapture.start({
    signal, onError,
    onSpeech(samples) {
      if (signal.aborted) return;
      send({ state: 'transcribing' });
      worker.postMessage({ language: session.language, token: session.token, samples }, [samples.buffer]);
    }
  });
  if (recording && !signal.aborted) send({ state: 'listening' });
}

function loadModel() {
  const source = worker = new Worker('transcribe.js', { type: 'module' });
  worker.onerror = () => {
    if (worker !== source) return;
    send({ error: 'Voice files missing. Reinstall the complete build.' });
    dispose();
  };
  worker.onmessage = ({ data }) => {
    if (worker !== source) return;
    if (data.token !== undefined && data.token !== active?.token) return;
    if (data.error) {
      send({ error: data.error });
      dispose();
    } else if (data.ready) {
      ready = true;
      if (active?.permitted) listen(active);
    } else if (data.progress) {
      send({ state: 'loading', percent: data.progress });
    } else if (active) {
      // Wait for the tab to confirm the draft is still current before listening again.
      send({ text: data.text });
      mute();
    }
  };
}

async function start(session) {
  try {
    const permission = await navigator.permissions.query({ name: 'microphone' });
    if (active !== session) return;
    if (permission.state !== 'granted') {
      send(permission.state === 'prompt' ? { state: 'permission' } : { error: 'Allow microphone access for Recall.' });
      mute();
      return;
    }
    session.permitted = true;
    if (ready) return listen(session);
    send({ state: 'loading' });
    if (!worker) loadModel();
  } catch {
    if (active === session) {
      send({ error: 'Voice is unavailable in this browser.' });
      dispose();
    }
  }
}

port.onMessage.addListener(message => {
  if (message.type === 'ping') {
    if (active) keepAlive();
    return;
  }
  mute();
  clearTimeout(release);
  if (message.type === 'listen') {
    active = { token: message.token, language: message.language, abort: new AbortController() };
    keepAlive();
    start(active);
  } else if (message.type === 'stop') {
    dispose();
  } else {
    release = setTimeout(dispose, 90000);
  }
});

function keepAlive() {
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    send({ error: 'Voice paused. Press the mic to resume.' });
    dispose();
  }, 25000);
}
port.onDisconnect.addListener(dispose);
