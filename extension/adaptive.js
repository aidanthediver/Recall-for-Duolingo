// Incremental evidence about revisions. A prediction can only change a hint.
// A separate, explicitly confirmed tile sequence can be recalled verbatim.
(() => {
  'use strict';

  const match = globalThis.RecallMatch || (typeof module !== 'undefined' && require('./matcher.js'));
  const hints = globalThis.RecallHints || (typeof module !== 'undefined' && require('./hints.js'));
  const hash = (...parts) => hints.feature(JSON.stringify(parts));
  const clean = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const valid = text => typeof text === 'string' && text.length <= 300 && !!text.trim();
  const bank = labels => Array.isArray(labels) && labels.length > 0 && labels.length <= 40 &&
    Array.from(labels).every(valid) && labels.join(' ').length <= 1600;

  function scope(context, pair = hints.direction(context?.source, context?.target)) {
    if (!valid(context?.prompt)) return null;
    return pair && hash('revision', pair.key, clean(context.prompt));
  }

  function sample(context, draft) {
    const pair = hints.direction(context?.source, context?.target);
    const prompt = scope(context, pair);
    if (!prompt || !valid(draft)) return null;
    const read = match.wordReader(context.target);
    const words = read(draft);
    const source = match.wordReader(context.source)(context.prompt);
    if (!words.length || words.length > 20 || !source.length || source.length > 20) return null;
    const direction = pair.key;
    // Case or punctuation alone cannot make a new training context.
    // Keep exact confirmation keys separate from this broader identity.
    const keys = source.map(w => w.key);
    const sentence = hash('sentence', direction, keys);
    const spaced = /\s/u.test(context.prompt.trim());
    // Keep short words inside a sentence, such as Spanish “té”. Allow
    // short openers to vary, as in “la tazza” and “una tazza”.
    const cues = new Set(keys.filter((key, i) => !spaced || i > 0 || Array.from(key).length >= 3));
    const size = cues.size;
    for (let i = 1; i < keys.length; i++) cues.add(keys[i - 1] + ' ' + keys[i]);
    const topics = [...cues].map(cue => hash('context', direction, cue));
    return { prompt, direction, sentence, topics, terms: topics.slice(0, size), read, words };
  }

  // Compare graphemes, including adjacent transpositions. A close edit is
  // always treated cautiously, even if the two spellings are real words.
  function close(left, right, lang) {
    const split = new Intl.Segmenter(lang, { granularity: 'grapheme' });
    const units = text => Array.from(split.segment(text.normalize('NFD').replace(/[\p{M}\s'’-]/gu, '')), x => x.segment);
    const a = units(left), b = units(right);
    // A long word can contain both a transposition and a stray key.
    // Stop at the first mismatch and branch at most twice. This affects
    // the wording of a hint only, never automatic typo correction.
    function within(i, j, edits) {
      if (Math.abs((a.length - i) - (b.length - j)) > edits) return false;
      while (i < a.length && a[i] === b[j]) { i++; j++; }
      if (i === a.length || j === b.length) return true;
      if (!edits) return false;
      return (a[i] === b[j + 1] && a[i + 1] === b[j] && within(i + 2, j + 2, edits - 1)) ||
        within(i + 1, j + 1, edits - 1) || within(i + 1, j, edits - 1) || within(i, j + 1, edits - 1);
    }
    return within(0, 0, Math.min(a.length, b.length) >= 6 ? 2 : 1);
  }

  function change(before, after) {
    let start = 0, end = 0;
    const n = Math.min(before.length, after.length);
    while (start < n && before[start].key === after[start].key) start++;
    while (end < n - start && before.at(-1 - end).key === after.at(-1 - end).key) end++;
    if (!start && !end && (before.length !== 1 || after.length !== 1)) return null;
    const span = words => words.slice(start, words.length - end).map(w => w.key);
    const from = span(before), to = span(after);
    if (!from.length || !to.length || from.length > 3 || to.length > 3 ||
        [...from, ...to].some(w => !/^[\p{L}\p{M}'’]+$/u.test(w))) return null;
    return { from: from.join(' '), to: to.join(' ') };
  }

  // One unit of evidence per term per graded exercise. Similar prompts
  // vote only once per distinct source sentence. Retries in one exercise
  // cannot manufacture agreement. Keep the receipt free of plain text.
  function observe(context, drafts, final) {
    if (!Array.isArray(drafts) || !drafts.length || typeof Intl.Segmenter !== 'function') return null;
    const data = sample(context, final);
    if (!data) return null;
    const rows = new Map();
    for (const draft of drafts.slice(-4)) {
      if (!valid(draft)) continue;
      const edit = change(data.read(draft), data.words);
      if (!edit || rows.has(edit.from)) continue;
      const { from, to } = edit;
      const kind = close(from, to, context.target) ? 'spelling' : 'meaning';
      const exact = hash(data.prompt, from);
      const transfer = hash('transfer', data.direction, from, kind, to);
      rows.set(from, {
        seen: hash(data.sentence, from), transfer,
        exact: [hash(exact, 'total'), hash(exact, kind, to)],
        totals: data.topics.map(topic => hash(topic, from, 'total')),
        links: data.topics.map(topic => hash(topic, transfer)),
        size: data.terms.length
      });
    }
    return rows.size ? { rows: [...rows.values()] } : null;
  }

  function update(counts, observation) {
    const add = (key, value = (counts.get(key) || 0) + 1) => {
      counts.delete(key);
      counts.set(key, Math.min(65535, value));
    };
    if (observation.approval) {
      for (const [key, value] of observation.approval) add(key, value);
    } else {
      for (const { seen, exact, transfer, totals, links, size } of observation.rows) {
        for (const key of exact) add(key);
        if (!counts.has(seen)) {
          const n = counts.get(transfer);
          if (n) {
            const shared = hints.overlap(links.slice(0, size), n, key => counts.get(key));
            add(hash(transfer, 'shared'), shared + 1);
          }
          add(transfer);
          for (const key of totals) add(key);
          for (const key of links) add(key);
        }
        add(seen);
      }
    }
  }

  function train(model, observation) {
    if (!observation) return model;
    const counts = hints.table(model);
    update(counts, observation);
    return [...counts].slice(-hints.limit);
  }

  function review(model, context, draft, labels) {
    if (!model?.length || !bank(labels)) return null;
    const data = sample(context, draft);
    if (!data) return null;
    const counts = hints.index(model);
    const count = (...parts) => counts.get(hash(...parts)) || 0;
    const { prompt, words, topics, read } = data;
    const options = new Map();
    for (const label of labels) {
      const parts = read(label);
      for (const part of parts) options.set(part.key, part.raw);
      if (parts.length > 1) options.set(parts.map(w => w.key).join(' '), label);
    }
    const missing = [];
    for (const w of words) {
      if (options.has(w.key) || match.literalBank(w.raw, labels, context.target)) continue;
      if (missing.push(w) > 3) return null;
    }
    if (!missing.length) return null;
    const from = missing.map(w => w.key).join(' ');
    const start = missing[0].index, end = missing.at(-1).index + missing.at(-1).raw.length;
    const word = draft.slice(start, end);
    if (word.length > 22 || words.indexOf(missing.at(-1)) - words.indexOf(missing[0]) + 1 !== missing.length) return null;
    const exact = hash(prompt, from);
    const total = count(exact, 'total');
    // Back off to related prompts only in the absence of direct evidence.
    // Compare the entire set of recurring source terms before trusting
    // any one clue. Repeated question openings alone can be misleading.
    const cues = total ? [] : topics.map(topic => [topic, count(topic, from, 'total')]).filter(([, n]) => n >= 2);
    if (total < 2 && !cues.length) return null;
    const strong = (n, seen) => n <= seen && (n + 0.5) / (seen + 1) >= 0.8;
    let vote = null;
    for (const [key, raw] of options) {
      for (const kind of ['spelling', 'meaning']) {
        if (total) {
          if (!strong(count(exact, kind, key), total)) continue;
        } else {
          const transfer = hash('transfer', data.direction, from, kind, key);
          const n = counts.get(transfer);
          const required = count(transfer, 'shared') - 1;
          if (!n || n < 2 || required < 0 ||
              !cues.some(([topic, seen]) => strong(count(topic, transfer), seen)) ||
              hints.overlap(data.terms, n, topic => count(topic, transfer)) < required) continue;
        }
        if (vote) return null;
        vote = { kind, raw };
      }
    }
    // A word buried in an unusable phrase is not a valid alternative.
    // Test only the one supported candidate. Never select these tiles.
    if (!vote || !match.literalBank(draft.slice(0, start) + vote.raw + draft.slice(end), labels, context.target)) return null;
    return { word, kind: vote.kind };
  }

  // Bind a confirmation to the complete prompt, draft and multiset of
  // tiles. The order of buttons can change. The intended answer cannot.
  function binding(context, draft, labels) {
    const prompt = scope(context);
    return prompt && valid(draft) && bank(labels) && hash('approved', prompt, clean(draft), [...labels].sort());
  }

  function approve(context, draft, labels, indices) {
    const id = binding(context, draft, labels);
    if (!id || !Array.isArray(indices) || !indices.length || indices.length > 20 ||
        Array.from(indices).some(i => !Number.isInteger(i) || i < 0 || i >= labels.length) ||
        new Set(indices).size !== indices.length) return null;
    const path = indices.map(i => labels[i]);
    return { approval: [[id, path.length], [hash(id, path), 1],
      ...path.map((label, i) => [hash(id, i, label), 1])] };
  }

  function recall(model, context, draft, labels) {
    if (!model?.length) return null;
    const id = binding(context, draft, labels);
    if (!id) return null;
    const counts = hints.index(model);
    const length = counts.get(id);
    if (!length || length > Math.min(20, labels.length)) return null;
    const indices = [];
    for (let i = 0; i < length; i++) {
      const options = labels.flatMap((label, j) =>
        !indices.includes(j) && counts.has(hash(id, i, label)) ? [j] : []);
      if (!options.length || options.some(j => labels[j] !== labels[options[0]])) return null;
      indices.push(options[0]);
    }
    return counts.has(hash(id, indices.map(i => labels[i]))) ? indices : null;
  }

  const api = Object.freeze({ observe, update, train, review, approve, recall });
  globalThis.RecallAdaptive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
