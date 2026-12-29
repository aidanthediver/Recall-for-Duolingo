'use strict';

// A single lesson tab owns the microphone. Disconnecting either end always
// cancels the session. Only state and text travel through the service worker.
let lesson, recorder, starting;
let sequence = 0;
const studio = chrome.runtime.getURL('listen.html');

function stop() {
  const previous = lesson;
  lesson = null;
  if (previous) {
    clearTimeout(previous.timer);
    clearTimeout(previous.expiry);
    previous.port.disconnect();
  }
  recorder?.postMessage({ type: 'stop' });
}

function update() {
  const session = lesson;
  if (!session) return;
  clearTimeout(session.timer);
  const token = session.token = ++sequence;
  recorder?.postMessage({ type: 'mute' });
  if (!session.active || session.audible || !session.ready) {
    session.port.postMessage({ state: session.audible ? 'audio' : 'waiting', revision: session.revision });
    return;
  }
  // Leave a short quiet interval for the last syllable and speaker echo.
  session.timer = setTimeout(() => {
    if (recorder && lesson === session && session.token === token) {
      recorder.postMessage({ type: 'listen', token, language: session.language });
    }
  }, 350);
}

async function openRecorder() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (recorder) return;
  if (contexts.length) await chrome.offscreen.closeDocument();
  await chrome.offscreen.createDocument({
    url: 'listen.html', reasons: ['USER_MEDIA', 'WORKERS'],
    justification: 'Transcribe spoken answers locally while the learner has listening switched on.'
  });
}

function fail(message) {
  if (lesson) lesson.port.postMessage({ error: message });
  stop();
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name === 'recall-recorder' && port.sender.url === studio) {
    recorder = port;
    port.onDisconnect.addListener(() => {
      if (recorder !== port) return;
      recorder = null;
      if (lesson) fail('Voice stopped. Please try again.');
    });
    port.onMessage.addListener(message => {
      if (port !== recorder || !lesson || message.token !== lesson.token) return;
      if (message.state === 'permission') {
        // The permission prompt requires a visible extension page.
        chrome.tabs.create({ url: chrome.runtime.getURL('microphone.html') });
        fail('Allow access, then press the mic again.');
      } else if (message.error) {
        fail(message.error);
      } else {
        lesson.port.postMessage({ ...message, revision: lesson.revision });
      }
    });
    if (lesson) update();
    else recorder.postMessage({ type: 'stop' });
    return;
  }
  if (port.name !== 'recall-voice' || !port.sender.tab || port.sender.frameId !== 0) return;
  const tabId = port.sender.tab.id;
  stop();
  const session = lesson = { port, tabId, ready: false, active: false, audible: false };
  port.onDisconnect.addListener(() => { if (lesson === session) stop(); });
  port.onMessage.addListener(message => {
    if (session !== lesson) return;
    clearTimeout(session.expiry);
    session.expiry = setTimeout(() => { if (lesson === session) stop(); }, 30000);
    if (message.type === 'ping') {
      recorder?.postMessage({ type: 'ping' });
      return;
    }
    session.ready = message.type === 'ready';
    session.language = message.language;
    session.revision = message.revision;
    update();
  });
  (async () => {
    const { enabled, voice } = await chrome.storage.local.get({ enabled: true, voice: false });
    if (session !== lesson) return;
    if (!enabled || voice !== true) return stop();
    if (!recorder) {
      starting ??= openRecorder().finally(() => { starting = null; });
      await starting;
    }
    const tab = await chrome.tabs.get(tabId);
    if (session !== lesson) return;
    session.active = tab.active;
    session.audible = tab.audible;
    update();
  })().catch(() => { if (session === lesson) fail('Voice is unavailable. Please reload Recall.'); });
});

// This also covers Web Audio and detached players with no media element in the lesson.
chrome.tabs.onUpdated.addListener((id, change) => {
  if (lesson?.tabId === id && typeof change.audible === 'boolean') {
    lesson.audible = change.audible;
    update();
  }
});
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  if (lesson && lesson.port.sender.tab.windowId === windowId) {
    lesson.active = lesson.tabId === tabId;
    update();
  }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.enabled?.newValue === false ||
      (changes.voice && changes.voice.newValue !== true))) stop();
});
