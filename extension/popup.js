'use strict';

(async () => {
  const defaults = {
    enabled: true, native: true, syncDrafts: true, accents: true,
    translations: true, guided: true, choices: true,
    contractions: true, typos: true, grammar: true, synonyms: true,
    learning: false, strict: false, hints: true, personalised: false
  };
  const byId = id => document.getElementById(id);
  const status = byId('status');
  const list = byId('edits');
  const clearHints = byId('clear-hints');
  const fields = ['from', 'to', 'before', 'after'];
  const same = (a, b) => a && fields.every(field => a[field] === b[field]);
  let displayed;
  let deleting = false;
  let statusTimer;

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
    if (!edits.length) byId('saved').open = false;
    byId('review').textContent = 'Saved corrections (' + edits.length + ')';
    list.replaceChildren();
    edits.forEach((edit, i) => {
      const phrase = word => [edit.before, word, edit.after].filter(Boolean).join(' ');
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.id = 'edit-' + i;
      label.textContent = phrase(edit.from) + ' → ' + phrase(edit.to);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Forget';
      button.setAttribute('aria-describedby', label.id);
      button.addEventListener('click', () => forget(edit, i));
      row.append(label, button);
      list.append(row);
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
    showHistory(values.hintModel);
    clearHints.disabled = false;
    clearHints.addEventListener('click', clearHistory);
    renderEdits(values.edits);
    byId('forget-all').addEventListener('click', () => forget());
    for (const key of Object.keys(defaults)) {
      const control = byId(key);
      control.checked = values[key];
      control.disabled = false;
      control.addEventListener('change', async () => {
        control.disabled = true;
        try {
          await chrome.storage.local.set({ [key]: control.checked });
          if (key === 'hints' && !control.checked) {
            notify('Hints and pattern learning paused. Strict practice and saved corrections are unchanged.');
          } else if (key === 'personalised' && !control.checked) {
            notify('Personalised hints and pattern learning paused.');
          } else {
            notify('Setting saved in this browser profile.');
          }
        } catch {
          control.checked = !control.checked;
          notify('Could not save this setting. Please try again.', { persistent: true });
        } finally {
          control.disabled = false;
          if (key === 'hints' || key === 'personalised') showHintSettings();
        }
      });
    }
    showHintSettings();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.edits) renderEdits(changes.edits.newValue);
      if (changes.hintModel) showHistory(changes.hintModel.newValue);
      for (const key of Object.keys(defaults)) {
        if (changes[key]) byId(key).checked = changes[key].newValue ?? defaults[key];
      }
      if (changes.hints) showHintSettings();
    });
  } catch {
    notify('Open this panel from the installed extension.', { persistent: true });
  }
})();
