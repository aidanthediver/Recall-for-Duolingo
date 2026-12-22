// A small conditional word model. Counts come only from graded examples.
// A prediction can identify a word to review. It cannot select any tiles.
(() => {
  'use strict';

  const matcher = globalThis.RecallMatch || (typeof module !== 'undefined' && require('./matcher.js'));
  const limit = 4096;

  // Feature hashing keeps the table bounded and avoids storing text. It
  // is not encryption. Keep the counts private to the local profile.
  function feature(text) {
    let a = 2166136261, b = 5381;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      a = Math.imul(a ^ code, 16777619);
      b = Math.imul(b, 33) ^ code;
    }
    return [a, b].map(n => (n >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function table(model) {
    if (!Array.isArray(model) || model.length > limit) return new Map();
    return new Map(model.filter(row => Array.isArray(row) && row.length === 2 &&
      typeof row[0] === 'string' && /^[a-f0-9]{16}$/.test(row[0]) &&
      Number.isInteger(row[1]) && row[1] > 0 && row[1] <= 65535));
  }

  function sample(context, answer) {
    const { prompt, source, target } = context || {};
    if (typeof prompt !== 'string' || typeof answer !== 'string' ||
        prompt.length > 300 || answer.length > 300 || !matcher.languageKey(target) ||
        (source && (!matcher.languageKey(source) || source === target))) return null;
    const read = matcher.wordReader(target);
    const cues = matcher.wordReader(source)(prompt).map(w => w.key);
    const words = read(answer);
    if (!cues.length || cues.length > 20 || words.length < 2 || words.length > 20) return null;
    const prefix = [source || '?', target].join('/') + '/';
    const id = (...parts) => feature(prefix + parts.join(' '));
    return { read, cues: [...new Set(cues)], words, id };
  }

  function train(model, context, answer) {
    const data = sample(context, answer);
    if (!data) return model;
    const { cues, words, id } = data;
    const counts = table(model);
    const example = id('example', ...cues, '/', ...words.map(w => w.key));
    if (counts.has(example)) return model;
    // Each pair contributes at most once per example. Shuffled tiles and
    // distractors never contribute to word order or source associations.
    const features = new Set([example, id('total')]);
    for (const cue of cues) features.add(id('source', cue));
    words.forEach(({ key }, i) => {
      features.add(id('target', key));
      features.add(id('pair', words[i - 1]?.key || '^', key));
      features.add(id('pair', key, words[i + 1]?.key || '$'));
      for (const cue of cues) features.add(id('link', cue, key));
    });
    for (const key of features) {
      const count = counts.get(key) || 0;
      counts.delete(key);
      counts.set(key, Math.min(65535, count + 1));
    }
    return [...counts].slice(-limit);
  }

  function predict(model, context, draft, labels) {
    if (!model?.length || !Array.isArray(labels) || !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string' || !v.trim()) || labels.join(' ').length > 2500) return null;
    const data = sample(context, draft);
    if (!data) return null;
    const { read, cues, words, id } = data;
    const counts = table(model);
    const count = (...parts) => counts.get(id(...parts)) || 0;
    const total = count('total');
    if (total < 3) return null;

    // Learn a source cue only if the target word occurs more frequently
    // with it than without it. Very common words alone are weak evidence.
    function association(word) {
      const hits = count('target', word);
      let support = 0;
      for (const cue of cues) {
        const seen = count('source', cue);
        const joint = count('link', cue, word);
        if (joint < 2 || joint > seen || joint > hits || seen >= total || hits >= total) continue;
        const lift = joint / seen - (hits - joint) / (total - seen);
        if (lift >= 0.5) support = Math.max(support, joint);
      }
      return support;
    }

    // Estimate a missing word from both neighbours and the prompt. The
    // same evidence must favour it over the draft and every alternative.
    const unused = labels.map(read).filter(parts => parts.length === 1).map(parts => parts[0].key);
    for (const { key } of words) {
      const index = unused.indexOf(key);
      if (index >= 0) unused.splice(index, 1);
    }
    const candidates = [...new Set(unused)].map(key => ({ key, link: association(key) }))
      .filter(item => item.link);
    if (!candidates.length) return null;
    let review = null;
    for (const [i, { key, raw }] of words.entries()) {
      const left = words[i - 1]?.key || '^', right = words[i + 1]?.key || '$';
      const before = word => count('pair', left, word);
      const after = word => count('pair', word, right);
      for (const candidate of candidates) {
        if (candidate.key === key) continue;
        const a = before(candidate.key), b = after(candidate.key);
        if (a < 2 || b < 2) continue;
        const prior = association(key);
        if (before(key) && after(key)) {
          // Both forms fit this grammatical context. Require contrasting
          // examples and a cue that consistently favours only one form.
          if (prior || Math.min(a, b, before(key), after(key)) < 3 ||
              !cues.some(cue => count('source', cue) >= 3 &&
                count('source', cue) === count('link', cue, candidate.key) &&
                !count('link', cue, key))) continue;
        } else {
          // Combine smoothed left, right and source counts. This is a
          // conservative ranking heuristic, not a probability of error.
          const score = (a + 1) * (b + 1) * (candidate.link + 1);
          const original = (before(key) + 1) * (after(key) + 1) * (prior + 1);
          if (score < 12 * original) continue;
        }
        if (review) return null;
        review = raw;
      }
    }
    return review;
  }

  // A reset invalidates pending observations, including those from another
  // tab. Do not load stale counts if a write crosses a reset.
  const defaults = { hintModel: [], hintEpoch: '', hintGeneration: '', personalised: false, enabled: true };
  function active(settings) {
    return settings.enabled === true && settings.personalised === true &&
      settings.hintEpoch === settings.hintGeneration ? settings.hintModel : [];
  }

  async function save(local, context, answer, generation) {
    const stored = await local.get(defaults);
    if (!stored.enabled || stored.personalised !== true || generation !== stored.hintGeneration) return;
    const previous = active(stored);
    const next = train(previous, context, answer);
    if (next === previous) return;
    await local.set({ hintModel: next, hintEpoch: generation });
    const latest = await local.get({ hintEpoch: '', hintGeneration: '' });
    if (latest.hintGeneration !== generation && latest.hintEpoch === generation) {
      await local.set({ hintModel: [] });
    }
  }

  const api = Object.freeze({ train, predict, active, save });
  globalThis.RecallHints = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
