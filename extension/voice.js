// Only the preference is saved. Starting and pausing belong to this lesson tab.
(() => {
  'use strict';

  const languages = new Set(('af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu ' +
    'haw ha he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne ' +
    'nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh').split(' '));
  const labels = {
    waiting: 'Waiting for an answer box', audio: 'Muted during lesson audio',
    loading: 'Loading Whisper', listening: 'Listening', transcribing: 'Transcribing…', starting: 'Starting…'
  };

  function create(read) {
    let current, port, view, timer, heartbeat, revision = 0, status = 'Start voice input';
    const events = new AbortController();

    function show(text) {
      status = text;
      if (!view) return;
      const { button, description } = view;
      button.setAttribute('aria-pressed', String(!!port));
      button.setAttribute('aria-label', port ? 'Pause voice input' : 'Start voice input');
      button.title = port ? 'Pause voice input' : 'Start listening across exercises';
      description.textContent = text;
    }

    function pause(text = 'Voice paused') {
      clearInterval(timer);
      clearInterval(heartbeat);
      const old = port;
      port = null;
      old?.disconnect();
      show(text);
    }

    function playing() {
      return window.speechSynthesis?.speaking ||
        Array.from(document.querySelectorAll('audio,video')).some(el =>
          !el.paused && !el.ended && !el.muted && el.volume > 0);
    }

    function transmit() {
      if (!port) return;
      const { allowed, audio, language } = current || {};
      show(audio ? labels.audio : allowed ? labels.starting : labels.waiting);
      port.postMessage({ type: allowed && !audio ? 'ready' : 'mute', revision: ++revision, language });
    }

    function receive(message) {
      if (message.error) return pause(message.error);
      if (message.revision !== revision) return;
      if (message.state) {
        if (message.state === 'waiting' && current?.audio) return;
        show((labels[message.state] || labels.waiting) + (message.percent ? ' ' + message.percent + '%' : ''));
        return;
      }
      // Check again in case the site replaced the field or the learner edited
      // the answer while the worker was decoding the last phrase.
      sync();
      if (!port || revision !== message.revision || !current?.allowed || current.audio) return;
      const { field, space, draft, start, end, native } = current;
      const phrase = message.text?.trim();
      if (!phrase) return transmit();
      const left = draft.slice(0, start);
      const right = draft.slice(end);
      const insert = space(left, phrase) + phrase + space(phrase, right);
      if (field.maxLength >= 0 && left.length + insert.length + right.length > field.maxLength) {
        return pause('Answer too long. Voice paused.');
      }
      field.setRangeText(insert, start, end, 'end');
      field.dispatchEvent(new InputEvent('input', {
        bubbles: true, composed: native, inputType: 'insertText', data: insert
      }));
      sync();
      if (revision === message.revision) transmit();
    }

    function toggle(event) {
      event.stopPropagation();
      if (port) return pause();
      if (!event.isTrusted || document.hidden) return;
      sync();
      if (!current?.allowed) return;
      try {
        const channel = port = chrome.runtime.connect({ name: 'recall-voice' });
        channel.onMessage.addListener(message => { if (port === channel) receive(message); });
        channel.onDisconnect.addListener(() => {
          if (port === channel) pause('Voice stopped. Press the mic to retry.');
        });
        // Track speech synthesis and changes to fields without DOM events.
        timer = setInterval(sync, 200);
        heartbeat = setInterval(() => channel.postMessage({ type: 'ping' }), 10000);
        current.audio = playing();
        transmit();
      } catch {
        pause('Reload the lesson to start voice input.');
      }
    }

    function mount(field) {
      const host = document.createElement('div');
      host.setAttribute('data-recall-mic', '');
      const shadow = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = [
        ':host{display:block;width:100%;min-width:0;direction:ltr}',
        'div{display:flex;align-items:center;gap:9px;font:600 14px/1.25 system-ui,sans-serif;min-height:40px}',
        'button{display:grid;place-items:center;cursor:pointer;width:38px;height:38px;flex:none;',
        'background:transparent;color:inherit;border:2px solid currentColor;border-radius:50%;padding:0}',
        'svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}',
        'button:focus-visible{outline:3px solid #1cb0f6;outline-offset:2px}',
        'button[aria-pressed=true]{background:#007e80;color:white;border-color:#007e80}',
        'button[aria-pressed=true] .mic,button[aria-pressed=false] .pause{display:none}',
        'button:disabled{opacity:.6;cursor:default}'
      ].join('');
      const row = document.createElement('div');
      const description = document.createElement('span');
      description.id = 'voice-state';
      description.setAttribute('role', 'status');
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-describedby', description.id);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      for (const [name, path] of [
        ['mic', 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6'],
        ['pause', 'M8 5v14M16 5v14']
      ]) {
        const line = document.createElementNS(svg.namespaceURI, 'path');
        line.setAttribute('class', name);
        line.setAttribute('d', path);
        if (name === 'pause') line.setAttribute('stroke-width', '4');
        svg.append(line);
      }
      button.append(svg);
      button.addEventListener('click', toggle);
      button.addEventListener('mousedown', event => event.preventDefault());
      row.append(button, description);
      shadow.append(style, row);
      field.after(host);
      field.addEventListener('input', sync);
      view = { host, button, description, field };
      show(status);
    }

    function remove() {
      if (view) {
        view.field.removeEventListener('input', sync);
        view.host.remove();
        view = null;
      }
    }

    function sync() {
      const target = read();
      if (view && (view.field !== target?.field || !view.host.isConnected)) remove();
      if (target && !view) mount(target.field);
      let next;
      if (target) {
        const { field, language } = target;
        const supported = languages.has(language);
        const allowed = supported && !document.hidden && target.editable;
        next = { ...target, allowed, audio: !!port && playing(), draft: field.value,
          start: field.selectionStart, end: field.selectionEnd };
        view.button.disabled = !port && !allowed;
        const hint = 'Voice unavailable for this language';
        if (!port && (!supported || status === hint)) show(supported ? 'Start voice input' : hint);
      }
      const changed = next || current ? !next || !current ||
        ['field', 'question', 'language', 'audio', 'allowed', 'draft', 'start', 'end'].some(key => next[key] !== current[key])
        : false;
      current = next;
      if (changed) transmit();
    }

    for (const type of ['play', 'playing', 'pause', 'ended', 'emptied', 'volumechange', 'visibilitychange']) {
      document.addEventListener(type, sync, { capture: true, signal: events.signal });
    }
    window.addEventListener('pagehide', () => pause(), { signal: events.signal });
    return { sync, destroy() { pause(); events.abort(); remove(); current = null; } };
  }

  globalThis.RecallVoice = Object.freeze({ create });
})();
