(() => {
  'use strict';

  const ROOT = '[data-test~="challenge"]';
  const PROMPT = '[data-test="hint-sentence"],[data-test="challenge-prompt"]';
  const TOKEN = '[data-test="hint-token"]';
  const PANEL = '[role="tooltip"],[data-test="hint-tooltip"],[data-test="hint-popup"],' +
    '[data-test="hint-popover"],[data-test="hint-table"],[data-test="hint-definitions"]';
  const GROUP = 'ul,ol,table,[role="list"],[role="table"],[data-test="hint-group"]';
  const ROW = 'li,tr,[role="listitem"],[role="row"],[data-test="hint-row"],' +
    '[data-test="hint-translation"],[data-test="hint-meaning"],[data-test="hint-definition"]';
  const LESSON = '[data-test="word-bank"],[data-test$="selected-tokens"],[data-test*="challenge-tap-token"],' +
    '[data-test*="challenge-choice"],[data-test^="player-"],[data-test*="blame"],[data-recall],footer';
  const CONTROL = 'button,a,input,textarea,select,[role="button"],[role="radio"],[contenteditable="true"]';
  const all = (el, selector) => Array.from(el.querySelectorAll(selector));
  const clean = text => text.replace(/\s+/gu, ' ').trim();
  const visible = el => el.isConnected && !el.closest('[hidden],[inert],[aria-hidden="true"]') &&
    el.getClientRects().length > 0 && (el.checkVisibility ?
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) :
      getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).opacity !== '0');
  const hasPanel = line => !!line?.querySelector?.(PANEL);
  const inPanel = element => !!element?.closest?.(PANEL);

  // A nested hint must never change the identity of the question or become
  // part of the word that opened it. Read text nodes without cloning the UI.
  function textOf(el, rendered) {
    let text = '';
    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) text += child.textContent;
      else if (child.nodeType === Node.ELEMENT_NODE && !child.matches(PANEL) &&
          (!rendered || (!child.matches('script,style,svg,rt,rp') && visible(child)))) text += textOf(child, rendered);
    }
    return text;
  }

  function promptText(line, rendered = false) {
    if (!line) return '';
    if (rendered === true && !visible(line)) return '';
    return clean(hasPanel(line) ? textOf(line, rendered === true) :
      rendered === true ? line.innerText || '' : line.textContent);
  }

  const links = el => ['aria-describedby', 'aria-controls', 'aria-details', 'popovertarget']
    .flatMap(name => (el.getAttribute(name) || '').split(/\s+/u)).filter(Boolean);

  function panelFor(line, trigger) {
    const ids = links(trigger);
    const candidates = new Set(all(trigger, PANEL));
    for (const id of ids) {
      const matches = all(document, '#' + CSS.escape(id));
      if (matches.length !== 1) return null;
      const [tip] = matches;
      if (tip.matches(PANEL) || (!line.contains(tip) && (tip.querySelector(ROW) || tip.matches('div,span')))) {
        candidates.add(tip);
      }
    }
    if (trigger.id) {
      if (all(document, '#' + CSS.escape(trigger.id)).length !== 1) return null;
      for (const tip of all(document, ':is(' + PANEL + ')[aria-labelledby~="' + CSS.escape(trigger.id) + '"]')) {
        candidates.add(tip);
      }
    }
    // Without a link, accept a sibling only inside a dedicated wrapper
    // containing just this token and its panel. Never guess by proximity.
    const wrapper = trigger.parentElement;
    if (wrapper !== line && wrapper.children.length === 2 && all(wrapper, TOKEN).length === 1) {
      for (const child of wrapper.children) if (child.matches(PANEL)) candidates.add(child);
    }
    const shown = [...candidates].filter(visible);
    if (shown.length !== 1) return null;
    const [tip] = shown;
    const owner = tip.getAttribute('aria-labelledby');
    if ((ids.length && !ids.includes(tip.id)) || (owner && owner !== trigger.id) ||
        (tip.id && all(line, TOKEN).some(el => el !== trigger && links(el).includes(tip.id)))) return null;
    return tip;
  }

  // Some linked hints use plain blocks without list or table semantics.
  // Require a single vertical stack, never adjacent columns or groups.
  function stackedRows(tip) {
    let wrapper = tip;
    for (let depth = 0; depth < 4; depth++) {
      if (wrapper.children.length > 12 ||
          Array.from(wrapper.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) return [];
      const rows = Array.from(wrapper.children).filter(visible);
      if (rows.length === 1) {
        wrapper = rows[0];
        continue;
      }
      let bottom = -Infinity;
      for (const row of rows) {
        if (!row.matches('div,span,p') || row.querySelector('div,p,ul,ol,table,br,hr')) return [];
        const rect = row.getBoundingClientRect();
        if (rect.top < bottom || !rect.height || !rect.width) return [];
        bottom = rect.bottom;
      }
      return rows;
    }
    return [];
  }

  function read(root, trigger) {
    if (!root?.matches(ROOT) || !trigger?.matches(TOKEN) || !trigger.matches(':hover,:focus-within') ||
        !visible(root) || !visible(trigger) || trigger.closest(ROOT) !== root || trigger.closest(LESSON + ',' + PANEL) ||
        all(document, ROOT).filter(visible).length !== 1) return null;
    const prompts = all(root, PROMPT).filter(visible);
    if (prompts.length !== 1 || !prompts[0].contains(trigger)) return null;
    const tip = panelFor(prompts[0], trigger);
    if (!tip || (tip.closest(ROOT) && tip.closest(ROOT) !== root) || tip.closest(LESSON) ||
        tip.matches(CONTROL) || tip.querySelector(CONTROL + ',' + LESSON + ',' + TOKEN + ',[role="tooltip"]') ||
        all(tip, GROUP).filter(visible).length > 1) return null;

    const marked = all(tip, ROW);
    const rows = marked.length ? marked.filter(el => visible(el) && !tip.contains(el.parentElement.closest(ROW)))
      : stackedRows(tip);
    if (rows.length < 2 || rows.length > 8 || rows.some(row => row.parentElement !== rows[0].parentElement ||
        row.querySelector('br,th') || all(row, 'td,[role="cell"]').filter(visible).length > 1)) return null;
    const term = clean(textOf(trigger, true));
    const meanings = [...new Set(rows.map(row => clean(textOf(row, true))))];
    if (meanings.length < 2 || ![term, ...meanings].every(text => text.length <= 80 &&
        /^[\p{L}\p{M}]+(?:[ '’‘ʼ＇\-‐‑﹣－][\p{L}\p{M}]+)*$/u.test(text))) return null;
    return { term, meanings };
  }

  globalThis.RecallDefinitions = Object.freeze({ read, promptText, hasPanel, inPanel });
})();
