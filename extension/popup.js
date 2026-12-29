'use strict';

(async () => {
  const defaults = {
    enabled: true, voice: false, native: true, syncDrafts: true, accents: true, accentKey: '`', accentSize: 32,
    translations: true, guided: true, choices: true,
    contractions: true, typos: true, grammar: true, synonyms: true,
    learning: false, strict: false, hints: true, personalised: false
  };
  const byId = id => document.getElementById(id);
  const status = byId('status');
  const list = byId('edits');
  const clearHints = byId('clear-hints');
  const fields = ['from', 'to', 'before', 'after', 'source', 'target', 'scope'];
  const same = (a, b) => a && fields.every(field => a[field] === b[field]);
  const tabs = ['typing', 'matching', 'learning'].map(name => byId('tab-' + name));
  const pageSize = 3;
  let page = 0;
  let displayed;
  let deleting = false;
  let statusTimer;

  function showHistoryPage(open) {
    byId('preferences').hidden = open;
    byId('history').hidden = !open;
  }

  function activate(index) {
    showHistoryPage(false);
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(index === i));
      tab.tabIndex = index === i ? 0 : -1;
      byId(tab.getAttribute('aria-controls')).hidden = index !== i;
      byId('tip').children[i].hidden = index !== i;
    });
    tabs[index].focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(index));
    tab.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(next, event.key)) return;
      event.preventDefault();
      activate((next[event.key] + tabs.length) % tabs.length);
    });
  });
  byId('review').addEventListener('click', () => {
    showHistoryPage(true);
    byId('back').focus();
  });
  byId('back').addEventListener('click', () => {
    showHistoryPage(false);
    byId('review').focus();
  });

  function notify(message, { persistent = false } = {}) {
    clearTimeout(statusTimer);
    status.textContent = message;
    if (!persistent) statusTimer = setTimeout(() => { status.textContent = ''; }, 5000);
  }

  function renderEdits(value) {
    const edits = Array.isArray(value) ? value.filter(edit =>
      typeof edit?.from === 'string' && typeof edit.to === 'string' &&
      typeof (edit.before ?? '') === 'string' && typeof (edit.after ?? '') === 'string').slice(0, 50) : [];
    // A local write also triggers onChanged. Keep keyboard focus on the new row.
    if (displayed?.length === edits.length && edits.every((edit, i) => same(edit, displayed[i]))) return;
    displayed = edits;
    byId('saved').hidden = !edits.length;
    if (!edits.length) showHistoryPage(false);
    byId('review').textContent = 'Saved corrections (' + edits.length + ')';
    showEdits(page);
  }

  function language(tag) {
    try {
      return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(tag);
    } catch {
      return tag;
    }
  }

  function showEdits(number) {
    const count = Math.max(1, Math.ceil(displayed.length / pageSize));
    page = Math.min(count - 1, Math.max(0, number));
    byId('pages').hidden = count < 2;
    byId('page').textContent = 'Page ' + (page + 1) + ' of ' + count;
    byId('previous').disabled = !page;
    byId('next').disabled = page === count - 1;
    list.replaceChildren();
    displayed.slice(page * pageSize, (page + 1) * pageSize).forEach((edit, i) => {
      const phrase = word => [edit.before, word, edit.after].filter(Boolean).join(' ');
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.id = 'edit-' + i;
      label.textContent = phrase(edit.from) + ' → ' + phrase(edit.to);
      let description = label.id;
      if (edit.source && edit.target) {
        // Isolate each side so right-to-left corrections keep their order.
        label.textContent = '';
        for (const word of [edit.from, edit.to]) {
          const part = document.createElement('bdi');
          part.textContent = phrase(word);
          if (word === edit.to) label.append(' → ');
          label.append(part);
        }
        const direction = document.createElement('small');
        direction.id = 'pair-' + i;
        direction.textContent = language(edit.source) + ' → ' + language(edit.target);
        const text = document.createElement('div');
        text.append(direction, label);
        row.append(text);
        description = direction.id + ' ' + label.id;
      } else {
        row.append(label);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Forget';
      button.setAttribute('aria-describedby', description);
      button.addEventListener('click', () => forget(edit, i));
      row.append(button);
      list.append(row);
    });
  }

  for (const [id, step] of [['previous', -1], ['next', 1]]) {
    byId(id).addEventListener('click', () => {
      showEdits(page + step);
      if (byId(id).disabled) byId(step === 1 ? 'previous' : 'next').focus();
    });
  }

  async function forget(edit, index) {
    if (deleting) return;
    deleting = true;
    try {
      // The lesson may have saved another correction since the popup opened.
      let remaining = [];
      if (edit) {
        const { edits } = await chrome.storage.local.get({ edits: [] });
        const i = edits.findIndex(item => same(item, edit));
        if (i < 0) return renderEdits(edits);
        remaining = edits.filter((_, index) => index !== i);
      }
      await chrome.storage.local.set({ edits: remaining });
      renderEdits(remaining);
      const row = list.children[index] || list.lastElementChild;
      (row?.lastElementChild || byId('learning')).focus();
      notify(edit ? 'Correction forgotten.' : 'All corrections forgotten.');
    } catch {
      notify('Could not forget corrections. Please try again.', { persistent: true });
    } finally {
      deleting = false;
    }
  }

  function showHistory(model) {
    clearHints.hidden = !Array.isArray(model) || !model.length;
  }

  // Keep the preference checked while paused. Clearing history is independent.
  function showHintSettings() {
    const paused = !byId('hints').checked;
    byId('personalised').disabled = paused;
    byId('paused').hidden = !paused;
  }

  async function clearHistory() {
    if (clearHints.disabled || clearHints.hidden) return;
    clearHints.disabled = true;
    try {
      // Mark a new generation so pending lessons can discard their old updates.
      await chrome.storage.local.set({ hintModel: [], hintGeneration: crypto.randomUUID() });
      showHistory([]);
      byId(byId('hints').checked ? 'personalised' : 'hints').focus();
      notify('Hint history cleared.');
    } catch {
      notify('Could not clear hint history. Please try again.', { persistent: true });
    } finally {
      clearHints.disabled = false;
    }
  }

  try {
    const values = await chrome.storage.local.get({ ...defaults, edits: [], hintModel: [] });
    function showSetting(key, value) {
      const control = byId(key);
      const fallback = defaults[key];
      if (typeof value !== typeof fallback ||
          (control.options && !Array.from(control.options).some(option => option.value === String(value)))) {
        value = fallback;
      }
      values[key] = value;
      if (control.options) control.value = String(value);
      else control.checked = value;
    }
    showHistory(values.hintModel);
    clearHints.disabled = false;
    clearHints.addEventListener('click', clearHistory);
    renderEdits(values.edits);
    byId('forget-all').addEventListener('click', () => forget());
    for (const key of Object.keys(defaults)) {
      const control = byId(key);
      showSetting(key, values[key]);
      control.disabled = false;
      control.addEventListener('change', async () => {
        const focused = document.activeElement === control;
        const next = control.options ? control.value : control.checked;
        const value = key === 'accentSize' ? Number(next) : next;
        const previous = values[key];
        control.disabled = true;
        try {
          await chrome.storage.local.set({ [key]: value });
          if (values[key] === previous) values[key] = value;
          if (key === 'hints' && !control.checked) {
            notify('Hints and pattern learning paused. Strict practice and saved corrections are unchanged.');
          } else if (key === 'personalised' && !control.checked) {
            notify('Personalised hints and pattern learning paused.');
          } else {
            notify('Setting saved in this browser profile.');
          }
        } catch {
          // Another popup may have changed the setting during this write.
          showSetting(key, values[key]);
          notify('Could not save this setting. Please try again.', { persistent: true });
        } finally {
          control.disabled = false;
          if (key === 'hints' || key === 'personalised') showHintSettings();
          if (focused && document.activeElement === document.body) control.focus();
        }
      });
    }
    showHintSettings();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.edits) renderEdits(changes.edits.newValue);
      if (changes.hintModel) showHistory(changes.hintModel.newValue);
      for (const key of Object.keys(defaults)) {
        if (changes[key]) showSetting(key, changes[key].newValue);
      }
      if (changes.hints) showHintSettings();
    });
  } catch {
    notify('Open this panel from the installed extension.', { persistent: true });
  }
})();
