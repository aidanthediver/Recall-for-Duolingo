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

  function scope(context) {
    if (!valid(context?.prompt)) return null;
    const pair = hints.direction(context.source, context.target);
    return pair && hash('revision', pair.key, clean(context.prompt));
  }

  function sample(context, draft) {
    const prompt = scope(context);
    if (!prompt || !valid(draft)) return null;
    const read = match.wordReader(context.target);
    const words = read(draft);
    const source = match.wordReader(context.source)(context.prompt);
    if (!words.length || words.length > 20 || !source.length || source.length > 20) return null;
    const direction = hints.direction(context.source, context.target).key;
    const cues = new Set(source.map(w => w.key).filter(w => Array.from(w).length >= 3));
    for (let i = 1; i < source.length; i++) cues.add(source[i - 1].key + ' ' + source[i].key);
    const topics = [...cues].map(cue => hash('cue', direction, cue));
    return { prompt, topics, read, words };
  }

  // Compare graphemes, including adjacent transpositions. A close edit is
  // always treated cautiously, even if the two spellings are real words.
  function close(left, right, lang) {
    const split = new Intl.Segmenter(lang, { granularity: 'grapheme' });
    const units = text => Array.from(split.segment(text.normalize('NFD').replace(/[\p{M}\s'’-]/gu, '')), x => x.segment);
    let a = units(left), b = units(right);
    if (a.length < b.length) [a, b] = [b, a];
    if (a.length - b.length > 1) return false;
    let i = 0;
    while (i < b.length && a[i] === b[i]) i++;
    if (i === b.length) return true;
    if (a.length !== b.length) return a.slice(i + 1).join('') === b.slice(i).join('');
    return a.slice(i + 1).join('') === b.slice(i + 1).join('') ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2).join('') === b.slice(i + 2).join(''));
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
      const keys = [hash(exact, 'total'), hash(exact, kind, to)];
      for (const topic of data.topics) {
        keys.push(hash(topic, from, 'total'), hash(topic, from, kind, to));
      }
      rows.set(from, { id: hash(exact, 'seen'), keys });
    }
    return rows.size ? { rows: [...rows.values()] } : null;
  }

  function train(model, observation) {
    if (!observation) return model;
    const counts = hints.table(model);
    const add = (key, value = (counts.get(key) || 0) + 1) => {
      counts.delete(key);
      counts.set(key, Math.min(65535, value));
    };
    if (observation.approval) {
      for (const [key, value] of observation.approval) add(key, value);
    } else {
      for (const { id, keys } of observation.rows) {
        for (const key of counts.has(id) ? keys.slice(0, 2) : keys) add(key);
        add(id);
      }
    }
    return [...counts].slice(-hints.limit);
  }

  // The extension replaces the model on a storage change. Only share
  // the index between reads. A training update always uses a fresh copy.
  const cache = new WeakMap();
  function index(model) {
    if (!Array.isArray(model)) return new Map();
    if (!cache.has(model)) cache.set(model, hints.table(model));
    return cache.get(model);
  }

  function review(model, context, draft, labels) {
    if (!model?.length || !bank(labels)) return null;
    const data = sample(context, draft);
    if (!data) return null;
    const counts = index(model);
    const count = (...parts) => counts.get(hash(...parts)) || 0;
    const { prompt, words, topics, read } = data;
    const tiles = labels.map(label => read(label).map(w => w.key));
    const available = new Set(tiles.flat());
    const options = new Set([...available, ...tiles.map(parts => parts.join(' '))]);
    const missing = words.filter(w => !available.has(w.key) && !match.literalBank(w.raw, labels, context.target));
    if (!missing.length || missing.length > 3) return null;
    const from = missing.map(w => w.key).join(' ');
    const word = missing.map(w => w.raw).join(' ');
    if (word.length > 22 || words.indexOf(missing.at(-1)) - words.indexOf(missing[0]) + 1 !== missing.length) return null;
    const exact = hash(prompt, from);
    const votes = new Set();
    function weigh(...prefix) {
      const total = count(...prefix, 'total');
      if (total < 2) return;
      for (const kind of ['spelling', 'meaning']) {
        for (const option of options) {
          const n = count(...prefix, kind, option);
          // Smooth sparse counts. Two consistent examples suffice for a
          // nudge. Disagreement or eviction weakens the evidence.
          if (n <= total && (n + 0.5) / (total + 1) >= 0.8) votes.add(kind);
        }
      }
    }
    weigh(exact);
    if (!count(exact, 'total')) for (const topic of topics) weigh(topic, from);
    return votes.size === 1 ? { word, kind: [...votes][0] } : null;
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
    const counts = index(model);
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

  const api = Object.freeze({ observe, train, review, approve, recall });
  globalThis.RecallAdaptive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
