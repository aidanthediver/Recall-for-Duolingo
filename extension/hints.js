// A small conditional word model. Counts come only from graded examples.
// A prediction can identify a word to review. It cannot select any tiles.
(() => {
  'use strict';

  const matcher = globalThis.RecallMatch || (typeof module !== 'undefined' && require('./matcher.js'));
  const limit = 4096;

  // Dominant clause, adjective and adposition order, then WALS language
  // code. Adapted from Matthew S. Dryer, WALS Online, eds. Dryer and
  // Haspelmath, features 81A, 87A and 85A. https://wals.info/
  // CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
  // These tendencies can guide which contexts to compare, never grading.
  const profiles = {
    'zh-Hant': ['SVO', 'AN', 'variable', 'mnd'],
    ar: ['VSO', 'NA', 'pre', 'ams'],
    bn: ['SOV', 'unknown', 'unknown', 'ben'],
    ca: ['SVO', 'NA', 'pre', 'ctl'],
    cs: ['SVO', 'AN', 'pre', 'cze'],
    cy: ['VSO', 'NA', 'pre', 'wel'],
    da: ['SVO', 'AN', 'pre', 'dsh'],
    de: ['variable', 'AN', 'pre', 'ger'],
    el: ['variable', 'AN', 'pre', 'grk'],
    en: ['SVO', 'AN', 'pre', 'eng'],
    eo: ['unknown', 'unknown', 'unknown', null],
    es: ['SVO', 'NA', 'pre', 'spa'],
    et: ['SVO', 'AN', 'post', 'est'],
    fi: ['SVO', 'AN', 'post', 'fin'],
    fr: ['SVO', 'NA', 'pre', 'fre'],
    ga: ['VSO', 'NA', 'pre', 'iri'],
    gd: ['VSO', 'NA', 'pre', 'gae'],
    haw: ['VSO', 'NA', 'pre', 'haw'],
    he: ['SVO', 'NA', 'pre', 'heb'],
    hi: ['SOV', 'AN', 'post', 'hin'],
    hr: ['unknown', 'unknown', 'unknown', null],
    hu: ['variable', 'AN', 'post', 'hun'],
    id: ['SVO', 'NA', 'pre', 'ind'],
    is: ['SVO', 'AN', 'pre', 'ice'],
    it: ['SVO', 'NA', 'pre', 'ita'],
    ja: ['SOV', 'AN', 'post', 'jpn'],
    ko: ['SOV', 'AN', 'post', 'kor'],
    lt: ['SVO', 'AN', 'pre', 'lit'],
    lv: ['SVO', 'AN', 'pre', 'lat'],
    mi: ['VSO', 'NA', 'pre', 'mao'],
    ms: ['unknown', 'unknown', 'unknown', 'mly'],
    nb: ['SVO', 'AN', 'pre', 'nor'],
    nl: ['variable', 'AN', 'pre', 'dut'],
    nn: ['unknown', 'unknown', 'unknown', null],
    no: ['SVO', 'AN', 'pre', 'nor'],
    pl: ['SVO', 'AN', 'pre', 'pol'],
    pt: ['SVO', 'NA', 'pre', 'por'],
    ro: ['SVO', 'NA', 'pre', 'rom'],
    ru: ['SVO', 'AN', 'pre', 'rus'],
    sk: ['unknown', 'unknown', 'unknown', null],
    sl: ['SVO', 'AN', 'pre', 'slo'],
    sv: ['SVO', 'AN', 'pre', 'swe'],
    th: ['SVO', 'NA', 'pre', 'tha'],
    tr: ['SOV', 'AN', 'post', 'tur'],
    uk: ['SVO', 'AN', 'pre', 'ukr'],
    vi: ['SVO', 'NA', 'pre', 'vie'],
    zh: ['SVO', 'AN', 'variable', 'mnd']
  };

  function locale(tag) {
    if (!matcher.languageKey(tag)) return '';
    return new Intl.Locale(tag).baseName;
  }

  function profile(tag) {
    const key = matcher.languageKey(tag);
    const [clause, adjective, adposition] = profiles[tag] || profiles[key] || [];
    return { tag, clause, adjective, adposition };
  }

  // Construct ordered pairs on demand. Different writing systems and
  // regional varieties can share descriptive data but never observations.
  function direction(from, to) {
    const a = locale(from), b = locale(to);
    if (!a || !b || a === b) return null;
    const source = profile(a), target = profile(b);
    const known = value => value && value !== 'variable' && value !== 'unknown';
    const changes = ['clause', 'adjective', 'adposition'].filter(name =>
      known(source[name]) && known(target[name]) && source[name] !== target[name]);
    return { source, target, changes, key: a + '/' + b };
  }

  const languages = Object.freeze(Object.keys(profiles));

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
    const counts = new Map();
    if (!Array.isArray(model) || model.length > limit) return counts;
    const invalid = /[^a-f0-9]/;
    for (let i = 0; i < model.length; i++) {
      const row = model[i];
      if (Array.isArray(row) && row.length === 2 && typeof row[0] === 'string' &&
          row[0].length === 16 && !invalid.test(row[0]) &&
          Number.isInteger(row[1]) && row[1] > 0 && row[1] <= 65535) {
        counts.set(row[0], row[1]);
      }
    }
    return counts;
  }

  // Storage changes replace the array. Both predictors can read the same
  // validated index until then. Training always takes a separate copy.
  const indices = new WeakMap();
  function index(model) {
    if (!Array.isArray(model)) return new Map();
    if (!indices.has(model)) indices.set(model, table(model));
    return indices.get(model);
  }

  function sample(context, answer) {
    const { prompt, source, target } = context || {};
    const pair = direction(source, target);
    if (!pair || typeof prompt !== 'string' || typeof answer !== 'string' ||
        prompt.length > 300 || answer.length > 300) return null;
    const read = matcher.wordReader(target);
    const cues = matcher.wordReader(source)(prompt).map(w => w.key);
    const words = read(answer);
    if (!cues.length || cues.length > 20 || words.length < 2 || words.length > 20) return null;
    const prefix = pair.key + '/';
    const id = (...parts) => feature(prefix + parts.join('\u001f'));
    // Preserve source order. A set of isolated words loses who did what
    // to whom. Include both edges and adjacent phrases, even when source
    // and target have the same dominant order.
    const features = new Set(cues);
    const terms = [...features];
    features.add('^ ' + cues[0]);
    features.add(cues.at(-1) + ' $');
    for (let i = 1; i < cues.length; i++) features.add(cues[i - 1] + ' ' + cues[i]);
    if (/[?？؟]/u.test(prompt)) features.add('?');
    return { read, cues: [...features], terms, words, id, pair };
  }

  // Compare recurring word edges without assuming that each edge is
  // a morpheme. A shared ending on just one stem is not productive.
  function edges(word) {
    if (!/^\p{L}+$/u.test(word)) return [];
    const letters = Array.from(word);
    const result = [];
    for (const size of [1, 2, 3]) {
      if (letters.length <= size) continue;
      result.push(['-' + letters.slice(-size).join(''), letters.slice(0, -size).join('')]);
      result.push([letters.slice(0, size).join('') + '-', letters.slice(size).join('')]);
    }
    return result;
  }

  // Keep two short, direction-specific hashes in a single key so we
  // can count stems observed with both endings without storing words.
  const edgeKey = (id, edge) => id('edge', edge).slice(0, 8);
  const stemKey = (id, stem) => id('stem', stem).slice(0, 8);

  function train(model, context, answer, observation) {
    const data = sample(context, answer);
    if (!data && !observation) return model;
    const counts = table(model);
    const learnt = data && record(counts, data);
    if (observation) globalThis.RecallAdaptive.update(counts, observation);
    return learnt || observation ? [...counts].slice(-limit) : model;
  }

  // A link seen as often as its target occurred in every example.
  // Keep only the size of that intersection. At prediction time the
  // existing links tell us whether the new prompt contains all of it.
  function overlap(terms, total, joint) {
    let shared = 0;
    for (const term of terms) if (joint(term) === total) shared++;
    return shared;
  }

  function record(counts, data) {
    const { cues, terms, words, id } = data;
    const example = id('example', ...cues, '/', ...words.map(w => w.key));
    if (counts.has(example)) return false;
    // Each pair contributes at most once per example. Shuffled tiles and
    // distractors never contribute to word order or source associations.
    // Full words retain phrase evidence. For affixes use single source
    // words only, spread over long prompts to include both ends.
    const edgeCues = terms.length <= 8 ? terms :
      Array.from({ length: 8 }, (_, i) => terms[Math.round(i * (terms.length - 1) / 7)]);
    const features = new Set([example, id('total')]);
    for (const cue of cues) features.add(id('source', cue));
    words.forEach(({ key }, i) => {
      const target = id('target', key);
      const hits = counts.get(target);
      if (hits && !features.has(target)) {
        const anchor = id('shared', key);
        const size = overlap(terms, hits, cue => counts.get(id('link', cue, key)));
        counts.delete(anchor);
        counts.set(anchor, size + 1);
      }
      features.add(target);
      features.add(id('pair', words[i - 1]?.key || '^', key));
      features.add(id('pair', key, words[i + 1]?.key || '$'));
      for (const cue of cues) features.add(id('link', cue, key));
      for (const [edge, stem] of edges(key)) {
        features.add(edgeKey(id, edge) + stemKey(id, stem));
        features.add(id('target', edge));
        for (const cue of edgeCues) features.add(id('link', cue, edge));
      }
    });
    for (const key of features) {
      const count = counts.get(key) || 0;
      counts.delete(key);
      counts.set(key, Math.min(65535, count + 1));
    }
    return true;
  }

  function predict(...args) {
    return reviewDraft(...args)?.word || null;
  }

  function reviewDraft(model, context, draft, labels, expired = () => false) {
    if (expired() || !Array.isArray(model) || !model.length || !Array.isArray(labels) || !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string' || !v.trim()) || labels.join(' ').length > 2500) return null;
    const data = sample(context, draft);
    if (!data) return null;
    const { read, cues, terms, words, id, pair } = data;
    if (expired()) return null;
    const counts = index(model);
    const count = (...parts) => counts.get(id(...parts)) || 0;
    const total = count('total');
    if (total < 3 || count('example', ...cues, '/', ...words.map(w => w.key))) return null;

    function sharedStems(edge, other) {
      const first = edgeKey(id, edge), second = edgeKey(id, other);
      let matches = 0;
      for (const key of counts.keys()) {
        if (key.startsWith(first) && counts.has(second + key.slice(8)) && ++matches >= 3) return true;
      }
      return false;
    }

    // Learn a source cue only if the target word occurs more frequently
    // with it than without it. Very common words alone are weak evidence.
    const links = new Map();
    function association(word) {
      if (links.has(word)) return links.get(word);
      const hits = count('target', word);
      if (hits < 2 || hits >= total) {
        links.set(word, 0);
        return 0;
      }
      let support = 0;
      for (const cue of cues) {
        const seen = count('source', cue);
        const joint = count('link', cue, word);
        if (joint < 2 || joint > seen || joint > hits || seen >= total) continue;
        const lift = joint / seen - (hits - joint) / (total - seen);
        if (lift >= 0.5) support = Math.max(support, joint);
      }
      links.set(word, support);
      return support;
    }

    // The draft may already use every tile. Look for a transposed pair
    // only when accepted answers in this direction consistently favour
    // its reverse. Require extra support for variable or unfamiliar orders.
    const options = [];
    for (const label of labels) {
      if (expired()) return null;
      options.push(read(label));
    }
    const unused = options.filter(parts => parts.length === 1).map(parts => parts[0].key);
    for (const { key } of words) {
      const index = unused.indexOf(key);
      if (index >= 0) unused.splice(index, 1);
    }
    let review = null;
    if (matcher.literalBank(draft, labels, context.target)) {
      const threshold = pair.changes.length || cues.includes('?') ? 3 : 4;
      for (let i = 0; i + 1 < words.length; i++) {
        const a = words[i].key, b = words[i + 1].key;
        if (a === b || count('pair', a, b) || count('pair', b, a) < threshold ||
            !(association(a) || association(b))) continue;
        const left = words[i - 1]?.key || '^', right = words[i + 2]?.key || '$';
        if (count('pair', left, b) < threshold && count('pair', a, right) < threshold) continue;
        if (review) return null;
        review = { word: words[i].raw, order: true };
      }
    }

    const choices = [...new Set(unused)];
    const endings = new Map();
    for (const [i, { key, raw }] of words.entries()) {
      if (expired()) return null;
      const currentEdges = edges(key);
      const left = words[i - 1]?.key || '^', right = words[i + 1]?.key || '$';
      const before = word => count('pair', left, word);
      const after = word => count('pair', word, right);
      const candidates = new Map(choices.map(word => [word, raw]));
      // A single bank tile can contain several segments. Compare a
      // differing first segment only when the entire suffix is present.
      for (const option of options) {
        if (option.length < 2 || !option.slice(1).every((w, j) => w.key === words[i + 1 + j]?.key)) continue;
        const text = words.slice(i, i + option.length).map(w => w.raw).join('');
        if (draft.includes(text)) candidates.set(option[0].key, text);
      }
      for (const [alternative, typed] of candidates) {
        if (expired()) return null;
        if (alternative === key) continue;
        const candidate = { key: alternative, link: association(alternative) };
        // Transfer a recurring prefix or suffix only between alternatives
        // sharing a stem, with evidence from several other words.
        if (!endings.has(alternative)) endings.set(alternative, edges(alternative));
        const shift = endings.get(alternative).some(([edge, stem]) =>
          currentEdges.some(([other, base]) => stem === base && other.startsWith('-') === edge.startsWith('-') &&
            association(edge) >= 3 && !association(other) && sharedStems(edge, other)));
        if (shift) {
          if (review) return null;
          review = { word: typed };
          continue;
        }
        if (!candidate.link) continue;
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
        // Shared articles and verbs can correlate with several nouns.
        // Missing a recurring source term is a reason to abstain, never
        // a reason to promote another candidate or change the answer.
        const required = count('shared', candidate.key) - 1;
        if (review || (required > 0 && overlap(terms, count('target', candidate.key),
          cue => count('link', cue, candidate.key)) < required)) return null;
        review = { word: typed };
      }
    }
    return expired() ? null : review;
  }

  // A reset invalidates pending observations, including those from another
  // tab. Do not load stale counts if a write crosses a reset.
  const defaults = {
    hintModel: [], hintEpoch: '', hintGeneration: '', personalised: false, enabled: true, hints: true
  };
  function active(settings) {
    return settings.enabled === true && settings.hints !== false && settings.personalised === true &&
      settings.hintEpoch === settings.hintGeneration ? settings.hintModel : [];
  }

  async function save(local, context, answer, generation, observation) {
    const stored = await local.get({ ...defaults, synonyms: true });
    if (!stored.enabled || stored.hints === false || stored.personalised !== true || generation !== stored.hintGeneration) return;
    const previous = active(stored);
    // A repeated answer can follow a new retry. Apply both signals in a
    // single pass over storage, even when the answer itself is a duplicate.
    const allowed = observation?.approval && stored.synonyms === false ? null : observation;
    const next = train(previous, context, answer, allowed);
    if (next === previous) return;
    await local.set({ hintModel: next, hintEpoch: generation });
    const latest = await local.get({ hintEpoch: '', hintGeneration: '' });
    if (latest.hintGeneration !== generation && latest.hintEpoch === generation) {
      await local.set({ hintModel: [] });
    }
  }

  const api = Object.freeze({ languages, direction, locale, feature, table, index, overlap, limit, train, predict, reviewDraft, active, save });
  globalThis.RecallHints = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
