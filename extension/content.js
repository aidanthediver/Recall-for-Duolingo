(() => {
  'use strict';

  // Work entirely with the exercise and its normal controls. No session data,
  // private APIs, answer keys, or page-world scripts are needed.
  const BANK = '[data-test="word-bank"]';
  const SELECTED = '[data-test="selected-tokens"],[data-test$="-selected-tokens"]';
  const ANSWER = BANK + ',' + SELECTED;
  const ROOT = '[data-test~="challenge"]';
  const TILE = '[data-test$="challenge-tap-token"],button[data-test*="challenge-tap-token-"]:not([data-test$="-text"])';
  const TILE_TEXT = '[data-test="challenge-tap-token-text"]';
  const OPTION = '[data-test="challenge-choice-card"],[data-test="challenge-choice"],[data-test="challenge-judge-text"]';
  const INCOMING = ':is(' + BANK + ',' + OPTION + ',[role="radiogroup"] [role="radio"]):not([data-recall-inspected])';
  const HEADER = '[data-test="challenge-header"],[data-test="challenge-instruction"],h1,h2,[role="heading"]';
  const SENTENCE = '[data-test="hint-sentence"],[data-test="challenge-prompt"],[data-test="hint-token"]';
  const BADGE = /^new (?:words?|phrases?|grammar|concepts?|structures?|patterns?)$/i;
  const NEW_TAG = /(?:^|[\s_-])new[-_ ]?(?:words?|phrases?|grammar|concepts?|structures?|patterns?)(?:$|[\s_-])/i;
  const NATIVE = 'textarea,input:not([type]),input[type="text"],[contenteditable="true"],[role="textbox"]';
  const MODE_BUTTON = '[data-test="player-toggle-keyboard"],[data-test="player-toggle-word-bank"],[data-test="player-toggle-wordbank"]';
  const NEXT = '[data-test="player-next"]';
  const FEEDBACK = '[data-test~="blame"],[data-test*="blame-correct"],[data-test*="blame-incorrect"],[data-test="player-feedback"]';
  const DISABLED = ':disabled,[disabled],[aria-disabled="true"],[inert]';
  const PICKED = '[aria-checked="true"],[aria-selected="true"],[aria-pressed="true"]';
  const defaults = {
    enabled: true, native: true, syncDrafts: true, accents: true, learning: false, strict: false, edits: [],
    accentKey: '`', accentSize: 32, voice: false,
    translations: true, guided: true, choices: true, hints: true,
    contractions: true, typos: true, grammar: true, synonyms: true,
    personalised: false, hintModel: [], hintGeneration: '', hintEpoch: ''
  };
  const store = globalThis.chrome?.storage;
  const settings = { ...defaults };
  let settingsReady = !store?.local;
  const arrivals = new WeakMap();
  const pending = new Set();
  let correction = null;
  let pattern = null;
  let consent = 0;
  let answerNote = null;
  let current = null;
  let skipped = null;
  let nativeAttempt = null;
  let manualMode = null;
  let scheduled = false;
  let enterHeld = false;

  const all = (root, selector) => Array.from(root.querySelectorAll(selector));
  const disabled = el => !el || el.matches(DISABLED);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const visible = el => el && el.isConnected && el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== 'hidden';
  const feedback = () => all(document, FEEDBACK).some(visible);
  const clean = value => value.replace(/\s+/gu, ' ').trim();
  const node = (tag, text) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    return element;
  };

  function label(el, index, isBank, separate = false) {
    const pieces = isBank ? all(el, TILE_TEXT).filter(part =>
      !part.parentElement.closest(TILE_TEXT) && !part.closest('[hidden],kbd,svg,[data-test*="shortcut"]')) : [];
    const specific = isBank ? pieces[0] : el.querySelector(
      '[data-test="challenge-judge-text"],[data-test="challenge-choice-text"],[data-test="challenge-choice-card-text"]');
    // Read only text. Cloning cards could also clone images with remote URLs.
    const fragments = [];
    function readText(parent) {
      for (const child of parent.childNodes) {
        if (child.nodeType === 3) {
          fragments.push({ text: child.textContent, parent });
        } else if (child.nodeType === 1 && child.matches('br')) {
          fragments.push({ text: ' ', parent });
        } else if (child.nodeType === 1 &&
          !child.matches('kbd,svg,rt,rp,script,style,[hidden],[data-test*="shortcut"],[data-test*="keycap"]')) {
          readText(child);
        }
      }
    }
    // A single button may contain one labelled element per word. Keep
    // every part in order, without changing the number of clickable tiles.
    if (pieces.length) {
      for (const part of pieces) {
        if (fragments.length) fragments.push({ text: ' ', parent: el });
        readText(part);
      }
    } else readText(specific || el);
    if (!specific && !isBank && !el.querySelector('kbd,[data-test*="shortcut"],[data-test*="keycap"]')) {
      // Many layouts put a separate numbered shortcut before or after the
      // text. Keep numerals in the actual answer (e.g. "1 litro").
      const leaves = fragments.filter(x => clean(x.text));
      for (const edge of [leaves[0], leaves[leaves.length - 1]]) {
        if (leaves.length > 1 && edge.parent !== el && edge.parent.matches('span,div,small,b') &&
            clean(edge.text) === String(index + 1) &&
            !leaves.some(other => other !== edge && edge.parent.contains(other.parent))) {
          edge.text = '';
          break;
        }
      }
    }
    const raw = fragments.map(x => x.text).join('');
    if (!isBank) return clean(raw);
    const text = clean(raw.replace(/\u200b/gu, ' '));
    // An accessible label can supply missing spaces, never different words.
    const spoken = clean(el.getAttribute('aria-label') || specific?.getAttribute('aria-label') || '');
    if (spoken.includes(' ') && !text.includes(' ') &&
        spoken.replaceAll(' ', '') === text) return spoken;
    if (separate && fragments.length > 1) {
      const words = fragments.map(x => clean(x.text)).filter(Boolean);
      // Some designs put each letter in a separate span for styling.
      if (words.some(part => /\p{L}{2}/u.test(part)) &&
          words.every(part => /^\p{L}[\p{L}\p{M}’'\- ]*$/u.test(part))) return words.join(' ');
    }
    return text;
  }

  function tiles(bank) {
    const found = all(bank, TILE);
    const controls = found.length ? found : all(bank, 'button,[role="button"]');
    return controls.filter(el => !el.parentElement?.closest(TILE) && !el.matches('[data-test*="audio"],[data-test*="speaker"]'));
  }

  function choices(root) {
    let items = all(root, OPTION);
    if (!items.length) items = all(root, '[role="radiogroup"] [role="radio"]');
    const controls = items.map(el => {
      const control = el.closest('button,[role="radio"],label');
      if (control && root.contains(control)) return control;
      return el;
    });
    const unique = [...new Set(controls)];
    return unique.filter(el => !unique.some(other => other !== el && other.contains(el)));
  }

  const available = bank => tiles(bank).filter(el => !disabled(el) && !el.matches(PICKED));

  // The prompt can change in place while the page keeps its outer elements.
  const promptText = line => typeof RecallDefinitions === 'undefined'
    ? clean(line?.textContent || '') : RecallDefinitions.promptText(line);

  function promptKey(root) {
    const hints = all(root, HEADER + ',[data-test="hint-sentence"],[data-test="challenge-prompt"]');
    return [root.getAttribute('data-test'), ...hints.map(promptText)].join('\n');
  }

  // A manual switch belongs to this question even if the site rebuilds the
  // question and footer. Compare only the prompt, never the typed answer.
  function questionText(root) {
    const line = root.querySelector('[data-test="hint-sentence"],[data-test="challenge-prompt"]');
    return promptText(line);
  }

  function manualQuestion(root) {
    if (!manualMode) return false;
    const text = questionText(root);
    if (text && manualMode.text) return text === manualMode.text;
    const heading = clean(root.querySelector(HEADER)?.textContent || '');
    return !heading || !manualMode.heading || heading === manualMode.heading;
  }

  // Capture the outgoing answer before the site replaces its controls.
  // Automatic keyboard requests and Recall’s own switches use separate paths.
  function onModeClick(event) {
    if (!settings.enabled || !(event.target instanceof Element)) return;
    const toggle = event.target.closest(MODE_BUTTON) || event.target.closest('button,[role="button"]');
    if (!toggle || toggle.hasAttribute('data-recall-return') || disabled(toggle) || !visible(toggle)) return;
    const roots = all(document, ROOT).filter(visible);
    if (roots.length !== 1 || feedback()) return;
    const [root] = roots;
    const fields = all(root, NATIVE).filter(visible);
    const toBank = fields.length === 1;
    if (!toBank && (fields.length || nativeAttempt?.state === 'waiting' || !visible(root.querySelector(BANK)))) return;
    const name = toBank ? /^use (?:the )?word bank$/i : /^use (?:the )?keyboard$/i;
    if (!toggle.matches(MODE_BUTTON) && ![toggle.textContent, toggle.getAttribute('aria-label'), toggle.title]
      .some(value => name.test(clean(value || '')))) return;
    const text = questionText(root);
    const heading = clean(root.querySelector(HEADER)?.textContent || '');
    const last = manualMode?.text === text && manualMode.heading === heading ? manualMode : null;
    const entry = manualMode = { text, heading };
    nativeAttempt = null;
    if (!text || !canTransfer(root)) return;
    if (toBank) {
      const [field] = fields;
      if (!editable(field) || field.value.length > 1500) return;
      entry.draft = field.value;
      entry.carried = last?.carried;
      entry.unchanged = last?.draft === entry.draft;
    } else {
      const bank = root.querySelector(BANK);
      const selected = selectedTiles(root);
      if (!root.querySelector(SELECTED) || selected.length > 100) return;
      entry.carried = selected.map(el => label(el, 0, true));
      entry.previous = last?.draft;
      entry.draft = last?.draft != null && sameWords(entry.carried, last.carried) ?
        last.draft : tileText(selected, answerLanguage(root, bank, selected).lang);
    }
    startTransfer(entry, root, toBank);
  }

  const textField = 'textarea,input[type="text"],input:not([type])';
  function editable(field) {
    return field.matches(textField) && !field.readOnly && !disabled(field);
  }

  const accentKeys = new Set(['`', '\\', '[', ']', ';', '/', '=', 'F2']);
  const characterButton = 'button,[role="button"]';
  let nativeKeys = null;

  function sizeKeys(row) {
    const size = [28, 32, 36, 40, 44, 48].includes(settings.accentSize) ? settings.accentSize : defaults.accentSize;
    row.style.setProperty('--recall-key-size', size + 'px');
  }

  // Only resize a row made entirely of character buttons and an optional
  // leading case switch. Keep the site's own controls and click handlers.
  function characterRow(root, field) {
    const after = el => field.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
    const keys = all(root, characterButton).filter(el => after(el) && !el.closest(ANSWER + ',' + SENTENCE + ',' + HEADER) &&
      /^(?![a-z]$)\p{L}\p{M}*$/u.test(clean(el.textContent).toLowerCase()));
    const key = keys.find(visible) || keys[0];
    if (!key) {
      // A bank can stay mounted while its buttons are replaced.
      const previous = nativeKeys?.field === field && nativeKeys.bank;
      return previous && root.contains(previous) && !previous.childElementCount ? previous : null;
    }
    // Some versions wrap each key in a separate element.
    let row = key.parentElement;
    if (row.childElementCount === 1 && row.parentElement !== root &&
        !row.parentElement.contains(field)) row = row.parentElement;
    if (row === root || row.contains(field) || row.childElementCount > 100) return null;
    for (const item of row.children) {
      const buttons = item.matches(characterButton) ? [item] : all(item, characterButton);
      if (buttons.length !== 1 || clean(item.textContent) !== clean(buttons[0].textContent)) return null;
      const letter = clean(item.textContent).normalize('NFC');
      if (item === row.firstElementChild && /^(?:[↑↓⇧⇩]|[Aa][aA])?$/u.test(letter)) continue;
      if (!/^(?:\p{L}\p{M}*|[¡¿·ʻ])$/u.test(letter)) return null;
    }
    return row;
  }

  // Read both banks at the moment of the shortcut. A key may change state
  // without a new exercise, and keys on scrollable rows remain available.
  function availableLetters(row) {
    if (!row) return undefined;
    const letters = [];
    for (const button of all(row, characterButton)) {
      const letter = clean(button.textContent).normalize();
      if (!/^\p{L}\p{M}*$/u.test(letter) || button.closest(DISABLED + ',[hidden],[aria-hidden="true"]') ||
          !visible(button) || getComputedStyle(button).pointerEvents === 'none' ||
          button.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) continue;
      letters.push(letter);
    }
    return letters.join('');
  }

  function fitNativeRow() {
    if (!nativeKeys?.row) return;
    const { field, row } = nativeKeys;
    const box = field.getBoundingClientRect();
    const width = box.width + 'px';
    if (row.style.getPropertyValue('--recall-field-width') !== width) {
      row.style.setProperty('--recall-field-width', width);
    }
    // Some fields are centred within a wider lesson column.
    const delta = box.left - row.getBoundingClientRect().left;
    if (Math.abs(delta) > 0.01) {
      const previous = parseFloat(row.style.getPropertyValue('--recall-row-x')) || 0;
      row.style.setProperty('--recall-row-x', previous + delta + 'px');
    }
  }

  function syncNativeKeys(root) {
    // Keep a visible row the same size when grading locks the field.
    const fields = root && settingsReady ? all(root, textField).filter(visible) : [];
    const field = fields.length === 1 && !keepChoices(root) &&
      !fields[0].closest('[role="dialog"],[role="search"]') ? fields[0] : null;
    // Never take the language of the prompt, page, or a hover definition.
    const tag = field && field.lang.replaceAll('_', '-');
    const lang = field && ((RecallMatch.languageKey(tag) && tag) ||
      headingLanguage(clean(root.querySelector(HEADER)?.textContent || '')) ||
      headingLanguage(clean(field.placeholder).replace(/^type in /i, 'Write this in ')));
    const bank = field && RecallMatch.languageKey(lang) !== 'en' ? characterRow(root, field) : null;
    const row = visible(bank) && !bank.hidden ? bank : null;
    if (nativeKeys && nativeKeys.field === field && nativeKeys.row === row) {
      Object.assign(nativeKeys, { lang, bank });
      if (row && nativeKeys.size !== settings.accentSize) {
        sizeKeys(row);
        nativeKeys.size = settings.accentSize;
        fitNativeRow();
      }
      return;
    }
    if (nativeKeys?.row) {
      nativeKeys.observer?.disconnect();
      nativeKeys.row.removeAttribute('data-recall-accents');
      nativeKeys.row.style.removeProperty('--recall-field-width');
      nativeKeys.row.style.removeProperty('--recall-row-x');
      nativeKeys.row.style.removeProperty('--recall-key-size');
    }
    nativeKeys = field ? { field, lang, row, bank, size: settings.accentSize } : null;
    if (!row) return;
    sizeKeys(row);
    row.setAttribute('data-recall-accents', '');
    fitNativeRow();
    if (typeof ResizeObserver !== 'undefined') {
      nativeKeys.observer = new ResizeObserver(fitNativeRow);
      nativeKeys.observer.observe(field, { box: 'border-box' });
      nativeKeys.observer.observe(row.parentElement);
    }
  }

  // Only a deliberate key press immediately after an eligible letter can
  // change an answer. Never handle a dead key, shortcut chord or IME edit.
  function cycleAccent(event, s) {
    if (event.type !== 'keydown' || event.key !== settings.accentKey || !accentKeys.has(event.key) ||
        !event.cancelable || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
    const own = s && event.composedPath().includes(s.host) && s.shadow.activeElement === s.input;
    const field = own ? s.input : nativeKeys?.field;
    if (!field || !editable(field) || field.selectionStart !== field.selectionEnd ||
        (own ? s.busy || s.graded || !isCurrent(s) : event.target !== field || document.activeElement !== field ||
          !visible(field) || feedback() || all(document, '[aria-modal="true"]').some(visible))) return false;
    const end = field.selectionStart;
    const text = field.value;
    if (!end || /^\p{M}/u.test(text.slice(end, end + 2))) return false;
    const letter = text.slice(Math.max(0, end - 16), end).match(/\p{L}\p{M}*$/u)?.[0];
    if (!letter) return false;
    const bank = own ? (s.accents.hidden ? null : s.accents) : nativeKeys.bank;
    const next = RecallAccents.next(letter, own ? s.accentLang : nativeKeys.lang, availableLetters(bank));
    if (!next || (field.maxLength >= 0 && text.length + next.length - letter.length > field.maxLength)) return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) {
      field.setRangeText(next, end - letter.length, end, 'end');
      field.dispatchEvent(new InputEvent('input', {
        bubbles: true, composed: !own, inputType: 'insertReplacementText', data: next
      }));
    }
    return true;
  }

  function canTransfer(root) {
    if (!settingsReady || !settings.enabled || !settings.syncDrafts ||
        !root.matches('[data-test~="challenge-translate"]') || keepChoices(root) ||
        all(document, '[role="dialog"][aria-modal="true"]').some(visible)) return false;
    const guided = introduction(root, root.querySelector(BANK));
    return supported(true, guided) && !(guided && singleTerm(root));
  }

  function startTransfer(entry, root, toBank) {
    entry.transfer = { prompt: promptKey(root), toBank, until: performance.now() + 1000 };
    schedule();
  }

  // A switch can replace the complete exercise. Wait for its destination,
  // and only act while the original prompt is still the sole active one.
  function transferDraft(entry, root) {
    const task = entry.transfer;
    if (performance.now() > task.until || task.prompt !== promptKey(root) || !canTransfer(root) ||
        feedback() || (entry.root && entry.root !== root)) {
      entry.transfer = null;
      return;
    }
    const fields = all(root, NATIVE).filter(visible);
    if (task.toBank) {
      if (!fields.length) transferTiles(entry, root, task);
      return;
    }
    if (fields.length !== 1 || !editable(fields[0])) return;
    entry.transfer = null;
    const [field] = fields;
    const { draft, previous } = entry;
    if (field.value === draft || (field.value && field.value !== previous) ||
        draft.length > 1500 || (field.maxLength >= 0 && draft.length > field.maxLength)) return;
    // Use the native setter so a controlled field receives the same input
    // notification as an edit, even when the site tracks its own value.
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set;
    if (setter) setter.call(field, draft);
    else field.value = draft;
    field.setSelectionRange(draft.length, draft.length);
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  // Re-read after each click. Never retry a click, grade a draft, or
  // overwrite an unexpected selection made while the bank was loading.
  function transferTiles(entry, root, task) {
    const banks = all(root, BANK);
    const [bank] = banks;
    if (banks.length !== 1 || !visible(bank) || !root.querySelector(SELECTED)) return;
    const selected = selectedTiles(root);
    const choices = available(bank);
    const pool = [...selected, ...choices];
    if (!pool.length || pool.length > 100) return;
    const carried = selected.map(el => label(el, 0, true));
    // Some banks arrive one row at a time. Reconsider a larger pool only
    // if no one has touched the selection since our last confirmed click.
    if (task.done) {
      if (!sameWords(carried, entry.carried)) {
        entry.transfer = null;
        return;
      }
      if (pool.length <= task.size) return;
      task.goal = null;
    }
    if (!task.goal) {
      task.done = false;
      if (carried.length && !sameWords(carried, entry.carried)) {
        entry.transfer = null;
        return;
      }
      const { lang } = answerLanguage(root, bank, selected);
      const labels = pool.map(el => label(el, 0, true, true));
      if (labels.some(word => !word || word.length > 500) || labels.join(' ').length > 2500) return;
      task.goal = entry.unchanged && entry.carried ? entry.carried :
        RecallMatch.draftTiles(entry.draft, labels, lang).map(i => label(pool[i], i, true));
      task.size = pool.length;
      task.expected = carried;
    }
    if (task.size !== pool.length || !sameWords(carried, task.expected)) return;
    entry.carried = carried;
    const goal = task.goal;
    if (sameWords(carried, goal)) {
      if (entry.root || entry.unchanged) entry.transfer = null;
      else task.done = true;
      return;
    }
    const remove = !carried.every((word, i) => goal[i] === word);
    const next = goal[carried.length];
    const target = remove ? selected.at(-1) : choices.find(el => label(el, 0, true) === next);
    if (!visible(target) || disabled(target) || !target.matches(TILE) ||
        (target.form && target.type === 'submit')) return;
    task.expected = remove ? carried.slice(0, -1) : [...carried, next];
    target.click();
  }

  function tileSpacing(lang) {
    const compact = /^(?:ja|zh|yue|th|lo|km|my)(?:-|$)/i.test(lang);
    return (a, b) => a && b &&
      (!compact || (/\p{Script=Latin}$/u.test(a) && /^\p{Script=Latin}/u.test(b))) &&
      !/[\s(\[{‘'’\-]$/u.test(a) &&
      !/^[\s,.!?:;)\]}'’\-]/u.test(b) ? ' ' : '';
  }

  function tileText(selected, lang) {
    const space = tileSpacing(lang);
    return selected.map(el => label(el, 0, true, true))
      .reduce((left, right) => left + space(left, right) + right, '');
  }

  // Guided clicks edit the draft. Native mode and transfer clicks bypass this handler.
  function onGuidedTile(event) {
    const s = current;
    const target = event.target;
    if (!s?.guided || !(target instanceof Element) ||
        target.closest('[data-test*="audio"],[data-test*="speaker"]')) return;
    if (s.busy) {
      // The bank stays visible during transfer. Allow Recall's own clicks,
      // but prevent a simultaneous manual pick from changing the answer.
      if (!s.graded && event.isTrusted && s.root.contains(target) && target.closest(TILE)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      return;
    }
    if (!s.bank.contains(target)) return;
    const index = s.items.findIndex(el => el.contains(target));
    if (index < 0 || disabled(s.items[index]) || !isCurrent(s) ||
        (!s.carried && !disabled(s.next)) || label(s.items[index], index, true) !== s.labels[index]) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { input } = s;
    const spaced = label(s.items[index], index, true, true);
    const tile = spaced.replaceAll(' ', '') === s.labels[index].replaceAll(' ', '') ? spaced : s.labels[index];
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const left = input.value.slice(0, start);
    const right = input.value.slice(end);
    const space = tileSpacing(s.lang);
    const insert = space(left, tile) + tile + space(tile, right);
    if (left.length + insert.length + right.length > input.maxLength) {
      s.message.textContent = 'Shorten your answer.';
      return;
    }
    input.setRangeText(insert, start, end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus({ preventScroll: true });
  }

  // Colour is a fallback for the visible NEW WORD badge. Restrict it to
  // the prompt so purple artwork, buttons and ordinary hints do not count.
  function purple(colour) {
    const rgb = /^rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(colour);
    if (!rgb) return false;
    const [, r, g, b] = rgb.map(Number);
    return b >= 120 && b - r >= 12 && r - g >= 24;
  }

  function highlighted(el) {
    if (!el.textContent.trim() || !visible(el)) return false;
    const css = getComputedStyle(el);
    return purple(css.color) ||
      (css.textDecorationLine?.includes('underline') && purple(css.textDecorationColor)) ||
      (parseFloat(css.borderBottomWidth) > 0 && purple(css.borderBottomColor));
  }

  function isBadge(el) {
    return NEW_TAG.test(el.getAttribute('data-test')) ||
      BADGE.test(clean(el.getAttribute('aria-label') || '')) ||
      (!el.closest(SENTENCE) && BADGE.test(clean(el.textContent)));
  }

  function introduction(root, bank) {
    if (NEW_TAG.test(root.getAttribute('data-test'))) return true;
    // Picture identification can be the first exposure, even before the
    // lesson has rendered its badge. Preserve Duolingo's original cards.
    if (!bank && (root.querySelector('[data-test="challenge-choice-card"]') ||
        root.matches('[data-test~="challenge-select"]')) &&
        all(root, HEADER).some(el => /^which (?:one of these|picture|image) (?:is|means|shows|represents)\b/i.test(clean(el.textContent)))) {
      return true;
    }
    const exclude = ANSWER + ',' + OPTION + ',[role="radio"],[data-recall]';
    for (const el of all(root, 'span,div,strong,b,small,p,h1,h2,h3,[data-test],[aria-label]')) {
      if (el.closest(exclude)) continue;
      if (isBadge(el) && visible(el)) return true;
    }
    for (const line of all(root, SENTENCE)) {
      if (line.closest(exclude)) continue;
      if (highlighted(line) || all(line, 'span,b,strong,u,em,mark,[lang]').some(highlighted)) return true;
    }
    return false;
  }

  function selectedTiles(root) {
    const area = root.querySelector(SELECTED);
    return area ? tiles(area) : [];
  }

  // For meaning recognition, replies, and missing words, the alternatives
  // are part of the question.
  // Some layouts reuse the same tiles or cards as translation exercises.
  function keepChoices(root) {
    const kind = root.getAttribute('data-test') || '';
    if (/\bchallenge-(?:listen|read|complete|choose|select)?(?:chat|dialog(?:ue)?|conversation|respond|reply|response)/i
      .test(kind)) return true;
    if (/\bchallenge-(?:[a-z-]*cloze|fill(?:In)?(?:The)?Blanks?|(?:select|choose)?MissingWord|completeSentence)/i.test(kind) ||
        root.querySelector('[data-test="challenge-blank"],[data-test="challenge-tap-cloze-blank"]')) return true;
    return all(root, HEADER).some(el => {
      if (!visible(el)) return false;
      const heading = clean(el.textContent);
      return /^(?:select|choose|pick) (?:the )?(?:(?:correct|right|best) )?meaning\b/i.test(heading) ||
        /^fill (?:in )?(?:(?:the|this|these|a) )?(?:blanks?|gaps?)\b/i.test(heading) ||
        /^(?:select|choose|pick|supply) (?:the )?missing (?:words?|phrases?)\b/i.test(heading) ||
        /^complete (?:the |this )?sentences?\b/i.test(heading) ||
        /^(?:complete|continue|finish) (?:the |this )?(?:chat|conversation|dialog(?:ue)?)\b/i.test(heading) ||
        /^(?:choose|select|pick) (?:the |a )?(?:(?:best|correct|right|appropriate) )?(?:reply|response)\b/i.test(heading) ||
        /^(?:how (?:do|would) you (?:reply|respond)|what would you say next)\b/i.test(heading);
    });
  }

  function supported(bank, guided) {
    if (!bank) return settings.choices;
    return guided ? settings.guided : settings.translations;
  }

  // A single new term is an introduction even if it uses tiles.
  function singleTerm(root) {
    const line = root.querySelector('[data-test="hint-sentence"],[data-test="challenge-prompt"]');
    return line && all(line, '[data-test="hint-token"]').length <= 1 &&
      /^\p{L}[\p{L}\p{M}’'-]*[.!?]?$/u.test(clean(line.textContent));
  }

  function controls(root) {
    const kind = root.getAttribute('data-test') || '';
    if (/challenge-(?:match|listenMatch|listenTapMatch|pair|speak|tapCompleteTable|completeTable|multiSelect|selectMultiple)/i.test(kind) ||
        root.querySelector('[role="checkbox"],input[type="checkbox"],[aria-multiselectable="true"]')) return null;
    if (keepChoices(root) || all(root, NATIVE).some(visible)) return null;
    const banks = all(root, BANK);
    if (banks.length > 1) return null;
    const bank = banks[0];
    const items = bank ? tiles(bank) : choices(root);
    if ((!bank && !items.length) || items.length > 100 || items.some(el => el.matches(PICKED))) return null;
    if (bank && (selectedTiles(root).length ||
        all(root, TILE).some(el => !bank.contains(el) && visible(el)))) return null;
    const guided = introduction(root, bank);
    if (!supported(bank, guided)) return null;
    if (guided && (!bank || singleTerm(root))) return null;
    return { bank, items, guided };
  }

  // Some banks omit lang. Resolve only the target in a recognised instruction,
  // never the learner's interface language or a guess based on the choices.
  const instructions = [
    ['en', /^write this in (.+)$/iu],
    ['es', /^escribe esto en (.+)$/iu],
    ['fr', /^écris (?:ceci|cela|ça) en (.+)$/iu],
    ['de', /^schreib(?:e)? (?:dies|das) auf (.+)$/iu],
    ['pt', /^escreva (?:isto|isso) em (.+)$/iu],
    ['it', /^(?:scrivi (?:questo|ciò)|traduci) in (.+)$/iu]
  ];
  const names = new Map();
  function headingLanguage(heading) {
    if (typeof Intl.DisplayNames !== 'function') return '';
    for (const [locale, instruction] of instructions) {
      const target = instruction.exec(heading)?.[1];
      if (!target) continue;
      if (!names.has(locale)) {
        const display = new Intl.DisplayNames(locale, { type: 'language', fallback: 'none' });
        const codes = new Set([...RecallHints.languages, ...Object.keys(RecallVocabulary)]);
        const table = new Map();
        for (const code of codes) {
          const name = display.of(code);
          if (name) table.set(name.toLocaleLowerCase(locale), code);
        }
        names.set(locale, table);
      }
      return names.get(locale).get(target.toLocaleLowerCase(locale)) || '';
    }
    return '';
  }

  // A name can be tagged in the source language, and the first choice
  // may be unlabelled. Use the whole set of answers for keyboard layout.
  function answerLanguage(root, bank, items) {
    const tags = new Set();
    const scripts = new Set();
    const groups = bank ? [bank, ...items.filter(item => !bank.contains(item))] : items;
    for (const group of groups) {
      for (const node of [group, ...all(group, '[lang]')]) {
        const tag = node.getAttribute('lang')?.trim().replaceAll('_', '-');
        if (!tag) continue;
        const key = RecallMatch.languageKey(tag);
        tags.add(key);
        if (key && /^[a-z]{2,3}-[a-z]{4}(?:-|$)/i.test(tag)) {
          const locale = new Intl.Locale(tag);
          scripts.add(locale.language + '-' + locale.script);
        }
      }
    }
    // Keep script-specific keyboards such as Pinyin separate from the
    // existing language identifiers used for matching and grading.
    if (tags.size === 1 && !tags.has('')) {
      const [lang] = tags;
      return { lang, accentLang: scripts.size > 1 ? '' : [...scripts][0] || lang };
    }
    const lang = headingLanguage(clean(root.querySelector(HEADER)?.textContent || ''));
    return { lang, accentLang: lang };
  }

  // Use the explicit target in either direction. A recognised instruction
  // naming an unknown language is insufficient evidence for grammar edits.
  function matchingLanguage(s) {
    const heading = clean(s.root.querySelector(HEADER)?.textContent || '');
    return headingLanguage(heading) ||
      (instructions.some(([, pattern]) => pattern.test(heading)) ? '' : s.lang);
  }

  function descriptor(root) {
    const found = controls(root);
    if (!found) return null;
    const { bank, items, guided } = found;
    if (items.length < (bank ? 1 : 2) || items.some(disabled)) return null;
    const labels = items.map((el, i) => label(el, i, !!bank));
    if (labels.some(item => !item || item.length > 500)) return null;
    // Do not convert sound-only cards whose only text is a shortcut.
    if (!bank && (labels.every((v, i) => v === String(i + 1)) || new Set(labels).size !== labels.length)) return null;
    const { lang, accentLang } = answerLanguage(root, bank, items);
    const prompt = promptKey(root);
    return { root, bank, items, labels, lang, accentLang, prompt, guided,
      key: JSON.stringify([prompt, !!bank, labels]) };
  }

  // An exercise, its footer and its typing controls can arrive in separate
  // frames. Conceal only incoming candidates, never the page or a settled task.
  function hold(root, switching = false) {
    if (manualQuestion(root)) return;
    if (!switching) {
      if (root === skipped?.root) return;
      const found = controls(root);
      if (!found || found.guided) return;
    }
    const prompt = promptKey(root);
    let arrival = arrivals.get(root);
    if (arrival?.prompt !== prompt) {
      arrival = { prompt, done: false };
      arrivals.set(root, arrival);
      // A missing footer or unsupported layout must not strand the learner.
      setTimeout(() => {
        arrival.done = true;
        if (pending.has(root) && arrivals.get(root) === arrival) schedule();
      }, 1000);
    }
    if (!switching && arrival.done) return;
    root.setAttribute('data-recall-pending', '');
    pending.add(root);
  }

  function clearPending() {
    for (const root of pending) root.removeAttribute('data-recall-pending');
    pending.clear();
  }

  function unmount() {
    const old = current;
    if (!old) return;
    current = null;
    // A later manual submission on the same prompt owns its own grade.
    pattern = null;
    old.retries = old.definitions = old.token = old.offer = null;
    clearTimeout(old.footerTimer);
    clearTimeout(old.gradeTimer);
    if (old.hintTask != null) cancelIdleCallback(old.hintTask);
    if (old.input) old.input.value = '';
    old.host.remove();
    old.dock?.remove();
    old.sizes?.disconnect();
    for (const el of old.masked) el.removeAttribute('data-recall-hide');
    old.next?.removeAttribute('data-recall-footer');
  }

  function clearSkipped() {
    skipped?.dock?.remove();
    skipped?.sizes?.disconnect();
    skipped?.slot?.remove();
    skipped = null;
  }

  function forgetAttempt() {
    correction?.host?.remove();
    correction = null;
  }

  // Keep any correction alongside this question's feedback only. The
  // lesson still decides whether the submitted option is correct.
  function reviewAnswer(root) {
    const n = answerNote;
    if (!n) return;
    if (!settings.enabled || n.root !== root || n.prompt !== promptKey(root) ||
        (n.host && !feedback())) {
      n.host?.remove();
      answerNote = null;
      return;
    }
    if (n.host || !feedback()) return;
    const host = n.host = node('div');
    host.setAttribute('data-recall-note', '');
    const shadow = host.attachShadow({ mode: store?.local ? 'closed' : 'open' });
    const note = node('div');
    note.setAttribute('role', 'status');
    shadow.append(node('style', ':host{display:block;margin:10px auto;font:inherit;color:inherit}div{font-size:16px;line-height:1.45;text-align:center}'), note);
    root.append(host);
    note.textContent = n.text;
  }

  // Keep a rejected draft only for this question. A learner can then either
  // retype the answer or select tiles manually. Never learn just from a click.
  function rememberAttempt(s, draft) {
    if (!settings.learning || !store?.local) return;
    if (correction?.root === s.root && correction.key === s.key) return;
    forgetAttempt();
    const context = translationContext(s);
    if (!context) return;
    correction = { root: s.root, prompt: s.prompt, key: s.key, labels: s.labels, context, draft };
  }

  function reviewCorrection(root) {
    const c = correction;
    if (!c) return;
    if (!settings.enabled || !settings.learning || root !== c.root || promptKey(root) !== c.prompt) return forgetAttempt();
    if (!feedback()) {
      if (c.host) return forgetAttempt();
      return;
    }
    if (c.host) return;
    if (all(document, '[data-test~="blame-incorrect"]').some(visible)) return forgetAttempt();
    // The feedback container may precede the grade by a frame.
    if (all(document, '[data-test~="blame-correct"]').filter(visible).length !== 1) return;
    const lang = c.context.target;
    const selected = root.querySelector(SELECTED);
    const answer = (selected && tileText(tiles(selected), lang)) || c.answer;
    if (!answer || !RecallMatch.literalBank(answer, c.labels, lang)) return forgetAttempt();
    const edit = RecallLearn.propose(c.draft, answer, lang, c.context);
    c.draft = c.answer = '';
    if (!edit || settings.edits.some(e => e && Object.keys(edit).every(k => e[k] === edit[k]))) {
      return forgetAttempt();
    }
    const host = c.host = node('div');
    const shadow = host.attachShadow({ mode: 'closed' });
    const phrase = word => [edit.before, word, edit.after].filter(Boolean).join(' ');
    const save = node('button', 'Remember “' + phrase(edit.from) + '” → “' + phrase(edit.to) + '”');
    save.type = 'button';
    save.id = 'remember';
    save.addEventListener('click', async event => {
      if (!event.isTrusted || correction !== c || save.disabled || !settings.learning) return;
      save.disabled = true;
      try {
        const data = await store.local.get({ learning: false, edits: [] });
        if (correction !== c || !data.learning || !host.isConnected) return;
        const keep = data.edits.filter(e => e && (e.from !== edit.from ||
          e.before !== edit.before || e.after !== edit.after || e.source !== edit.source ||
          e.target !== edit.target || e.scope !== edit.scope));
        await store.local.set({ edits: [...keep.slice(-49), edit] });
        save.textContent = 'Remembered on this device';
      } catch {
        save.disabled = false;
        save.textContent = 'Could not save. Try again';
      }
    });
    shadow.append(node('style', panelStyle), save);
    root.append(host);
  }

  // Copy a small set of resolved styles, never the page's markup, labels,
  // remote assets, or attributes that the lesson uses to identify controls.
  function typography(css) {
    const result = {};
    for (const prop of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch',
      'fontFeatureSettings', 'fontVariationSettings', 'fontKerning', 'fontOpticalSizing', 'fontSynthesis',
      'textRendering', 'webkitFontSmoothing', 'letterSpacing', 'wordSpacing', 'lineHeight']) {
      if (css[prop]) result[prop] = css[prop];
    }
    return result;
  }

  // Keep only the current tab's appearance. A different theme, language
  // or viewport needs a fresh sample, even within the same lesson.
  let reference = {};
  function appearance(root) {
    const css = getComputedStyle(root);
    const key = [innerWidth, innerHeight, devicePixelRatio, document.documentElement.lang,
      css.color, css.fontFamily, getComputedStyle(document.body).backgroundColor].join('|');
    if (reference.key !== key) reference = { key };
    return reference;
  }

  const vector = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);

  // Rebuild simple vector geometry only. Never import page nodes, event
  // handlers, references, images, stylesheets or external paint servers.
  function iconGeometry(source) {
    if (source.localName !== 'svg' || source.querySelectorAll('*').length > 48) return;
    const svg = vector('svg');
    const box = source.viewBox?.baseVal;
    if (!box?.width || !box.height) return;
    svg.setAttribute('viewBox', [box.x, box.y, box.width, box.height].join(' '));
    const layers = new Map([[source, svg]]);
    for (const part of source.querySelectorAll('*')) {
      if (part.localName === 'title') continue;
      if (!layers.has(part.parentElement)) return;
      if (!/^(g|path|rect|circle|ellipse|polygon|polyline|line)$/.test(part.localName)) return;
      const shape = vector(part.localName);
      for (const name of ['d', 'points', 'x', 'y', 'width', 'height', 'rx', 'ry', 'r',
        'cx', 'cy', 'x1', 'y1', 'x2', 'y2', 'transform']) {
        const value = part.getAttribute(name);
        if (!value) continue;
        if (value.length > 4096 || !/^[a-z0-9.,%+() \s-]+$/i.test(value)) return;
        shape.setAttribute(name, value);
      }
      const style = getComputedStyle(part);
      if (style.display === 'none' || style.visibility !== 'visible') return;
      for (const paint of ['fill', 'stroke']) {
        if (!/^(?:none|rgba?\([0-9.,% ]+\))$/.test(style[paint])) return;
        shape.setAttribute(paint, style[paint]);
      }
      for (const property of ['fill-rule', 'opacity', 'fill-opacity', 'stroke-opacity',
        'stroke-width', 'stroke-linecap', 'stroke-linejoin']) {
        shape.setAttribute(property, style.getPropertyValue(property));
      }
      layers.get(part.parentElement).append(shape);
      layers.set(part, shape);
    }
    if (svg.childElementCount) return svg;
  }

  // Fixed-size fallbacks for the first exercise, bitmap icons and layouts
  // where the site never supplies its own mode switch.
  function modeIcon(bank) {
    const svg = vector('svg');
    const path = vector('path');
    svg.setAttribute('viewBox', bank ? '0 0 24 16' : '0 0 26 18');
    path.setAttribute('fill', 'currentColor');
    if (bank) {
      path.setAttribute('d', [0, 6, 12].map(y =>
        'M0 ' + y + 'h6v4H0zM8 ' + y + 'h7v4H8zM17 ' + y + 'h7v4H17z').join(''));
    } else {
      const frame = vector('rect');
      for (const [name, value] of Object.entries({ x: 1, y: 1, width: 24, height: 16, rx: 2,
        fill: 'none', stroke: 'currentColor', 'stroke-width': 2 })) frame.setAttribute(name, value);
      svg.append(frame);
      path.setAttribute('d', [4, 8].map(y => [4, 8, 12, 16, 20].map(x =>
        'M' + x + ' ' + y + 'h2v2h-2z').join('')).join('') + 'M7 12h12v2H7z');
    }
    svg.append(path);
    return svg;
  }

  function checkColours(next) {
    const face = getComputedStyle(next);
    const label = next.querySelector('span:not([aria-hidden="true"])') || next;
    const fill = [face, getComputedStyle(next, '::before'), getComputedStyle(next, '::after')]
      .find(css => css.backgroundColor !== 'rgba(0, 0, 0, 0)');
    if (!fill) return {};
    const name = disabled(next) ? '--disabled-' : '--enabled-';
    return {
      [name + 'fill']: fill.backgroundColor, [name + 'text']: getComputedStyle(label).color,
      [name + 'opacity']: face.opacity, [name + 'shadow']: fill.boxShadow,
      [name + 'edge']: parseFloat(fill.borderBottomWidth) ? fill.borderBottom : 'none'
    };
  }

  function sampleControls(root) {
    const toggle = document.querySelector(MODE_BUTTON);
    const field = root.querySelector('textarea');
    const typing = !!visible(field);
    if (typing === !!visible(root.querySelector(BANK))) return;
    if (!visible(toggle) && !(typing && field.matches('[data-test="challenge-translate-input"]'))) return;
    const native = appearance(root);
    const next = document.querySelector(NEXT);
    if (visible(next) && !next.matches(':active,:hover')) {
      Object.assign(native.check ||= {}, checkColours(next));
    }
    // An answer can enable Check and disable the switch at the same time.
    if (typing && !disabled(field) && !field.readOnly &&
        (toggle?.querySelector('svg,img') || getComputedStyle(field).resize === 'none')) sampleField(native, field);
    if (!visible(toggle) || disabled(toggle) || toggle.matches(':active,:hover')) return;
    const icon = toggle.querySelector('svg,img') || toggle.querySelector('[aria-hidden="true"]');
    const face = getComputedStyle(toggle);
    const graphic = visible(icon) ? getComputedStyle(icon) : getComputedStyle(toggle, '::before');
    const width = parseFloat(graphic.width), height = parseFloat(graphic.height);
    const sized = width >= 10 && width <= 48 && height >= 8 && height <= 40;
    if ((!sized && face.textTransform !== 'uppercase') || +face.opacity < 1) return;
    const label = all(toggle, 'span').reverse().find(el => !el.closest('svg,[aria-hidden="true"]') &&
      clean(el.textContent) && visible(el)) || toggle;
    const text = getComputedStyle(label);
    const gap = label === toggle || !visible(icon) ?
      parseFloat(face.columnGap) || parseFloat(graphic.marginInlineEnd) || 10 :
      label.getBoundingClientRect().left - icon.getBoundingClientRect().right;
    native[typing ? 'bank' : 'keyboard'] = {
      action: { ...typography(text), color: text.color, textTransform: text.textTransform,
        textShadow: text.textShadow, appearance: face.appearance,
        padding: face.padding, gap: gap >= 0 && gap <= 24 ? gap + 'px' : '10px' },
      width: sized && width, height: sized && height, color: graphic.color, icon: icon && iconGeometry(icon)
    };
  }

  function sampleField(native, field) {
    const css = getComputedStyle(field);
    const placeholder = getComputedStyle(field, '::placeholder');
    const box = field.getBoundingClientRect();
    if (box.height < 65 || box.height > 200 || css.backgroundColor === 'rgba(0, 0, 0, 0)') return;
    native.field = {
      ...typography(css), color: css.color, backgroundColor: css.backgroundColor,
      borderRadius: css.borderRadius, borderWidth: css.borderWidth, padding: css.padding,
      height: box.height + 'px', '--placeholder': placeholder.color, '--hint-opacity': placeholder.opacity
    };
    native[field.matches(':focus') ? 'focus' : 'edge'] = css.borderTopColor;
  }

  function styleMode(button, controls, bank) {
    const sample = bank ? controls.bank : controls.keyboard;
    const common = sample || controls.bank || controls.keyboard;
    Object.assign(button.style, { justifyContent: 'center' }, common?.action || controls.action);
    const icon = sample?.icon?.cloneNode(true) || modeIcon(bank);
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    Object.assign(icon.style, {
      width: (sample?.width || (bank ? 24 : 26)) + 'px', height: (sample?.height || (bank ? 16 : 18)) + 'px',
      flex: 'none', color: sample?.color || 'inherit', translate: sample ? 'none' : '0 2px'
    });
    const label = node('span', button.textContent);
    button.replaceChildren(icon, label);
  }

  function controlStyle(d, next) {
    const tile = d.bank && d.items[0];
    const text = getComputedStyle(tile ? tile.querySelector(TILE_TEXT) || tile : d.root);
    const rgb = text.color.match(/\d+/g)?.slice(0, 3).map(Number);
    const dark = rgb?.length === 3 && (rgb[0] + 2 * rgb[1] + rgb[2]) > 560;
    const field = { ...typography(text), color: text.color };
    const style = { ...field };
    style.borderColor = dark ? '#37464f' : '#e5e5e5';
    if (tile) {
      const face = getComputedStyle(tile);
      const edge = parseFloat(face.borderTopWidth) ? face : getComputedStyle(tile, '::before');
      if (parseFloat(edge.borderTopWidth) && edge.borderTopColor !== 'rgba(0, 0, 0, 0)') {
        style.borderColor = edge.borderTopColor;
        style.borderWidth = edge.borderTopWidth;
        style.borderBottomWidth = edge.borderBottomWidth;
        if (edge.boxShadow !== 'none') style.boxShadow = edge.boxShadow;
      }
      if (parseFloat(face.borderTopLeftRadius)) style.borderRadius = face.borderTopLeftRadius;
      if (parseFloat(face.paddingLeft)) style.paddingInline = face.paddingLeft;
      if (face.backgroundColor) style.backgroundColor = face.backgroundColor;
      const height = tile.getBoundingClientRect().height;
      if (height >= 40 && height <= 64) style.minHeight = height + 'px';
    }
    const face = getComputedStyle(next);
    const action = typography(getComputedStyle(next.querySelector('span:not([aria-hidden="true"])') || next));
    const check = { ...action };
    // Both mode buttons use the lesson's typography. One lives in a
    // shadow root, so neither should depend on inherited page colours.
    const skip = document.querySelector('[data-test="player-skip"]');
    action.color = dark ? '#a1b1ba' : '#6b6b6b';
    if (visible(skip)) {
      const label = skip.querySelector('span:not([aria-hidden="true"])') || skip;
      const colour = getComputedStyle(label).color;
      if (colour && colour !== 'rgba(0, 0, 0, 0)') action.color = colour;
    }
    if (parseFloat(face.borderTopLeftRadius)) check.borderRadius = face.borderTopLeftRadius;
    const rect = next.getBoundingClientRect();
    if (rect.height >= 40 && rect.height <= 64) check.minHeight = rect.height + 'px';
    if (rect.width >= 110 && rect.width <= 200) check.width = rect.width + 'px';
    const native = appearance(d.root);
    if (d.bank && !d.guided && native.field) {
      Object.assign(field, native.field);
      if (native.edge) field['--edge'] = native.edge;
      if (native.focus) field['--focus'] = native.focus;
    }
    return { style, dark, field, action, check, bank: native.bank, keyboard: native.keyboard,
      colours: { ...native.check, ...checkColours(next) } };
  }

  const sameWords = (a = [], b = []) => a.length === b.length && a.every((word, i) => word === b[i]);

  // The site disables or removes selected tiles. Reconstruct the original
  // bank, including duplicates, without disturbing the current selection.
  function selectionDescriptor(source, next) {
    const { root, prompt, key, labels, guided, action } = source;
    if (!supported(true, guided) || !labels || disabled(next) || clean(next.textContent) !== action ||
        !visible(root) || promptKey(root) !== prompt || keepChoices(root) ||
        all(document, ROOT).filter(visible).length !== 1 || all(root, NATIVE).some(visible) ||
        all(document, '[role="dialog"][aria-modal="true"]').some(visible)) return null;
    const banks = all(root, BANK);
    const selected = selectedTiles(root);
    if (banks.length !== 1 || !selected.length) return null;
    const [bank] = banks;
    const pool = [...available(bank), ...selected];
    if (pool.length !== labels.length) return null;
    const groups = new Map();
    for (const el of pool) {
      const word = label(el, 0, true);
      if (!groups.has(word)) groups.set(word, []);
      groups.get(word).push(el);
    }
    const items = labels.map(word => groups.get(word)?.shift());
    if (items.some(el => !el)) return null;
    const { lang, accentLang } = answerLanguage(root, bank, items);
    const carried = selected.map(el => label(el, 0, true));
    const wording = tileText(selected, lang);
    if (wording.length > 1500) return null;
    return { root, prompt, key, labels, lang, accentLang, guided, action, bank, items, carried, wording };
  }

  function reveal(s, { allowReturn = false, fromKeyboard = false } = {}) {
    if (s !== current) return;
    clearSkipped();
    const entry = skipped = { root: s.root, key: s.key, prompt: s.prompt };
    const draft = allowReturn ? s.input.value : '';
    // Hold the same space when switching to tiles, including any accent row.
    const height = allowReturn && s.guided ? s.host.getBoundingClientRect().height : 0;
    if (height) {
      const row = s.root.querySelector(SELECTED);
      entry.collapsed = row && !row.getBoundingClientRect().height;
      entry.height = height;
      entry.bankTop = s.bank.getBoundingClientRect().top - s.root.getBoundingClientRect().top;
    }
    if (allowReturn && s.bank) {
      Object.assign(entry, { labels: s.labels, lang: s.lang, guided: s.guided,
        action: clean(s.next.textContent), carried: s.carried });
      if (draft) rememberAttempt(s, draft);
    }
    unmount();
    if (!allowReturn) return;
    entry.label = s.bank && !s.guided ? 'Use keyboard' : 'Type instead';
    const back = node('button', entry.label);
    back.type = 'button';
    back.setAttribute('data-recall-return', '');
    if (s.bank && !s.guided) {
      back.setAttribute('data-recall-keyboard', '');
      styleMode(back, s.controls, false);
    } else Object.assign(back.style, s.controls.style);
    entry.back = back;
    entry.slot = back;
    if (height > 0) {
      const slot = entry.slot = node('div');
      slot.setAttribute('data-recall-slot', '');
      slot.style.minHeight = height + 'px';
      slot.append(back);
    }
    back.addEventListener('click', () => {
      if (skipped !== entry || !settings.enabled || !entry.root.isConnected || feedback()) return;
      const next = document.querySelector(NEXT);
      if (!next) return;
      const d = disabled(next) ? descriptor(entry.root) : selectionDescriptor(entry, next);
      if (d?.key !== entry.key) return;
      clearSkipped();
      const changed = settings.syncDrafts && !sameWords(d.carried, entry.carried);
      d.collapsed = entry.collapsed;
      mount(d, next, changed ? d.wording || '' : draft);
    });
    entry.root.append(entry.slot);
    if (s.bank && !s.guided) placeActions(entry, s.next);
    if (fromKeyboard && s.bank && promptKey(s.root) === s.prompt && canTransfer(s.root)) {
      entry.draft = draft;
      entry.unchanged = draft === s.initialDraft;
      startTransfer(entry, s.root, true);
    }
  }

  function mask(s, el) {
    if (!el || s.masked.has(el)) return;
    s.masked.add(el);
    el.setAttribute('data-recall-hide', '');
  }

  // Duolingo can put the ruled rows beside the selected tokens or around
  // them. Only collapse wrappers containing answer controls and decoration.
  // Never hide an ancestor shared with the prompt, audio, or footer.
  const protectedControls = FEEDBACK + ',' + NATIVE + ',' + HEADER + ',' + SENTENCE + ',' + NEXT + ',' + MODE_BUTTON +
    ',[data-recall],footer,[data-test="player-skip"],[data-test*="audio"],[data-test*="speaker"]';
  function answerOnly(el) {
    if (el.nodeType === Node.TEXT_NODE) return !el.textContent.trim();
    if (el.nodeType !== Node.ELEMENT_NODE) return true;
    if (el.matches(protectedControls)) return false;
    if (el.matches(ANSWER + ',' + TILE)) return !el.querySelector(protectedControls);
    if (el.hasAttribute('role') && !el.matches('[role="group"],[role="list"],[role="listitem"],[role="presentation"],[role="none"]')) return false;
    return el.matches('div,span,hr,section,ol,ul,li') && !el.matches('[tabindex],[aria-label],[contenteditable]') &&
      Array.from(el.childNodes).every(answerOnly);
  }

  function hideBank(s) {
    const controls = all(s.root, ANSWER);
    // Feedback may replace the selected area with an unmarked list of tiles.
    if (s.busy) {
      for (const tile of all(s.root, TILE)) {
        if (!tile.closest(ANSWER + ',' + protectedControls)) controls.push(tile);
      }
    }
    let anchor;
    for (const control of controls) {
      if (control.closest(FEEDBACK) || !answerOnly(control)) continue;
      let group = control;
      while (group.parentElement && group.parentElement !== s.root && answerOnly(group.parentElement)) {
        group = group.parentElement;
      }
      mask(s, group);
      // Some lessons put empty ruled rows in a separate sibling.
      const rows = group.previousElementSibling;
      if (rows && answerOnly(rows) && !rows.matches(ANSWER + ',' + TILE) && !rows.querySelector(ANSWER + ',' + TILE)) {
        mask(s, rows);
        anchor ||= rows;
      }
      anchor ||= group;
    }
    return anchor;
  }

  // A row with no initial height would duplicate the draft and move the
  // editor when the lesson inserts the selected tiles. Keep corrections.
  function keepGuidedRow(s) {
    const row = s.root.querySelector(SELECTED);
    if (!row || row.closest(FEEDBACK) || row.querySelector(BANK) || !answerOnly(row)) return;
    if (s.busy && !row.getBoundingClientRect().height) s.collapsed = true;
    if (s.collapsed) mask(s, row);
  }

  function placeEditor(s) {
    if (s.guided) {
      keepGuidedRow(s);
      s.root.append(s.host);
      return;
    }
    // Replace the answer area in the same slot. Appending at the end of
    // the challenge leaves a gap when a shared wrapper reserves space.
    const height = s.root.getBoundingClientRect().height;
    const anchor = hideBank(s);
    const reserved = height - s.root.getBoundingClientRect().height;
    if (reserved > 0) s.host.style.minHeight = 'min(40vh, ' + reserved + 'px)';
    if (anchor) anchor.before(s.host);
    else s.root.append(s.host);
  }

  function stylePanel(shadow) {
    if (typeof CSSStyleSheet !== 'undefined' && CSSStyleSheet.prototype.replaceSync && 'adoptedStyleSheets' in shadow) {
      const style = new CSSStyleSheet();
      style.replaceSync(panelStyle);
      shadow.adoptedStyleSheets = [style];
    } else {
      shadow.append(node('style', panelStyle));
    }
  }

  // In guided practice only Check moves to the footer. The tile switch
  // stays by the field, so no gap or Skip button is required. Familiar
  // banks can use the middle of an unambiguous two-button row as well.
  function placeActions(s, next) {
    const skip = s.guided ? null : document.querySelector('[data-test="player-skip"]');
    let row = s.guided ? next?.parentElement : skip?.parentElement;
    for (let i = 0; i < 2 && row && next && !row.contains(next); i++) row = row.parentElement;
    if (!next || !row?.contains(next) || row.contains(s.root) || s.root.contains(row)) row = null;
    if (row !== s.footerRow || next !== s.footerNext || skip !== s.footerSkip) {
      s.sizes?.disconnect();
      Object.assign(s, { footerRow: row, footerNext: next, footerSkip: skip, unstable: false });
      if (row && typeof ResizeObserver !== 'undefined') {
        s.sizes = new ResizeObserver(schedule);
        s.sizes.observe(row);
        s.sizes.observe(next);
        if (skip) s.sizes.observe(skip);
      }
    }
    const right = row && next.getBoundingClientRect();
    const left = row && visible(skip) && skip.getBoundingClientRect();
    const space = left && right.left - left.right >= 260 && Math.abs(left.top - right.top) <= 8 &&
      !all(row, 'button,a,[role="button"],input,select,textarea,[tabindex]').some(el =>
        el !== skip && el !== next && el !== s.back && visible(el));
    const target = s.guided ? s.send : s.back || s.actions;
    if (!row || s.unstable || (!s.guided && !space) ||
        right.width < 100 || right.width > 220 || right.height < 40 || right.height > 64) {
      if (s.dock) {
        for (const key of ['left', 'top', 'height', '--check-width']) target.style.removeProperty(key);
        if (s.guided) s.actions.append(s.send);
        else {
          (s.back || s.show).style.removeProperty('--mode-offset');
          target.style.removeProperty('width');
          target.style.removeProperty('max-width');
          if (s.back) s.root.append(s.back);
          else s.panel.append(s.actions);
        }
        s.dock.remove();
        s.dock = null;
      }
      return;
    }
    if (!s.dock) {
      const dock = s.dock = node('div');
      dock.setAttribute('data-recall-dock', '');
      if (s.back) dock.append(s.back);
      else {
        if (s.controls.dark) dock.setAttribute('data-recall-dark', '');
        const shadow = dock.attachShadow({ mode: store?.local ? 'closed' : 'open' });
        stylePanel(shadow);
        shadow.append(target);
      }
    }
    if (s.dock.parentElement !== row) {
      let end = next;
      while (end.parentElement !== row) end = end.parentElement;
      end.before(s.dock);
      // A child selector can move the native controls. In that case keep
      // this row inline instead of alternating layouts on every mutation.
      const after = next.getBoundingClientRect();
      if (Math.abs(after.left - right.left) > 1 || Math.abs(after.width - right.width) > 1 ||
          Math.abs(after.height - right.height) > 1 ||
          (left && Math.abs(skip.getBoundingClientRect().right - left.right) > 1)) {
        s.unstable = true;
        return placeActions(s, next);
      }
    }
    const origin = s.dock.getBoundingClientRect();
    const check = next.getBoundingClientRect();
    const anchor = !s.guided && skip.getBoundingClientRect();
    const start = s.guided ? check.left : anchor.right;
    target.style.left = (s.back ? (start + check.left) / 2 : start) - origin.left + 'px';
    target.style.top = check.top - origin.top + 'px';
    target.style.height = check.height + 'px';
    if (!s.guided) {
      // Check can have a shorter disabled face. Centre both switches on
      // Skip, independent of the text width and the state of Check.
      const mode = s.back || s.show;
      const offset = (anchor.top + anchor.bottom - check.top - check.bottom) / 2;
      mode.style.setProperty('--mode-offset', offset + 'px');
      target.style.width = s.back ? 'max-content' : check.left - start + 'px';
      target.style.maxWidth = check.left - start + 'px';
    }
    if (!s.back) target.style.setProperty('--check-width', check.width + 'px');
  }

  function mount(d, next, draft = '') {
    arrivals.set(d.root, { prompt: d.prompt, done: true });
    const host = node('div');
    host.setAttribute('data-recall', d.guided ? 'guided' : d.bank ? 'bank' : 'choice');
    host.setAttribute('lang', 'en');
    // Only the offline demo needs to inspect the field for its simulated lessons.
    const shadow = host.attachShadow({ mode: store?.local ? 'closed' : 'open' });
    const controls = controlStyle(d, next);
    if (controls.dark) host.setAttribute('data-recall-dark', '');
    if (controls.style.fontFamily) host.style.fontFamily = controls.style.fontFamily;
    const s = { ...d, next, host, shadow, controls, initialDraft: draft, masked: new Set(), busy: false };
    current = s;
    stylePanel(shadow);
    const panel = node('section');
    panel.setAttribute('aria-label', 'Recall');
    const input = node('textarea');
    input.rows = d.bank ? 3 : 2;
    input.value = '';
    const heading = clean(d.root.querySelector(HEADER)?.textContent || '');
    const target = d.bank && instructions[0][1].exec(heading)?.[1];
    input.placeholder = d.guided ? 'Type or click a tile…' : target ? 'Type in ' + target : 'Type your answer…';
    if (d.bank) {
      for (const [name, value] of Object.entries(controls.field)) {
        if (name.startsWith('--')) input.style.setProperty(name, value);
        else input.style[name] = value;
      }
    }
    input.setAttribute('aria-label', 'Your answer');
    input.setAttribute('aria-describedby', d.guided ? 'message' : 'kind message');
    if (!d.guided) {
      // The bank switch identifies the format visually. Keep the field
      // description for screen readers without a second label on its border.
      const kind = node('span', d.bank ? 'Word bank' : 'Multiple choice');
      kind.id = 'kind';
      panel.append(kind);
    }
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.spellcheck = false;
    input.maxLength = 1500;
    input.dir = 'auto';
    input.lang = d.accentLang || d.lang;
    const actions = node('div');
    actions.className = 'actions';
    const show = node('button', d.guided ? 'Use tiles only' : d.bank ? 'Use word bank' : 'Show choices');
    show.type = 'button';
    show.id = 'reveal';
    if (d.bank && !d.guided) styleMode(show, controls, true);
    else Object.assign(show.style, controls.style);
    const send = node('button', 'Check');
    send.type = 'button';
    send.id = 'check';
    Object.assign(send.style, controls.check);
    for (const [name, value] of Object.entries(controls.colours)) send.style.setProperty(name, value);
    send.disabled = true;
    const message = node('div');
    message.id = 'message';
    message.setAttribute('role', 'status');
    const accents = node('div');
    accents.id = 'accents';
    accents.setAttribute('role', 'group');
    accents.setAttribute('aria-label', 'Accented letters');
    sizeKeys(accents);
    const language = d.lang.toLowerCase().split(/[-_]/)[0];
    for (const letter of RecallAccents.letters(d.accentLang)) {
      const key = node('button', letter);
      key.type = 'button';
      key.title = 'Insert ' + letter + ' (Shift for capitals)';
      key.addEventListener('mousedown', event => event.preventDefault());
      key.addEventListener('click', event => {
        if (s.busy) return;
        const capital = letter === 'ß' ? 'ẞ' : language === 'tr' ? letter.toLocaleUpperCase('tr') : letter.toUpperCase();
        input.setRangeText(event.shiftKey ? capital : letter, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
      accents.append(key);
    }
    accents.hidden = !settings.accents || !accents.childElementCount;
    actions.append(show, send);
    if (d.guided) panel.append(input, actions, accents, message);
    else panel.append(input, accents, message, actions);
    shadow.append(panel);
    Object.assign(s, { input, show, send, message, accents, panel, actions });
    show.addEventListener('click', () => { if (!s.busy) reveal(s, { allowReturn: true, fromKeyboard: true }); });
    send.addEventListener('click', event => submit(s, event.isTrusted));
    input.addEventListener('input', () => {
      s.reviewed = s.offer = null;
      prepareHint(s);
      message.textContent = '';
      send.disabled = s.busy || !s.next.isConnected || !input.value.trim();
      input.removeAttribute('aria-invalid');
    });
    if (draft) {
      input.value = draft;
      input.setSelectionRange(draft.length, draft.length);
      input.dispatchEvent(new Event('input'));
    }
    for (const name of ['input', 'beforeinput', 'change', 'paste', 'compositionstart', 'compositionupdate', 'compositionend']) {
      shadow.addEventListener(name, event => event.stopPropagation());
    }

    if (d.bank) {
      placeEditor(s);
    } else {
      // Replace the group if it contains just the options. Otherwise hide
      // each option separately, leaving the prompt and audio accessible.
      let group = d.items[0].parentElement;
      while (group && group !== d.root && !d.items.every(el => group.contains(el))) group = group.parentElement;
      const onlyChoices = group && group !== d.root && !group.querySelector('h1,h2,[data-test="challenge-header"],[data-test="hint-sentence"]') &&
        group.textContent.replace(/\s/g, '') === d.items.map(el => el.textContent).join('').replace(/\s/g, '');
      if (onlyChoices) {
        mask(s, group);
        group.before(host);
      } else {
        for (const el of d.items) mask(s, el);
        let anchor = d.items[0];
        while (anchor.parentElement !== d.root && anchor.parentElement) anchor = anchor.parentElement;
        if (s.masked.has(anchor)) anchor.before(host);
        else anchor.after(host);
      }
    }
    next.setAttribute('data-recall-footer', '');
    if (d.bank) placeActions(s, next);
    if (!document.querySelector('[role="dialog"][aria-modal="true"]') &&
        (!document.activeElement || !document.activeElement.matches(NATIVE))) input.focus({ preventScroll: true });
  }

  function isCurrent(s) {
    return current === s && settings.enabled && supported(s.bank, s.guided) &&
      s.host.isConnected && s.root.isConnected &&
      visible(s.root) && all(document, ROOT).filter(visible).length === 1 &&
      promptKey(s.root) === s.prompt && !keepChoices(s.root) && !feedback() &&
      !all(document, '[role="dialog"][aria-modal="true"]').some(visible);
  }

  async function until(s, condition, timeout = 900) {
    const end = performance.now() + timeout;
    do {
      if (!isCurrent(s)) return false;
      if (condition()) return true;
      await wait(25);
    } while (performance.now() < end);
    return false;
  }

  // Never submit a partial phrase. Confirm each individual change against the
  // remaining buttons, since React may replace them between clicks.
  async function selectBank(s, indexes) {
    const remaining = s.labels.slice();
    const carried = s.carried || [];
    let prefix = 0;
    while (prefix < carried.length && carried[prefix] === s.labels[indexes[prefix]]) {
      remaining.splice(remaining.indexOf(carried[prefix]), 1);
      prefix++;
    }
    // Check requires a complete answer. Retain the matching
    // prefix, then verify each removal before applying the edited suffix.
    for (let i = carried.length; i > prefix; i--) {
      const picked = selectedTiles(s.root);
      if (!isCurrent(s) || !sameWords(picked.map(el => label(el, 0, true)), carried.slice(0, i)) ||
          disabled(picked[i - 1])) return false;
      picked[i - 1].click();
      if (!await until(s, () => {
        const bank = s.root.querySelector(BANK);
        return bank && available(bank).length === s.labels.length - i + 1 &&
          sameWords(selectedTiles(s.root).map(el => label(el, 0, true)), carried.slice(0, i - 1));
      })) return false;
    }
    for (const index of indexes.slice(prefix)) {
      const bank = s.root.querySelector(BANK);
      if (!bank || !isCurrent(s)) return false;
      const fresh = available(bank);
      const expected = s.labels[index];
      const target = fresh.find(el => label(el, 0, true) === expected);
      if (!target || fresh.length !== remaining.length) return false;
      remaining.splice(remaining.indexOf(expected), 1);
      const count = remaining.filter(v => v === expected).length;
      target.click();
      if (!await until(s, () => {
        const updated = s.root.querySelector(BANK);
        if (!updated) return false;
        if (!s.guided && updated !== bank) mask(s, updated);
        const items = available(updated);
        return items.length === remaining.length &&
          items.filter(el => label(el, 0, true) === expected).length === count;
      })) return false;
    }
    return true;
  }

  // A prompt without a reliable source must not train a shared bucket
  // for every course ending in the same language.
  function hintContext(s) {
    if (!settings.hints || settings.personalised !== true || !store?.local) return null;
    return translationContext(s);
  }

  function translationContext(s, allowUntagged = false) {
    if (!s.bank || !s.root.matches('[data-test~="challenge-translate"]')) return null;
    const lines = all(s.root, '[data-test="hint-sentence"],[data-test="challenge-prompt"]');
    if (lines.length !== 1 || !visible(lines[0]) || lines[0].closest('[aria-hidden="true"]')) return null;
    const tags = el => new Set([el, ...all(el, '[lang]')]
      .filter(item => typeof RecallDefinitions === 'undefined' || !RecallDefinitions.inPanel(item))
      .map(item => item.getAttribute('lang'))
      .filter(Boolean).map(tag => RecallHints.locale(tag.trim().replaceAll('_', '-'))));
    const source = tags(lines[0]);
    const target = tags(s.bank);
    const lang = matchingLanguage(s);
    if (source.size > 1 || (!allowUntagged && !source.size) || source.has('') ||
        target.size > 1 || target.has('') || !lang) return null;
    const answer = [...target][0] || lang;
    const key = RecallMatch.languageKey(lang);
    const tagged = RecallMatch.languageKey(answer);
    if (!key || (tagged !== key && !(key === 'zh' && tagged === 'zh-Hant')) ||
        RecallMatch.languageKey(s.lang) !== tagged) return null;
    const prompt = typeof RecallDefinitions === 'undefined'
      ? clean(lines[0].innerText || '') : RecallDefinitions.promptText(lines[0], true);
    if (!prompt || prompt.length > 300 || prompt !== questionText(s.root)) return null;
    return { prompt, source: [...source][0], target: answer };
  }

  // Only prepare a prediction in spare browser time. A new keystroke
  // invalidates the result. Check never waits for a prediction.
  function prepareHint(s) {
    s.preview = null;
    if (!settings.hints || !s.bank || s.carried || settings.personalised !== true ||
        typeof requestIdleCallback !== 'function' || s.hintTask != null) return;
    s.hintTask = requestIdleCallback(deadline => {
      s.hintTask = null;
      if (s !== current || s.busy || s.submitted || !s.input.value || deadline.timeRemaining() < 5) return;
      const model = RecallHints.active(settings);
      if (!model?.length) return;
      const end = performance.now() + 4;
      const expired = () => performance.now() >= end || deadline.timeRemaining() < 1;
      const context = hintContext(s);
      if (!context || expired()) return;
      const draft = s.input.value;
      const hint = RecallHints.reviewDraft(model, context, draft, s.labels, expired);
      if (hint) s.preview = { draft, context, hint, model };
    });
  }

  function reviewPattern(root) {
    const p = pattern;
    if (!p) return;
    if (!settings.enabled || !settings.hints || settings.personalised !== true || p.generation !== settings.hintGeneration ||
        root !== p.root || promptKey(root) !== p.prompt ||
        all(document, '[data-test~="blame-incorrect"]').some(visible)) {
      pattern = null;
      return;
    }
    const grades = all(document, '[data-test~="blame-correct"]').filter(visible);
    if (!grades.length) return;
    pattern = null;
    if (grades.length === 1) {
      const extra = p.observation ? [p.observation] : [];
      RecallHints.save(store.local, p.context, p.answer, p.generation, ...extra).catch(() => {
        // Optional learning must never interrupt a lesson.
      });
    }
  }

  // Only watch the token the learner actually visits. A tooltip may be
  // mounted later, either inside the sentence or in a separate overlay.
  function onDefinition(event) {
    const s = current;
    if (!s?.bank || !event.isTrusted || !settings.synonyms || !settings.personalised ||
        !settings.hints || s.busy || s.graded || s.carried) return;
    const token = event.target.closest?.('[data-test="hint-token"]');
    if (!token || !s.root.contains(token)) return;
    s.token = token;
    captureDefinition(s);
    queueDefinition(s);
  }

  function queueDefinition(s) {
    if (!s?.token || s.reading) return;
    s.reading = true;
    requestAnimationFrame(() => {
      s.reading = false;
      if (s.token) captureDefinition(s);
    });
  }

  function captureDefinition(s) {
    if (s !== current || s.busy || s.graded || !settings.synonyms ||
        !s.token.matches(':hover,:focus-within') || !s.token.isConnected) {
      s.token = null;
      return;
    }
    const entry = RecallDefinitions.read(s.root, s.token);
    if (!entry || !isCurrent(s)) return;
    const context = hintContext(s);
    if (!context) return;
    const groups = s.definitions ||= [];
    const key = JSON.stringify({ ...entry, ...context });
    if (groups.length < 24 && !groups.some(g => JSON.stringify(g) === key)) {
      groups.push({ ...entry, ...context });
    }
  }

  function sameContext(a, b) {
    return a && b && a.source === b.source && a.target === b.target && a.prompt === b.prompt;
  }

  function rememberRevision(s, context, draft) {
    if (!context || s.carried || draft.length > 300) return;
    if (!sameContext(s.retryContext, context)) {
      s.retryContext = context;
      s.retries = [];
    }
    s.retries = [...s.retries.filter(value => value !== draft), draft].slice(-4);
  }

  function unavailable(s, draft, lang, hint, sense) {
    if (!settings.hints) return 'Check your wording.';
    if (sense?.from) return 'Try a related word for “' + sense.from + '”.';
    const word = sense ? sense.review : RecallMatch.reviewWord(draft, s.labels, lang, !!s.bank) || hint;
    if (!word || word.length > 22) return 'Check your wording.';
    if (/^\p{N}{1,6}$/u.test(word) ||
        (/^en(?:-|$)/i.test(lang) && /^(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred)$/i.test(word)) ||
        (/^it(?:-|$)/i.test(lang) && /^(?:zero|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)$/i.test(word))) {
      return 'Check the quantity “' + word + '”.';
    }
    return 'Check “' + word + '”.';
  }

  function vocabularyFit(s, draft) {
    const context = translationContext(s, true);
    if (!context) return null;
    return RecallMatch.wordSense(context.prompt, draft, s.labels, context.target, context.source || '', settings);
  }

  function vocabularyMistake(s, draft) {
    if (settings.strict !== true || !s.bank?.isConnected || s.skipRequested ||
        !s.root.matches('[data-test~="challenge-translate"]') ||
        s.next !== document.querySelector(NEXT)) return null;
    const lines = all(s.root, '[data-test="hint-sentence"],[data-test="challenge-prompt"]');
    if (lines.length !== 1) return null;
    const [line] = lines;
    // Never borrow the page's interface language or guess across conflicting
    // language tags. Use the actual prompt and the current answer bank.
    // A translation inside an open hint can carry its own answer-language
    // tag. It is neither part of the prompt nor a conflicting source.
    const tags = el => [el, ...all(el, '[lang]')]
      .filter(item => typeof RecallDefinitions === 'undefined' || !RecallDefinitions.inPanel(item))
      .map(item => item.getAttribute('lang')?.trim().replaceAll('_', '-')).filter(Boolean);
    const source = new Set(tags(line).map(RecallMatch.languageKey));
    const target = new Set([s.lang, ...tags(s.bank)].map(RecallMatch.languageKey));
    const heading = headingLanguage(clean(s.root.querySelector(HEADER)?.textContent || ''));
    if (heading && RecallMatch.languageKey(heading).split('-')[0] !==
        RecallMatch.languageKey(s.lang).split('-')[0]) return null;
    if (source.size > 1 || source.has('') || target.size !== 1 || target.has('')) return null;
    return RecallMatch.contrast(questionText(s.root), draft, s.labels, s.lang, [...source][0]);
  }

  const skipLabels = new Set([
    'skip', 'omitir', 'saltar', 'passer', 'überspringen', 'pular', 'salta', 'overslaan',
    'пропустить', 'пропустити', 'pomiń', 'atla', 'スキップ', '跳过', '跳過', '건너뛰기', 'تخطي'
  ]);
  const skipLabel = text => skipLabels.has(clean(text).toLowerCase());

  // If the site shows a disabled or unfamiliar Skip, leave the decision
  // to the learner. An absent button is handled separately.
  function skipMistake(s, buttons) {
    const [skip] = buttons;
    if (buttons.length !== 1 || !skip.matches('button[data-test="player-skip"],[role="button"][data-test="player-skip"]') ||
        !visible(skip) || disabled(skip) || skip.closest('[inert],[aria-hidden="true"]') ||
        !skipLabel(skip.textContent) || (skip.hasAttribute('aria-label') && !skipLabel(skip.getAttribute('aria-label'))) ||
        (skip.getAttribute('role') || 'button') !== 'button' || !isCurrent(s) || selectedTiles(s.root).length ||
        s.next !== document.querySelector(NEXT) || !disabled(s.next)) return false;
    const css = getComputedStyle(skip);
    if (css.pointerEvents === 'none' || css.opacity === '0' ||
        skip.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
    const footer = skip.closest('footer,[data-test="player-footer"]');
    let group = footer || skip.parentElement;
    // Some lesson footers use nested divs. A shared page root is insufficient.
    if (!footer) {
      for (let i = 0; i < 2 && group && !group.contains(s.next); i++) group = group.parentElement;
    }
    if (!group?.contains(s.next) || group.contains(s.root) || group === document.body) return false;
    s.skipRequested = true;
    s.message.textContent = '';
    s.input.removeAttribute('aria-invalid');
    forgetAttempt();
    // A strict miss can grade through Skip instead of Check. Preserve
    // the same read-only answer while the lesson shows its correction.
    s.submitted = s.busy = s.input.readOnly = s.show.disabled = s.send.disabled = true;
    s.gradeTimer = setTimeout(() => {
      if (current !== s || s.graded) return;
      s.submitted = s.busy = s.input.readOnly = s.show.disabled = s.send.disabled = false;
      s.message.textContent = 'Check the lesson controls.';
      schedule();
    }, 1200);
    skip.click();
    // Duolingo may show feedback or ask for confirmation. Never click again.
    return true;
  }

  async function submit(s, trusted) {
    if (s.busy || !s.next.isConnected || !s.input.value.trim() || !isCurrent(s)) return;
    const fresh = s.carried ? selectionDescriptor(s, s.next) : descriptor(s.root);
    if (!fresh || fresh.key !== s.key || fresh.lang !== s.lang ||
        (s.carried ? !sameWords(fresh.carried, s.carried) : !disabled(s.next))) {
      reveal(s);
      return;
    }
    const draft = s.input.value;
    // Without a clear target, keep literal matches only.
    const matchLang = matchingLanguage(s);
    const matchBank = matchLang ? RecallMatch.matchBank : RecallMatch.literalBank;
    let matchedLabels = s.labels;
    let phrase;
    let indices;
    if (s.carried && draft === fresh.wording) {
      // The same words can also appear as one phrase tile. Respect the
      // exact tiles the learner chose when the draft has not changed.
      indices = selectedTiles(s.root).map(el => fresh.items.indexOf(el));
      if (indices.includes(-1)) return;
    } else if (s.bank) {
      const question = /[?？]/u.test(s.prompt) || draft.trim().endsWith('?');
      indices = matchBank(draft, s.labels, matchLang, settings);
      let spaced;
      if (!indices) {
        // CSS can space adjacent spans without a space in the DOM. Try
        // their actual boundaries only after checking the original wording.
        const parts = fresh.items.map((el, i) => label(el, i, true, true));
        if (parts.some((text, i) => text !== s.labels[i])) {
          spaced = parts;
          indices = matchBank(draft, spaced, matchLang, settings);
          if (indices) matchedLabels = spaced;
        }
      }
      // Try both readings of a split tile before substituting an acknowledgement.
      phrase = matchLang && RecallMatch.phraseMatch(draft, spaced || s.labels, matchLang, settings);
      if (phrase && (!indices || phrase.agreement)) {
        indices = phrase.indices;
        matchedLabels = spaced || s.labels;
      }
      if (matchLang && (!indices || (matchLang === 'en' && question && /^\s*(?:i|you|we|they)\s/i.test(draft)))) {
        const grammar = matchLang === 'en' && RecallMatch.suggestBank(draft, s.labels, matchLang, question, settings);
        let learned;
        if (!indices && settings.learning && settings.edits?.length) {
          const direction = translationContext(s);
          // Only pre-existing English fragments can work without a source tag.
          const target = direction?.target || (s.lang === 'en' && matchLang === 'en' && 'en');
          if (target) learned = RecallLearn.suggest(draft, s.labels, target, settings.edits, direction);
          // A remembered edit must not hide a clear error in strict practice.
          if (learned && vocabularyMistake(s, draft)) learned = null;
        }
        const wording = grammar || learned;
        if (wording && !(grammar && learned && clean(grammar).toLowerCase() !== clean(learned).toLowerCase())) {
          indices = matchBank(wording, s.labels, matchLang, settings);
        }
      }
    } else {
      const matchChoice = matchLang ? RecallMatch.matchChoice : RecallMatch.literalChoice;
      indices = matchChoice(draft, s.labels, matchLang, settings);
    }
    const number = !indices && settings.grammar &&
      matchLang && RecallMatch.numberMatch(draft, s.labels, matchLang, !!s.bank);
    if (number) indices = number.indices;
    const typo = !indices && settings.typos &&
      matchLang && RecallMatch.typoMatch(draft, s.labels, matchLang, !!s.bank);
    if (typo) indices = typo.indices;
    const sense = !indices && settings.synonyms &&
      vocabularyFit(s, draft);
    if (sense?.indices) indices = sense.indices;
    const context = trusted && hintContext(s);
    const model = context && !s.carried && RecallHints.active(settings);
    const groups = model && settings.synonyms && s.definitions;
    let approval, recalled, supported = false;
    if (!indices && model && settings.synonyms) {
      supported = groups && RecallGlossary.supports(context, draft, groups, s.labels);
      // Prefer the current definition to a previously confirmed wording.
      // Do not reuse a past choice if today's definitions are ambiguous.
      const fit = supported && RecallGlossary.fit(context, draft, s.labels, groups);
      const saved = RecallAdaptive.recall(model, context, draft, s.labels);
      if (saved && (!supported || (fit && sameWords(saved, fit.indices)))) recalled = saved;
      if (recalled) {
        indices = recalled;
        forgetAttempt();
      } else if (fit) {
        const offer = JSON.stringify([context, draft, s.labels, fit]);
        if (s.offer !== offer) {
          s.offer = offer;
          s.message.textContent = 'Use “' + fit.to + '” for “' + fit.from + '”? Press Check again.';
          s.input.focus({ preventScroll: true });
          return;
        }
        approval = RecallAdaptive.approve(context, draft, s.labels, fit.indices);
        indices = fit.indices;
        forgetAttempt();
      }
    }
    s.offer = null;
    const generation = settings.hintGeneration;
    const started = consent;
    const ready = s.preview;
    const review = context && ready && ready.model === settings.hintModel && ready.draft === draft &&
      sameContext(ready.context, context) && s.reviewed !== draft && ready.hint;
    const hint = review?.word;
    // A strong local pattern can also flag a literal distractor. Let the
    // learner submit unchanged on a second Check. Never choose a substitute.
    if (hint && indices && hint.length <= 16 && !number && !typo && !phrase && !sense && !approval && !recalled) {
      s.reviewed = draft;
      s.message.textContent = review.order ? 'Review word order or press Check again.' :
        'Review “' + hint + '” or press Check again.';
      s.input.focus({ preventScroll: true });
      return;
    }
    const mistake = !indices && !supported && !sense?.from && matchLang && !s.carried && trusted &&
      vocabularyMistake(s, draft);
    if (mistake) {
      const buttons = all(document, '[data-test="player-skip"],button,[role="button"]').filter(el =>
        el.matches('[data-test="player-skip"]') || skipLabel(el.getAttribute('aria-label') || el.textContent));
      if (buttons.length) {
        if (skipMistake(s, buttons.filter(visible))) return;
      } else if (mistake.index !== null) {
        // Preserve the mistake for Duolingo to grade. Never repair the
        // meaning, learn the deliberate miss, or dismiss the feedback.
        forgetAttempt();
        indices = [mistake.index];
      }
    }
    if (!indices) {
      if (mistake) {
        // An unfamiliar or disabled Skip control must stay under the
        // learner's control. Distinguish this from an uncertain spelling.
        forgetAttempt();
        s.input.setAttribute('aria-invalid', 'true');
        s.message.textContent = 'Incorrect meaning. Use the lesson controls to continue.';
        s.input.focus({ preventScroll: true });
        return;
      }
      if (s.bank) rememberAttempt(s, draft);
      if (!supported && !sense?.from) rememberRevision(s, context, draft);
      const revision = model && !supported && !sense?.from && RecallAdaptive.review(model, context, draft, s.labels);
      s.input.setAttribute('aria-invalid', 'true');
      s.message.textContent = revision ? (revision.kind === 'spelling' ? 'Check the spelling of “' :
        'Review the meaning of “') + revision.word + '”.' : unavailable(s, draft, matchLang, hint, sense);
      s.input.focus({ preventScroll: true });
      return;
    }
    s.busy = true;
    s.message.textContent = '';
    const originalAction = clean(s.next.textContent);
    s.input.readOnly = true;
    s.show.disabled = s.send.disabled = true;
    try {
      if (s.bank) {
        if (s.guided) keepGuidedRow(s);
        if (!await selectBank(s, indices)) return;
      } else {
        const choice = fresh.items[indices[0]];
        const radio = choice.querySelector('[role="radio"],input[type="radio"]');
        const target = choice.matches('button,[role="radio"],label') ? choice : (radio || choice);
        if (disabled(target)) return;
        target.click();
      }
      // The same site button becomes Continue. Only click the original,
      // Check button at most once per user submission.
      const ready = await until(s, () => s.next.isConnected && !disabled(s.next));
      if (!ready || !isCurrent(s) || s.next !== document.querySelector(NEXT) ||
          clean(s.next.textContent) !== originalAction) return;
      if (s.guided || s.carried) {
        const picked = selectedTiles(s.root);
        if ((s.carried || picked.length) && (picked.length !== indices.length ||
            picked.some((el, i) => {
              const observed = label(el, i, true);
              const index = indices[i];
              return observed !== s.labels[index] && observed !== matchedLabels[index] &&
                label(el, i, true, true) !== matchedLabels[index];
            }))) return;
      }
      if (correction?.root === s.root && correction.key === s.key) {
        // Do not ask to remember a rewrite supplied by Recall itself.
        const literal = RecallMatch.literalBank(draft, matchedLabels, correction.context.target);
        if (literal && sameWords(literal, indices)) correction.answer = draft;
        else forgetAttempt();
      }
      if (number || phrase?.agreement || typo) {
        let text = 'Recall used “there are” because the noun is plural.';
        if (typo) {
          text = 'Recall corrected “' + typo.from + '” to “' + typo.to + '”.';
        } else if (number) {
          const [from, to] = number.fromPlural ? ['plural', 'singular'] : ['singular', 'plural'];
          text = 'You typed “' + number.from + '” (' + from + '). Recall used “' + number.to + '” (' + to + ').';
        }
        const pendingNote = answerNote = { root: s.root, prompt: s.prompt, text };
        setTimeout(() => {
          if (answerNote === pendingNote && !pendingNote.host) answerNote = null;
        }, 3000);
      }
      if (context && !mistake && started === consent && settings.personalised === true) {
        const space = tileSpacing(context.target);
        const answer = indices.map(i => matchedLabels[i])
          .reduce((left, right) => left + space(left, right) + right, '');
        // Only a literal learner revision is evidence about an earlier
        // attempt. Never teach the model a correction it supplied itself.
        let observation = approval;
        if (!approval && !recalled && !typo && !number && !phrase && !sense &&
            sameContext(s.retryContext, context)) {
          const literal = RecallMatch.literalBank(draft, matchedLabels, matchLang);
          if (literal && sameWords(literal, indices)) {
            observation = RecallAdaptive.observe(context, s.retries, draft);
          }
        }
        s.retries = s.retryContext = s.definitions = s.token = null;
        const attempt = pattern = { root: s.root, prompt: s.prompt, generation, context, answer, observation };
        setTimeout(() => { if (pattern === attempt) pattern = null; }, 3000);
      }
      s.next.click();
      if (s.bank) {
        // Check, the feedback shell, and the grade can arrive in separate
        // frames. Keep the editor until a verdict, with a bounded fallback.
        s.submitted = true;
        s.gradeTimer = setTimeout(() => {
          if (current === s && !s.graded) {
            reveal(s);
            schedule();
          }
        }, 1200);
      } else {
        await until(s, () => !s.next.isConnected, 1200);
      }
    } catch (error) {
      console.warn('Recall could not transfer the complete answer.', error.name);
    } finally {
      // If the page changed mid-selection, return control for manual review.
      // Do not retry clicks, submit a second time, or advance the lesson.
      if (current === s && !s.submitted) reveal(s);
      schedule();
    }
  }

  function reconcile() {
    clearPending();
    document.documentElement?.toggleAttribute('data-recall-off', !settings.enabled);
    if (manualMode && (!settings.enabled || feedback())) manualMode = null;
    if (!settings.enabled) {
      syncNativeKeys(null);
      pattern = null;
      reviewAnswer(null);
      unmount();
      clearSkipped();
      forgetAttempt();
      nativeAttempt = null;
      return;
    }
    // A lesson can reuse its answer wrapper for a keyboard or prompt.
    if (current?.bank) {
      for (const element of current.masked) {
        if (element.isConnected && !element.closest(FEEDBACK) && answerOnly(element)) continue;
        element.removeAttribute('data-recall-hide');
        current.masked.delete(element);
      }
    }
    const shown = all(document, ROOT).filter(visible);
    // Release the first-paint rule before measuring native controls or
    // transferring a draft. Mount or hold takes over in this same microtask.
    for (const incoming of shown) {
      for (const el of all(incoming, INCOMING)) el.setAttribute('data-recall-inspected', '');
    }
    const root = shown.length === 1 ? shown[0] : null;
    syncNativeKeys(root);
    if (root && settingsReady && settings.translations && !feedback()) sampleControls(root);
    reviewPattern(root);
    reviewAnswer(root);
    // Duolingo may animate both questions together. Keep the outgoing
    // controls masked until its replacement is the sole visible exercise.
    if (shown.length > 1 && current && shown.includes(current.root) && current.host.isConnected) {
      for (const incoming of shown) if (incoming !== current.root) hold(incoming);
      return;
    }
    // A lesson can reuse the same container with a tile already selected.
    // Release the previous field and draft even if Check is already enabled.
    if (root && manualMode && !manualQuestion(root)) manualMode = null;
    const entry = manualMode || skipped;
    if (root && entry?.transfer) transferDraft(entry, root);
    const previous = current || skipped || correction || nativeAttempt;
    if (root && (manualMode || (previous && keepChoices(root)))) {
      unmount();
      clearSkipped();
      forgetAttempt();
      nativeAttempt = null;
      return;
    }
    reviewCorrection(root);
    // Grading can replace the wrapper or just its children. Restore the
    // existing field only for the same question with a remaining answer area.
    if (current?.submitted && current.root === root && !current.host.isConnected &&
        current.prompt === promptKey(root) && root.querySelector(ANSWER + ',' + TILE) &&
        !all(root, NATIVE).some(visible)) placeEditor(current);
    // Preserve the same read-only view for either verdict. A correction
    // label or an empty feedback shell can arrive before the actual grade.
    if (current?.submitted) {
      const same = current.root === root && current.host.isConnected && current.prompt === promptKey(root);
      const showing = feedback();
      if (same && (!current.graded || showing) && !all(root, NATIVE).some(visible)) {
        if (showing) {
          current.next.removeAttribute('data-recall-footer');
          document.querySelector(NEXT)?.removeAttribute('data-recall-footer');
          current.sizes?.disconnect();
          current.dock?.remove();
        }
        if (!current.graded && all(document, '[data-test~="blame-correct"],[data-test~="blame-incorrect"]').some(visible)) {
          current.graded = true;
          clearTimeout(current.gradeTimer);
          current.host.setAttribute('data-recall-graded', '');
          current.shadow.activeElement?.blur();
        }
        if (current.guided) keepGuidedRow(current);
        else hideBank(current);
        return;
      }
      unmount();
    }
    if (!settingsReady || !root || feedback()) {
      unmount();
      clearSkipped();
      if (!nativeAttempt?.root.isConnected) nativeAttempt = null;
      for (const incoming of shown) hold(incoming);
      return;
    }
    // Reusing the same lesson can detach the editor mid-draft. Retain the
    // field and its selection only when the entire question still matches.
    if (current?.bank && !current.guided && !current.busy && current.root === root &&
        !current.host.isConnected) {
      const button = document.querySelector(NEXT);
      const live = current.carried ? selectionDescriptor(current, button) : disabled(button) && descriptor(root);
      if (live && live.key === current.key && live.lang === current.lang && live.accentLang === current.accentLang && !live.guided &&
          sameWords(live.carried, current.carried)) {
        placeEditor(current);
        if (document.activeElement === document.body && !document.querySelector('[aria-modal="true"]')) {
          current.input.focus({ preventScroll: true });
        }
      }
    }
    if (current && (current.root !== root || !current.host.isConnected)) unmount();
    if (current?.busy) {
      if (current.bank && current.prompt === promptKey(root)) {
        if (current.guided) keepGuidedRow(current);
        else hideBank(current);
      }
      return;
    }
    if (skipped && (skipped.root !== root || skipped.prompt !== promptKey(root))) clearSkipped();
    const next = document.querySelector(NEXT);
    // A replacement footer can arrive a frame later than the question.
    // Keep the same editor only while the original answer is still valid.
    if (!next && current && (current.carried ? current.prompt === promptKey(root) &&
        !all(root, NATIVE).some(visible) : descriptor(root)?.key === current.key)) {
      const s = current;
      if (s.bank && !s.guided) hideBank(s);
      if (s.bank) placeActions(s, null);
      if (!s.footerTimer) {
        s.send.disabled = true;
        s.footerTimer = setTimeout(() => {
          if (current !== s) return;
          if (!document.querySelector(NEXT)) unmount();
          schedule();
        }, 350);
      }
      return;
    }
    if (current?.footerTimer) {
      clearTimeout(current.footerTimer);
      current.footerTimer = null;
      current.send.disabled = !current.input.value.trim();
    }
    const ready = next && disabled(next);
    const manual = current?.carried && selectionDescriptor(current, next);
    if (current?.carried && (!manual || !sameWords(manual.carried, current.carried))) {
      if (current.prompt === promptKey(root)) {
        reveal(current, { allowReturn: true });
        return;
      }
      unmount();
    }
    if (!manual && current?.guided && current.prompt === promptKey(root) && !all(root, NATIVE).some(visible) &&
        (selectedTiles(root).length || (next && !disabled(next)) ||
          current.items.some(el => el.isConnected && (disabled(el) || el.matches(PICKED))))) {
      // Duolingo may move a tile before it enables Check.
      reveal(current, { allowReturn: true });
      return;
    }
    const d = manual || (ready && descriptor(root));
    if (d && correction && correction.key !== d.key) forgetAttempt();
    if (skipped?.back) {
      const back = skipped.back;
      if (all(root, NATIVE).some(visible) || (!root.querySelector(BANK) && introduction(root, null))) clearSkipped();
      else if (!d || skipped.key === d.key) {
        if (back.hasAttribute('data-recall-keyboard')) placeActions(skipped, next);
        if (!skipped.slot.isConnected) root.append(skipped.slot);
        if (!back.isConnected) skipped.slot.append(back);
        // A new row of selected tiles can consume part of the editor's
        // reserved space. Counting it twice can introduce a scrollbar.
        const bank = skipped.height && root.querySelector(BANK);
        if (bank) {
          const top = bank.getBoundingClientRect().top - root.getBoundingClientRect().top;
          const height = Math.max(0, skipped.height - Math.max(0, top - skipped.bankTop)) + 'px';
          if (skipped.slot.style.minHeight !== height) skipped.slot.style.minHeight = height;
        }
        const canType = d || selectionDescriptor(skipped, next);
        if (back.disabled !== !canType) {
          back.disabled = !canType;
          back.lastChild.textContent = canType ? skipped.label : 'Clear your selection to type';
        }
        return;
      }
    }
    if (!d) {
      unmount();
      hold(root);
      return;
    }
    if (skipped?.root === root && skipped.key === d.key) return;
    clearSkipped();
    const toggle = d.bank && !d.guided && settings.native &&
      document.querySelector('[data-test="player-toggle-keyboard"]');
    const lateKeyboard = !manual && toggle && visible(toggle) && !disabled(toggle) &&
      nativeAttempt?.root !== root && !current?.input.value;
    if (current && !lateKeyboard && current.key === d.key && current.lang === d.lang && current.accentLang === d.accentLang &&
        current.guided === d.guided && (d.bank || current.items.every((el, i) => el === d.items[i]))) {
      if (current.next !== next) {
        current.next.removeAttribute('data-recall-footer');
        current.next = next;
        next.setAttribute('data-recall-footer', '');
      }
      if (d.bank) {
        current.bank = d.bank;
        current.items = d.items;
        if (!d.guided) hideBank(current);
        placeActions(current, next);
      }
      return;
    }

    const old = current?.key === d.key ? current.input.value : '';
    unmount();
    if (d.bank && !d.guided && settings.native && !old) {
      if (nativeAttempt?.root !== root || nativeAttempt.prompt !== d.prompt) {
        nativeAttempt = null;
        if (visible(toggle) && !disabled(toggle)) {
          // Give a badge arriving with the next paint a chance to prevent
          // the native switch, which would otherwise remove the tiles.
          const attempt = nativeAttempt = { root, prompt: d.prompt, state: 'settling' };
          requestAnimationFrame(() => {
            attempt.state = 'ready';
            if (nativeAttempt === attempt) schedule();
          });
        }
      }
      if (nativeAttempt?.state === 'ready' && visible(toggle) && !disabled(toggle)) {
        const attempt = nativeAttempt;
        attempt.state = 'waiting';
        setTimeout(() => {
          attempt.state = 'done';
          if (nativeAttempt === attempt) schedule();
        }, 250);
        toggle.click();
        schedule();
        return;
      }
      if (nativeAttempt?.state === 'waiting' || nativeAttempt?.state === 'settling') {
        hold(root, true);
        return;
      }
    }
    mount(d, next, old);
  }

  let voice;

  function voiceTarget() {
    if (!settingsReady || !settings.enabled || settings.voice !== true) return null;
    const field = current?.input || nativeKeys?.field;
    const root = current?.root || field?.closest(ROOT);
    if (!visible(field) || !root || !visible(root) || field.closest('[inert],[aria-hidden="true"]')) return null;
    const code = RecallMatch.languageKey(current?.lang || nativeKeys?.lang).split('-')[0];
    const language = code === 'fil' ? 'tl' : code === 'jv' ? 'jw' : code;
    const ready = current ? !current.busy && !current.graded && !current.submitted && isCurrent(current) :
      !keepChoices(root) && !feedback() && all(document, ROOT).filter(visible).length === 1;
    return {
      field, language, native: !current, question: promptKey(root), space: tileSpacing(language),
      editable: ready && editable(field) && !all(document, '[aria-modal="true"]').some(visible)
    };
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      try { reconcile(); }
      catch (error) {
        clearPending();
        if (current) reveal(current);
        console.warn('Recall left the lesson controls available.', error.name);
      }
      if (settings.enabled && settings.voice === true) {
        voice ??= RecallVoice.create(voiceTarget);
        voice.sync();
      } else if (voice) {
        voice.destroy();
        voice = null;
      }
    });
  }

  // Keep the site's numeric shortcuts and word prediction out of our field,
  // without cancelling ordinary typing, IME composition, or Tab navigation.
  function handleKey(event) {
    const s = current;
    // Let the focused mic button handle activation without also checking the answer.
    if (voice && (event.key === 'Enter' || event.key === ' ') &&
        event.target?.hasAttribute?.('data-recall-mic')) {
      event.stopImmediatePropagation();
      return;
    }
    if (!settings.enabled || cycleAccent(event, s) || ((!s || s.graded) && !enterHeld)) return;
    const inside = s && (event.composedPath().includes(s.host) || (s.dock && event.composedPath().includes(s.dock)));
    const enter = event.key === 'Enter';
    // With a manual selection, the hidden site button is enabled. A page
    // shortcut after blur must not submit those tiles instead of the draft.
    if (enter && s?.carried && !s.graded && !s.submitted && !event.isComposing &&
        (event.target === document.body || event.target === document.documentElement) &&
        s.next.hasAttribute('data-recall-footer') && isCurrent(s)) {
      if (event.type === 'keyup') enterHeld = false;
      event.stopImmediatePropagation();
      event.preventDefault();
      return;
    }
    if (!inside && !enterHeld) return;
    if (enter && enterHeld && (event.type === 'keyup' || event.repeat)) {
      if (event.type === 'keyup') enterHeld = false;
      event.stopImmediatePropagation();
      event.preventDefault();
      return;
    }
    if (!inside) return;
    event.stopImmediatePropagation();
    if (event.type !== 'keydown' || event.isComposing || event.keyCode === 229) return;
    if (enter && s.shadow.activeElement === s.input && !event.shiftKey) {
      event.preventDefault();
      enterHeld = true;
      if (!event.repeat) submit(s, event.isTrusted);
    }
  }

  for (const name of ['keydown', 'keypress', 'keyup']) window.addEventListener(name, handleKey, true);
  window.addEventListener('blur', () => { enterHeld = false; });

  const panelStyle = [
    ':host{font:inherit;color:inherit;text-align:start;line-height:1.4;--edge:#e5e5e5;--surface:#f7f7f7;--muted:#6b6b6b;--action:#58cc02;--pressed:#58a700;--ink:#fff}',
    ':host([data-recall-dark]){--edge:#37464f;--surface:#202f36;--muted:#a1b1ba;--action:#93d333;--pressed:#79b426;--ink:#131f24}',
    '*{box-sizing:border-box}',
    'section{position:relative;display:flex;flex-direction:column;gap:8px;width:100%;max-width:720px;margin:auto;direction:ltr;container-type:inline-size}',
    'textarea,button{font:inherit;color:inherit;-webkit-appearance:none;appearance:none}',
    'textarea{width:100%;min-height:86px;max-height:28vh;resize:none;overflow:auto;padding:14px 16px;background:transparent;border-radius:15px;border:2px solid var(--edge);font-size:20px;line-height:1.4;outline:none}',
    ':host([data-recall="bank"]) textarea{background:var(--surface);border-radius:10px;padding:10px 12px;height:clamp(86px,20vh,155px)}',
    ':host([data-recall="bank"]) #kind{width:1px;height:1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}',
    '#kind{position:absolute;top:0;right:14px;transform:translateY(-50%);pointer-events:none;user-select:none;white-space:nowrap;',
    'padding:0 7px;border:1px solid var(--edge);border-radius:6px;background:var(--surface);color:var(--muted);',
    'font-size:11px;font-weight:700;line-height:16px;text-transform:uppercase;letter-spacing:.06em}',
    'textarea:focus{border-color:var(--focus,#1cb0f6)}',
    'textarea[aria-invalid]{border-color:#d88622}',
    'textarea::placeholder{color:var(--placeholder,inherit);opacity:var(--hint-opacity,.55)}',
    'button{cursor:pointer;min-height:36px;padding:6px 10px;background:transparent;font-size:15px;line-height:1.2;font-weight:700;border-radius:10px;border:0}',
    'button:disabled{opacity:.55;cursor:default}',
    'button:focus-visible{outline:3px solid #168baa;outline-offset:3px}',
    'button:enabled:hover{filter:brightness(1.08)}',
    '.actions,#accents:not([hidden]){display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
    '.actions{justify-content:space-between;gap:10px}',
    ':host([data-recall-graded]) :is(.actions,#accents){visibility:hidden}',
    '#accents:not([hidden]){min-width:0;width:100%;gap:4px;overflow:auto;overscroll-behavior:contain;',
    'max-height:calc(var(--recall-key-size)*3 + 18px);padding:7px 0 3px}',
    '@media(max-height:640px){#accents:not([hidden]){max-height:calc(var(--recall-key-size)*2 + 14px)}}',
    '#accents button{flex:none;width:min(100%,var(--recall-key-size));min-height:var(--recall-key-size);padding:0;',
    'font-size:calc(var(--recall-key-size)*.47);color:var(--muted);border:2px solid var(--edge);border-bottom-width:4px}',
    '#accents button:focus-visible{outline-offset:-3px}',
    // Reserve the feedback line even when empty, so retrying never moves the tiles.
    '#message{min-width:0;height:20px;overflow:auto;font-size:15px;line-height:20px;font-weight:600}',
    '@container (max-width:270px){#message{height:40px}}',
    '#reveal,#remember{min-height:50px;padding:5px 16px;border:2px solid var(--edge);border-bottom-width:4px;border-radius:12px;font-size:18px;font-weight:500}',
    ':host(:is([data-recall="bank"],[data-recall-dock])) #reveal{display:flex;align-items:center;gap:10px;border:0;padding:4px 0 8px;text-transform:uppercase}',
    ':host([data-recall-dock]) #reveal{position:relative;top:var(--mode-offset,0px);height:100%;min-height:0}',
    ':host([data-recall-dock]) .actions{position:absolute;justify-content:center;flex-wrap:nowrap;pointer-events:none}',
    ':host([data-recall-dock]) button{pointer-events:auto}',
    ':host([data-recall-dock]) #check{position:absolute;left:100%;top:0;width:var(--check-width)!important;height:100%;min-height:0!important}',
    '#remember{margin:8px 0}',
    '#check{min-height:50px;padding:8px 20px;border-radius:12px;text-transform:uppercase;letter-spacing:.65px;',
    'color:var(--enabled-text,var(--ink));background:var(--enabled-fill,var(--action));opacity:var(--enabled-opacity,1);',
    'border-bottom:var(--enabled-edge,4px solid var(--pressed));box-shadow:var(--enabled-shadow,none)}',
    '#check:disabled{opacity:var(--disabled-opacity,1);background:var(--disabled-fill,var(--edge));color:var(--disabled-text,var(--muted));',
    'border-bottom:var(--disabled-edge,4px solid transparent);box-shadow:var(--disabled-shadow,none)}',
    'button:enabled:active{transform:translateY(2px);box-shadow:none!important}',
    ':host([data-recall="bank"]) #check{width:150px;max-width:100%;margin-inline-start:auto}',
    '@container (max-width:360px){:host([data-recall="bank"]) #check{width:auto!important;padding-inline:12px}}',
    '@media(max-height:640px){section{gap:6px}textarea{min-height:65px;height:82px;padding:8px 12px}:host([data-recall="bank"]) textarea{height:clamp(68px,16vh,100px)}}',
    // Keep the controls below the field. Size it in lines of the tile font
    // so typing, wrapping, and feedback never change the panel height.
    ':host([data-recall="guided"]) textarea{min-width:0;min-height:0;height:calc(3lh + 24px);padding:10px 12px;background:var(--surface);border-radius:10px}',
    ':host([data-recall="guided"]) #check{max-width:100%;margin-inline-start:auto}',
    '@container (max-width:360px){:host([data-recall="guided"]) #check{width:auto!important;padding-inline:12px}}',
    '@media(max-height:640px){:host([data-recall="guided"]) section{gap:4px}:host([data-recall="guided"]) textarea{height:calc(2lh + 16px);padding-block:6px}}'
  ].join('\n');

  function start() {
    new MutationObserver(records => {
      queueDefinition(current);
      // Ignore unrelated animations, including the progress bar.
      if (records.some(({ attributeName: name, target }) =>
        (name !== 'class' && name !== 'style') || target.matches(ROOT) ||
        target.querySelector(ROOT) || target.matches(NEXT) || target.matches(FEEDBACK) ||
        target.matches(NATIVE) || target.closest(HEADER) || target.closest(SENTENCE) || (target.closest(ROOT) && isBadge(target)) ||
        ((current || skipped)?.footerRow?.contains(target) && !target.closest('[data-recall-dock]')) ||
        target.matches('[data-test="player-toggle-keyboard"]'))) schedule();
    }).observe(document, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['data-test', 'disabled', 'aria-disabled', 'aria-checked', 'hidden',
        'aria-pressed', 'aria-selected', 'aria-label', 'inert', 'role', 'lang', 'class', 'style',
        'aria-describedby', 'aria-controls', 'aria-details', 'aria-hidden', 'placeholder', 'readonly']
    });
    // An off-screen question may become visible through CSS alone.
    window.addEventListener('animationstart', event => {
      if (event.animationName === 'recall-inspect') schedule();
    }, true);
    // Observe the switch before the lesson replaces the native text field.
    window.addEventListener('click', onModeClick, true);
    window.addEventListener('pointerover', onDefinition, true);
    window.addEventListener('focusin', onDefinition, true);
    for (const type of ['focusin', 'focusout']) {
      window.addEventListener(type, event => {
        if (event.target instanceof HTMLTextAreaElement && event.target.closest(ROOT)) schedule();
      }, true);
    }
    window.addEventListener('click', onGuidedTile, true);
    window.addEventListener('pageshow', () => { manualMode = null; schedule(); });
    window.addEventListener('popstate', () => { manualMode = null; schedule(); });
    window.addEventListener('resize', () => {
      fitNativeRow();
      schedule();
    });
    document.fonts?.addEventListener('loadingdone', schedule);
    schedule();
  }
  start();
  if (store?.local) {
    // A setting changed in the popup takes precedence over an older read.
    const pendingKeys = new Set(Object.keys(defaults));
    store.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      for (const key of Object.keys(defaults)) {
        if (!changes[key]) continue;
        pendingKeys.delete(key);
        settings[key] = changes[key].newValue ?? defaults[key];
      }
      if (current && changes.accentSize) sizeKeys(current.accents);
      if (current && changes.accents) current.accents.hidden = !settings.accents || !current.accents.childElementCount;
      if (changes.hints || changes.personalised || changes.hintGeneration || changes.enabled || changes.synonyms) {
        consent++;
        pattern = null;
        if (current) {
          if (current.offer) current.message.textContent = '';
          current.token = current.offer = current.definitions = null;
          current.retries = current.retryContext = current.preview = null;
          if (current.hintTask != null) cancelIdleCallback(current.hintTask);
          current.hintTask = null;
          if (!settings.hints && current.input.hasAttribute('aria-invalid')) {
            current.message.textContent = 'Check your wording.';
          }
        }
        if (current?.reviewed) {
          current.reviewed = null;
          current.message.textContent = '';
        }
      }
      if (changes.syncDrafts || changes.translations || changes.guided) {
        if (manualMode) manualMode = { text: manualMode.text, heading: manualMode.heading };
        if (skipped) skipped.transfer = null;
      }
      if (changes.translations || changes.guided || changes.choices) {
        if (skipped && !supported(skipped.labels, skipped.guided)) clearSkipped();
        if (!settings.translations) nativeAttempt = null;
        if (current && !current.busy && !supported(current.bank, current.guided)) {
          enterHeld = false;
          unmount();
        }
      }
      if (changes.enabled || changes.native) {
        enterHeld = false;
        clearSkipped();
        nativeAttempt = null;
        if (!current?.busy) unmount();
      }
      schedule();
    });
    store.local.get(defaults).then(data => {
      for (const key of pendingKeys) settings[key] = data[key] ?? defaults[key];
    }).catch(() => {}).finally(() => {
      settingsReady = true;
      schedule();
    });
  }
})();
