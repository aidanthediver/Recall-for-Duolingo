'use strict';

// A small stand-in for the lesson UI. Only clicks on the exercise buttons
// can update the selection. Checking and grading happen separately.
(async () => {
  const stage = document.querySelector('#stage');
  const summary = document.querySelector('#summary');
  const results = document.querySelector('#results');
  const bank = {
    type: 'translate', prompt: 'A coffee, please.',
    items: ['acqua', 'per favore', 'Un', 'caffè', 'la'], correct: 'Un caffè per favore'
  };
  const choice = {
    type: 'assist', prompt: 'How do you say “water” in Italian?',
    items: ['latte', 'acqua', 'pane'], correct: 'acqua'
  };
  const tomato = {
    type: 'select', prompt: 'Which one of these is “tomato”?',
    items: ['italiano', 'pomodoro', 'spagnolo'], correct: 'pomodoro'
  };
  const library = {
    type: 'translate', prompt: 'In una biblioteca',
    items: ['a', 'library', 'in', 'shop'], correct: 'in a library'
  };
  const chat = {
    type: 'dialogue', prompt: 'Complete the chat', bubble: 'C’è un mercato qui.',
    items: ['Perfetto, io ho bisogno di un pomodoro.', 'Ah, io studio italiano con Alessandro.'],
    correct: 'Perfetto, io ho bisogno di un pomodoro.'
  };
  const blank = {
    type: 'tapCloze', prompt: 'Fill in the blank', sentence: 'Io ho bisogno di un pomodoro! C’è un ____ qui?',
    items: ['buongiorno', 'negozio', 'buonasera', 'salve'], correct: 'negozio'
  };
  const keyboard = {
    type: 'native', prompt: 'Teo, I need a mandarin.',
    items: ['di', 'un', 'bisogno', 'io', 'Teo', 'pomodoro', 'ho', 'mandarino'],
    correct: 'Teo io ho bisogno di un mandarino'
  };
  const meaning = {
    type: 'assist', prompt: 'Select the correct meaning', bubble: 'apples',
    items: ['pomodoro', 'mele', 'francese'], correct: 'mele'
  };
  const article = {
    type: 'translate', prompt: 'una mela', items: ['please', 'apple', 'I', 'an'], correct: 'an apple'
  };

  function make(tag, test, text = '') {
    const el = document.createElement(tag);
    if (test) el.dataset.test = test;
    el.textContent = text;
    return el;
  }

  function render(exercise, onContinue) {
    const { type, items, prompt, correct } = exercise;
    const translation = type === 'translate' || type === 'native';
    const isBank = translation || !!exercise.sentence;
    const root = make('section', 'challenge challenge-' + (type === 'native' ? 'translate' : type));
    const title = make('h1', 'challenge-header', translation ? 'Write this in Italian' : prompt);
    root.append(title);
    if (exercise.bubble) {
      const bubble = make('p', 'hint-sentence', exercise.bubble);
      bubble.className = 'bubble';
      root.append(bubble);
    }
    if (translation) {
      const question = make('p', 'hint-sentence', prompt);
      question.className = 'prompt';
      root.append(question);
    }

    const selected = make(exercise.sentence ? 'span' : 'div', 'selected-tokens');
    selected.className = exercise.sentence ? 'gap' : 'selected';
    const options = make('div', isBank ? 'word-bank' : '');
    options.className = 'options';
    let next = make('button', 'player-next', 'Check');
    next.disabled = true;
    let footer = make('footer');
    footer.append(next);
    if (exercise.bubble) options.classList.add('replies');
    const state = { picks: [], submissions: [], root, next, options };

    if (isBank || type === 'match') {
      if (exercise.sentence) {
        const [before, after] = exercise.sentence.split('____');
        const line = make('p', 'hint-sentence', before);
        line.className = 'prompt';
        line.append(selected, after);
        root.append(line, options);
      } else {
        root.append(selected, options);
      }
      for (const label of items) {
        const tile = make('button', 'challenge-tap-token');
        const text = make('span', 'challenge-tap-token-text', label);
        text.lang = 'it';
        tile.append(text);
        tile.onclick = () => {
          if (exercise.sentence) selected.firstElementChild?.click();
          const copy = tile.cloneNode(true);
          selected.append(copy);
          state.picks.push(label);
          tile.disabled = true;
          tile.setAttribute('aria-disabled', 'true');
          next.disabled = false;
          copy.onclick = () => {
            state.picks.splice([...selected.children].indexOf(copy), 1);
            copy.remove();
            tile.disabled = false;
            tile.removeAttribute('aria-disabled');
            next.disabled = !state.picks.length;
          };
        };
        options.append(tile);
      }
    } else {
      root.append(options);
      options.setAttribute('role', 'radiogroup');
      items.forEach((label, i) => {
        const card = type === 'select';
        const option = make('button', card ? 'challenge-choice-card' : 'challenge-choice');
        option.setAttribute('role', 'radio');
        option.setAttribute('aria-checked', 'false');
        const key = make('kbd', '', String(i + 1));
        const text = make('span', card ? 'challenge-choice' : '', label);
        text.lang = 'it';
        option.append(key, text);
        option.onclick = () => {
          for (const el of options.children) el.setAttribute('aria-checked', String(el === option));
          state.picks = [label];
          next.disabled = false;
        };
        options.append(option);
      });
    }

    if (type === 'native') {
      let input = make('textarea', 'challenge-translate-input');
      input.placeholder = 'Write in Italian';
      const toggle = make('button', 'player-toggle-keyboard');
      const label = make('span', '', 'Use word bank');
      toggle.append(label);
      footer.prepend(toggle);
      const update = () => { next.disabled = input.isConnected ? !input.value.trim() : !state.picks.length; };
      input.oninput = update;
      toggle.onclick = () => {
        if (input.isConnected) {
          input.remove();
          root.append(selected, options);
          label.textContent = 'Use keyboard';
        } else {
          selected.remove();
          options.remove();
          if (exercise.remount) {
            for (const tile of [...selected.children]) tile.click();
            state.input = input = input.cloneNode();
            input.value = state.prefill || '';
            input.oninput = update;
          }
          root.append(input);
          label.textContent = 'Use word bank';
        }
        update();
      };
      selected.remove();
      options.remove();
      root.append(input);
      Object.assign(state, { toggle, input });
    }

    next.onclick = () => {
      for (const button of root.querySelectorAll('button')) button.disabled = true;
      state.toggle?.remove();
      const answer = state.input?.isConnected ? state.input.value.trim().replace(/[,.!?]/g, '') : state.picks.join(' ');
      state.submissions.push(answer);
      const ok = answer.toLowerCase() === correct.toLowerCase();
      const feedback = make('div', 'blame blame-' + (ok ? 'correct' : 'incorrect'),
        ok ? 'Correct!' : 'The answer is “' + correct + '”.');
      footer.prepend(feedback);
      next.textContent = 'Continue';
      next.onclick = () => {
        state.continued = true;
        onContinue?.();
      };
    };
    state.replaceFooter = () => {
      const replacement = next.cloneNode(true);
      replacement.removeAttribute('data-recall-footer');
      replacement.onclick = next.onclick;
      state.next = next = replacement;
      footer = make('footer');
      footer.append(next);
      stage.append(footer);
    };
    stage.replaceChildren(root, footer);
    return state;
  }

  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const ui = () => document.querySelector('[data-recall]')?.shadowRoot;
  const visible = el => el.checkVisibility
    ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    : el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  const assert = (condition, issue) => { if (!condition) throw Error(issue); };
  async function until(predicate, issue) {
    const end = performance.now() + 2500;
    while (!predicate()) {
      assert(performance.now() < end, issue);
      await delay(25);
    }
  }
  async function start(sample, prepare) {
    const state = render(sample);
    prepare?.(state);
    await until(() => ui()?.querySelector('textarea'), 'Typing field did not appear');
    await until(() => visible(ui().querySelector('textarea')) &&
      ![...stage.querySelectorAll('.options button')].some(visible), 'The typing field did not replace the choices');
    return state;
  }
  function edit(text) {
    const input = ui().querySelector('textarea');
    input.focus();
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    return input;
  }
  function enter(text, keyboard = false) {
    const input = edit(text);
    if (keyboard) {
      input.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', cancelable: true, bubbles: true, composed: true
      }));
      input.dispatchEvent(new KeyboardEvent('keyup', {
        key: 'Enter', code: 'Enter', cancelable: true, bubbles: true, composed: true
      }));
    } else {
      ui().querySelector('#check').click();
    }
  }
  async function submitted(state, expected) {
    await until(() => state.submissions.length, 'The lesson did not receive the answer');
    await delay(100);
    assert(state.submissions.length === 1 && state.submissions[0] === expected,
      'Expected “' + expected + '”, received “' + state.submissions.join(' / ') + '”');
    assert(!state.continued, 'Feedback was dismissed automatically');
  }

  let failures = 0;
  async function check(name, run) {
    if (!results) return;
    const row = make('li', '', name);
    results.append(row);
    try {
      await run();
      row.textContent = 'Passed · ' + name;
    } catch (error) {
      failures++;
      row.className = 'failed';
      row.textContent = 'Failed · ' + name + '. ' + error.message;
    }
  }

  await check('Only visible definition rows linked to the active prompt token are read', () => {
    const root = make('section', 'challenge challenge-translate');
    const line = make('p', 'hint-sentence');
    const token = make('span', 'hint-token', 'camerino');
    token.tabIndex = 0;
    line.append('il ', token);
    root.append(line);
    const tip = make('div');
    tip.id = 'fixture-definition';
    tip.setAttribute('role', 'tooltip');
    const list = make('ul');
    const hidden = make('li', '', 'unrelated');
    hidden.hidden = true;
    list.append(make('li', '', 'fitting room'), make('li', '', 'dressing room'), hidden);
    tip.append(list);
    stage.replaceChildren(root, tip);
    token.focus({ preventScroll: true });
    const read = () => RecallDefinitions.read(root, token);
    assert(!read(), 'An unrelated tooltip was used');
    token.setAttribute('aria-describedby', tip.id);
    const entry = read();
    assert(entry?.term === 'camerino' && entry.meanings.join('|') === 'fitting room|dressing room',
      'The visible translations were lost or mixed with hidden rows');
    tip.setAttribute('aria-hidden', 'true');
    assert(!read(), 'A hidden tooltip was used');
    tip.removeAttribute('aria-hidden');
    list.lastElementChild.previousElementSibling.style.display = 'none';
    assert(!read(), 'One visible meaning was treated as a pair');
    list.lastElementChild.previousElementSibling.style.display = '';
    tip.append(list.cloneNode(true));
    assert(!read(), 'Two groups were combined');
    tip.lastElementChild.remove();
    tip.append(make('button', 'challenge-tap-token', 'room'));
    assert(!read(), 'A challenge control was read as a definition');
  });

  await check('A linked tooltip can list overlapping meanings in plain stacked rows', () => {
    const root = make('section', 'challenge challenge-translate');
    const line = make('p', 'hint-sentence');
    const token = make('span', 'hint-token', 'cassa');
    token.tabIndex = 0;
    line.append('Buongiorno, dov’è la ', token, '?');
    root.append(line);
    const tip = make('div');
    tip.id = 'checkout-tip';
    tip.setAttribute('role', 'tooltip');
    tip.append(...['cash register', 'register', 'checkout'].map(text => make('div', '', text)));
    stage.replaceChildren(root, tip);
    token.focus({ preventScroll: true });
    const read = () => RecallDefinitions.read(root, token);
    assert(!read(), 'An unlinked panel supplied definitions');
    token.setAttribute('aria-describedby', tip.id);
    const entry = read();
    assert(entry?.term === 'cassa' && entry.meanings.join('|') === 'cash register|register|checkout',
      'Plain rows lost a meaning or split a phrase');
    tip.style.display = 'flex';
    assert(!read(), 'Side-by-side text was treated as stacked translations');
  });

  await check('Nested hints preserve the prompt and the original source word', () => {
    const root = make('section', 'challenge challenge-translate');
    const line = make('p', 'hint-sentence');
    const token = make('span', 'hint-token', 'café');
    token.tabIndex = 0;
    line.append('  le  ', token, ' ici');
    root.append(line);
    stage.replaceChildren(root);
    const text = RecallDefinitions.promptText(line);
    assert(text === 'le café ici' && !RecallDefinitions.hasPanel(line), 'Incorrect initial prompt');
    const tip = make('span', 'hint-popup');
    tip.append(make('span', 'hint-translation', '喫茶店'), make('span', 'hint-translation', 'カフェ'));
    token.append(tip);
    token.focus({ preventScroll: true });
    const entry = RecallDefinitions.read(root, token);
    assert(entry?.term === 'café' && entry.meanings.join('|') === '喫茶店|カフェ', 'A nested hint leaked into its source');
    assert(RecallDefinitions.hasPanel(line) && RecallDefinitions.promptText(line) === text &&
      tip.parentElement === token, 'The tooltip changed the prompt or was detached');
    const hidden = make('span', '', ' autre');
    hidden.hidden = true;
    line.append(hidden);
    assert(RecallDefinitions.inPanel(tip.firstElementChild) && !RecallDefinitions.inPanel(token) &&
      RecallDefinitions.promptText(line, true) === text && RecallDefinitions.promptText(line) === text + ' autre',
      'Hidden prompt text was treated as visible or the prompt was treated as a tooltip');
  });

  await check('Word bank accepts a phrase tile and accented text in the typed order', async () => {
    const state = await start(bank);
    enter('Un caffè, per favore.');
    await submitted(state, bank.correct);
  });
  const phrase = {
    type: 'translate', prompt: 'Certo, tre mele.',
    items: ['Sure', 'apples', 'you', 'of course', 'three'], correct: 'of course three apples'
  };
  function phraseTile(style) {
    const state = render(phrase);
    state.root.prepend(make('span', '', 'NEW WORD'));
    state.root.querySelector('h1').textContent = 'Write this in English';
    const tile = state.options.children[3];
    const text = tile.firstElementChild;
    if (style === 'siblings') {
      text.textContent = 'of';
      tile.append(make('span', 'challenge-tap-token-text', 'course'));
    }
    if (style === 'nested') text.replaceChildren(make('span', '', 'of'), make('span', '', 'course'));
    if (style === 'break') text.replaceChildren('of', make('br'), 'course');
    if (style === 'space') text.textContent = 'of\u200bcourse';
    if (style === 'accessible') {
      text.textContent = 'ofcourse';
      tile.setAttribute('aria-label', 'of course');
    }
    for (const button of state.options.children) button.querySelector('span').lang = 'en';
    return state;
  }
  for (const style of ['plain', 'siblings', 'nested', 'break', 'space', 'accessible']) {
    await check('A two-word button is read as one tile (' + style + ')', async () => {
      const state = phraseTile(style);
      await frame();
      assert(ui() && visible(state.options), 'The new term lost its choices');
      enter('of three apples');
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'A partial phrase used the whole tile');
      enter(['siblings', 'break', 'plain'].includes(style) ? 'of course three apples' : 'Of course, three apples.', true);
      await submitted(state, phrase.correct);
      assert(state.picks.length === 3 && state.picks[0] === 'of course', 'A phrase tile was split or reused');
    });
  }
  for (const style of ['siblings', 'nested']) {
    await check('A mixed answer inserts the whole phrase and keeps the quantity (' + style + ')', async () => {
      const state = phraseTile(style);
      await frame();
      state.options.children[3].lastElementChild.click();
      const value = ui().querySelector('textarea').value;
      assert(value === 'of course' && !state.picks.length, 'The tile inserted less than the complete phrase');
      enter(value + ', two apples');
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'The quantity was changed');
      enter(value + ', three apples', true);
      await submitted(state, phrase.correct);
    });
  }
  await check('An extra quantity stays in the draft and prompts a retry', async () => {
    const state = await guidedBank({
      type: 'translate', prompt: 'Tu hai bisogno di fragole?',
      items: ['you', 'strawberries', 'apples', 'need', 'Do', 'three'], correct: 'Do you need strawberries'
    }, 'en');
    enter('You need two strawberries', true);
    await frame();
    assert(ui().querySelector('textarea').value === 'You need two strawberries' &&
      ui().querySelector('#message').textContent.includes('“two”') && !state.picks.length &&
      !state.submissions.length, 'The quantity was dropped or changed without warning');
    enter('You need strawberries', true);
    await submitted(state, 'Do you need strawberries');
  });
  for (const draft of ['One carrot right', 'One carrot, right?']) {
    await check('A confirmation keeps the same noun and tag for “' + draft + '”', async () => {
      const sample = {
        type: 'translate', prompt: 'Una carota, vero?', items: ['carrots', 'need', 'right', 'carrot', 'A'],
        correct: 'A carrot right'
      };
      const state = await start(sample, ({ root, options }) => {
        root.querySelector('h1').textContent = 'Write this in English';
        for (const item of options.children) item.querySelector('span').lang = 'en';
      });
      enter(draft, true);
      await submitted(state, sample.correct);
      assert(!state.root.querySelector('[data-recall-note]'), 'An article change produced a number warning');
    });
  }
  function cycle(field, options = {}) {
    const event = new KeyboardEvent('keydown', {
      bubbles: true, composed: true, cancelable: true, key: '`', ...options
    });
    field.dispatchEvent(event);
    return event.defaultPrevented;
  }
  await check('Accent cycling changes only the preceding letter and keeps the caret', async () => {
    const state = await start(bank);
    const field = edit('caffe nero');
    field.setSelectionRange(5, 5);
    for (const word of ['caffè', 'caffé', 'caffe']) {
      assert(cycle(field) && field.value === word + ' nero', 'Missed a tap on the accent shortcut');
      assert(field.selectionStart === 5 && field.selectionEnd === 5, 'Accent moved the caret');
    }
    edit('E');
    assert(cycle(field) && field.value === 'È', 'Capital lost its accent');
    assert(cycle(field, { repeat: true }) && field.value === 'È', 'Holding the shortcut cycled twice');
    for (const options of [{ isComposing: true }, { altKey: true }, { metaKey: true }, { ctrlKey: true },
      { shiftKey: true }, { key: 'Dead' }, { key: 'Tab' }]) {
      assert(!cycle(field, options) && field.value === 'È', 'Intercepted composition or another shortcut');
    }
    edit('e\u0300');
    field.setSelectionRange(1, 1);
    assert(!cycle(field), 'Split a combining mark');
    field.setSelectionRange(2, 2);
    assert(cycle(field) && field.value === 'é' && field.selectionStart === 1, 'Did not replace a complete letter');
    field.select();
    assert(!cycle(field), 'Replaced a selection');
    assert(!state.picks.length && !state.submissions.length, 'An accent selected or submitted a tile');
  });
  await check('Recall cycles only through the available Vietnamese buttons', async () => {
    await start(bank, ({ options }) => {
      for (const tile of options.children) tile.querySelector('span').lang = 'vi';
    });
    const field = edit('a');
    for (const letter of ['ă', 'â', 'a']) {
      assert(cycle(field) && field.value === letter, 'The cycle went beyond the displayed Vietnamese letters');
    }
    const breve = [...ui().querySelectorAll('#accents button')].find(key => key.textContent === 'ă');
    breve.disabled = true;
    assert(cycle(field) && field.value === 'â', 'A disabled Recall button remained in the cycle');
  });
  await check('A wide range of accents wraps inside a narrow Recall answer', async () => {
    const state = await start(bank, ({ options }) => {
      for (const tile of options.children) tile.querySelector('span').lang = 'zh-Latn';
    });
    ui().host.style.setProperty('width', '142px', 'important');
    await frame();
    const field = edit('u');
    const keys = ui().querySelector('#accents');
    const box = field.getBoundingClientRect();
    assert(cycle(field) && field.value === 'ū', 'Lost the Pinyin script tag');
    assert(keys.scrollWidth <= keys.clientWidth && keys.scrollHeight > keys.clientHeight &&
      keys.clientHeight <= 114, 'The accent grid exceeded the available space');
    for (const button of keys.children) {
      const rect = button.getBoundingClientRect();
      assert(rect.left >= box.left && rect.right <= box.right, 'An accent extended past the field');
    }
    const last = keys.lastElementChild;
    last.focus();
    last.click();
    assert(keys.scrollTop > 0 && field.value === 'ūǜ' && !state.picks.length, 'The last accent was unreachable');
  });
  await check('Native Italian accents follow the clickable buttons on each press', async () => {
    const { input, root } = render(keyboard);
    const row = make('div');
    const acute = make('button', '', 'é');
    const grave = make('button', '', 'è');
    row.append(acute);
    root.append(row);
    input.value = 'e';
    input.focus();
    await frame();
    assert(cycle(input) && input.value === 'é', 'An absent Italian key entered the cycle');
    assert(cycle(input) && input.value === 'e', 'The single accent did not wrap to the base');
    row.prepend(grave);
    acute.disabled = true;
    assert(cycle(input) && input.value === 'è', 'The updated buttons were ignored');
    assert(cycle(input) && input.value === 'e', 'A disabled native key remained in the cycle');
    grave.hidden = true;
    acute.disabled = false;
    acute.setAttribute('aria-disabled', 'true');
    assert(!cycle(input) && input.value === 'e', 'Unavailable buttons restored the full Italian layout');
    acute.removeAttribute('aria-disabled');
    assert(cycle(input) && input.value === 'é', 'A hidden key took priority over an available one');
    assert(cycle(input) && input.value === 'e', 'The remaining key did not wrap');
    acute.style.pointerEvents = 'none';
    assert(!cycle(input), 'A key that ignores clicks remained in the cycle');
    acute.hidden = true;
    await frame();
    assert(!cycle(input) && input.value === 'e', 'Hiding the last key restored the language defaults');
    row.replaceChildren();
    await frame();
    assert(!cycle(input), 'An empty bank restored the language defaults');
    row.remove();
    await frame();
    assert(cycle(input) && input.value === 'è', 'A removed bank still restricted the shortcut');
  });
  await check('Native accent buttons supply an untagged layout and respect a change of target', async () => {
    const { input, root, next } = render(keyboard);
    input.placeholder = '';
    root.querySelector('h1').textContent = 'Translate';
    const row = make('div');
    for (const key of '↑ÀÁÈÉ') {
      const wrapper = make('span');
      wrapper.append(make('button', '', key));
      row.append(wrapper);
    }
    root.append(row);
    input.value = 'e';
    input.focus();
    await frame();
    assert(row.hasAttribute('data-recall-accents') && cycle(input) && input.value === 'è' && !next.disabled,
      'Native edit or input event missing');
    row.replaceChildren(make('button', '', 'क़'), make('button', '', 'ड़'));
    input.value = 'क';
    await frame();
    assert(cycle(input) && input.value === 'क़', 'A letter with a combining mark was not recognised');
    input.readOnly = true;
    await frame();
    assert(row.hasAttribute('data-recall-accents') && !cycle(input), 'Locking the field changed the keyboard');
    input.readOnly = false;
    input.value = 'e';
    input.lang = 'en-GB';
    await frame();
    assert(!row.hasAttribute('data-recall-accents') && !cycle(input), 'An English answer kept the previous keys');
    input.lang = 'es-MX';
    input.value = 'n';
    row.remove();
    await frame();
    assert(cycle(input) && input.value === 'ñ', 'An explicit answer language required visible buttons');
    input.readOnly = true;
    assert(!cycle(input) && input.value === 'ñ', 'An accent changed a read-only field');
  });
  await check('Accent shortcuts follow the answer language and preserve a draft', async () => {
    const state = await start(bank);
    const keys = () => ui().querySelector('#accents');
    assert(keys().textContent === 'àèéìòù', 'Missing Italian accents');
    assert([...keys().children].every(key => key.getBoundingClientRect().width === 32),
      'Italian accent buttons did not match the lesson key width');
    edit('caf');
    for (const tile of state.options.children) tile.querySelector('span').lang = 'es-MX';
    await frame();
    assert(keys().textContent.includes('ñ') && !keys().textContent.includes('à'), 'Wrong regional layout');
    assert(ui().querySelector('textarea').value === 'caf', 'Language update lost the draft');
    for (const tile of state.options.children) tile.querySelector('span').lang = 'en-GB';
    await frame();
    assert(keys().hidden && !keys().childElementCount, 'Unrelated shortcuts remained visible');
    assert(!cycle(edit('e')), 'An English answer intercepted the shortcut');
    assert(!state.picks.length && !state.submissions.length, 'Changing language submitted an answer');
  });
  for (const [heading, prompt, lang, answer, other] of [
    ['Write this in French', 'cat', 'fr', 'chat', 'chien'],
    ['Escribe esto en alemán', 'manzana', 'de', 'Apfel', 'Buch'],
    ['Écris ceci en espagnol', 'chien', 'es', 'perro', 'gato'],
    ['Write this in Japanese', 'apple', 'ja', 'りんご', '犬'],
    ['Write this in Arabic', 'cat', 'ar', 'قطة', 'كلب'],
    ['Write this in Thai', 'book', 'th', 'หนังสือ', 'แมว']
  ]) {
    await check('The heading supplies the answer language for “' + heading + '”', async () => {
      const state = await start({ type: 'translate', prompt, items: [other, answer], correct: answer },
        ({ root, options }) => {
          root.querySelector('h1').textContent = heading;
          for (const item of options.children) item.querySelector('span').removeAttribute('lang');
        });
      assert(ui().querySelector('textarea').lang === lang, 'Missing answer language');
      enter(answer, true);
      await submitted(state, answer);
    });
  }
  for (const [description, heading, tags] of [
    ['an English first tile', 'Write this in Italian', ['en', 'it', 'it']],
    ['an English source tag on every tile', 'Write this in Italian', ['en', 'en', 'en']],
    ['an unrecognised target', 'Write this in a new language', ['en', 'en', 'en']],
    ['mixed tile languages', 'Translate', ['en', 'it', 'it']],
    ['undetermined tile languages', 'Translate', ['und', 'und', 'und']],
    ['no language tags', 'Translate', ['', '', '']]
  ]) {
    await check('Italian “I cani?” keeps its article with ' + description, async () => {
      const sample = { type: 'translate', prompt: 'The dogs?', items: ['do', 'i', 'cani'], correct: 'i cani' };
      const state = await start(sample, ({ root, options }) => {
        root.querySelector('h1').textContent = heading;
        tags.forEach((tag, i) => { options.children[i].querySelector('span').lang = tag; });
      });
      enter('I cani?', true);
      await submitted(state, sample.correct);
    });
  }
  await check('The remaining tags identify English when the first tile has no language', async () => {
    const sample = { type: 'translate', prompt: 'Sono qui.', items: ['here', 'I', 'am'], correct: 'I am here' };
    const state = await start(sample, ({ root, options }) => {
      root.querySelector('h1').textContent = 'Translate';
      options.children[0].querySelector('span').removeAttribute('lang');
      options.children[1].querySelector('span').lang = 'en-GB';
      options.children[2].querySelector('span').lang = 'en_US';
    });
    enter('im here', true);
    await submitted(state, sample.correct);
  });
  for (const type of ['translate', 'assist']) {
    await check('Conflicting language tags allow only literal answers (' + type + ')', async () => {
      const items = type === 'translate' ? ['I', 'am', 'here'] : ['I am here', 'I am there'];
      const sample = { type, prompt: 'Sono qui.', items, correct: 'I am here' };
      const state = await start(sample, ({ root, options }) => {
        root.querySelector('h1').textContent = 'Translate';
        options.children[0].querySelector('span').lang = 'en';
      });
      enter('I’m here', true);
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'An uncertain contraction selected an answer');
      enter('I am here', true);
      await submitted(state, sample.correct);
    });
  }
  await check('Turkish Shift uses the dotted capital I', async () => {
    const state = await start(bank, ({ options }) => {
      for (const tile of options.children) tile.querySelector('span').lang = 'tr';
    });
    const button = [...ui().querySelectorAll('#accents button')].find(key => key.textContent === 'i');
    button.dispatchEvent(new MouseEvent('click', { shiftKey: true }));
    assert(ui().querySelector('textarea').value === 'İ' && !state.picks.length, 'Wrong Turkish capital');
  });
  await check('An unavailable word leaves every tile untouched and allows a retry', async () => {
    const state = await start({ ...bank, items: ['ciao', 'ciao', 'buongiorno'], correct: 'ciao ciao' });
    enter('ciao mare');
    await delay(200);
    assert(!state.picks.length && !state.submissions.length, 'A partial answer was selected');
    enter('Ciao, ciao!', true);
    await submitted(state, 'ciao ciao');
  });
  function schoolQuestion(subject) {
    return start({
      type: 'translate',
      prompt: subject === 'German' ? 'Tu studi tedesco in una scuola?' : 'Tu studi italiano in una scuola?',
      items: ['study', 'school', subject, 'you', 'art', 'at', 'a', 'music', 'do'],
      correct: 'do you study ' + subject + ' at a school'
    }, state => {
      state.root.querySelector('h1').textContent = 'Write this in English';
      state.tileClicks = 0;
      for (const tile of state.options.children) {
        tile.querySelector('span').lang = 'en';
        tile.addEventListener('click', () => { state.tileClicks++; });
      }
    });
  }
  await check('One Check accepts “in a school” when the bank offers “at a school”', async () => {
    const state = await schoolQuestion('German');
    enter('Do you study German in a school?');
    await submitted(state, 'do you study German at a school');
  });
  await check('One Enter supplies “do” for a question and matches the available preposition', async () => {
    const state = await schoolQuestion('Italian');
    enter('You study Italian in a school', true);
    await submitted(state, 'do you study Italian at a school');
  });
  await check('An unavailable subject never selects a different subject', async () => {
    const state = await schoolQuestion('Italian');
    enter('Do you study German at a school?');
    await delay(200);
    assert(!state.tileClicks && !state.picks.length && !state.submissions.length,
      'The exercise selected tiles for a different subject');
  });
  for (const draft of ['one apple', 'a apple', 'two apples']) {
    await check('An isolated article in “' + draft + '” respects the quantity', async () => {
      const state = await start(article, ({ root, options }) => {
        root.querySelector('h1').textContent = 'Write this in English';
        for (const tile of options.children) tile.querySelector('span').lang = 'en';
      });
      enter(draft, draft !== 'a apple');
      if (draft === 'two apples') {
        await delay(100);
        assert(!state.picks.length && !state.submissions.length, 'A different quantity was selected');
      } else {
        await submitted(state, article.correct);
        assert(state.picks.join(' ') === 'an apple', 'The bank used the wrong words');
      }
    });
  }
  for (const negative of [false, true]) {
    await check(negative ? 'A missing negative leaves every tile untouched' : 'One Enter expands “There’s” into two tiles', async () => {
      const sample = {
        type: 'translate', prompt: 'C’è un mercato.',
        items: ['there', 'is', 'a', 'over', 'market', 'goodbye'], correct: 'there is a market'
      };
      const clicks = [];
      const state = await start(sample, ({ root, options }) => {
        root.querySelector('h1').textContent = 'Write this in English';
        for (const tile of options.children) {
          tile.querySelector('span').lang = 'en';
          tile.addEventListener('click', () => clicks.push(tile.textContent));
        }
      });
      enter(negative ? 'There isn’t a market!' : 'There’s a market!', true);
      if (negative) {
        await delay(150);
        assert(!clicks.length && !state.submissions.length, 'The negative was silently dropped');
      } else {
        await submitted(state, sample.correct);
        assert(clicks.join(' ') === sample.correct, 'An extra tile was clicked');
      }
    });
  }
  await check('An opening interjection adapts without changing the rest of the sentence', async () => {
    const sample = {
      type: 'translate', prompt: 'Ah, io ho bisogno di un mandarino.',
      items: ['Ah', 'I', 'need', 'a', 'mandarin', 'you', 'good evening'], correct: 'Ah I need a mandarin'
    };
    const state = await start(sample, ({ root, options }) => {
      root.querySelector('h1').textContent = 'Write this in English';
      for (const tile of options.children) tile.querySelector('span').lang = 'en';
    });
    enter('Oh, I need a mandarin!');
    await submitted(state, sample.correct);
  });
  for (const [draft, tag, city] of [
    ["No, I'm from Rome.", 'en', 'Rome'], ['No, I’m from Rome', 'it', 'Rome'],
    ['no, im from milan', 'en_US', 'Milan'], ['no im from milan', '', 'Milan']
  ]) {
    await check('An English contraction selects separate tiles for “' + draft + '” (' + tag + ')', async () => {
      const sample = {
        type: 'translate', prompt: 'No, io sono di ' + (city === 'Rome' ? 'Roma' : 'Milano') + '.',
        items: ['Rome', 'from', 'No', 'Milan', 'I', 'am'], correct: 'No I am from ' + city
      };
      const state = await start(sample, ({ root, options }) => {
        root.querySelector('h1').textContent = 'Write this in English';
        for (const tile of options.children) tile.querySelector('span').lang = tag;
      });
      enter('no im not from ' + city, true);
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'A negative was lost');
      enter(draft, true);
      await submitted(state, sample.correct);
      assert(state.picks.length === 5 && ui().querySelector('textarea').value === draft,
        'The contraction changed the draft or selected extra words');
    });
  }
  await check('An Italian hint quotes only the draft word and clears on edit', async () => {
    const state = await start({
      type: 'translate', prompt: 'The market is here.',
      items: ['il', 'mercato', 'è', 'qui'], correct: 'il mercato è qui'
    });
    const message = ui().querySelector('#message');
    enter('il merqato è qua', true);
    await frame();
    assert(message.textContent === 'Check your wording.', 'An ambiguous hint singled out a word');
    enter('il merqato è qui', true);
    await frame();
    assert(message.textContent === 'Check “merqato”.' && message.getAttribute('role') === 'status' &&
      !state.picks.length && !state.submissions.length, 'The hint exposed or submitted a choice');
    edit('il mercato è qui');
    assert(!message.textContent, 'The hint remained after editing');
  });
  await check('A headwear synonym fits the context but a related word prompts a retry', async () => {
    const state = await guidedBank({
      type: 'translate', prompt: 'Il cappello è rosso.',
      items: ['Good', 'The', 'hat', 'is', 'red', 'need'], correct: 'The hat is red'
    }, 'en');
    enter('the beanie is red', true);
    await frame();
    assert(!state.picks.length && !state.submissions.length &&
      ui().querySelector('#message').textContent === 'Try a related word for “beanie”.',
      'A related term was submitted or the hint exposed a choice');
    enter('the cap is red', true);
    await submitted(state, 'The hat is red');
    assert(ui()?.querySelector('textarea')?.value === 'the cap is red' && state.submissions.length === 1,
      'The equivalent wording was lost or submitted twice');
  });
  for (const guided of [true, false]) {
    await check('A dressing room matches fitting room in ' + (guided ? 'guided' : 'familiar') + ' practice', async () => {
      const draft = guided ? 'excuse me where is the dressing room' : 'the dressing room';
      const sample = guided ? {
        type: 'translate', prompt: 'Scusi, dov’è il camerino?',
        items: ['Good', 'where', 'me', 'room', 'Excuse', 'Hello', 'fitting', 'the', 'is'],
        correct: 'Excuse me where is the fitting room'
      } : {
        type: 'translate', prompt: 'il camerino', items: ['shirt', 'the', 'fitting room'],
        correct: 'the fitting room'
      };
      const state = guided ? await guidedBank(sample, 'en') : await start(sample, englishBank);
      enter(draft.replace('dressing room', 'dressing gown'), true);
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'An unrelated phrase selected tiles');
      enter(draft, true);
      await submitted(state, sample.correct);
      assert(ui()?.querySelector('textarea')?.value === draft &&
        stage.querySelector('[data-test~="blame-correct"]'), 'The accepted wording was lost');
    });
    await check('Checkout selects cash and register in ' + (guided ? 'guided' : 'familiar') + ' practice', async () => {
      const sample = {
        type: 'translate', prompt: 'Buongiorno, dov’è la cassa?',
        items: ['register', 'where', 'morning', 'Good', 'cash', 'the', 'is'],
        correct: 'Good morning where is the cash register'
      };
      const state = guided ? await guidedBank(sample, 'en') : await start(sample, englishBank);
      const draft = 'Good morning, where is the checkout';
      enter(draft.replace('checkout', 'cashier'), true);
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'A cashier was treated as a checkout');
      enter(draft, true);
      await submitted(state, sample.correct);
      assert(ui()?.querySelector('textarea')?.value === draft, 'The original checkout wording was lost');
    });
  }
  for (const draft of ['the t shirt', 'the tshirt']) {
    await check('An omitted hyphen selects one T-shirt tile for “' + draft + '”', async () => {
      const sample = {
        type: 'translate', prompt: 'la maglietta', items: ['shirt', 'the', 'T-shirt'], correct: 'the T-shirt'
      };
      const state = await start(sample, lesson => {
        englishBank(lesson);
        // A mixed bank leaves the heading as the only reliable language cue.
        lesson.options.children[0].querySelector('span').lang = 'it';
      });
      enter(draft, true);
      await submitted(state, sample.correct);
      assert(state.picks.length === 2 && ui()?.querySelector('textarea')?.value === draft,
        'The compound changed the draft or selected extra tiles');
    });
  }
  await check('OK selects Okay and leaves the chosen noun for the lesson to grade', async () => {
    const state = await guidedBank({
      type: 'translate', prompt: 'Va bene, il maglione è qui.',
      items: ['the', 'here', 'Okay', 'dress', 'Ah', 'sweater', 'is'], correct: 'Okay the sweater is here'
    }, 'en');
    enter('ok, the dress is here', true);
    await submitted(state, 'Okay the dress is here');
    assert(stage.querySelector('[data-test~="blame-incorrect"]'), 'The noun was corrected automatically');
  });
  for (const [prompt, draft, items, correct] of [
    ['Va bene, il maglione è qui.', 'OK, the jumper is here', ['is', 'here', 'Okay', 'the', 'sweater'],
      'Okay the sweater is here'],
    ['Anche la maglietta è nera.', 'Also the shirt is black', ['black', 'too', 'the', 'is', 'T-shirt'],
      'the T-shirt is black too']
  ]) {
    await check('A garment alternative keeps the meaning of ' + prompt, async () => {
      const state = await guidedBank({ type: 'translate', prompt, items, correct }, 'en');
      enter(draft, true);
      await submitted(state, correct);
      assert(ui()?.querySelector('textarea')?.value === draft, 'The learner’s clothing term was lost');
    });
  }
  for (const guided of [true, false]) {
    await check('A greeting preserves the rest of a ' + (guided ? 'guided' : 'familiar') + ' question', async () => {
      const sample = {
        type: 'translate', prompt: 'Salve, ci sono scarpe?',
        items: ['are', 'shoes', 'Hello', 'there'], correct: 'Hello are there shoes'
      };
      const state = guided ? await guidedBank(sample, 'en') : await start(sample, englishBank);
      for (const [draft, suspect] of [["Hi, where's the shoes", "where's"], ['Hi, where are the shoes?', 'where'],
        ['Hi, are there boots?', 'boots']]) {
        enter(draft, true);
        await frame();
        assert(!state.picks.length && !state.submissions.length &&
          ui().querySelector('#message').textContent === 'Check “' + suspect + '”.', 'The greeting obscured the mistake');
      }
      const draft = guided ? 'Hi, are there any shoes?' : 'Hi, are there shoes?';
      enter(draft, true);
      await submitted(state, sample.correct);
      assert(ui()?.querySelector('textarea')?.value === draft, 'The original greeting was lost');
    });
  }
  await check('A greeting also matches across scripts', async () => {
    const state = await start({
      type: 'translate', prompt: '你好，Alex！', items: ['Alex', 'Bonjour'], correct: 'Bonjour Alex'
    }, ({ root, options }) => {
      root.querySelector('h1').textContent = 'Write this in French';
      root.querySelector('[data-test="hint-sentence"]').lang = 'zh';
      options.lang = 'fr';
      for (const tile of options.children) tile.querySelector('span').lang = 'fr';
    });
    enter('Salut, Alex!', true);
    await submitted(state, 'Bonjour Alex');
  });
  await check('Yes, okay maps to a complete reply for Sì, va bene', async () => {
    const state = await start({
      type: 'translate', prompt: 'Sì, va bene.',
      items: ["that's", 'Yes', 'Ah', "you're", 'fine'], correct: "Yes that's fine"
    }, englishBank);
    enter('No, okay');
    await frame();
    assert(!state.picks.length && !state.submissions.length, 'The meaning of the reply changed');
    enter('yes, okay', true);
    await submitted(state, "Yes that's fine");
    assert(ui()?.querySelector('textarea').value === 'yes, okay', 'The original wording was lost');
  });
  for (const [source, target, language, prompt, draft, negative, items, correct] of [
    ['en', 'it', 'Italian', 'Yes, okay.', 'Sì, d’accordo', 'No, d’accordo',
      ['bene', 'Sì', 'ciao', 'va'], 'Sì va bene'],
    ['zh', 'en', 'English', '是的，好的。', 'Yes, okay', 'No, okay',
      ['that’s', 'Yes', 'Ah', 'fine'], 'Yes that’s fine'],
    ['fr', 'es', 'Spanish', 'D’accord.', 'de acuerdo', 'no estoy de acuerdo',
      ['bien', 'Hola', 'Está'], 'Está bien']
  ]) {
    await check('A complete reply keeps its meaning from ' + source + ' to ' + target, async () => {
      const state = await start({ type: 'translate', prompt, items, correct }, ({ root, options }) => {
        root.querySelector('h1').textContent = 'Write this in ' + language;
        root.querySelector('[data-test="hint-sentence"]').lang = source;
        options.lang = target;
        for (const tile of options.children) tile.querySelector('span').lang = target;
      });
      enter(negative, true);
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'A negative reply became affirmative');
      enter(draft, true);
      await submitted(state, correct);
      assert(ui()?.querySelector('textarea')?.value === draft, 'The original reply was lost');
    });
  }
  await check('A conflicting source tag prevents a reply substitution', async () => {
    const state = await start({
      type: 'translate', prompt: 'Yes, okay.', items: ['bene', 'Sì', 'ciao', 'va'], correct: 'Sì va bene'
    }, ({ root, options }) => {
      root.querySelector('[data-test="hint-sentence"]').lang = 'fr';
      options.lang = 'it';
    });
    enter('Sì, d’accordo', true);
    await frame();
    assert(!state.picks.length && !state.submissions.length, 'A conflicting source triggered a substitution');
    enter('Sì va bene', true);
    await submitted(state, 'Sì va bene');
  });
  await check('An omitted apostrophe selects the single contracted market tile', async () => {
    const sample = {
      type: 'translate', prompt: 'C’è un mercato, vero?',
      items: ['right', 'museum', "There's", 'market', 'a'], correct: "There's a market right"
    };
    const state = await start(sample, englishBank);
    for (const invalid of ['theirs a market right', 'theres no market right']) {
      enter(invalid, true);
      await frame();
      const word = invalid.startsWith('theirs') ? 'theirs' : 'no';
      assert(ui().querySelector('#message').textContent === 'Check “' + word + '”.',
        'The hint did not isolate the draft word');
      assert(!state.picks.length && !state.submissions.length &&
        ui().querySelector('textarea').getAttribute('aria-invalid') === 'true',
        'A possessive or a negative was changed into an affirmative answer');
    }
    const draft = 'theres a market right';
    enter(draft, true);
    await submitted(state, sample.correct);
    assert(state.picks.length === 4 && state.picks[0] === "There's" &&
      ui().querySelector('textarea').value === draft, 'The contraction changed the draft or selected extra tiles');
  });
  for (const [name, prompt, draft, items, correct] of [
    ['One Enter expands two omitted apostrophes and keeps the negative',
      'Andremo se non puoi venire.', 'well go if you cant come',
      ['not', 'you', 'go', 'We', 'will', 'if', 'come', 'can'], 'We will go if you can not come'],
    ['Literal words win over available contractions',
      'Stavi male?', 'were you ill?',
      ['we', 'are', 'Were', 'I', 'ill', 'will', 'you', 'we’re', 'I’ll'], 'Were you ill']
  ]) {
    await check(name, async () => {
      const state = await start({ type: 'translate', prompt, items, correct }, englishBank);
      enter(draft, true);
      await submitted(state, correct);
      assert(state.picks.length === correct.split(' ').length && ui()?.querySelector('textarea').value === draft,
        'Matching changed the draft or selected extra tiles');
    });
  }
  await check('A contraction matches the complete English choice', async () => {
    const sample = {
      type: 'assist', prompt: 'What does “C’è un mercato” mean?',
      items: ['There is a museum', 'There is a market', 'There is no market'], correct: 'There is a market'
    };
    const state = await start(sample, ({ options }) => {
      for (const item of options.children) item.querySelector('span').lang = 'en';
    });
    enter('There’s a market!');
    await submitted(state, sample.correct);
  });
  await check('A numbered choice accepts its label without its shortcut', async () => {
    const state = await start(choice);
    enter('acqua');
    await submitted(state, choice.correct);
  });
  await check('A real number in the answer survives an explicit keyboard shortcut', async () => {
    const sample = { ...choice, items: ['1 litro', '2 litri', '3 litri'], correct: '1 litro' };
    const state = await start(sample, ({ options }) => {
      options.children[0].replaceChildren(make('kbd', '', '1'), make('span', '', '1'), ' litro');
    });
    enter('1 litro');
    await submitted(state, sample.correct);
  });
  await check('A separate number badge and an ARIA Check button work together', async () => {
    const state = await start(choice, ({ options, next }) => {
      next.disabled = false;
      next.setAttribute('aria-disabled', 'true');
      for (const [i, option] of Array.from(options.children).entries()) {
        const select = option.onclick;
        const shortcut = make('span', '', String(i+1));
        shortcut.prepend(make('svg', '', 'decoration'));
        option.replaceChildren(shortcut, make('span', '', choice.items[i]));
        option.onclick = () => { select(); next.setAttribute('aria-disabled', 'false'); };
      }
    });
    enter('acqua', true);
    await submitted(state, choice.correct);
  });
  await check('A prefixed tile can be removed as soon as it is used', async () => {
    const state = await start(bank, ({ options }) => {
      for (const [i, tile] of Array.from(options.children).entries()) {
        tile.dataset.test = i + '-challenge-tap-token';
        const select = tile.onclick;
        tile.onclick = () => { select(); tile.remove(); };
      }
    });
    enter('un caffè per favore');
    await submitted(state, bank.correct);
  });
  await check('An unfinished IME composition never submits an answer', async () => {
    const state = await start(choice);
    const input = ui().querySelector('textarea');
    input.value = 'acqua';
    input.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', isComposing: true, bubbles: true, composed: true
    }));
    await delay(60);
    assert(!state.picks.length && !state.submissions.length, 'Enter interrupted composition');
  });
  for (const [sample, name] of [[bank, 'Word bank'], [choice, 'Multiple choice']]) {
    await check(name + ' stays concealed while Check loads', async () => {
      const { root, next, options } = render(sample);
      const audio = make('button', 'challenge-audio', 'Listen');
      root.querySelector('h1').after(audio);
      const footer = next.parentElement;
      footer.remove();
      // Force style resolution in the inserting task, before any observer.
      assert(![...options.children].some(visible), 'Answers visible before the first inspection');
      await frame();
      assert(visible(root.querySelector('h1')) && visible(audio), 'The question or audio flashed off');
      assert(![...options.children].some(visible), 'Answers flashed before Check appeared');
      await frame();
      stage.append(footer);
      await until(() => ui() && visible(ui().querySelector('textarea')), 'Typing did not start');
      assert(![...options.children].some(visible), 'Answers appeared beside the typing field');
    });
  }
  await check('The initial stylesheet gives the bank back if the script cannot start', () => {
    const { options } = render(bank);
    const guard = options.getAnimations().find(a => a.animationName === 'recall-inspect');
    assert(guard && !visible(options), 'Missing initial guard');
    guard.finish();
    assert(visible(options) && visible(options.firstElementChild), 'The guard left the lesson unusable');
  });
  await check('A slow footer never exposes a new bank on a reused question', async () => {
    const { root, next, options } = await start(bank);
    root.querySelector('[data-test="hint-sentence"]').textContent = 'Another coffee, please.';
    const footer = next.parentElement;
    footer.remove();
    const startTime = performance.now();
    do {
      await frame();
      assert(![...options.children].some(visible), 'Tiles appeared while the footer was loading');
    } while (performance.now() - startTime < 450);
    stage.append(footer);
    await frame();
    assert(ui() && ![...options.children].some(visible), 'Tiles flashed when Check returned');
    ui().querySelector('#reveal').click();
    assert([...options.children].every(visible), 'Manual reveal waited for a timeout');
  });
  await check('Replacing Check for one frame preserves typing without exposing tiles', async () => {
    const state = await start(bank);
    const input = edit('Un caffè');
    state.next.parentElement.remove();
    const fresh = make('div', 'word-bank');
    fresh.append(...state.options.children);
    state.options.remove();
    state.root.append(fresh);
    state.options = fresh;
    await frame();
    assert(visible(input) && input.value === 'Un caffè' && ![...state.options.children].some(visible),
      'The field vanished or the word bank flashed during replacement');
    assert(ui().querySelector('#check').disabled, 'Check stayed active without a lesson footer');
    state.replaceFooter();
    await frame();
    assert(ui()?.querySelector('textarea') === input && input.value === 'Un caffè' &&
      ![...state.options.children].some(visible),
      'The replacement footer exposed the bank or lost the draft');
    enter(bank.correct, true);
    await submitted(state, bank.correct);
  });
  await check('A permanent loss of Check restores the native bank', async () => {
    const state = await start(bank);
    edit('Un caffè');
    state.next.parentElement.remove();
    await until(() => !ui() && [...state.options.children].every(visible), 'The word bank never returned');
    assert(!state.picks.length && !state.submissions.length, 'The unfinished draft was used');
  });
  await check('A missing Check button cannot leave the exercise hidden', async () => {
    const state = render(choice);
    state.next.remove();
    await frame();
    assert(![...state.options.children].some(visible), 'Choices flashed on entry');
    await until(() => [...state.options.children].every(visible), 'Choices never returned');
    state.root.append(make('span', '', 'Updated'));
    await frame();
    assert(!ui() && [...state.options.children].every(visible), 'The same question was hidden again');
  });
  await check('Overlapping exercises keep both sets of options concealed', async () => {
    const previous = await start(choice);
    const incoming = render(bank);
    stage.prepend(previous.root);
    await frame();
    for (const { options } of [previous, incoming]) {
      assert(![...options.children].some(visible), 'Choices flashed during the transition');
    }
    previous.root.remove();
    await frame();
    assert(ui()?.querySelector('textarea') && ![...incoming.options.children].some(visible),
      'The incoming question did not take over');
  });
  await check('Use word bank overrides typing and allows repeated manual switches', async () => {
    const state = render(keyboard);
    await frame();
    state.input.value = 'Teo, io';
    state.input.dispatchEvent(new Event('input', { bubbles: true }));
    state.toggle.click();
    await frame();
    assert([...state.options.children].every(visible), 'The manual bank flashed off on arrival');
    await delay(400);
    assert(!ui() && visible(state.options) && !state.input.isConnected && visible(state.toggle),
      'Recall forced typing back on');
    const selected = state.root.querySelector('[data-test="selected-tokens"]');
    assert(state.picks.join(' ') === 'Teo io', 'The typed words were not selected in order');
    const original = [...selected.children];
    state.toggle.click();
    await frame();
    assert(visible(state.input) && state.input.value === 'Teo, io', 'The native keyboard or draft was lost');
    state.toggle.click();
    await frame();
    assert(state.picks.length === 2 && original.every((tile, i) => selected.children[i] === tile),
      'Switching back replaced or duplicated the selected tiles');
    for (const i of [6, 2, 0, 1, 7]) state.options.children[i].click();
    await frame();
    assert(!ui() && visible(state.next) && !state.next.disabled, 'Recall blocked manual checking');
    state.next.click();
    await submitted(state, keyboard.correct);
    await start({ ...keyboard, type: 'translate' });
  });
  const shoes = {
    type: 'native', remount: true, prompt: 'Good morning, are there any shoes here?',
    items: ['studio', 'ci', 'sono', 'per favore', 'qui', 'scarpe', 'Buongiorno'],
    correct: 'Buongiorno ci sono scarpe qui'
  };
  async function switchNative(state, expected) {
    const toBank = state.input.isConnected;
    state.toggle.click();
    await frame();
    const answer = () => toBank ? state.picks.join(' ') : state.input.value;
    await until(() => answer() === expected, 'Expected “' + expected + '”, received “' + answer() + '”');
    assert(!ui() && visible(toBank ? state.options : state.input) && !state.submissions.length,
      'Switching modes replaced or submitted the native exercise');
    assert(state.next.disabled === !expected, 'The lesson did not receive the transferred answer');
  }
  await check('A new native keyboard reflects tile selections, edits, and clearing', async () => {
    const state = render(shoes);
    await frame();
    await switchNative(state, '');
    for (const i of [6, 1, 2]) state.options.children[i].click();
    await switchNative(state, 'Buongiorno ci sono');
    await switchNative(state, 'Buongiorno ci sono');
    const selected = state.root.querySelector('[data-test="selected-tokens"]');
    selected.lastElementChild.click();
    await switchNative(state, 'Buongiorno ci');
    await switchNative(state, 'Buongiorno ci');
    for (const tile of [...selected.children]) tile.click();
    await switchNative(state, '');
  });
  await check('Native switches select only available tiles and preserve the exact typed draft', async () => {
    const state = render(shoes);
    await frame();
    for (const [draft, available] of [
      ['buongiorno, CI sono!', 'Buongiorno ci sono'],
      ['Buongiorno, forse ci sono scarpe?', 'Buongiorno ci sono scarpe']
    ]) {
      state.input.focus();
      state.input.value = draft;
      state.input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: draft }));
      for (let i = 0; i < 2; i++) {
        await switchNative(state, available);
        await switchNative(state, draft);
      }
    }
  });
  await check('A late row completes an untouched draft without overwriting manual edits', async () => {
    const state = render(shoes);
    await frame();
    const more = [...state.options.children].slice(1);
    for (const tile of more) tile.remove();
    state.input.value = 'Buongiorno ci sono';
    await switchNative(state, '');
    state.options.append(...more);
    await frame();
    assert(state.picks.join(' ') === 'Buongiorno ci sono', 'Only the first row was checked');
    state.root.querySelector('[data-test="selected-tokens"]').lastElementChild.click();
    state.options.append(make('button', 'challenge-tap-token', 'new'));
    await frame();
    assert(state.picks.join(' ') === 'Buongiorno ci' && !state.submissions.length, 'A manual edit was overwritten');
  });
  await check('Native switches leave single new words and a changed prompt alone', async () => {
    for (const single of [true, false]) {
      const state = render(single ? { ...shoes, prompt: 'Shoes' } : shoes);
      if (single) state.root.prepend(make('span', '', 'NEW WORD'));
      await frame();
      state.input.value = 'scarpe';
      state.toggle.click();
      if (!single) state.root.querySelector('[data-test="hint-sentence"]').textContent = 'Different question';
      await frame();
      assert(!state.picks.length && !state.submissions.length, 'A draft crossed into a different exercise');
    }
  });
  await check('A native field already filled by the lesson keeps its own text', async () => {
    const state = render(shoes);
    await frame();
    await switchNative(state, '');
    state.options.children[6].click();
    state.prefill = 'Ci sono scarpe?';
    await switchNative(state, state.prefill);
  });
  await check('A manual word bank survives replacement of the question and footer', async () => {
    const state = render(keyboard);
    state.toggle.dataset.test = 'player-toggle-word-bank';
    state.toggle.onclick = () => stage.replaceChildren();
    await frame();
    state.toggle.click();
    await frame();
    const replacement = render({ ...keyboard, type: 'translate' });
    const footer = replacement.next.parentElement;
    footer.remove();
    await frame();
    assert(visible(replacement.options), 'Tiles disappeared while the footer loaded');
    stage.append(footer);
    await frame();
    assert(!ui() && visible(replacement.options), 'The recreated exercise was switched back to typing');
    replacement.root.querySelector('[data-test="hint-sentence"]').textContent = 'A different question';
    await until(() => ui()?.querySelector('textarea'), 'Typing stayed off for the next question');
  });
  await check('A text-only Use word bank control also works after automatic keyboard selection', async () => {
    const state = render(keyboard);
    state.toggle.onclick(); // Start the fixture in bank mode before Recall sees it.
    await until(() => state.input.isConnected, 'The keyboard was not opened automatically');
    state.toggle.removeAttribute('data-test');
    state.toggle.click();
    await delay(80);
    assert(!ui() && visible(state.options) && !state.input.isConnected, 'A text-only mode switch was ignored');
  });
  await check('A nested icon in a labelled mode switch reveals the bank', async () => {
    const state = render(keyboard);
    state.toggle.removeAttribute('data-test');
    state.toggle.setAttribute('aria-label', 'USE WORD BANK');
    state.toggle.firstElementChild.textContent = '';
    await frame();
    state.toggle.firstElementChild.click();
    await frame();
    assert(visible(state.options) && !ui(), 'Clicking the icon did not preserve the bank');
  });
  await check('The built-in keyboard is used when a lesson offers it', async () => {
    const {root, options} = render(bank);
    const keyboard = make('button', 'player-toggle-keyboard', 'Use keyboard');
    let toggles = 0;
    keyboard.onclick = () => {
      toggles++;
      options.remove();
      root.append(make('textarea', 'challenge-translate-input'));
    };
    root.append(keyboard);
    await delay(150);
    assert(toggles === 1 && !ui() && root.querySelector('textarea'), 'The keyboard was not selected once');
  });
  await check('A delayed keyboard opens without flashing tiles or a second typing field', async () => {
    const { root, options } = render(bank);
    const keyboard = make('button', 'player-toggle-keyboard', 'Use keyboard');
    let toggles = 0;
    keyboard.onclick = () => { toggles++; };
    root.append(keyboard);
    await frame();
    assert(![...options.children].some(visible), 'Tiles flashed during the switch');
    assert(!ui() || !visible(ui().querySelector('textarea')), 'A temporary typing field appeared');
    await frame();
    assert(toggles === 1, 'The keyboard was not requested once');
    const input = make('textarea', 'challenge-translate-input');
    options.remove();
    root.append(input);
    await frame();
    assert(visible(input) && !ui() && toggles === 1, 'The built-in keyboard did not take over');
  });
  await check('An unresponsive keyboard switch falls back to Recall', async () => {
    const state = await start(bank, ({ root }) => {
      root.append(make('button', 'player-toggle-keyboard', 'Use keyboard'));
    });
    assert(ui().querySelector('#reveal')?.textContent === 'Use word bank' &&
      ![...state.options.children].some(visible), 'The fallback needs an explicit word bank switch');
    enter(bank.correct, true);
    await submitted(state, bank.correct);
  });
  await check('A labelled card sends even an incorrect choice to the lesson for marking', async () => {
    const state = await start({ ...choice, type: 'select' });
    enter('pane');
    await submitted(state, 'pane');
    assert(stage.querySelector('[data-test~="blame-incorrect"]'), 'Incorrect feedback missing');
  });
  const secondChat = {
    ...chat, type: 'assist', bubble: 'C’è un mercato qui!',
    items: ['Ah, io ho bisogno di un mandarino.', 'Sì, io ho un fratello e un figlio.'],
    correct: 'Ah, io ho bisogno di un mandarino.'
  };
  for (const sample of [chat, secondChat, { ...chat, prompt: 'Completa la conversazione' }]) {
    await check('Dialogue keeps native answers (' + sample.type + ', ' + sample.prompt + ')', async () => {
      const state = render(sample);
      const footer = state.next.parentElement;
      footer.remove();
      await frame();
      assert([...state.options.children].every(visible), 'Replies disappeared during the transition');
      stage.append(footer);
      await frame();
      assert(!ui() && visible(state.next) && [...state.options.children].every(visible),
        'A free response replaced the dialogue');
      state.options.children[0].click();
      state.next.click();
      await submitted(state, sample.correct);
    });
  }
  const secondBlank = {
    ...blank, type: 'assist', sentence: 'Sì, io ho bisogno di un mandarino. C’è un ____ lì?',
    items: ['allora', 'negozio', 'fantastico', 'buongiorno']
  };
  for (const sample of [blank, secondBlank, { ...blank, prompt: 'Completa la frase' }]) {
    await check('Missing word keeps its tiles (' + sample.type + ', ' + sample.prompt + ')', async () => {
      const state = render(sample);
      const keyboard = make('button', 'player-toggle-keyboard', 'Use keyboard');
      let toggles = 0;
      keyboard.onclick = () => { toggles++; };
      state.root.append(keyboard);
      const footer = state.next.parentElement;
      footer.remove();
      await frame();
      assert([...state.options.children].every(visible), 'The word tiles disappeared on arrival');
      stage.append(footer);
      await frame();
      await frame();
      assert(!ui() && !toggles && visible(state.next) && [...state.options.children].every(visible),
        'An answer field replaced the missing-word exercise');
      const tile = state.options.children[1];
      tile.click();
      await frame();
      const gap = state.root.querySelector('.gap');
      assert(!ui() && gap.textContent === sample.correct && !state.next.disabled, 'Selection was lost');
      gap.firstElementChild.click();
      await frame();
      assert(!ui() && !toggles && visible(tile) && !tile.disabled, 'Tiles disappeared after clearing the blank');
      tile.click();
      state.next.click();
      await submitted(state, sample.correct);
    });
  }
  await check('A missing word presented as radio buttons keeps the options', async () => {
    const state = render({ ...blank, type: 'assist', sentence: null, prompt: 'Choose the missing word' });
    await frame();
    assert(!ui() && [...state.options.children].every(visible), 'Radio buttons were hidden');
    state.options.children[1].click();
    state.next.click();
    await submitted(state, blank.correct);
  });
  await check('Reused layout keeps a placed tile and clears the previous typing controls', async () => {
    const state = await guidedBank(bank);
    await revealDraft(state, 'Un caffè', 'Un caffè');
    const title = state.root.querySelector('h1');
    title.textContent = 'Fill in the blank';
    for (const token of state.root.querySelectorAll('[data-test="selected-tokens"] button')) token.click();
    state.options.children[0].click();
    await frame();
    assert(!ui() && !state.root.querySelector('[data-recall-return]') && visible(state.options) &&
      state.picks[0] === bank.items[0] && !state.next.disabled, 'The placed tile or controls changed');
    state.root.querySelector('[data-test="selected-tokens"]').firstElementChild.click();
    await frame();
    assert(!ui() && visible(state.options), 'Clearing the blank forced typing');
    title.textContent = 'Write this in Italian';
    await until(() => ui()?.querySelector('textarea'), 'Recall did not resume after the blank');
    assert(!ui().querySelector('textarea').value, 'The draft leaked into the next question');
  });
  for (const prompt of ['Select the correct meaning', 'CHOOSE   the right meaning of “apples”', 'Pick the meaning']) {
    await check('Meaning recognition keeps native options (' + prompt + ')', async () => {
      const state = render({ ...meaning, prompt });
      const footer = state.next.parentElement;
      footer.remove();
      await frame();
      assert([...state.options.children].every(visible), 'Options disappeared while Check loaded');
      stage.append(footer);
      await frame();
      assert(!ui() && visible(state.next) && [...state.options.children].every(visible),
        'The recognition exercise switched to typing');
      state.options.children[1].click();
      await frame();
      assert(!ui() && !state.next.disabled && !state.submissions.length, 'The manual choice was interrupted');
      state.next.click();
      await submitted(state, 'mele');
    });
  }
  await check('Only a visible meaning instruction changes a translation exercise', async () => {
    const state = await start(choice, ({ root }) => {
      const instruction = make('div', 'challenge-instruction', 'Select the correct meaning');
      instruction.hidden = true;
      root.prepend(instruction);
    });
    const instruction = state.root.querySelector('[data-test="challenge-instruction"]');
    instruction.hidden = false;
    await frame();
    assert(!ui() && [...state.options.children].every(visible), 'A newly visible instruction was ignored');
    instruction.hidden = true;
    await until(() => ui()?.querySelector('textarea'), 'A hidden instruction suppressed translation practice');
    enter('acqua');
    await submitted(state, choice.correct);
  });
  await check('A two-option translation still uses Recall', async () => {
    const state = await start({ ...choice, items: ['acqua', 'pane'] });
    enter('acqua');
    await submitted(state, 'acqua');
  });
  for (const badge of [true, false]) {
    await check(badge ? 'A NEW WORD badge leaves cards alone' : 'Picture introductions keep their choices', async () => {
      const state = render(badge ? { ...tomato, prompt: 'Select the tomato' } : tomato);
      if (badge) state.root.prepend(make('span', '', 'NEW WORD'));
      for (const card of state.options.children) card.prepend(make('img'));
      const footer = state.next.parentElement;
      footer.remove();
      await frame();
      assert([...state.options.children].every(visible), 'The new cards flashed off');
      stage.append(footer);
      await frame();
      assert(!ui() && [...state.options.children].every(visible) && visible(state.next),
        'Recall replaced the new cards or the Check button');
      state.options.children[1].click();
      state.next.click();
      await submitted(state, 'pomodoro');
    });
  }
  function librarySentence() {
    const state = render(library);
    state.root.querySelector('h1').textContent = 'Write this in English';
    const term = make('span', '', 'biblioteca');
    term.style.textDecorationLine = 'underline';
    state.root.querySelector('[data-test="hint-sentence"]').replaceChildren('In una ', term);
    for (const tile of state.options.children) tile.querySelector('span').lang = 'en';
    return { ...state, term };
  }
  await check('An ordinary hint underline keeps the translation bank hidden', async () => {
    const state = librarySentence();
    state.options.children[1].style.color = 'rgb(206, 130, 255)';
    await frame();
    assert(ui() && ![...state.options.children].some(visible), 'The familiar bank gave away the answer');
    enter('In a cinema.');
    await frame();
    assert(visible(ui().querySelector('#reveal')) && ![...state.options.children].some(visible) &&
      !state.picks.length && !state.submissions.length, 'An unavailable wording gave away the tiles');
    enter('In a library.', true);
    await submitted(state, 'in a library');
  });
  await check('A single new term stays in the original tile exercise', async () => {
    const { root, options } = render({ ...bank, prompt: 'Tomato', items: ['pomodoro', 'pane'] });
    root.prepend(make('span', '', 'NEW WORD'));
    await frame();
    assert(!ui() && [...options.children].every(visible), 'A new word required guessing');
  });
  await check('Purple text and a grammar badge can each introduce a sentence', async () => {
    for (const badge of [false, true]) {
      const state = librarySentence();
      state.term.style.textDecorationLine = 'none';
      if (badge) state.root.prepend(make('span', '', 'NEW GRAMMAR'));
      else {
        state.term.style.color = 'rgb(165, 104, 204)';
        state.term.style.fontWeight = '700';
      }
      await frame();
      assert(ui() && [...state.options.children].every(visible), 'Missing tiles on a marked sentence');
    }
  });
  await check('A purple underlined term keeps tiles visible while typing', async () => {
    const state = librarySentence();
    state.term.style.color = 'rgb(206, 130, 255)';
    const keyboard = make('button', 'player-toggle-keyboard', 'Use keyboard');
    let toggles = 0;
    keyboard.onclick = () => { toggles++; };
    state.root.append(keyboard);
    await frame();
    assert(!toggles && ui() && visible(ui().querySelector('textarea')) && [...state.options.children].every(visible),
      'The new term did not show typing and tiles together');
    enter('In a library.', true);
    await submitted(state, 'in a library');
  });
  await check('A NEW WORD sentence also accepts manual tile selection', async () => {
    const state = librarySentence();
    state.root.prepend(make('span', '', 'New word'));
    await frame();
    assert(ui() && [...state.options.children].every(visible), 'The new word bank was hidden');
    ui().querySelector('#reveal').click();
    state.options.children[2].click();
    await frame();
    assert(visible(state.next) && !state.next.disabled && !state.submissions.length,
      'Recall interrupted the manual selection');
    state.options.children[0].click();
    state.options.children[1].click();
    state.next.click();
    await submitted(state, 'in a library');
  });
  async function guidedBank(sample, lang = 'it') {
    const state = render(sample);
    state.root.prepend(make('span', '', 'NEW WORD'));
    if (lang === 'en') state.root.querySelector('h1').textContent = 'Write this in English';
    for (const tile of state.options.children) tile.querySelector('span').lang = lang;
    await frame();
    assert(ui() && visible(state.options), 'Missing guided typing or tiles');
    return state;
  }
  await check('Typing and a tile can complete the same answer in one Check', async () => {
    const state = await guidedBank({
      type: 'translate', prompt: 'un cetriolo', items: ['study', 'cucumber', 'tomato', 'a'], correct: 'a cucumber'
    }, 'en');
    const input = edit('a');
    state.options.children[1].querySelector('span').click();
    await frame();
    assert(input.value === 'a cucumber' && !state.picks.length && !state.submissions.length &&
      ui().activeElement === input, 'A tile did not edit the current draft');
    ui().querySelector('#check').click();
    await submitted(state, 'a cucumber');
  });
  await check('A tile replaces the selected word and typing can continue', async () => {
    const state = await guidedBank(bank);
    const input = edit('Un tea');
    input.setSelectionRange(3, 6);
    state.options.children[3].click();
    assert(input.value === 'Un caffè' && input.selectionStart === 8, 'The selection was not replaced');
    enter(input.value + ' per favore', true);
    await submitted(state, bank.correct);
  });
  await check('Guided tiles can start a draft in a compact script', async () => {
    const state = await guidedBank({
      type: 'translate', prompt: 'I like tea', items: ['茶', '好き', 'お', 'が'], correct: 'お 茶 が 好き'
    }, 'ja');
    state.options.children[2].click();
    state.options.children[0].click();
    const value = ui().querySelector('textarea').value;
    assert(value === 'お茶' && !state.picks.length, 'Unexpected selections or spaces');
    enter(value + 'が好き', true);
    await submitted(state, 'お 茶 が 好き');
  });
  const berries = {
    type: 'translate', prompt: 'Mirtilli o fragole?',
    items: ['even', 'strawberries', 'Blueberries', 'or', 'now'], correct: 'Blueberries or strawberries'
  };
  for (const dark of [true, false]) {
    await check('Typing matches the lesson field and controls (' + (dark ? 'dark' : 'light') + ')', async () => {
      const state = render(library);
      englishBank(state);
      const label = state.options.querySelector('button span');
      Object.assign(label.style, {
        fontFamily: 'Verdana', fontSize: '19px', fontWeight: '500', lineHeight: '25px',
        letterSpacing: '0.35px', color: dark ? 'rgb(240, 245, 250)' : 'rgb(40, 50, 60)'
      });
      Object.assign(state.next.style, {
        fontFamily: 'Arial', fontSize: '16px', fontWeight: '800', lineHeight: '21px', letterSpacing: '1px'
      });
      await frame();
      const host = state.root.querySelector('[data-recall="bank"]');
      assert(host && getComputedStyle(host).marginTop === '0px', 'Extra space above the typing panel');
      assert(host.hasAttribute('data-recall-dark') === dark, 'Incorrect field theme');
      for (const [selector, source] of [['textarea', label], ['#reveal', state.next], ['#check', state.next]]) {
        const actual = getComputedStyle(ui().querySelector(selector));
        const expected = getComputedStyle(source);
        for (const key of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']) {
          assert(actual[key] === expected[key], selector + ' differs from the lesson in ' + key);
        }
      }
      const field = ui().querySelector('textarea');
      const css = getComputedStyle(field);
      const height = field.getBoundingClientRect().height;
      assert(field.placeholder === 'Type in English', 'The field omitted the answer language');
      assert(css.backgroundColor !== 'rgba(0, 0, 0, 0)' && css.backgroundColor !== 'transparent',
        'The typing field had no fill');
      assert(css.borderRadius === '10px' && css.padding === '10px 12px', 'Incorrect field corners or spacing');
      assert(height >= (innerHeight > 640 ? 86 : 65) && height <= 155, 'Incorrect field height');
    });
    await check('Both typing controls use the lesson tile style (' + (dark ? 'dark' : 'light') + ')', async () => {
      const { root, options } = render(berries);
      root.prepend(make('span', '', 'NEW WORD'));
      const sample = options.children[0];
      Object.assign(sample.style, {
        borderTopWidth: '2px', borderBottomWidth: '4px', borderTopLeftRadius: '13px',
        borderTopColor: dark ? 'rgb(55, 70, 79)' : 'rgb(220, 225, 230)', minHeight: '50px'
      });
      const label = sample.querySelector('span');
      Object.assign(label.style, {
        fontFamily: 'Verdana', fontSize: '19px', fontWeight: '500',
        color: dark ? 'rgb(240, 245, 250)' : 'rgb(40, 50, 60)'
      });
      await frame();
      assert(root.querySelector('[data-recall]').hasAttribute('data-recall-dark') === dark, 'Incorrect theme');
      function compare(control) {
        const css = getComputedStyle(control);
        for (const key of ['fontFamily', 'fontSize', 'fontWeight', 'color']) {
          assert(css[key] === getComputedStyle(label)[key], 'Incorrect ' + key);
        }
        assert(css.borderBottomWidth === '4px' && control.style.borderColor === sample.style.borderTopColor &&
          control.style.borderRadius === '13px', 'Tile edge differs');
        assert(!control.hasAttribute('data-test') && !control.textContent.includes('even'), 'Copied a tile');
      }
      const show = ui().querySelector('#reveal');
      compare(show);
      show.click();
      await frame();
      const back = root.querySelector('[data-recall-return]');
      compare(back);
      back.click();
      await frame();
      compare(ui().querySelector('#reveal'));
    });
  }
  for (const width of [600, 320]) {
    await check('Guided typing uses the full bank width at ' + width + ' px', async () => {
      const { root, options } = render(berries);
      root.style.maxWidth = width + 'px';
      root.prepend(make('span', '', 'NEW WORD'));
      englishBank({ root, options });
      const label = options.querySelector('span');
      Object.assign(label.style, { fontSize: '18px', lineHeight: '24px', fontWeight: '500' });
      await frame();
      const field = ui().querySelector('textarea');
      const box = field.getBoundingClientRect();
      const bank = options.getBoundingClientRect();
      const css = getComputedStyle(field);
      assert(Math.abs(box.width - bank.width) <= 1 && Math.abs(box.left - bank.left) <= 1 &&
        box.top >= bank.bottom, 'The typing field did not span the visible bank');
      assert(css.fontSize === '18px' && css.lineHeight === '24px' && css.fontWeight === '500',
        'The field did not follow the tile font');
      const lines = (field.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)) / 24;
      assert(Math.abs(lines - (innerHeight <= 640 ? 2 : 3)) < 0.1, 'Incorrect number of visible lines');
      for (const control of ui().querySelectorAll('.actions button')) {
        const button = control.getBoundingClientRect();
        assert(button.top >= box.bottom && button.left >= box.left - 1 && button.right <= box.right + 1,
          'A control overlapped or extended beyond the field');
      }
    });
    await check('A spelling error leaves all berry tiles in place at ' + width + ' px', async () => {
      const state = render(berries);
      const { root, options } = state;
      root.style.maxWidth = width + 'px';
      root.querySelector('h1').textContent = 'Write this in English';
      root.prepend(make('span', '', 'NEW WORD'));
      const lines = make('div');
      lines.className = 'answer-lines';
      options.before(lines);
      for (const tile of options.children) tile.querySelector('span').lang = 'en';
      await frame();
      const field = ui().querySelector('textarea');
      const message = ui().querySelector('#message');
      const tile = options.children[1];
      const geometry = () => [lines, options, ...options.children, field, message, root, state.next]
        .flatMap(el => {
          const box = el.getBoundingClientRect();
          return [box.top, box.left, box.width, box.height];
        });
      const initial = geometry();
      const unchanged = () => geometry().every((value, i) => Math.abs(value - initial[i]) <= 1);
      const bad = 'Blueberries or strdsadasawberries';
      enter(bad);
      await frame();
      assert(field.value === bad && field.getAttribute('aria-invalid') === 'true' &&
        message.textContent === 'Check “strdsadasawberries”.', 'Unexpected spelling feedback');
      assert(unchanged() && [...options.children].every(visible), 'Feedback moved or concealed the bank');
      assert(!state.picks.length && !state.submissions.length, 'Invalid spelling triggered a submission');
      field.setSelectionRange('Blueberries or '.length, bad.length);
      tile.click();
      await frame();
      assert(!message.textContent && field.value === berries.correct && unchanged(),
        'A tile could not replace the misspelling without a layout shift');
      ui().querySelector('#check').click();
      await submitted(state, berries.correct);
    });
  }
  await check('One Enter selects grapefruit for grapefruits in a new-word question', async () => {
    const correct = 'Do you need mandarins or grapefruit';
    const { root, options, ...state } = render({
      type: 'translate', prompt: 'Hai bisogno di mandarini o pompelmi?',
      items: ['now', 'grapefruit', 'Do', 'or', 'English', 'mandarins', 'you', 'need'], correct
    });
    root.prepend(make('span', '', 'NEW WORD'));
    root.querySelector('h1').textContent = 'Write this in English';
    for (const tile of options.children) tile.querySelector('span').lang = 'en';
    await frame();
    assert(ui() && [...options.children].every(visible), 'The new term lost its choices');
    enter('Do you need mandarins or grapefruits?', true);
    await submitted(state, correct);
    assert(state.picks.join(' ') === correct, 'The wrong tiles were selected');
    assert(!root.querySelector('[data-recall-note]'), 'A valid alternative plural was labelled as singular');
  });
  const notice = root => root.querySelector('[data-recall-note]')?.shadowRoot?.querySelector('[role="status"]');
  const fruit = {
    type: 'translate', prompt: 'Certo, ci sono fragole!',
    items: ['strawberries', 'are', 'you', 'there', 'any', 'Sure'], correct: 'Sure there are strawberries'
  };
  function englishBank({ root, options }) {
    root.querySelector('h1').textContent = 'Write this in English';
    for (const tile of options.children) tile.querySelector('span').lang = 'en';
  }
  await check('A missing space uses each article once and shows the correction', async () => {
    const state = await start({
      type: 'translate', prompt: 'Una figlia e una sorella.',
      items: ['daughter', 'a', 'sister', 'and', 'a', 'mother'], correct: 'a daughter and a sister'
    }, englishBank);
    enter('a daughter anda sister', true);
    await submitted(state, 'a daughter and a sister');
    assert(state.picks.length === 5 && notice(state.root)?.textContent.includes('“anda” to “and a”'),
      'The missing space was not explained');
  });
  await check('A size synonym keeps the original wording and selects the matching tile', async () => {
    const state = await start({
      type: 'translate', prompt: 'Il cappello è grande.',
      items: ['is', 'large', 'the', 'hat'], correct: 'the hat is large'
    }, englishBank);
    enter('The hat is big', true);
    await submitted(state, 'the hat is large');
    assert(ui().querySelector('textarea').value === 'The hat is big', 'Lost the original size description');
  });
  await check('A final swap in a colour shows the correction without rejecting the answer', async () => {
    const state = await start({
      type: 'translate', prompt: 'Il cappello è bianco.',
      items: ['is', 'white', 'the', 'hat'], correct: 'the hat is white'
    }, englishBank);
    enter('The hat is whiet', true);
    await submitted(state, 'the hat is white');
    assert(notice(state.root)?.textContent.includes('“whiet” to “white”') &&
      ui().querySelector('textarea').value === 'The hat is whiet', 'The spelling change was hidden');
  });
  await check('A duplicated letter is corrected once and shown with the result', async () => {
    const state = await start({
      type: 'translate', prompt: 'una fragola',
      items: ['of course', 'strawberry', 'a', 'now'], correct: 'a strawberry'
    }, englishBank);
    enter('A strawberryy', true);
    await submitted(state, 'a strawberry');
    assert(notice(state.root)?.textContent.includes('“strawberryy” to “strawberry”'), 'Missing spelling note');
  });
  await check('An unavailable noun never triggers Skip by default', async () => {
    let skipped = false;
    const state = await start({ type: 'translate', prompt: 'una pera', items: ['a', 'pear'], correct: 'a pear' },
      sample => {
        englishBank(sample);
        const skip = make('button', 'player-skip', 'Skip');
        skip.onclick = () => { skipped = true; };
        sample.next.before(skip);
      });
    enter('a tomato', true);
    await frame();
    assert(!skipped && !state.picks.length && !state.submissions.length, 'The lesson changed');
    enter('a pear');
    await submitted(state, 'a pear');
  });
  await check('An unused Of tile does not block an acknowledgement', async () => {
    const state = await start({ ...fruit, items: ['there', 'Sure', 'pears', 'are', 'Of', 'strawberries'] }, englishBank);
    enter('Of course there are strawberries', true);
    await submitted(state, fruit.correct);
    assert(state.picks.join(' ') === fruit.correct && !notice(state.root), 'The partial phrase won');
  });
  for (const [draft, explain] of [
    ["Of course, there's strawberries", true], ['Sure, there’s strawberries!', true],
    ['Certainly, there are strawberries.', false], ['Of course, there’re strawberries!', false]
  ]) {
    await check('One Enter matches “' + draft + '” and explains only a verb change', async () => {
      const state = await start(fruit, englishBank);
      enter(draft, true);
      await submitted(state, fruit.correct);
      assert(state.picks.join(' ') === fruit.correct, 'The wrong tiles were selected');
      const note = notice(state.root);
      assert(explain ? note?.textContent.includes('“there are”') && note.textContent.includes('plural') : !note,
        'Unexpected agreement feedback');
      stage.querySelector('[data-test~="blame"]').remove();
      await frame();
      assert(!notice(state.root), 'Agreement feedback carried over');
    });
  }
  await check('Competing replies leave the answer in the field', async () => {
    const state = await start({ ...fruit, items: [...fruit.items, 'Certainly'] }, englishBank);
    const draft = 'Of course, there are strawberries.';
    enter(draft);
    await frame();
    assert(ui().querySelector('textarea').value === draft && !state.picks.length && !state.submissions.length,
      'Recall guessed between acknowledgements');
  });
  for (const [lang, draft, other, from, to] of [
    ['it', 'mela', 'mele', 'singular', 'plural'], ['en', 'apples', 'apple', 'plural', 'singular']
  ]) {
    await check('A ' + from + ' typed choice can match the ' + to + ' and explain the change', async () => {
      const state = await start({ ...choice, items: ['coffee', other, 'tea'], correct: other }, ({ options }) => {
        for (const item of options.children) item.querySelector('span').lang = lang;
      });
      edit(draft);
      assert(!notice(state.root), 'A number hint appeared before Check');
      enter(draft, true);
      await submitted(state, other);
      const note = notice(state.root);
      assert(note && note.textContent.includes('“' + draft + '” (' + from + ')') &&
        note.textContent.includes('“' + other + '” (' + to + ')'), 'Number feedback missing or reversed');
      stage.querySelector('[data-test~="blame"]').remove();
      state.next.disabled = true;
      await frame();
      assert(!notice(state.root), 'The note remained after feedback');
    });
  }
  await check('Number feedback also works on an assembled word bank', async () => {
    const state = await start({ ...bank, items: ['apples', 'the', 'tomato'], correct: 'the apples' }, englishBank);
    enter('the apple');
    await submitted(state, 'the apples');
    assert(notice(state.root)?.textContent.includes('“apples” (plural)'), 'No word-bank number note');
  });
  await check('When both forms exist Recall keeps the typed answer, even if incorrect', async () => {
    const state = await start({ ...choice, items: ['mele', 'mela', 'pane'], correct: 'mele' });
    enter('mela');
    await submitted(state, 'mela');
    assert(!notice(state.root) && stage.querySelector('[data-test~="blame-incorrect"]'), 'The exact answer was changed');
  });
  await check('A clear footer keeps Skip, the mode switch and Check aligned', async () => {
    const state = render(library);
    englishBank(state);
    const { next } = state;
    const row = next.parentElement;
    const skip = make('button', 'player-skip', 'Skip');
    row.prepend(skip);
    Object.assign(row.style, { position: 'relative', justifyContent: 'space-between' });
    for (const el of [skip, next]) Object.assign(el.style, { width: '120px', height: '50px' });
    const dock = () => row.querySelector('[data-recall-dock]');
    const actions = () => dock().shadowRoot;
    const rect = el => el.getBoundingClientRect();
    const centred = el => Math.abs(rect(el).left + rect(el).right - rect(skip).right - rect(next).left) < 2;
    await frame();
    const show = actions().querySelector('#reveal');
    const check = actions().querySelector('#check');
    assert(visible(skip) && visible(show) && centred(show), 'Skip or the mode switch moved');
    for (const key of ['left', 'top', 'width', 'height']) {
      assert(Math.abs(rect(check)[key] - rect(next)[key]) < 1, 'Check differs in ' + key);
    }
    edit('in a');
    show.click();
    await frame();
    const back = dock().querySelector('[data-recall-return]');
    assert(visible(skip) && visible(next) && visible(back) && centred(back), 'The bank lost its footer');
    assert(rect(back).width < rect(next).left - rect(skip).right, 'Blank footer space became clickable');
    back.click();
    await frame();
    const field = ui().querySelector('textarea');
    assert(field.value === 'in a' && dock(), 'The keyboard did not return with the draft');
    const help = make('button', '', 'Help');
    help.style.display = 'none';
    next.before(help);
    await frame();
    assert(dock(), 'A hidden action displaced the controls');
    help.style.display = '';
    await frame();
    assert(!dock() && visible(help) && visible(ui().querySelector('#reveal')), 'An extra action was obscured');
    row.style.maxWidth = '320px';
    help.remove();
    await frame();
    assert(!dock() && visible(skip) && visible(ui().querySelector('#check')), 'The narrow footer overlapped');
    row.style.maxWidth = '';
    window.dispatchEvent(new Event('resize'));
    await frame();
    edit('in a library');
    actions().querySelector('#check').click();
    await submitted(state, library.correct);
    assert(!dock() && visible(next) && visible(field) && next.textContent === 'Continue', 'Continue was covered');
  });
  await check('Both fallback switches share the lesson font, colour and centre with distinct icons', async () => {
    const state = render(library);
    englishBank(state);
    const row = state.next.parentElement;
    const skip = make('button', 'player-skip', 'Skip');
    row.prepend(skip);
    Object.assign(row.style, { position: 'relative', justifyContent: 'space-between', alignItems: 'flex-end' });
    Object.assign(skip.style, { width: '150px', height: '50px', color: 'rgb(91, 106, 112)' });
    Object.assign(state.next.style, {
      width: '150px', height: '46px', fontFamily: 'Arial', fontWeight: '700', letterSpacing: '1px'
    });
    const dock = () => row.querySelector('[data-recall-dock]');
    function compare(button) {
      const face = getComputedStyle(button);
      const svg = button.querySelector('svg[aria-hidden="true"]');
      const icon = getComputedStyle(svg);
      const rect = button.getBoundingClientRect();
      const left = skip.getBoundingClientRect();
      const right = state.next.getBoundingClientRect();
      assert(Math.abs(rect.left + rect.right - left.right - right.left) < 2 &&
        Math.abs(rect.top + rect.bottom - left.top - left.bottom) < 2, 'Mode switch changed centre');
      assert(face.color === getComputedStyle(skip).color && face.opacity === '1', 'Mode switch changed shade');
      for (const prop of ['fontFamily', 'fontWeight', 'fontSize', 'letterSpacing', 'lineHeight']) {
        assert(face[prop] === getComputedStyle(state.next)[prop], 'Mode switch changed ' + prop);
      }
      const bank = button.id === 'reveal';
      assert(icon.width === (bank ? '24px' : '26px') && icon.height === (bank ? '16px' : '18px') &&
        face.columnGap === '10px', 'Fallback icon differs from its mode');
    }
    await frame();
    const show = dock().shadowRoot.querySelector('#reveal');
    compare(show);
    show.click();
    await frame();
    const back = dock().querySelector('[data-recall-return]');
    compare(back);
    back.click();
    await frame();
    compare(dock().shadowRoot.querySelector('#reveal'));
  });
  await check('Both switches and the field use native samples until the lesson theme changes', async () => {
    const { toggle, input, next } = render(keyboard);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    icon.setAttribute('viewBox', '0 0 21 14');
    icon.style.cssText = 'width:21px;height:14px;color:rgb(55, 85, 150)';
    path.id = 'lesson-only';
    path.setAttribute('data-test', 'lesson-icon');
    path.setAttribute('d', 'M0 0h14v7H0z');
    path.setAttribute('fill', 'currentColor');
    icon.append(path);
    const wrapper = make('span');
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.style.display = 'flex';
    wrapper.append(icon);
    toggle.prepend(wrapper);
    toggle.style.cssText = 'display:flex;gap:8px;align-items:center;padding:2px 6px;text-transform:uppercase';
    const label = toggle.querySelector('span:not([aria-hidden])');
    label.style.cssText = 'font:700 16px/21px serif;letter-spacing:1.25px;color:#134764';
    input.style.cssText = 'height:109px;padding:7px 13px;border:3px solid #777;border-radius:7px;' +
      'background:#eef5fc;color:#384356;font:500 18px/24px serif;letter-spacing:.25px';
    const values = (el, props) => props.map(prop => getComputedStyle(el)[prop]).join('|');
    const font = ['fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'letterSpacing', 'color'];
    const fieldProps = [...font, 'backgroundColor', 'padding', 'borderWidth', 'borderRadius', 'height'];
    const bankText = values(label, font);
    const expectedField = values(input, fieldProps);
    await frame();
    input.focus();
    input.style.borderColor = '#149ed0';
    toggle.disabled = true;
    next.disabled = false;
    next.style.cssText = 'color:white;background:#231657;border-bottom:3px solid #120237';
    await frame();
    assert(!ui() && visible(input), 'The native editor was replaced');
    toggle.disabled = false;
    toggle.click();
    label.style.color = '#4f2718';
    path.setAttribute('d', 'M1 1h9v5H1z');
    const keyText = values(label, font);
    await frame();
    const state = render(library);
    englishBank(state);
    const skip = make('button', 'player-skip', 'Skip');
    state.next.before(skip);
    Object.assign(state.next.parentElement.style, { position: 'relative', justifyContent: 'space-between' });
    for (const el of [skip, state.next]) Object.assign(el.style, { width: '125px', height: '50px' });
    state.next.style.cssText += 'color:#324050;background:#c4cbd2';
    await frame();
    const dock = () => stage.querySelector('[data-recall-dock]');
    const button = dock().shadowRoot.querySelector('#reveal');
    const check = dock().shadowRoot.querySelector('#check');
    const field = ui().querySelector('textarea');
    assert(values(field, fieldProps) === expectedField && getComputedStyle(field).borderTopColor === 'rgb(20, 158, 208)',
      'Native field metrics or focus colour changed');
    field.blur();
    assert(getComputedStyle(field).borderTopColor === 'rgb(119, 119, 119)', 'Focus colour leaked into the resting field');
    assert(getComputedStyle(check).backgroundColor === getComputedStyle(state.next).backgroundColor,
      'Disabled Check used an estimated colour');
    edit('in a');
    assert(getComputedStyle(check).backgroundColor === 'rgb(35, 22, 87)', 'Enabled Check lost its colour');
    function compare(control, text, d) {
      const shape = control.querySelector('svg[aria-hidden="true"] path');
      assert(values(control, font) === text && getComputedStyle(control).columnGap === '8px', 'Switch label differs');
      assert(shape?.getAttribute('d') === d && !shape.id && !shape.hasAttribute('data-test') &&
        getComputedStyle(shape).fill === 'rgb(55, 85, 150)', 'Icon differs or carries lesson attributes');
    }
    compare(button, bankText, 'M0 0h14v7H0z');
    button.click();
    await frame();
    compare(dock().querySelector('[data-recall-return]'), keyText, 'M1 1h9v5H1z');
    const changed = render(bank);
    changed.root.style.color = '#111';
    await frame();
    assert(values(ui().querySelector('textarea'), fieldProps) !== expectedField &&
      values(ui().querySelector('#reveal'), font) !== bankText, 'A stale sample survived a theme change');
  });
  for (const withSkip of [true, false]) {
    await check('Guided Check stays in the native footer ' + (withSkip ? 'with' : 'without') + ' Skip', async () => {
      const state = render(library);
      englishBank(state);
      const { root, next } = state;
      root.prepend(make('span', '', 'NEW WORD'));
      const row = next.parentElement;
      Object.assign(row.style, {
        position: 'fixed', bottom: '24px', right: '24px', margin: '0',
        width: withSkip ? 'min(920px, 90vw)' : '320px', justifyContent: withSkip ? 'space-between' : 'flex-end'
      });
      const skip = make('button', 'player-skip', 'Skip');
      if (withSkip) row.prepend(skip);
      Object.assign(skip.style, { width: '150px', height: '50px' });
      Object.assign(next.style, { width: '150px', height: '46px' });
      const native = next.getBoundingClientRect();
      const dock = () => row.querySelector('[data-recall-dock]');
      function aligned(button) {
        assert(button && visible(button), 'The footer button disappeared');
        const box = button.getBoundingClientRect();
        for (const key of ['left', 'top', 'width', 'height']) {
          assert(Math.abs(box[key] - native[key]) < 1, 'Guided Check changed its ' + key);
        }
        if (withSkip) assert(visible(skip) && skip.getBoundingClientRect().right < box.left, 'Skip was covered');
      }
      await frame();
      const checkButton = () => dock()?.shadowRoot.querySelector('#check');
      const height = root.getBoundingClientRect().height;
      aligned(checkButton());
      assert(checkButton().disabled && !visible(next) && !ui().querySelector('#check'), 'Duplicate or active Check');
      edit('in a');
      await frame();
      aligned(checkButton());
      assert(!checkButton().disabled, 'Typing did not enable Check');
      ui().querySelector('#reveal').click();
      await frame();
      aligned(next);
      assert(Math.abs(height - root.getBoundingClientRect().height) < 1, 'The answer row added extra height');
      assert(!dock() && state.picks.join(' ') === 'in a' && !state.submissions.length,
        'The partial draft did not transfer safely');
      root.querySelector('[data-recall-return]').click();
      await frame();
      aligned(checkButton());
      assert(Math.abs(height - root.getBoundingClientRect().height) < 1, 'The answer row moved the editor');
      assert(ui().querySelector('textarea').value === 'in a', 'Returning to typing lost the draft');
      edit(library.correct);
      checkButton().click();
      await submitted(state, library.correct);
      assert(!dock() && visible(next) && next.textContent === 'Continue', 'Recall covered Continue');
      next.click();
      assert(state.continued, 'Continue did not return control to the lesson');
    });
  }
  function nestAnswer({ root, options }) {
    const selected = root.querySelector('[data-test="selected-tokens"]');
    const answer = make('div');
    const measured = make('div');
    const lines = make('div');
    lines.className = 'answer-lines';
    measured.append(options);
    answer.append(lines, selected, measured);
    root.append(answer);
    return { answer, lines, selected };
  }
  await check('Only converted exercises identify the hidden answer format', async () => {
    for (const [sample, kind] of [[library, 'Word bank'], [choice, 'Multiple choice']]) {
      await start(sample);
      const label = ui().querySelector('#kind');
      const field = ui().querySelector('textarea');
      assert(label?.textContent === kind && field.getAttribute('aria-describedby').split(' ').includes(label.id),
        'Missing accessible answer format');
      assert(sample === library ? getComputedStyle(label).clipPath === 'inset(50%)' : visible(label),
        'Unexpected answer badge');
      assert(getComputedStyle(label).position === 'absolute' &&
        Math.abs(field.getBoundingClientRect().top - ui().querySelector('section').getBoundingClientRect().top) < 1,
        'The label pushed the field down');
    }
    const native = render(keyboard);
    await frame();
    assert(!ui() && visible(native.input), 'A native answer received an extra label');
  });
  await check('Replacing a shared prompt wrapper keeps the active draft and selection', async () => {
    const state = render(library);
    englishBank(state);
    const { root, options } = state;
    const prompt = root.querySelector('[data-test="hint-sentence"]');
    const selected = root.querySelector('[data-test="selected-tokens"]');
    const group = make('div');
    group.append(prompt, selected, options);
    root.append(group);
    await frame();
    const field = edit('in a lib');
    field.setSelectionRange(5, 8);
    const replacement = make('div');
    replacement.append(prompt, selected, options);
    group.remove();
    root.append(replacement);
    await frame();
    assert(ui()?.querySelector('textarea') === field && field.value === 'in a lib' &&
      field.selectionStart === 5 && field.selectionEnd === 8 && !visible(options) &&
      !state.picks.length && !state.submissions.length, 'The draft was reset or the bank appeared');
    enter('in a library', true);
    await submitted(state, 'in a library');
  });
  for (const layout of ['separate prompt', 'shared prompt', 'extra control', 'reused wrapper']) {
    await check('The editor replaces the reserved answer space (' + layout + ')', async () => {
      const state = render({
        type: 'translate', prompt: 'No, io sono di Milano.',
        items: ['Milan', 'am', 'from', 'No', 'I', 'Rome'], correct: 'No I am from Milan'
      });
      englishBank(state);
      const { root, options, next } = state;
      const prompt = root.querySelector('[data-test="hint-sentence"]');
      prompt.style.margin = '0';
      const speaker = make('button', 'challenge-audio', 'Listen');
      const intro = make('div');
      intro.append(speaker, prompt);
      const shared = layout === 'shared prompt' || layout === 'reused wrapper';
      const group = make(shared ? 'div' : 'section');
      group.setAttribute('role', 'group');
      group.style.minHeight = '235px';
      const lines = make('div');
      lines.className = 'answer-lines';
      const selected = root.querySelector('[data-test="selected-tokens"]');
      selected.dataset.test = 'challenge-selected-tokens';
      selected.setAttribute('role', 'list');
      if (shared) group.append(intro);
      else root.append(intro);
      group.append(lines, selected, options);
      const help = make('button', 'challenge-help', 'Help');
      if (layout === 'extra control') group.append(help);
      root.append(group);
      const adjacent = field => visible(prompt) && visible(speaker) && visible(field) &&
        Math.abs(field.getBoundingClientRect().top - intro.getBoundingClientRect().bottom) <= 1;
      await frame();
      assert(adjacent(ui().querySelector('textarea')) && !visible(lines) && !visible(options),
        'The answer area left a gap or covered the prompt');
      const show = ui().querySelector('#reveal');
      assert(visible(show) && !show.disabled, 'The switch was unavailable');
      const draft = 'No, I am from Milan';
      const back = await revealDraft(state, draft, 'No I am from Milan');
      assert(visible(lines) && visible(selected) && group.getBoundingClientRect().height >= 235,
        'Switching to tiles did not restore the reserved space');
      back.click();
      await frame();
      const field = ui().querySelector('textarea');
      assert(field.value === draft && adjacent(field), 'Returning to the draft left a gap');
      if (layout === 'extra control') {
        assert(visible(help) && help.getBoundingClientRect().top >= field.getBoundingClientRect().bottom,
          'The editor hid an unrelated control or appeared below it');
      }

      // Feedback can rebuild the selected row without its original marker.
      const grade = next.onclick;
      const row = make('ol');
      row.setAttribute('role', 'list');
      next.onclick = () => {
        for (const token of [...selected.children]) {
          const item = make('li');
          item.append(token);
          row.append(item);
        }
        if (layout === 'reused wrapper') {
          group.replaceChildren(intro, row, options);
        } else if (shared) {
          const replacement = make('div');
          replacement.append(intro, row, options);
          group.remove();
          root.append(replacement);
        } else {
          selected.before(row);
          selected.remove();
        }
        grade();
      };
      enter(draft, true);
      await submitted(state, 'No I am from Milan');
      assert(row.children.length === 5 && ![...row.querySelectorAll('button')].some(visible) &&
        !visible(lines) && adjacent(field) && field.readOnly, 'The selected answer appeared above the draft');
      assert(visible(next) && next.textContent === 'Continue', 'The native feedback controls disappeared');
    });
  }
  async function checkGradedDraft(state, field, draft, correct, answer) {
    const feedback = stage.querySelector(correct ? '[data-test~="blame-correct"]' : '[data-test~="blame-incorrect"]');
    assert(visible(field) && field.readOnly && field.value === draft, 'Grading lost or changed the typed answer');
    assert(![...ui().querySelectorAll('#check,#reveal')].some(visible) && !stage.querySelector('[data-recall-dock]'),
      'Typing controls remained visible after grading');
    assert(feedback && visible(feedback) && (correct || feedback.textContent.includes(answer)),
      'The lesson feedback or correction was hidden');
    assert(visible(state.next) && !state.next.disabled && state.next.textContent === 'Continue', 'Continue was covered');
    state.next.click();
    await frame();
    assert(state.continued && !field.isConnected && !field.value, 'The graded field survived Continue');
  }
  for (const correct of [true, false]) {
    await check('Delayed ' + (correct ? 'positive' : 'negative') + ' feedback preserves native grading', async () => {
      const answer = 'I need a pear and an apple';
      const state = render({
        type: 'translate', prompt: 'Io ho bisogno di una pera e una mela.',
        items: ['pear', 'a', 'I', 'and', 'even', 'do', 'apple', 'an', 'need'], correct: answer
      }, () => render(choice));
      englishBank(state);
      const { lines, selected } = nestAnswer(state);
      const grade = state.next.onclick;
      let flashes = 0;
      state.next.onclick = async () => {
        state.next.parentElement.remove();
        await frame();
        if (visible(lines) || visible(state.options) || !ui()) flashes++;
        state.replaceFooter();
        state.next.setAttribute('data-recall-footer', '');
        const shell = make('div', 'player-feedback');
        state.next.before(shell);
        if (!correct) shell.append(make('span', 'blame-correct-answer', answer));
        for (let i = 0; i < 3; i++) {
          await frame();
          if (visible(lines) || visible(state.options) || !ui()) flashes++;
        }
        grade();
      };
      await frame();
      const words = correct ? answer : 'I need an apple';
      const draft = words + '.';
      const field = edit(draft);
      const before = field.getBoundingClientRect();
      enter(draft, true);
      await submitted(state, words);
      const after = field.getBoundingClientRect();
      assert(!flashes && !visible(lines) && !visible(selected) && !visible(state.options),
        'Grading revealed the hidden word bank');
      assert(['top', 'left', 'width', 'height'].every(key => Math.abs(after[key] - before[key]) <= 1),
        'The typed answer moved during grading');
      if (!correct) {
        const correction = stage.querySelector('[data-test="blame-correct-answer"]');
        assert(correction && visible(correction) && correction.textContent === answer, 'The correction was hidden');
      }
      await checkGradedDraft(state, field, draft, correct, answer);
    });
  }
  await check('A native keyboard replacing a hidden answer wrapper stays usable', async () => {
    const state = render(bank);
    const { answer } = nestAnswer(state);
    await frame();
    const input = make('textarea', 'challenge-translate-input');
    state.options.replaceChildren(input);
    answer.replaceChildren(state.options);
    await frame();
    assert(!ui() && visible(input), 'The wrapper kept the native keyboard hidden');
  });
  await check('A late native keyboard is preferred only before typing begins', async () => {
    for (const draft of ['', 'Matteo']) {
      const state = await start(bank);
      if (draft) edit(draft);
      const keyboard = make('button', 'player-toggle-keyboard', 'Use keyboard');
      keyboard.onclick = () => {
        state.options.remove();
        state.root.append(make('textarea', 'challenge-translate-input'));
      };
      state.next.before(keyboard);
      await frame();
      await frame();
      if (draft) assert(ui()?.querySelector('textarea').value === draft, 'The late switch discarded the draft');
      else assert(!ui() && visible(state.root.querySelector('textarea')), 'The late native keyboard was missed');
    }
  });
  await check('Familiar translation reveals tiles on request and keeps correct feedback stable', async () => {
    const state = render({
      type: 'translate', prompt: 'Matteo, tu hai bisogno di tre pere?',
      items: ['Matteo', 'an', 'do', 'you', 'need', 'three', 'or', 'pears'],
      correct: 'Matteo do you need three pears'
    }, () => {
      // The next exercise can reuse the same answer container.
      stage.querySelector('[data-test~="blame"]').remove();
      state.root.dataset.test = 'challenge challenge-match';
      state.root.querySelector('h1').textContent = 'Match the pairs';
    });
    const { root, options } = state;
    root.querySelector('h1').textContent = 'Write this in English';
    for (const tile of options.children) tile.querySelector('span').lang = 'en';
    const { answer, lines, selected } = nestAnswer(state);
    const height = lines.getBoundingClientRect().height;
    const restored = () => visible(lines) && visible(options) && visible(selected) &&
      lines.getBoundingClientRect().height === height;
    await frame();
    const host = root.querySelector('[data-recall]');
    assert(host && !answer.contains(host) && !visible(lines) && !visible(options),
      'The typing panel entered the measured area or left empty rows visible');
    assert(ui().querySelector('#reveal')?.textContent === 'Use word bank', 'The word bank switch was missing');
    const draft = 'Matteo, do you';
    const back = await revealDraft(state, draft, 'Matteo do you');
    assert(restored() && back.textContent === 'Use keyboard' && !answer.contains(back),
      'The original rows or keyboard switch did not return');
    selected.lastElementChild.click();
    selected.lastElementChild.click();
    await frame();
    back.click();
    await frame();
    assert(ui()?.querySelector('textarea').value === 'Matteo' && !visible(lines) && !visible(options) &&
      state.picks[0] === 'Matteo' && !state.submissions.length,
      'Returning to typing lost the manual selection or exposed the empty rows');
    const answerText = 'Matteo, do you need three pears?';
    enter(answerText, true);
    await submitted(state, 'Matteo do you need three pears');
    const input = ui()?.querySelector('textarea');
    assert(state.picks.length === 6 && input?.readOnly && visible(input) && input.value === answerText &&
      !visible(lines) && !visible(options) && !visible(selected), 'Correct feedback exposed the tile layout');
    assert(!visible(ui().querySelector('#check')) && !visible(ui().querySelector('#reveal')),
      'Typing controls remained visible after correct feedback');
    assert(visible(state.next) && !state.next.disabled && state.next.textContent === 'Continue' &&
      visible(stage.querySelector('[data-test~="blame-correct"]')), 'Native feedback or Continue was hidden');
    state.next.click();
    await frame();
    assert(state.continued && restored() && !ui(), 'The next exercise inherited the typing layout');
  });
  for (const lang of ['en', 'it']) {
    await check('Guided typing leaves the answer lines and tile layout intact (' + lang + ')', async () => {
      const correct = lang === 'en' ? 'a grapefruit' : 'un pompelmo';
      const state = render({
        type: 'translate', prompt: lang === 'en' ? 'un pompelmo' : 'a grapefruit',
        items: lang === 'en' ? ['then', 'a', 'grapefruit', 'three'] : ['un', 'pompelmo', 'tre'],
        correct
      });
      const { root, options } = state;
      root.prepend(make('span', '', 'NEW WORD'));
      if (lang === 'en') root.querySelector('h1').textContent = 'Write this in English';
      for (const tile of options.children) tile.querySelector('span').lang = lang;
      const { answer, selected } = nestAnswer(state);
      await frame();
      const host = root.querySelector('[data-recall]');
      assert(host && host.parentElement === root && root.lastElementChild === host,
        'The typing panel entered the measured answer area');
      assert(!answer.contains(host) && visible(selected) && visible(options), 'The native layout changed');
      const top = options.getBoundingClientRect().top;
      const height = root.getBoundingClientRect().height;
      edit('draft');
      ui().querySelector('#reveal').click();
      await frame();
      const back = root.querySelector('[data-recall-return]');
      assert(back && visible(back) && !answer.contains(back), 'The return control moved into the bank');
      assert(Math.abs(options.getBoundingClientRect().top - top) <= 1 &&
        Math.abs(root.getBoundingClientRect().height - height) <= 1, 'Switching to tiles moved the layout');
      back.click();
      await frame();
      assert(!root.querySelector('[data-recall-slot]') && ui().querySelector('textarea').value === 'draft',
        'The return slot stayed behind or the draft was lost');
      assert(Math.abs(options.getBoundingClientRect().top - top) <= 1 &&
        Math.abs(root.getBoundingClientRect().height - height) <= 1, 'Returning to typing moved the layout');
      enter(correct, true);
      await submitted(state, correct);
    });
  }
  for (const correct of [true, false]) {
    await check('Guided typing keeps the bank visible through ' + (correct ? 'correct' : 'incorrect') + ' feedback', async () => {
      const state = render(library, () => render(choice));
      englishBank(state);
      const { root, options, next } = state;
      root.prepend(make('span', '', 'NEW WORD'));
      const { lines } = nestAnswer(state);
      const words = correct ? library.correct : 'in a shop';
      const draft = words + '.';
      await frame();
      const field = edit(draft);
      const geometry = () => [lines, options, field].flatMap(el => {
        const box = el.getBoundingClientRect();
        return [box.top, box.left, box.width, box.height];
      });
      const before = geometry();
      const stable = () => visible(field) && visible(options) && visible(lines) &&
        geometry().every((value, i) => Math.abs(value - before[i]) <= 1);
      const grade = next.onclick;
      let checks = 0;
      next.onclick = () => {
        checks++;
        root.querySelector('[data-recall]').remove();
      };
      enter(draft, true);
      await until(() => checks, 'The typed answer was not submitted');
      await frame();
      assert(checks === 1 && state.picks.join(' ') === words && stable() && field.readOnly,
        'The answer changed or the layout moved while awaiting the grade');
      grade();
      await submitted(state, words);
      assert(stable(), 'Grading moved the guided field or its word bank');
      await checkGradedDraft(state, field, draft, correct, library.correct);
    });
  }
  await check('Manual tiles preserve a guided draft when Check enables one frame late', async () => {
    const state = librarySentence();
    state.root.prepend(make('span', '', 'New word'));
    await frame();
    edit('lib');
    ui().querySelector('#reveal').click();
    state.options.children[2].click();
    state.next.disabled = true;
    await frame();
    state.next.disabled = false;
    await frame();
    const selected = state.root.querySelector('[data-test="selected-tokens"] button');
    assert(selected && visible(selected) && visible(state.next), 'The manual selection stayed hidden');
    selected.click();
    await frame();
    const back = state.root.querySelector('[data-recall-return]');
    assert(back && visible(back) && !back.disabled, 'The learner could not return to typing');
    back.click();
    await frame();
    assert(ui()?.querySelector('textarea').value === 'lib' && [...state.options.children].every(visible),
      'The draft or guided tiles were lost');
    assert(!state.picks.length && !state.submissions.length, 'Returning selected or submitted an answer');
  });
  await check('A late badge reveals only the marked question on a reused page', async () => {
    const state = await start(bank);
    const badge = make('span', '', 'NEW WORD');
    state.root.prepend(badge);
    await frame();
    assert(ui() && [...state.options.children].every(visible), 'The late marker was ignored');
    badge.remove();
    state.root.querySelector('[data-test="hint-sentence"]').textContent = 'A coffee';
    await frame();
    assert(ui() && ![...state.options.children].some(visible), 'The next bank remained visible');
  });
  async function revealDraft(state, draft, expected = '') {
    edit(draft);
    ui().querySelector('#reveal').click();
    await frame();
    const back = state.root.querySelector('[data-recall-return]');
    assert(!ui() && [...state.options.children].every(visible), 'Choices stayed hidden');
    assert(back && visible(back), 'The return button was missing');
    assert(state.picks.join(' ') === expected && !state.submissions.length,
      'Expected “' + expected + '” on switching, received “' + state.picks.join(' ') + '”');
    return back;
  }
  async function typeFromTiles(state, indices) {
    const back = await revealDraft(state, '');
    for (const index of indices) state.options.children[index].click();
    await frame();
    assert(visible(back) && !back.disabled && back.textContent === 'Use keyboard',
      'A manual selection blocked the keyboard switch');
    back.click();
    await frame();
    const field = ui()?.querySelector('textarea');
    assert(field && visible(field) && !field.readOnly && ui().activeElement === field,
      'The transferred answer was not ready to edit');
    assert(state.picks.length === indices.length && !state.submissions.length,
      'Switching to typing changed or submitted the selection');
    return field;
  }
  await check('A partial draft survives repeated switches until the selection changes', async () => {
    const state = await start(library, englishBank);
    const draft = 'In a new library!';
    for (let i = 0; i < 2; i++) {
      const back = await revealDraft(state, draft, 'in a library');
      back.click();
      await frame();
      assert(ui()?.querySelector('textarea').value === draft, 'Unavailable words or punctuation disappeared');
    }
    const first = state.root.querySelector('[data-test="selected-tokens"] button');
    const back = await revealDraft(state, 'in a shop', 'in a shop');
    assert(first.isConnected, 'The unchanged prefix was selected again');
    state.root.querySelector('[data-test="selected-tokens"]').lastElementChild.click();
    back.click();
    await frame();
    assert(ui()?.querySelector('textarea').value === 'in a', 'A manual edit was lost');
    const cleared = await revealDraft(state, '');
    cleared.click();
    await frame();
    assert(ui()?.querySelector('textarea').value === '' && state.next.disabled, 'Cleared words reappeared');
  });
  await check('A keyboard round trip keeps repeated tiles and a whole phrase', async () => {
    const sample = {
      type: 'translate', prompt: 'A tea and a coffee, please.',
      items: ['un', 'caffè', 'e', 'per favore', 'tè', 'un'], correct: 'un tè e un caffè per favore'
    };
    const state = await start(sample);
    const order = [5, 4, 2, 0, 1, 3];
    const clicks = [];
    for (const [i, button] of Array.from(state.options.children).entries()) {
      button.addEventListener('click', () => clicks.push(i));
    }
    const field = await typeFromTiles(state, order);
    assert(field.value === sample.correct, 'The draft changed the tile order or phrase');
    const selected = state.root.querySelector('[data-test="selected-tokens"]');
    const original = [...selected.children];
    ui().querySelector('#reveal').click();
    await frame();
    assert(!ui() && visible(selected) && original.length === order.length &&
      original.every((el, i) => selected.children[i] === el) && !state.submissions.length,
      'Returning to the bank recreated or submitted the selection');
    state.root.querySelector('[data-recall-return]').click();
    await frame();
    const check = ui().querySelector('#check');
    check.click();
    check.click();
    await submitted(state, sample.correct);
    assert(clicks.join() === order.join(), 'Unchanged tiles were selected again');
  });
  await check('Edits to transferred tiles take effect only on a valid Check', async () => {
    const state = await start(library, englishBank);
    const field = await typeFromTiles(state, [2, 0, 3]);
    assert(field.value === 'in a shop', 'The wrong manual answer was transferred');
    edit('');
    await frame();
    assert(ui().querySelector('#check').disabled && state.picks.join(' ') === 'in a shop' &&
      !state.submissions.length, 'Clearing the draft changed the lesson');
    enter('in a museum', true);
    await frame();
    assert(field.getAttribute('aria-invalid') === 'true' && state.picks.join(' ') === 'in a shop' &&
      !state.submissions.length, 'Unmatched wording changed the original selection');
    enter('in a library', true);
    await submitted(state, library.correct);
  });
  await check('A compact draft can continue from selected tiles without extra spaces', async () => {
    const sample = {
      type: 'translate', prompt: 'Tea and water', items: ['水', 'と', '茶', 'お'], correct: 'お 茶 と 水'
    };
    const state = await start(sample, ({ root, options }) => {
      root.querySelector('h1').textContent = 'Write this in Japanese';
      for (const tile of options.children) tile.querySelector('span').lang = 'ja';
    });
    const field = await typeFromTiles(state, [3, 2]);
    assert(field.value === 'お茶', 'The keyboard inserted spaces between Japanese tiles');
    enter(field.value + 'と水', true);
    await submitted(state, sample.correct);
  });
  await check('An unchanged selection keeps two words even with a matching phrase tile', async () => {
    const state = await start({
      type: 'translate', prompt: 'Certo!', items: ['of', 'course', 'of course'], correct: 'of course'
    }, englishBank);
    const field = await typeFromTiles(state, [0, 1]);
    enter(field.value, true);
    await submitted(state, 'of course');
    assert(state.picks.length === 2, 'The selected words were replaced by a phrase');
  });
  await check('Japanese drafts retain spaces within a Latin place name', async () => {
    const sample = {
      type: 'translate', prompt: 'To New York', items: ['New', 'York', 'へ'], correct: 'New York へ'
    };
    const state = await start(sample, ({ root, options }) => {
      root.querySelector('h1').textContent = 'Write this in Japanese';
      for (const tile of options.children) tile.querySelector('span').lang = 'ja';
    });
    const field = await typeFromTiles(state, [0, 1]);
    assert(field.value === 'New York', 'The place name lost its space');
    enter(field.value + 'へ', true);
    await submitted(state, sample.correct);
  });
  await check('Clearing a carried selection leaves an empty field', async () => {
    const state = await start(library, englishBank);
    await typeFromTiles(state, [2]);
    ui().querySelector('#reveal').click();
    await frame();
    state.root.querySelector('[data-test="selected-tokens"] button').click();
    await frame();
    state.root.querySelector('[data-recall-return]').click();
    await frame();
    assert(ui()?.querySelector('textarea').value === '' && ui().querySelector('#check').disabled &&
      !state.submissions.length && !state.picks.length, 'Cleared words returned to the draft');
  });
  await check('Enter outside the editor cannot grade hidden tiles', async () => {
    const state = await start(library, englishBank);
    const field = await typeFromTiles(state, [2, 0, 3]);
    edit('in a library');
    field.blur();
    const shortcut = event => {
      if (event.key === 'Enter' && !event.defaultPrevented) state.next.click();
    };
    document.addEventListener('keydown', shortcut);
    try {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await frame();
      assert(!state.submissions.length && state.picks.join(' ') === 'in a shop',
        'A page shortcut checked the old selection');
    } finally {
      document.removeEventListener('keydown', shortcut);
    }
    enter('in a library', true);
    await submitted(state, 'in a library');
  });
  await check('Use keyboard carries goodbye into an editable answer', async () => {
    const state = await start({
      type: 'translate', prompt: 'Arrivederci!', items: ['hello', 'goodbye'], correct: 'goodbye'
    }, englishBank);
    const field = await typeFromTiles(state, [1]);
    assert(field.value === 'goodbye' && field.selectionStart === 7 && field.selectionEnd === 7,
      'The word or the insertion point was lost');
    edit('goodbye!');
    ui().querySelector('#reveal').click();
    await frame();
    state.root.querySelector('[data-recall-return]').click();
    await frame();
    assert(ui()?.querySelector('textarea').value === 'goodbye!' && !state.submissions.length,
      'An unchanged selection discarded a keyboard edit');
    enter('goodbye!', true);
    await submitted(state, 'goodbye');
  });
  for (const [sample, name] of [[bank, 'Guided word bank'], [choice, 'Multiple choice']]) {
    const prepare = sample === bank ? guidedBank : start;
    await check(name + ' restores the draft after showing choices', async () => {
      const state = await prepare(sample);
      const expected = sample === bank ? sample.correct : '';
      const back = await revealDraft(state, sample.correct, expected);
      back.click();
      await frame();
      assert(ui()?.querySelector('textarea').value === sample.correct, 'The draft was lost');
      assert(!stage.querySelector('[data-recall-return]') && [...state.options.children].every(el =>
        visible(el) === (sample === bank)), 'The original mode did not return');
      assert(state.picks.join(' ') === expected && !state.submissions.length, 'Returning changed the draft');
    });
    await check(name + ' preserves a manual selection after revealing choices', async () => {
      const state = await prepare(sample);
      const back = await revealDraft(state, sample === bank ? 'unknown' : sample.correct);
      state.options.children[0].click();
      back.click();
      await frame();
      assert(state.picks.length === 1 && state.picks[0] === sample.items[0] && !state.submissions.length,
        'Returning erased or submitted the manual selection');
      if (sample === bank) {
        assert(ui()?.querySelector('textarea').value === sample.items[0], 'The selected word was lost');
      } else {
        assert(!ui() && visible(state.next) && !state.next.disabled, 'Manual checking was blocked');
      }
    });
  }
  await check('A new question discards the return button and draft', async () => {
    const state = await start(choice);
    await revealDraft(state, 'acqua');
    state.root.querySelector('h1').textContent = 'How do you say “milk” in Italian?';
    await until(() => ui()?.querySelector('textarea'), 'The new question did not enter typing mode');
    assert(!ui().querySelector('textarea').value && !stage.querySelector('[data-recall-return]'),
      'The previous draft or button survived the new question');
  });
  await check('A partial transfer never triggers Check', async () => {
    const state = await start(bank, ({ options }) => {
      options.children[3].onclick = () => {};
    });
    enter('un caffè per favore');
    await until(() => !ui(), 'Did not return to the lesson controls');
    assert(!state.submissions.length && state.picks.length === 1 && visible(state.next),
      'Incomplete answer was submitted or hidden');
  });
  await check('Changing the question during selection cannot submit the next answer', async () => {
    let replacement;
    const state = await start(bank, ({options}) => {
      options.children[2].onclick = () => { replacement = render(choice); };
    });
    enter(bank.correct);
    await delay(120);
    assert(replacement && !replacement.submissions.length && !state.submissions.length && ui(),
      'The question change was not handled');
  });
  await check('A question with an existing answer stays untouched', async () => {
    const state = render(bank);
    state.options.children[0].click();
    await delay(80);
    assert(!ui() && state.picks.length === 1 && !state.submissions.length, 'Existing selection was changed');
  });
  for (const [type, name] of [['native', 'Existing typing field'], ['match', 'Matching exercise']]) {
    await check(name + ' remains unchanged', async () => {
      const { root } = render({ ...bank, type });
      await frame();
      assert([...root.querySelectorAll('button,textarea')].every(visible), 'The original controls flashed off');
      await delay(180);
      assert(!ui(), 'A second interface was added');
    });
  }

  stage.setAttribute('aria-busy', 'false');
  if (results) {
    summary.textContent = (results.children.length - failures) + ' of ' + results.children.length + ' offline checks passed';
    summary.className = failures ? 'failed' : 'passed';
    summary.parentElement.open = !!failures;
  }
  const examples = { intro: tomato, guided: library, review: library, bank, choice, chat, blank, keyboard, meaning, article };
  const ids = Object.keys(examples);
  function practise(id) {
    for (const key of ids) document.getElementById(key).setAttribute('aria-pressed', String(id === key));
    const sample = examples[id];
    const { root, options } = render(sample, () => practise(ids[(ids.indexOf(id) + 1) % ids.length]));
    if (id === 'intro' || id === 'guided') {
      const badge = make('span', '', 'NEW WORD');
      badge.className = 'intro';
      root.prepend(badge);
    }
    if (sample === tomato) {
      options.classList.add('cards');
      [...options.children].forEach((option, i) => {
        const icon = make('span', '', i === 1 ? '🍅' : '');
        icon.className = ['picture flag it', 'picture', 'picture flag es'][i];
        icon.setAttribute('aria-hidden', 'true');
        option.prepend(icon);
      });
    } else if (sample === library || sample === article) {
      root.querySelector('h1').textContent = 'Write this in English';
      for (const tile of options.children) tile.querySelector('span').lang = 'en';
      if (id === 'guided') {
        root.querySelector('.prompt').replaceChildren('In una ', make('strong', '', 'biblioteca'));
      }
    }
  }
  for (const id of ids) {
    const button = document.getElementById(id);
    button.disabled = false;
    button.onclick = () => practise(id);
  }
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.repeat || event.isComposing || event.defaultPrevented) return;
    if (event.target !== document.body || !stage.querySelector('[data-test~="blame"]')) return;
    event.preventDefault();
    stage.querySelector('[data-test="player-next"]').click();
  });
  practise('intro');
})();
