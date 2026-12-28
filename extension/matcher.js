// Shared by the content script and the dependency-free Node tests.
(() => {
  'use strict';

  // A space is not a reliable word boundary in these scripts. Keep Latin
  // words intact, even where they occur in a sentence with another script.
  const compact = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}ー々]/u;
  const word = /[\p{L}\p{M}\p{N}]/u;
  const punctuation = /\p{P}/u;

  function normalise(value) {
    if (typeof value !== 'string') return '';
    return value.normalize('NFC').replace(/[\u200b\u200e\u200f\ufeff]/gu, '')
      .trim().replace(/\s+/gu, ' ')
      .replace(/[’‘ʼ＇]/gu, "'").replace(/[֊־‐‑﹣－]/gu, '-');
  }

  function lower(text, lang) {
    try {
      return text.toLocaleLowerCase(lang || 'en');
    } catch {
      return text.toLowerCase();
    }
  }

  function tokens(text, relaxed) {
    const parts = [];
    let run = '';
    // Preserve apostrophes and hyphens in contractions, as well as numeric
    // separators. Otherwise, punctuation may be omitted on the second pass.
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (word.test(ch) && !compact.test(ch)) {
        run += ch;
        continue;
      }
      if (run) parts.push(run);
      run = '';
      if (ch === ' ') continue;
      if (relaxed && punctuation.test(ch) && ch !== "'" && ch !== '-') {
        if (!/\p{N}/u.test(chars[i - 1]) || !/\p{N}/u.test(chars[i + 1])) continue;
      }
      parts.push(ch);
    }
    if (run) parts.push(run);
    return parts;
  }

  // Preserve distinctions such as German “Sie” and “sie” whenever possible.
  function* passes(input, labels, lang) {
    const answer = normalise(input);
    if (!answer) return;
    const options = labels.map(normalise);
    const folded = lower(answer, lang);
    const foldedOptions = options.map(s => lower(s, lang));
    for (const relaxed of [false, true]) {
      yield [tokens(answer, relaxed), options.map(s => tokens(s, relaxed))];
      yield [tokens(folded, relaxed), foldedOptions.map(s => tokens(s, relaxed))];
    }
  }

  function exactChoice(input, labels, lang) {
    if (!Array.isArray(labels)) return null;
    for (const [answer, options] of passes(input, labels, lang)) {
      const target = answer.join(' ');
      if (!target) return null;
      const matches = [];
      options.forEach((parts, i) => { if (parts.join(' ') === target) matches.push(i); });
      if (matches.length === 1) return matches;
      if (matches.length) {
        const literal = matches.filter(i => normalise(labels[i]) === normalise(input));
        return literal.length === 1 ? literal : null;
      }
    }
    return null;
  }

  function assemble(answer, options) {
    if (!answer.length) return null;
    // Avoid exploring overlapping phrase paths when no tile can end
    // the answer. This also bounds work for long unfinished drafts.
    if (answer.length > 8 && !options.some(parts => parts.at(-1) === answer.at(-1))) return null;
    // Group interchangeable copies, retaining their original button indices.
    const groups = new Map();
    options.forEach((parts, i) => {
      if (!parts.length || parts.length > answer.length) return;
      const key = parts.join(' ');
      if (!groups.has(key)) groups.set(key, { parts, indices: [], used: 0 });
      groups.get(key).indices.push(i);
    });
    const byFirst = new Map();
    for (const group of groups.values()) {
      const first = group.parts[0];
      if (!byFirst.has(first)) byFirst.set(first, []);
      byFirst.get(first).push(group);
    }
    for (const bucket of byFirst.values()) bucket.sort((a, b) => b.parts.length - a.parts.length);

    const path = [];
    // Bound the cost of pathological banks with many overlapping phrases.
    let budget = 20000;
    function search(pos) {
      if (pos === answer.length) return true;
      for (const group of byFirst.get(answer[pos]) || []) {
        if (--budget < 0) return false;
        if (group.used === group.indices.length) continue;
        if (!group.parts.every((part, j) => part === answer[pos + j])) continue;
        path.push(group.indices[group.used++]);
        if (search(pos + group.parts.length)) return true;
        group.used--;
        path.pop();
      }
      return false;
    }
    return search(0) ? path : null;
  }

  function exactBank(input, labels, lang) {
    if (!Array.isArray(labels) || labels.length > 256) return null;
    for (const [answer, options] of passes(input, labels, lang)) {
      const result = assemble(answer, options);
      if (result) return result;
    }
    return null;
  }

  // Switching modes can carry an unfinished answer. Never use corrections,
  // synonyms, or a partial word to fill a gap in the learner's draft.
  function draftTiles(input, labels, lang) {
    if (typeof input !== 'string' || input.length > 1500 || !Array.isArray(labels) ||
        !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string' || v.length > 500) || labels.join(' ').length > 2500) return [];
    const draft = tokens(restoreHyphens(normalise(input), labels, lang), false);
    const folded = draft.map(part => lower(part, lang));
    if (/^en(?:-|$)/i.test(lang)) {
      const spellings = new Set(labels.map(label => normalise(label).toLowerCase()));
      folded.forEach((part, i) => {
        if (spellings.has(part)) return;
        if (part === 'ok' && spellings.has('okay')) folded[i] = 'okay';
        if (part === 'okay' && spellings.has('ok')) folded[i] = 'ok';
      });
    }
    const groups = new Map();
    labels.forEach((label, i) => {
      const key = normalise(label);
      if (!key) return;
      const parts = tokens(key, false);
      if (!groups.has(key)) groups.set(key, { parts, keys: parts.map(p => lower(p, lang)), indices: [], used: 0 });
      groups.get(key).indices.push(i);
    });
    const options = [...groups.values()].sort((a, b) => b.parts.length - a.parts.length);
    const matches = draft.map((_, pos) => {
      const candidates = options.filter(g => g.keys.every((part, j) => folded[pos + j] === part));
      return candidates.filter(g => g.parts.every((part, j) => draft[pos + j] === part) ||
        !candidates.some(other => other !== g && other.parts.length === g.parts.length));
    });

    // Keep separate tiles together when they form a contraction or a
    // decimal. Dropping a negation could reverse the learner’s meaning.
    const joined = new Set();
    for (let i = 1; i + 1 < draft.length; i++) {
      if ((/^['-]$/.test(draft[i]) && word.test(draft[i - 1]) && word.test(draft[i + 1])) ||
          (/^[.,]$/.test(draft[i]) && /\p{N}$/u.test(draft[i - 1]) && /^\p{N}/u.test(draft[i + 1]))) {
        joined.add(i);
        joined.add(i + 1);
      }
    }

    // Try longer phrases first, but keep the path covering the most tokens
    // if overlapping phrases compete for the same tile.
    const path = [];
    let best = [], score = 0, budget = 20000;
    function search(pos, covered) {
      if (--budget < 0 || covered + draft.length - pos <= score) return;
      if (pos === draft.length) {
        best = path.slice();
        score = covered;
        return;
      }
      for (const group of matches[pos]) {
        if (group.used === group.indices.length) continue;
        path.push(group.indices[group.used++]);
        search(pos + group.parts.length, covered + group.parts.length);
        group.used--;
        path.pop();
      }
      if (joined.has(pos)) return;
      do { pos++; } while (joined.has(pos));
      search(pos, covered);
    }
    search(0, 0);
    return best;
  }

  // Expand and join English auxiliaries in both directions. Retain the
  // apostrophe on names and possessives, and never drop a negative.
  const forms = new Map();
  function pair(a, b) {
    for (const [from, to] of [[a, b], [b, a]]) {
      if (!forms.has(from)) forms.set(from, []);
      forms.get(from).push(to);
    }
  }
  pair("i'm", 'i am');
  pair("let's", 'let us');
  pair("y'all", 'you all');
  pair("shan't", 'shall not');
  for (const [suffix, verb, subjects] of [
    ['re', 'are', 'we you they there what where who how'],
    ['ve', 'have', 'i you we they should could would might must who what where how'],
    ['ll', 'will', 'i you he she it we they there that what where who how when why'],
    ['s', 'is', 'he she it there here that what where who how when why'],
    ['s', 'has', 'he she it there that what where who how'],
    ['d', 'would', 'i you he she it we they there that what where who how when why'],
    ['d', 'had', 'i you he she it we they there that what where who how when why'],
    ['d', 'did', 'what where who how when why']
  ]) {
    for (const subject of subjects.split(' ')) pair(subject + "'" + suffix, subject + ' ' + verb);
  }
  for (const verb of 'is are was were do does did have has had could would should must might need dare may ought'.split(' ')) {
    pair(verb + "n't", verb + ' not');
  }
  pair("won't", 'will not');
  pair("can't", 'can not');
  pair("can't", 'cannot');
  pair('cannot', 'can not');

  for (const subject of 'i you he she it we they'.split(' ')) {
    pair(subject + "'d've", subject + ' would have');
  }
  for (const verb of 'could would should might must'.split(' ')) {
    pair(verb + "n't've", verb + ' not have');
  }
  pair("won't've", 'will not have');
  pair("can't've", 'can not have');

  // Derive every spelling from the contractions themselves. A compound
  // such as wouldn't've can be missing either apostrophe or both.
  const omitted = new Map();
  function registerOmissions(form) {
    const add = spelling => {
      if (!omitted.has(spelling)) omitted.set(spelling, form);
      else if (omitted.get(spelling) !== form) omitted.set(spelling, null);
    };
    add(form.replaceAll("'", ''));
    if (form.indexOf("'") !== form.lastIndexOf("'")) {
      for (const mark of form.matchAll(/'/g)) add(form.slice(0, mark.index) + form.slice(mark.index + 1));
    }
  }
  for (const form of forms.keys()) {
    if (form.includes("'") && !form.includes(' ')) registerOmissions(form);
  }

  const baseVerbs = /^(?:need|feed|breed|bleed|speed|succeed|proceed|exceed|open|listen|happen|threaten|widen|sharpen|strengthen|weaken)$/;
  // Some shortened forms have two readings. A spare auxiliary in the
  // bank is not evidence of intent. Avoid unresolved participles.
  function compatible(short, long, next) {
    if (short === "let's" || !/'[sd]$/.test(short)) return true;
    if (!next) return false;
    // In questions, 'd can also stand for “did”. Let the complete set of
    // choices disambiguate it, declining ties between different readings.
    if (/^(?:how|what|when|where|who|why)'d$/.test(short)) return true;
    const perfect = /^(?:been|got|had|eaten|seen|taken|written|bought|found|gone|lived|studied|worked)$/;
    if (short.endsWith("'s")) {
      if (/^(?:done|gone|left|read|already|just|never|made|lost|broken|known|set|put|cut|run|come|won|given|said)$/.test(next)) return false;
      if (perfect.test(next)) return long.endsWith(' has');
      if (/ed$/.test(next) && !/^(?:red|tired|excited|interested|worried|bored|surprised)$/.test(next)) return false;
      return long.endsWith(' is');
    }
    if (/^(?:read|put|cut|set|let|run|come|hit|cost|hurt|shut|left)$/.test(next)) return false;
    if (baseVerbs.test(next)) return long.endsWith(' would');
    return long.endsWith(' had') === (perfect.test(next) || /(?:ed|en)$/.test(next) || next === 'better');
  }

  // These nouns also have a plural without a suffix. A bare form can be
  // singular, so only add the suffix when the surrounding phrase is plural.
  const optionalPlural = new Set(['grapefruit', 'kiwifruit', 'shrimp']);

  function pluralVariant(words, i) {
    const raw = words[i][0];
    const base = raw.toLowerCase().replace(/s$/, '');
    if (!optionalPlural.has(base)) return null;
    const before = words[i - 1]?.[0].toLowerCase() || '';
    const after = words[i + 1]?.[0].toLowerCase() || '';
    if (/^(?:a|an|one|1|this|that|each|every|single)$/.test(before) ||
        /^(?:is|was|has|does)$/.test(after)) return null;
    if (raw.length > base.length) return raw.slice(0, -1);
    const plural = /^(?:these|those|many|several|both|few|two|three|four|five|six|seven|eight|nine|ten|[2-9]|[1-9]\d+)$/.test(before) ||
      /^(?:are|were)$/.test(after) ||
      (/^(?:or|and)$/.test(before) && /[^s]s$/i.test(words[i - 2]?.[0] || ''));
    return plural ? raw + 's' : null;
  }

  function* variants(text, english, expand, settings) {
    const words = [...text.matchAll(/[\p{L}\p{M}\p{N}'-]+/gu)];
    for (let i = 0; i < words.length; i++) {
      const { index, 0: raw } = words[i];
      const word = raw.toLowerCase();
      if (english && (word === 'ok' || word === 'okay')) {
        const spelling = word === 'okay' ? 'OK' : /^[A-Z]/.test(raw) ? 'Okay' : 'okay';
        yield [text.slice(0, index) + spelling + text.slice(index + raw.length), expand];
      }
      const variant = settings.grammar !== false && pluralVariant(words, i);
      if (variant) yield [text.slice(0, index) + variant + text.slice(index + raw.length), expand];
      if (settings.synonyms !== false && !index && /^(?:oh|ah)$/.test(word) && words.length >= 3 &&
          /^[,!.…\s]+$/u.test(text.slice(raw.length, words[1].index))) {
        const replacement = word === 'oh' ? 'ah' : 'oh';
        yield [(/^[A-Z]/.test(raw) ? replacement[0].toUpperCase() + 'h' : replacement) + text.slice(raw.length), expand];
      }
      if (settings.contractions === false) continue;
      for (const n of [1, 2]) {
        if (n === 2 && words[i + 1]?.index !== index + raw.length + 1) continue;
        const last = words[i + n - 1];
        const end = last.index + last[0].length;
        const from = text.slice(index, end).toLowerCase();
        const restored = english && n === 1 && omitted.get(from);
        const key = restored || from;
        const expansions = forms.get(key) || [];
        if (restored) {
          yield [text.slice(0, index) + restored + text.slice(end), expand];
          // Prefer the contracted tile. On the next pass the surrounding
          // words decide whether “there’s” means “there is” or “there has”.
          if (expansions.length > 1) continue;
        }
        for (let to of expansions) {
          // Expand first. Re-expanding a generated “where’d” could turn
          // an explicit “where did” into “where would”.
          if (!expand && key.includes("'")) continue;
          const [short, long] = key.includes("'") ? [key, to] : [to, key];
          if (!compatible(short, long, words[i + n]?.[0].toLowerCase())) continue;
          if (/^[A-Z]/.test(raw)) to = to[0].toUpperCase() + to.slice(1);
          yield [text.slice(0, index) + to + text.slice(end), expand && !to.includes("'")];
        }
      }
    }
  }

  // Match an isolated noun phrase, optionally followed by a short confirmation
  // or polite ending. The bank must supply everything after the article.
  const quantity = /\b(?:zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|dozen|half|quarter|pair|double|single|only|exactly|more|less|each|another|other|none|neither|no|not|never)\b|\p{N}/iu;
  const nonNoun = /^(?:a|an|the|one|any|some|all|both|of|and|or|by|in|to|for|from|with|at|on|i|you|he|she|it|we|they|this|that|there|first|second|third|minute|hour|day|week|month|year|time|metre|kilometre|litre|gram|kilogram|mile|pound)$/i;
  function articleMatch(text, labels, lang) {
    const phrase = /^(one|an?) ([\p{L}\p{M}]+)((?:(?: ?, ?| )(?:right|correct|ok(?:ay)?|please|thanks|thank you))?[.!?…]*)$/iu.exec(text);
    if (!phrase || quantity.test(text) || quantity.test(labels.join(' '))) return null;
    const [, article, noun, end] = phrase;
    if (nonNoun.test(noun) || /[^s]s$/i.test(noun)) return null;
    let result = null;
    for (const replacement of ['a', 'an', 'one']) {
      if (replacement === article.toLowerCase()) continue;
      const wording = replacement + ' ' + noun + end;
      const indices = exactBank(wording, labels, lang);
      if (!indices) continue;
      if (result) return null;
      result = { wording, indices };
    }
    return result;
  }

  const terms = /[\p{L}\p{M}\p{N}'-]+/gu;
  const compactBoundary = new RegExp('(?=' + compact.source + ')|(?<=' + compact.source + ')', 'u');

  // These spellings can change the meaning, even if only one is on offer.
  const distinctHyphens = {
    en: /^(?:co-ops?|re-(?:sign|cover|form|present|mark|count|dress)(?:s|ed|ing)?|re-(?:leas|creat)(?:es?|ed|ing|ion))$/,
    fr: /^peut-être$/
  };

  // Only a hyphen supplied by the tile can become a space or disappear.
  // Walk the parts once, without generating every possible spelling.
  function compoundEnd(parts, text, start) {
    let pos = start;
    for (const part of parts) {
      if (pos !== start && (text[pos] === '-' || text[pos] === ' ')) pos++;
      if (!text.startsWith(part, pos)) return -1;
      pos += part.length;
    }
    return pos;
  }

  function restoreHyphens(text, labels, lang, bank = true) {
    if (!labels.some(label => /[-֊־‐‑﹣－]/u.test(label))) return text;
    const code = languageKey(lang);
    if (!code) return text;
    const available = new Set(labels.map(label => lower(normalise(label), lang)));
    const compounds = new Map();
    for (const tile of available) {
      for (const word of tile.match(terms) || []) {
        if (!word.includes('-') || distinctHyphens[code]?.test(word)) continue;
        // Keep signs, numeric ranges, and standalone punctuation intact.
        if (/\p{N}-\p{N}/u.test(word) || !/\p{L}/u.test(word)) continue;
        const parts = word.split('-');
        if (parts.every(part => /^[\p{L}\p{N}][\p{L}\p{M}\p{N}']*$/u.test(part))) compounds.set(word, parts);
      }
    }
    if (!compounds.size) return text;

    // Track original offsets, since folding case can change a word’s length.
    // Compact scripts can run directly into the next word without a space.
    const boundaries = new Map();
    let shift = 0;
    const folded = text.replace(terms, (raw, index) => {
      boundaries.set(index + shift, index);
      return raw.split(compactBoundary).map(part => {
        const key = lower(part, lang);
        index += part.length;
        shift += key.length - part.length;
        boundaries.set(index + shift, index);
        return key;
      }).join('');
    });

    let result = '', start = 0;
    for (const [pos, index] of boundaries) {
      if (index < start) continue;
      let match;
      for (const [tile, parts] of compounds) {
        const end = compoundEnd(parts, folded, pos);
        if (!boundaries.has(end)) continue;
        const typed = folded.slice(pos, end);
        if (typed === tile || available.has(typed)) continue;
        if (bank && typed.split(' ').every(part => available.has(part))) continue;
        // Different hyphen placements can produce the same spelling.
        if (match) {
          match = null;
          break;
        }
        match = { tile, end: boundaries.get(end) };
      }
      if (!match) continue;
      result += text.slice(start, index) + match.tile;
      start = match.end;
    }
    return result + text.slice(start);
  }

  // An exact literal answer always wins. Use the supplied spellings to
  // handle several omissions together without growing the variant search.
  function restoreSpelling(text, labels, lang, exact) {
    const english = /^en(?:-|$)/i.test(lang);
    const available = new Set(lower(normalise(labels.join(' ')), lang).match(terms));
    const spellings = new Map();
    for (const word of available) {
      if (!/^\p{L}[\p{L}\p{M}]*(?:'[\p{L}\p{M}]+)+$/u.test(word)) continue;
      const bare = word.replaceAll("'", '');
      // Avoid treating ordinary possessives as contractions. Never use
      // English expansions to interpret an exercise in a different language.
      if (english && word.endsWith("'s") && !forms.has(word)) continue;
      if (!english && omitted.has(bare)) continue;
      spellings.set(bare, spellings.has(bare) ? null : word);
    }
    const restored = text.replace(terms, raw => {
      const word = lower(raw, lang);
      if (available.has(word)) return raw;
      if (spellings.has(word)) return spellings.get(word) || raw;
      return (english && omitted.get(word)) || raw;
    });
    if (restored === text) return null;
    const direct = exact(restored, labels, lang);
    if (direct) return { wording: restored, indices: direct };
    if (!english) return null;

    const words = lower(restored, lang).match(terms) || [];
    let index = 0;
    const wording = restored.replace(terms, raw => {
      const word = words[index++];
      if (!word.includes("'") || available.has(word) || !forms.has(word)) return raw;
      const readings = forms.get(word).filter(full => compatible(word, full, words[index]) &&
        full.split(' ').every(part => available.has(part)));
      return readings.length === 1 ? readings[0] : raw;
    });
    if (wording === restored) return null;
    const indices = exact(wording, labels, lang);
    return indices ? { wording, indices } : null;
  }

  // Try the smallest number of changes first. Require a complete match,
  // using only available tiles. Bound combinations for long answers.
  function equivalent(input, labels, lang, exact, settings) {
    if (typeof input !== 'string' || input.length > 500 || !Array.isArray(labels) ||
        !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string') || labels.join(' ').length > 2500) return null;
    if (lang && !languageKey(lang)) return null;
    const original = normalise(input);
    const draft = restoreHyphens(original, labels, lang, exact === exactBank);
    if (draft !== original) {
      const indices = exact(draft, labels, lang);
      if (indices) return { wording: draft, indices };
    }
    const contractions = settings.contractions !== false;
    if (lang && !/^en(?:-|$)/i.test(lang)) return contractions ? restoreSpelling(draft, labels, lang, exact) : null;
    const tidy = !contractions ? draft : draft.replace(/^'(.+)'([.?!]?)$/, '$1$2')
      .replace(/([a-z])[`´′‛](?=(?:m|ll|d|re|s|ve|t)\b)/gi, "$1'")
      .replace(/([a-z])\s*'\s*(m|ll|d|re|s|ve|t)\b/gi, "$1'$2");
    const seen = new Set([tidy]);
    let level = [[tidy, true]];
    if (tidy !== draft) {
      const indices = exact(tidy, labels, lang);
      if (indices) return { wording: tidy, indices };
    }
    if (lang && contractions) {
      const spelling = restoreSpelling(tidy, labels, lang, exact);
      if (spelling) return spelling;
    }
    if (settings.grammar !== false && exact === exactBank) {
      const article = articleMatch(tidy, labels, lang);
      if (article) return article;
    }
    for (let depth = 0; depth < 4 && level.length; depth++) {
      let result = null;
      const next = [];
      for (const [value, expand] of level) {
        for (const [wording, canExpand] of variants(value, !!lang, expand, settings)) {
          if (seen.has(wording)) continue;
          if (seen.size >= 32) return null;
          seen.add(wording);
          next.push([wording, canExpand]);
          const indices = exact(wording, labels, lang);
          if (!indices) continue;
          if (result && result.indices.join() !== indices.join()) return null;
          result = { wording, indices };
        }
      }
      if (result) return result;
      level = next;
    }
    return null;
  }

  function matchBank(input, labels, lang, settings = {}) {
    return exactBank(input, labels, lang) || equivalent(input, labels, lang, exactBank, settings)?.indices || null;
  }

  function matchChoice(input, labels, lang, settings = {}) {
    return exactChoice(input, labels, lang) || equivalent(input, labels, lang, exactChoice, settings)?.indices || null;
  }

  // A location adjunct is distinct from a verb's object. For example,
  // looking in a box and looking at a box are different actions.
  const locationPredicate = /^(?:study|studies|studied|studying|work|live|stay|meet|play|learn|eat|wait|train|practise|practice|sleep|sit|teach|read|volunteer|shop|dance|sing|am|is|are|was|were|met|taught|ate|sat|slept)(?:s|ed|ing)?$/i;

  // Only change grammatical form. Never fill a content word from the bank.
  function* grammarEdits(text, vocabulary) {
    const words = [...text.matchAll(/[\p{L}\p{M}\p{N}'-]+/gu)];
    for (let i = 0; i < words.length; i++) {
      const [raw] = words[i];
      const { index } = words[i];
      const word = raw.toLowerCase();
      const next = words[i + 1]?.[0].toLowerCase();
      const adjacent = words[i + 1]?.index === index + raw.length + 1 && text[index + raw.length] === ' ';
      let replacement;
      // A preposition must introduce a noun phrase, with context on both sides.
      if ((word === 'in' || word === 'at') && i >= 2 && adjacent && words[i + 2] &&
          words.slice(0, i).some(([w]) => locationPredicate.test(w)) &&
          words[i + 2].index === words[i + 1].index + next.length + 1 &&
          /^(?:a|an|the|my|your|his|her|our|their|this|that)$/.test(next)) {
        replacement = word === 'in' ? 'at' : 'in';
        if (!vocabulary.has(replacement)) continue;
      } else continue;
      if (/^[A-Z]/.test(raw)) replacement = replacement[0].toUpperCase() + replacement.slice(1);
      yield text.slice(0, index) + replacement + text.slice(index + raw.length);
    }
  }

  // A question can use declarative word order in speech. Only add or remove
  // present-tense "do" where the subject and verb can both stay unchanged.
  function questionForm(text, vocabulary) {
    const match = /^(do )?(i|you|we|they) ([a-z]+)(?= |[?!.]?$)/i.exec(text);
    if (!match || !!match[1] === vocabulary.has('do')) return null;
    const verb = match[3].toLowerCase();
    if (/^(?:am|are|is|was|were|be|been|do|did|does|have|had|can|could|may|might|must|shall|should|will|would|not|never)$/.test(verb) ||
        /^(?:ate|bought|brought|came|drank|felt|found|gave|got|knew|left|made|met|ran|said|saw|sent|spoke|took|went|wrote)$/.test(verb) ||
        (/(?:ed|ing|s)$/.test(verb) && !baseVerbs.test(verb))) return null;
    const subject = match[2].toLowerCase();
    const first = subject === 'i' ? 'I' : subject;
    const start = match[1] ? first[0].toUpperCase() + first.slice(1) : 'Do ' + first;
    return (start + text.slice((match[1] || '').length + subject.length)).replace(/[.!?]?$/, '?');
  }

  function suggestBank(input, labels, lang, question = false, settings = {}) {
    if ((lang && !/^en(?:-[a-z\d]{1,8})*$/i.test(lang)) || typeof input !== 'string' || input.length > 500 ||
        !Array.isArray(labels) || !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string' || v.length > 500 || !v.trim())) return null;
    const text = normalise(input);
    const bank = labels.join(' ');
    if (!text || bank.length > 2500) return null;
    const vocabulary = new Set(normalise(bank).toLowerCase().match(/[\p{L}\p{M}\p{N}'-]+/gu));
    const interrogative = settings.grammar !== false && (question || text.endsWith('?'))
      ? questionForm(text, vocabulary) : null;
    // Prefer the full question when "do" would otherwise be left unused.
    if (interrogative && matchBank(interrogative, labels, lang, settings)) return interrogative;
    if (exactBank(text, labels, lang)) return null;
    const alternative = equivalent(text, labels, lang, exactBank, settings);
    if (alternative) return alternative.wording;
    if (settings.grammar === false) return null;
    let budget = 12;
    for (const form of interrogative ? [interrogative, text] : [text]) {
      let suggestion = null;
      for (const edit of grammarEdits(form, vocabulary)) {
        if (--budget < 0) return null;
        if (!matchBank(edit, labels, lang, settings)) continue;
        if (suggestion && suggestion !== edit) return null;
        suggestion = edit;
      }
      if (suggestion) return suggestion;
    }
    return null;
  }

  // Number is a correction, not an equivalence. Single words lack syntactic
  // context, so keep a small count-noun vocabulary to avoid conjugating verbs.
  const englishNouns = new Set((
    'apple orange banana lemon mandarin pear cherry strawberry berry peach grape tomato potato cucumber carrot ' +
    'onion vegetable sandwich egg biscuit cookie cake pizza burger bottle cup glass plate spoon fork ' +
    'cat dog rabbit bird cow horse animal elephant lion tiger duck bear monkey chicken turtle butterfly ' +
    'boy girl baby friend mother father brother sister uncle aunt son daughter parent student teacher doctor ' +
    'family name class lesson school day week month year hour minute word letter sentence question answer ' +
    'library book pen pencil desk bag box key watch toy shoe shirt dress hat jacket car bus train bicycle boat ' +
    'city country village street house room kitchen table chair window door garden tree flower shop market ' +
    'restaurant hotel museum beach church park colour color language picture photo game computer phone'
  ).split(' '));
  const englishIrregular = new Map(Object.entries({
    child: 'children', person: 'people', man: 'men', woman: 'women', mouse: 'mice', goose: 'geese',
    tooth: 'teeth', foot: 'feet', knife: 'knives', wife: 'wives', life: 'lives', leaf: 'leaves',
    wolf: 'wolves', shelf: 'shelves', tomato: 'tomatoes', potato: 'potatoes', hero: 'heroes'
  }));
  const irregularPlurals = new Set(englishIrregular.values());
  const italianNouns = new Set((
    'mela pera banana fragola patata carota cipolla verdura pizza tazza bottiglia forchetta cucchiaio finestra porta biblioteca ' +
    'casa scuola ragazza bambina donna sorella famiglia amica sedia lezione chiave madre notte frase stazione ' +
    'pomodoro pompelmo mandarino cetriolo limone panino piatto bicchiere figlio fratello padre ragazzo bambino ' +
    'gatto cane cavallo uccello animale libro tavolo albero fiore mercato negozio ristorante treno giorno anno ' +
    'studente insegnante dottore amico giardino penna quaderno parola domanda risposta macchina'
  ).split(' '));
  const italianIrregular = new Map(Object.entries({
    uomo: 'uomini', uovo: 'uova', arancia: 'arance', amica: 'amiche', mano: 'mani'
  }));

  function pluralOf(noun, italian, determiner) {
    if (italian) {
      if (italianIrregular.has(noun)) return italianIrregular.get(noun);
      if (!italianNouns.has(noun)) return null;
      return noun.endsWith('a') ? noun.slice(0, -1) + 'e' : noun.replace(/(?:io|[oe])$/, 'i');
    }
    if (englishIrregular.has(noun)) return englishIrregular.get(noun);
    if (!englishNouns.has(noun)) {
      // A determiner gives stronger evidence than a bare suffix alone.
      if (!determiner || !/^[a-z]{4,30}$/.test(noun) || optionalPlural.has(noun) || irregularPlurals.has(noun) ||
          /(?:s|ing|ed|en|f|fe|o)$/.test(noun) || /^(?:fish|deer|sheep|rice|milk|water|bread|fruit|good|best|most|least)$/.test(noun)) return null;
    }
    if (/[^aeiou]y$/.test(noun)) return noun.slice(0, -1) + 'ies';
    return noun + (/(?:[sxz]|ch|sh)$/.test(noun) ? 'es' : 's');
  }

  // A final “s” alone is unreliable (news, glass). Reuse the count nouns
  // and their irregular forms, and change only the existential verb.
  const plurals = new Set([...englishNouns].map(noun => pluralOf(noun, false, false)));
  for (const plural of irregularPlurals) plurals.add(plural);
  const replies = ['sure', 'certainly', 'of course'];
  const pluralStart = /^(?:the|some|many|several|few|both|two|three|four|five|six|seven|eight|nine|ten|[2-9]|[1-9]\d+) /i;

  function needsPluralVerb(body) {
    if (!/^there(?:'s| is) /i.test(body)) return false;
    const subject = body.replace(/^there(?:'s| is) /i, '').replace(pluralStart, '');
    const noun = /^([a-z]+)(?=[.!…]*$| (?:here|there|now|in|at|on|for|and|or)\b)/i.exec(subject);
    return !!noun && plurals.has(noun[1].toLowerCase());
  }

  function phraseMatch(input, labels, lang, settings = {}) {
    if (!/^en(?:-[a-z\d]{1,8})*$/i.test(lang || '') || typeof input !== 'string' || input.length > 500 ||
        !Array.isArray(labels) || !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string' || !v.trim()) || labels.join(' ').length > 2500) return null;
    const text = normalise(input);
    // Without a comma, require a clear subject. “Sure enough” and “sure
    // of it” are not replies that can be replaced by “of course”.
    const opening = /^(sure|certainly|of course)(?:([,!] ?| )(.+)|[.!…]*)$/i.exec(text);
    const contractions = settings.contractions !== false;
    const original = opening ? opening[3] || '' : text;
    const body = contractions ? original.replace(/^theres(?= )/i, "there's") : original;
    if (opening && /^(?:not|never|of|about|enough|thing|to)\b/i.test(body)) return null;
    if (opening?.[2] === ' ' && !pluralStart.test(body) &&
        !/^(?:there|i|you|he|she|it|we|they|this|that)\b/i.test(body)) return null;

    const agreement = settings.grammar !== false && (contractions || /^there is /i.test(body)) &&
      needsPluralVerb(body);
    if (!opening && !agreement) return null;
    const rest = agreement ? body.replace(/^there(?:'s| is)/i, 'there are') : body;
    const prefix = opening?.[1].toLowerCase();
    const indices = matchBank(prefix ? prefix + ' ' + rest : rest, labels, lang, settings);
    if (indices) return agreement ? { indices, agreement } : null;
    if (!prefix || settings.synonyms === false) return null;
    let result = null;
    for (const reply of replies) {
      if (reply === prefix) continue;
      const alternative = matchBank(reply + ' ' + rest, labels, lang, settings);
      if (!alternative) continue;
      if (result) return null;
      result = { indices: alternative, agreement };
    }
    return result;
  }

  function numberMatch(input, labels, lang, bank) {
    if (!/^(?:en|it)(?:-[a-z\d]{1,8})*$/i.test(lang || '') ||
        typeof input !== 'string' || input.length > 500 || !Array.isArray(labels) ||
        !labels.length || labels.length > 100 || labels.some(v => typeof v !== 'string' || !v.trim() || v.length > 500) ||
        labels.join(' ').length > 2500) return null;
    const text = normalise(input);
    const italian = /^it\b/i.test(lang);
    const counted = italian
      ? /\p{N}|\b(?:uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|molti|molte|non)\b/iu.test(text)
      : quantity.test(text) || /\b(?:one|many|several|all|both|few|much|some|any)\b/i.test(text);
    if (!text || counted) return null;
    // A tied choice is not permission to switch to the opposite number.
    if (bank ? exactBank(text, labels, lang) : labels.some(v => exactChoice(text, [v], lang))) return null;
    const exact = bank ? exactBank : exactChoice;
    const pattern = /[\p{L}\p{M}\p{N}'-]+/gu;
    const words = [...text.matchAll(pattern)];
    const options = new Set(normalise(labels.join(' ')).match(pattern) || []);
    let result = null;
    let budget = 12;
    for (let i = 0; i < words.length; i++) {
      const { index, 0: from } = words[i];
      const before = words[i - 1]?.[0].toLowerCase() || '';
      const after = words[i + 1]?.[0].toLowerCase() || '';
      const determiner = /^(?:the|my|our|your|his|her|their|its|a|an|this|that|these|those)$/.test(before);
      if (italian) {
        if (before && !/^(?:il|lo|la|i|gli|le|un|una|uno|di|con|e|o|ho|hai|voglio|compro|mangio)$/.test(before)) continue;
        if (after && !/^(?:e|o|qui|lì|per|in|con|di)$/.test(after)) continue;
      } else {
        if (before && !determiner && !/^(?:and|or|of|with|need|want|have|like|buy|eat|see|prefer|love)$/.test(before)) continue;
        if (after && !/^(?:and|or|please|here|there|today|now|for|in|at|on|with|of)$/.test(after)) continue;
      }
      const word = from.toLowerCase();
      const plural = pluralOf(word, italian, determiner);
      for (const to of options) {
        const target = to.toLowerCase();
        const fromPlural = pluralOf(target, italian, determiner) === word;
        if (word === target || (!fromPlural && plural !== target)) continue;
        const singularOnly = italian ? /^(?:il|lo|la|un|una|uno)$/ : /^(?:a|an|this|that)$/;
        const pluralOnly = italian ? /^(?:i|gli|le)$/ : /^(?:these|those)$/;
        if ((fromPlural ? pluralOnly : singularOnly).test(before)) continue;
        if (--budget < 0) return null;
        const candidate = text.slice(0, index) + to + text.slice(index + from.length);
        const indices = exact(candidate, labels, lang);
        if (!indices) continue;
        if (!bank && labels.filter(v => exactChoice(candidate, [v], lang)).length !== 1) return null;
        if (result) return null;
        result = { indices, from, to, fromPlural };
      }
    }
    return result;
  }

  const italianForms = new Set([...italianNouns, ...italianIrregular.keys()]
    .flatMap(noun => [noun, pluralOf(noun, true, false)]));

  // A possible split alone is weak evidence: “nowhere” and “now here”
  // use the same letters. Require a familiar grammatical boundary too.
  const conjunctions = { en: 'and or', it: 'e o', es: 'y o', fr: 'et ou', pt: 'e ou', de: 'und oder', nl: 'en of' };
  function clearBoundary(left, right, lang, known) {
    const code = languageKey(lang);
    const joins = conjunctions[code]?.split(' ');
    if (!joins) return false;
    const determiners = articles[code].split(' ');
    if (joins.includes(left) && (determiners.includes(right) || known(right))) return true;
    if (known(left) && joins.includes(right)) return true;
    if (determiners.includes(left) && known(right)) return true;
    if (code !== 'en') return false;
    return /^(?:i am|do you|of course)$/.test(left + ' ' + right) ||
      (/^(?:have|need|want|like)$/.test(left) && determiners.includes(right));
  }

  // Duplicated keystrokes at word boundaries and triple letters are strong
  // signals. Internal doubles and swaps can form real words (dessert/desert,
  // quiet/quite), so only try those edits for recognised vocabulary.
  function typoMatch(input, labels, lang, bank) {
    if (typeof input !== 'string' || input.length > 500 || !Array.isArray(labels) ||
        !labels.length || labels.length > 100 || labels.some(v => typeof v !== 'string' || !v.trim()) ||
        labels.join(' ').length > 2500) return null;
    const text = normalise(input);
    const pattern = /[\p{L}\p{M}\p{N}'-]+/gu;
    const choices = new Set(lower(normalise(labels.join(' ')), lang).match(pattern));
    const words = [...text.matchAll(pattern)];
    const missing = words.filter(([w]) => !choices.has(lower(w, lang)));
    if (missing.length !== 1) return null;
    const { index, 0: from } = missing[0];
    const word = lower(from, lang);
    const code = languageKey(lang);
    const nouns = lexicon(code)?.forms;
    const descriptions = descriptorTable(replyProfile(lang))?.forms;
    const known = w => nouns?.has(w) || descriptions?.has(w) ||
      (code === 'en' && (englishNouns.has(w) || plurals.has(w))) || (code === 'it' && italianForms.has(w));
    if (!/^[\p{L}\p{M}]{3,40}$/u.test(word) || compact.test(word) || known(word)) return null;
    // Do not detach a vowel sign or combining mark from its letter.
    const letters = /\p{M}/u.test(word) && typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter(code || undefined).segment(word), part => part.segment)
      : Array.from(word);
    const candidates = new Set();
    let split;
    for (let i = 1; i < letters.length; i++) {
      const left = letters.slice(0, i - 1).join('');
      const right = letters.slice(i + 1).join('');
      const a = letters[i - 1], b = letters[i];
      if (words.length > 1 && choices.has(left + a) && choices.has(b + right)) {
        if (split) return null;
        split = [left + a, b + right];
      }
      if (letters.length < 5 && !(letters.length === 4 && descriptions?.has(left + b + a + right))) continue;
      if (a === b) {
        const to = left + a + right;
        if (!left || !right || a === letters[i - 2] || known(to)) candidates.add(to);
      } else if (left && known(left + b + a + right)) {
        candidates.add(left + b + a + right);
      }
    }
    if (split && clearBoundary(split[0], split[1], lang, known)) candidates.add(split.join(' '));
    let result = null;
    for (const to of candidates) {
      if ((!to.includes(' ') && !choices.has(to)) || /\p{N}/u.test(to) ||
          (code === 'en' && (quantity.test(to) || nonNoun.test(to) ||
            /^(?:cannot|without|nobody|nothing)$/.test(to))) ||
          (code === 'it' && to === 'senza') || modifiers.get(code)?.has(to)) continue;
      const candidate = text.slice(0, index) + to + text.slice(index + from.length);
      const indices = bank ? exactBank(candidate, labels, lang) : exactChoice(candidate, labels, lang);
      if (!indices) continue;
      if (result || (!bank && labels.filter(v => exactChoice(candidate, [v], lang)).length !== 1)) return null;
      result = { indices, from, to };
    }
    // Some doubled endings belong to real words (discuss, escapee).
    // Reject these after checking for ties so ambiguity stays unresolved.
    if (result && /(?:ss|ee)$/.test(word) && !/(?:sss|eee)$/.test(word) &&
        result.to === word.slice(0, -1) && !known(result.to)) return null;
    return result;
  }

  // Use the same concept identifiers in every direction. Build lookup maps
  // only when strict practice first needs them. Never keep a user's draft.
  const vocabulary = globalThis.RecallVocabulary ||
    (typeof module !== 'undefined' && require('./vocabulary.js'));
  const lexicons = new Map();
  const articles = {
    en: 'a an the', it: 'un uno una il lo la i gli le l', es: 'un una unos unas el la los las',
    fr: 'un une des le la les l', de: 'ein eine einen der die das den', pt: 'um uma o a os as',
    nl: 'de het een', sv: 'en ett', da: 'en et', no: 'en ei et', el: 'ο η το οι τα ένα ένας μία μια',
    hu: 'a az egy', ga: 'an na', cy: 'y yr', tr: 'bir', hi: 'एक', ro: 'o un'
  };

  // Quantity and negation exercises need their own grading. Only try full
  // sentences where these common cues are recognised in both languages.
  const modifiers = new Map(Object.entries({
    en: 'no not never neither none any some one two three four five six seven eight nine ten',
    it: 'non mai nessuno nessuna nessun uno due tre quattro cinque sei sette otto nove dieci',
    es: 'no nunca ningún ninguna ninguno uno dos tres cuatro cinco seis siete ocho nueve diez',
    fr: 'pas jamais aucun aucune ni sans deux trois quatre cinq six sept huit neuf dix',
    de: 'nein nicht kein keine keinen nie ohne eins zwei drei vier fünf sechs sieben acht neun zehn',
    pt: 'não nunca nenhum nenhuma sem dois duas três quatro cinco seis sete oito nove dez',
    nl: 'geen niet nooit zonder één twee drie vier vijf zes zeven acht negen tien'
  }).map(([code, list]) => [code, new Set(list.split(' '))]));

  function uncertainSentence(reading) {
    const terms = modifiers.get(reading.code);
    return !terms || reading.words.some(w => terms.has(w));
  }

  function languageKey(tag) {
    if (typeof tag !== 'string' || !/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/i.test(tag)) return '';
    try {
      const locale = new Intl.Locale(tag);
      if (!locale.language || ['mul', 'zxx', 'mis'].includes(locale.language)) return '';
      if (locale.language === 'nb') return 'no';
      if (locale.language === 'zh' && (locale.script === 'Hant' ||
          (!locale.script && ['TW', 'HK', 'MO'].includes(locale.region)))) return 'zh-Hant';
      return locale.language;
    } catch {
      return '';
    }
  }

  // Keep the learner's spelling for display. A segmenter can separate
  // words even when the writing system does not use spaces between them.
  const readers = new Map();
  function wordReader(lang) {
    if (readers.has(lang)) return readers.get(lang);
    const tag = languageKey(lang) ? lang : undefined;
    const segmenter = typeof Intl.Segmenter === 'function' &&
      new Intl.Segmenter(tag, { granularity: 'word' });
    const read = text => {
      const words = [];
      const push = (raw, index) => words.push({ raw, key: lower(normalise(raw), tag), index });
      if (segmenter) {
        for (const part of segmenter.segment(text)) if (part.isWordLike) push(part.segment, part.index);
      } else {
        for (const part of text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’ʼ-][\p{L}\p{M}\p{N}]+)*/gu)) push(part[0], part.index);
      }
      return words;
    };
    // Cache only language-specific segmenters, never lesson text.
    if (tag) {
      if (readers.size >= 8) readers.delete(readers.keys().next().value);
      readers.set(tag, read);
    }
    return read;
  }

  // Only point to a word in the draft. A tile that would fit in its
  // place is not necessarily the answer the exercise is looking for.
  function reviewWord(input, labels, lang, bank) {
    if (typeof input !== 'string' || input.length > 500 || !Array.isArray(labels) ||
        !labels.length || labels.length > 100 || labels.some(v => typeof v !== 'string' || !v.trim()) ||
        labels.join(' ').length > 2500) return null;
    const read = wordReader(lang);
    const draft = read(input);
    const options = labels.map(label => read(label).map(w => w.key));
    const suspects = new Set();
    if (!bank) {
      // Compare whole choices independently. Equally close alternatives
      // must agree on the position, even if the substitutions differ.
      for (const words of options) {
        if (words.length !== draft.length) continue;
        const difference = draft.flatMap((w, i) => w.key === words[i] ? [] : [i]);
        if (difference.length === 0) return null;
        if (difference.length === 1) suspects.add(difference[0]);
      }
    } else {
      const available = new Set(options.flat());
      const english = languageKey(lang) === 'en';
      const parts = new Set();
      if (english) {
        for (const key of available) {
          if (!key.includes("'")) continue;
          for (const full of forms.get(key) || []) {
            for (const part of full.split(' ')) parts.add(part);
          }
        }
      }
      const bare = new Set([...available].filter(w => w.includes("'")).map(w => w.replaceAll("'", '')));
      draft.forEach(({ key }, i) => {
        if (available.has(key) || parts.has(key) || bare.has(key)) return;
        const short = english && (omitted.get(key) || key);
        if (short && forms.get(short)?.some(full => full.split(' ').every(w => available.has(w)))) return;
        suspects.add(i);
      });
    }
    const [index] = suspects;
    return suspects.size === 1 ? draft[index].raw : null;
  }

  // A dictionary gloss alone cannot distinguish a hat from a spending cap.
  // Check both sentences before considering a single vocabulary substitution.
  // Masculine singular and plural, then feminine singular and plural.
  const colours = [
    ['rosso', 'rossi', 'rossa', 'rosse', 'red'], ['blu', 'blu', 'blu', 'blu', 'blue'],
    ['verde', 'verdi', 'verde', 'verdi', 'green'], ['nero', 'neri', 'nera', 'nere', 'black'],
    ['bianco', 'bianchi', 'bianca', 'bianche', 'white'], ['giallo', 'gialli', 'gialla', 'gialle', 'yellow']
  ];
  const hat = { equivalents: ['hat', 'cap'], related: ['beanie', 'helmet'] };
  const hats = { equivalents: ['hats', 'caps'], related: ['beanies', 'helmets'] };

  function headwear(question, answer, tagged) {
    const source = /^(il cappello|i cappelli) (non )?(è|sono) ([a-z]+)$/.exec(question);
    const target = /^the ([a-z]+) (is|are)( not|n't)? ([a-z]+)$/.exec(answer);
    if (source && target) {
      const many = source[1] === 'i cappelli';
      if (source[3] !== (many ? 'sono' : 'è') || target[2] !== (many ? 'are' : 'is') ||
          !!source[2] !== !!target[3]) return null;
      if (!colours.some(row => row[many ? 1 : 0] === source[4] && row[4] === target[4])) return null;
      return { index: 1, sense: many ? hats : hat };
    }
    if (tagged && /^(?:io )?indosso un cappello$/.test(question) &&
        /^i (?:wear|am wearing) a [a-z]+$/.test(answer)) {
      return { index: answer.split(' ').length - 1, sense: hat };
    }
    return null;
  }

  // A jumper can be a person. Require a garment in the Italian prompt,
  // then check the complete English wording against the same description.
  const garments = new Set(['sweater', 'tshirt', 'dress']);
  function garmentMatch(prompt, draft, labels, strict = false) {
    const cue = /^(va bene(?:, ?| ))?(anche )?(il|i|la|le) ([a-z]+)(?: (è|sono) ([a-zì]+))?[.!]*$/
      .exec(normalise(prompt).toLowerCase());
    if (!cue) return null;
    const [, ok, also, article, noun, verb, detail] = cue;
    const sense = lexicon('it').forms.get(noun);
    if (!garments.has(sense)) return null;
    const plural = vocabulary.it[sense].split('|').indexOf(noun) % 2;
    const form = plural + (sense === 'tshirt' ? 2 : 0);
    if (article !== ['il', 'i', 'la', 'le'][form] || (verb && verb !== ['è', 'sono'][plural])) return null;
    const meaning = detail === 'qui' ? 'here' : detail === 'lì' ? 'there' : colours.find(row => row[form] === detail)?.[4];
    if (detail && !meaning) return null;

    const text = normalise(draft).replace(/[.!]+$/, '').replace(/\b(ok(?:ay)?|also), ?/gi, '$1 ').replace(/, ?too$/i, ' too');
    const from = /\bthe (t[ -]shirts?|[a-z]+)\b/i.exec(text)?.[1];
    if (!from) return null;
    const word = from.toLowerCase();
    const typed = lexicon('en').forms.get(word.replace('-', ' ')) || (/^shirts?$/.test(word) && 'tshirt');
    if (!garments.has(typed) || (typed !== sense) !== strict) return null;
    function nouns(code) {
      const names = vocabulary.en[code].split('|').filter((_, i) => i % 2 === plural);
      if (code === 'tshirt') names.unshift(plural ? 't-shirts' : 't-shirt', plural ? 'shirts' : 'shirt');
      return names;
    }
    function sentences(name) {
      const subject = 'the ' + name;
      const copula = plural ? ' are ' : ' is ';
      const base = subject + (detail ? copula + meaning : '');
      const clauses = also ? ['also ' + base, base + ' too'] : [base];
      if (also && detail) clauses.push(subject + copula + 'also ' + meaning);
      return ok ? clauses.flatMap(s => ['ok ' + s, 'okay ' + s]) : clauses;
    }
    if (!nouns(typed).includes(word) || !sentences(word).includes(text.toLowerCase()) ||
        exactBank(draft, labels, 'en')) return null;
    // In strict mode the trial only establishes that everything else fits.
    const options = nouns(sense);
    if (!strict) options.unshift(word);
    for (const to of new Set(options)) {
      for (const sentence of sentences(to)) {
        const indices = exactBank(sentence, labels, 'en');
        if (indices) return strict ? true : { indices, from, to };
      }
    }
    return null;
  }

  // A bank may fit both "cash register" and "register". Use the whole
  // listed phrase only when it contains every other fit for the same
  // replacement. Independent translations still require a choice.
  function completeMeaning(fits, lang) {
    if (!fits.length) return null;
    if (fits.length === 1) return fits[0];
    const read = wordReader(lang);
    const choices = fits.map(fit => ({ fit, words: read(fit.to).map(word => word.key) }));
    const best = choices.reduce((a, b) => a.words.length >= b.words.length ? a : b);
    for (const { fit, words } of choices) {
      if (fit.term !== best.fit.term || fit.from !== best.fit.from) return null;
      if (fit.to === best.fit.to) continue;
      if (!words.length || words.length >= best.words.length ||
          !best.words.some((_, i) => words.every((word, j) => best.words[i + j] === word))) return null;
    }
    return best.fit;
  }

  // Keep a location intact across tile boundaries. Another noun or
  // qualifier can change the sense completely.
  const roomArticles = new Map([
    ['il camerino', 'the'], ['un camerino', 'a'], ['i camerini', 'the'], ['dei camerini', 'some']
  ]);
  const room = { equivalents: ['dressing room', 'fitting room'] };
  const rooms = { equivalents: ['dressing rooms', 'fitting rooms'] };
  const checkout = { equivalents: ['cash register', 'register', 'checkout'] };

  function locationPhrase(question, answer) {
    const source = /^(?:(?:(mi scusi|scusi|scusa|scusate|buongiorno)(?:, ?| ))?(dov'è|dove è|dove sono) )?(.+)$/.exec(question);
    const target = /^(?:(?:(excuse me|good morning)(?:, ?| ))?where( is|'?s| are|'?re) )?(the|a|some) (.+)$/.exec(answer);
    if (!source || !target) return null;
    const [, opening, where, noun] = source;
    const [, greeting, verb, article, phrase] = target;
    const counter = noun === 'la cassa' && !!where;
    if ((counter ? 'the' : roomArticles.get(noun)) !== article || !!opening !== !!greeting ||
        (opening === 'buongiorno') !== (greeting === 'good morning') || !!where !== !!verb) return null;
    const many = noun.endsWith('camerini');
    if (where && ((where === 'dove sono') !== many || verb.endsWith('re') !== many)) return null;
    const sense = counter ? checkout : many ? rooms : room;
    if (!sense.equivalents.includes(phrase)) return null;
    const length = phrase.match(terms).length;
    return { index: answer.match(terms).length - length, length, sense };
  }

  // The first item marks explicit assent. The remaining expressions are
  // alternatives only as complete replies, never general word synonyms.
  // Combining the two profiles avoids maintaining a list for every course.
  const agreementForms = Object.freeze({
    'zh-Hant': ['是的', '好的', '可以', '好', 'ok'],
    ar: ['نعم', 'حسنًا', 'حسناً', 'حسنا', 'تمام', 'أوكي', 'أوكيه'],
    bn: ['হ্যাঁ', 'ঠিক আছে', 'ওকে'],
    ca: ['sí', "d'acord", 'entesos', 'va bé', 'ok'],
    cs: ['ano', 'v pořádku', 'dobře', 'ok'],
    cy: ['ie', 'iawn', "o'r gorau"],
    da: ['ja', 'det er i orden', 'i orden', 'okay', 'ok'],
    de: ['ja', 'das ist in ordnung', 'in ordnung', 'einverstanden', 'okay', 'ok'],
    el: ['ναι', 'εντάξει', 'οκέι', 'οκ', 'ok'],
    en: ['yes', "that's fine", 'that is fine', "it's fine", 'it is fine', 'okay', 'ok', 'fine'],
    eo: ['jes', 'en ordo', 'bone'],
    es: ['sí', 'está bien', 'de acuerdo', 'vale', 'ok'],
    et: ['jah', 'olgu', 'hea küll', 'okei', 'ok'],
    fi: ['kyllä', 'selvä', 'sopii', 'okei', 'ok'],
    fr: ['oui', "d'accord", 'ça me va', 'ça marche', 'ok'],
    ga: ['sea', 'ceart go leor', 'maith go leor'],
    gd: ['seadh', 'ceart gu leòr', 'ceart'],
    haw: ['ʻae', 'hiki nō', 'hiki'],
    he: ['כן', 'זה בסדר', 'בסדר', 'אוקיי', 'אוקי'],
    hi: ['हाँ', 'ठीक है', 'ओके'],
    hr: ['da', 'u redu', 'dobro', 'okej', 'ok'],
    hu: ['igen', 'rendben van', 'rendben', 'oké', 'ok'],
    id: ['ya', 'baiklah', 'oke', 'ok'],
    is: ['já', 'allt í lagi', 'ókei', 'ok'],
    it: ['sì', 'va bene', "d'accordo", 'ok', 'okay'],
    ja: ['はい', 'オーケー', 'オッケー', 'ok'],
    ko: ['네', '알겠습니다', '알겠어요', '오케이', 'ok'],
    lt: ['taip', 'gerai', 'tinka', 'ok'],
    lv: ['jā', 'labi', 'kārtībā', 'okei', 'ok'],
    mi: ['āe', 'kei te pai', 'e pai ana'],
    ms: ['ya', 'baiklah', 'okey', 'ok'],
    nb: ['ja', 'greit', 'i orden', 'ok'],
    nl: ['ja', 'dat is goed', 'in orde', 'oké', 'ok'],
    nn: ['ja', 'greitt', 'i orden', 'ok'],
    no: ['ja', 'greit', 'i orden', 'ok'],
    pl: ['tak', 'w porządku', 'dobrze', 'okej', 'ok'],
    pt: ['sim', 'está bem', 'tudo bem', 'de acordo', 'ok'],
    ro: ['da', 'în regulă', 'de acord', 'bine', 'ok'],
    ru: ['да', 'хорошо', 'ладно', 'окей', 'ок'],
    sk: ['áno', 'v poriadku', 'dobre', 'okej', 'ok'],
    sl: ['da', 'v redu', 'prav', 'okej', 'ok'],
    sv: ['ja', 'det går bra', 'okej', 'ok'],
    th: ['ใช่', 'ตกลง', 'โอเค'],
    tr: ['evet', 'tamam', 'olur', 'peki', 'okey'],
    uk: ['так', 'гаразд', 'добре', 'окей', 'ок'],
    vi: ['vâng', 'được rồi', 'được', 'ok'],
    zh: ['是的', '好的', '可以', '好', '行', 'ok']
  });
  for (const forms of Object.values(agreementForms)) Object.freeze(forms);

  function replyProfile(tag) {
    const code = languageKey(tag);
    if (!code) return '';
    return new Intl.Locale(tag).language === 'nb' ? 'nb' : code;
  }

  function readReply(text, code) {
    const forms = agreementForms[code];
    if (!forms) return null;
    const bare = normalise(text).replace(/[.!。！।۔]+$/u, '').trim();
    const value = lower(bare, code);
    if (forms.slice(1).includes(value)) return { yes: false, phrase: bare };
    const first = forms[0];
    if (!value.startsWith(first)) return null;
    const rest = bare.slice(first.length);
    // Keep word boundaries in spaced scripts. A comma can also be a
    // full-width, ideographic, or Arabic comma.
    if (!/^[ ,，、،]/u.test(rest) && !/^(zh|zh-Hant|ja|th)$/.test(code)) return null;
    const phrase = rest.replace(/^ *[,，、،]? */u, '');
    return forms.slice(1).includes(lower(phrase, code)) ? { yes: true, phrase } : null;
  }

  const greetingForms = Object.freeze({
    'zh-Hant': ['你好'],
    ar: ['مرحبًا', 'مرحباً', 'مرحبا', 'أهلًا', 'أهلاً', 'أهلا'],
    bn: ['হ্যালো'],
    ca: ['hola'],
    cs: ['ahoj', 'čau'],
    cy: ['helo'],
    da: ['hej', 'hejsa'],
    de: ['hallo', 'hi'],
    el: ['γεια σου', 'γεια'],
    en: ['hello', 'hi'],
    eo: ['saluton'],
    es: ['hola'],
    et: ['tere'],
    fi: ['hei', 'moi'],
    fr: ['bonjour', 'salut'],
    ga: ['dia duit', 'dia dhuit'],
    gd: ['halò'],
    haw: ['aloha'],
    he: ['שלום', 'היי'],
    hi: ['नमस्ते', 'नमस्कार'],
    hr: ['bok', 'zdravo'],
    hu: ['helló', 'szia'],
    id: ['halo', 'hai'],
    is: ['halló', 'hæ'],
    it: ['salve', 'ciao'],
    ja: ['こんにちは'],
    ko: ['안녕하세요'],
    lt: ['labas'],
    lv: ['sveiki'],
    mi: ['kia ora'],
    ms: ['helo', 'hai'],
    nb: ['hei', 'hallo'],
    nl: ['hallo', 'hoi'],
    nn: ['hei', 'hallo'],
    no: ['hei', 'hallo'],
    pl: ['cześć'],
    pt: ['olá', 'oi'],
    ro: ['salut', 'bună'],
    ru: ['привет'],
    sk: ['ahoj', 'čau'],
    sl: ['živjo', 'zdravo'],
    sv: ['hej', 'hejsan'],
    th: ['สวัสดี'],
    tr: ['merhaba', 'selam'],
    uk: ['привіт'],
    vi: ['xin chào', 'chào'],
    zh: ['你好']
  });
  for (const forms of Object.values(greetingForms)) Object.freeze(forms);

  // Identify the whole opening, including multi-word greetings. Do not
  // treat a prefix of a name, a quoted word, or a closing as a greeting.
  function greeting(text, code) {
    const forms = greetingForms[code];
    if (!forms) return null;
    const bare = text.replace(/^¡/, '');
    const value = lower(bare, code);
    let result = null;
    for (const form of forms) {
      if (!value.startsWith(form) || (result && form.length <= result.from.length)) continue;
      const tail = bare.slice(form.length);
      if (tail && !/^[ ,，、،.!！。]/u.test(tail)) continue;
      const rest = tail.replace(/^[ ,，、،.!！。]+/u, '');
      result = { from: bare.slice(0, form.length), rest };
    }
    return result;
  }

  function equivalentGreeting(prompt, draft, labels, source, target, settings) {
    const code = replyProfile(target);
    const answer = greeting(draft, code);
    if (!answer) return null;
    const question = normalise(prompt);
    let origin = replyProfile(source);
    if (!source) {
      const possible = Object.keys(greetingForms).filter(tag => greeting(question, tag));
      if (possible.length !== 1) return null;
      [origin] = possible;
    }
    const cue = greeting(question, origin);
    if (!cue || origin === code || !!cue.rest !== !!answer.rest) return null;

    const { from, rest } = answer;
    const literal = lower(from, code);
    const forms = greetingForms[code];
    const openings = new Set(labels.map(label => {
      const first = greeting(normalise(label), code);
      return first && lower(first.from, code);
    }));
    const options = forms.filter(form => openings.has(form) || (form.includes(' ') && exactBank(form, labels, target)));
    if (!options.length || exactBank(draft, labels, target)) return null;
    const candidates = options.includes(literal) ? [literal] : options;

    // A different greeting must never rewrite the question. Require one
    // complete tile sequence. An omitted optional "any" is confined to
    // an English availability question with a recognised plural.
    const any = code === 'en' && settings.grammar !== false &&
      /^are there (?:any )?([a-z]+)[?!.]*$/i.exec(rest);
    const alternate = any && plurals.has(any[1].toLowerCase()) && /^are there any /i.test(rest) &&
      'are there ' + any[1];
    const checks = { contractions: settings.contractions, grammar: false, synonyms: false };
    for (const body of alternate ? [rest, alternate] : [rest]) {
      let result = null;
      for (const to of candidates) {
        const indices = matchBank(to + ' ' + body, labels, target, checks);
        if (!indices) continue;
        if (result) return null;
        result = { indices, from, to };
      }
      if (result) return result;
    }

    // A question about location is not an availability question. Highlight
    // the learner's own question word only when the noun phrase fits.
    const location = code === 'en' && /^(where(?:'s|s)?)(?: is| are)? (?:the )?([a-z]+)[?!.]*$/i.exec(rest);
    if (location && plurals.has(location[2].toLowerCase()) && candidates.some(form =>
      ['', 'any '].some(prefix => exactBank(form + ' are there ' + prefix + location[2], labels, target)))) {
      return { review: location[1] };
    }
    // Exclude a supported opening from the ordinary word-level hint.
    return candidates.includes(literal) ? null : { review: reviewWord(rest, labels, target, true) };
  }

  function equivalentReply(prompt, draft, labels, source, target, settings) {
    const to = replyProfile(target);
    const answer = readReply(draft, to);
    if (!answer) return null;
    let from = replyProfile(source);
    // Without a source tag require a unique complete expression. Shared
    // spellings such as “OK” cannot establish the direction of a lesson.
    if (!source) {
      const candidates = Object.keys(agreementForms).filter(code => readReply(prompt, code));
      if (candidates.length !== 1) return null;
      [from] = candidates;
    }
    if (!from || from === to) return null;
    const cue = readReply(prompt, from);
    if (!cue || cue.yes !== answer.yes || matchBank(draft, labels, target, settings)) return null;
    const allowed = phrase => to !== 'en' || settings.contractions !== false || !phrase.includes("'");
    if (!allowed(answer.phrase)) return null;
    const [yes, ...options] = agreementForms[to];
    for (const phrase of options) {
      if (!allowed(phrase)) continue;
      const indices = exactBank((cue.yes ? yes + ' ' : '') + phrase, labels, target);
      if (indices) return { indices, from: answer.phrase, to: phrase };
    }
    return null;
  }

  function wordSense(prompt, draft, labels, target, source, settings = {}) {
    if (settings.synonyms === false || typeof prompt !== 'string' || prompt.length > 300 ||
        typeof draft !== 'string' || draft.length > 300 ||
        !Array.isArray(labels) || !labels.length || labels.length > 100 ||
        labels.some(v => typeof v !== 'string' || !v.trim()) || labels.join(' ').length > 2500) return null;
    const sentence = text => normalise(text).toLowerCase().replace(/[.!?]+$/, '');
    const text = normalise(draft);
    const reply = equivalentReply(prompt, text, labels, source, target, settings);
    if (reply) return reply;
    const opening = equivalentGreeting(prompt, text, labels, source, target, settings);
    if (opening) return opening;
    const alternative = descriptionMatch(prompt, text, labels, source, target, false);
    if (alternative) return alternative;
    if (languageKey(target) !== 'en' || (source && languageKey(source) !== 'it')) return null;
    const garment = garmentMatch(prompt, draft, labels);
    if (garment) return garment;
    const question = sentence(prompt), answer = sentence(text);
    const context = headwear(question, answer, !!source) || locationPhrase(question, answer);
    if (!context) return null;
    const { index, length = 1, sense } = context;
    const words = [...text.matchAll(terms)];
    const start = words[index].index;
    const last = words[index + length - 1];
    const end = last.index + last[0].length;
    const from = text.slice(start, end);
    const key = from.toLowerCase();
    const near = sense.related?.includes(key);
    if (!near && !sense.equivalents.includes(key)) return null;
    // A literal word takes priority, even inside a grouped tile. A different
    // error in the sentence is not a reason to change this word.
    const first = words[index][0].toLowerCase();
    if (labels.some(label => normalise(label).toLowerCase().match(terms)?.includes(first))) return null;
    const fits = [];
    for (const to of sense.equivalents) {
      if (to === key) continue;
      const trial = text.slice(0, start) + to + text.slice(end);
      // Allow a contracted question, but never chain vocabulary or grammar edits.
      const indices = matchBank(trial, labels, target, {
        contractions: settings.contractions, grammar: false, synonyms: false
      });
      if (!indices) continue;
      fits.push({ indices, from, to });
    }
    const result = completeMeaning(fits, target);
    return result && near ? { from } : result;
  }

  function lexicon(code) {
    if (!Object.hasOwn(vocabulary, code)) return null;
    if (lexicons.has(code)) return lexicons.get(code);
    const forms = new Map();
    let longest = 1;
    for (const [sense, variants] of Object.entries(vocabulary[code])) {
      for (const form of variants.split('|')) {
        forms.set(form, sense);
        longest = Math.max(longest, form.split(' ').length);
      }
    }
    const result = { code, forms, longest, articles: new Set(articles[code]?.split(' ') || []) };
    lexicons.set(code, result);
    return result;
  }

  // Prefer the longest complete term, e.g. "pomme de terre" before "pomme".
  function analyse(text, dictionary, parts) {
    const words = parts || lower(normalise(text), dictionary.code).match(/[\p{L}\p{M}]+/gu) || [];
    const found = [];
    for (let i = 0; i < words.length; i++) {
      for (let n = Math.min(dictionary.longest, words.length - i); n > 0; n--) {
        const form = words.slice(i, i + n).join(' ');
        const sense = dictionary.forms.get(form);
        if (!sense) continue;
        found.push({ sense, form, index: i, length: n });
        i += n - 1;
        break;
      }
    }
    const first = found[0];
    const short = found.length === 1 && first.index + first.length === words.length &&
      (!first.index || (first.index === 1 && dictionary.articles.has(words[0])));
    return { found, short, words, code: dictionary.code };
  }

  // An explicitly tagged course always takes precedence. If the prompt
  // has no language tag, require all plausible readings to agree.
  function readPrompt(prompt, source, target) {
    if (source) {
      const dictionary = lexicon(languageKey(source));
      if (!dictionary || dictionary.code.split('-')[0] === target.split('-')[0]) return null;
      return analyse(prompt, dictionary);
    }
    const readings = Object.keys(vocabulary).map(code => analyse(prompt, lexicon(code)))
      .filter(reading => reading.found.length);
    if (!readings.length) return null;
    const short = readings.filter(r => r.short);
    // A lone recognised word in an otherwise unknown sentence could have
    // an unrelated sense. Require more evidence for untagged sentences.
    const plausible = short.length ? short : readings.filter(r => r.found.length > 1);
    const key = r => r.found.map(item => item.sense).join(' ');
    if (!plausible.length || plausible.some(r => key(r) !== key(plausible[0]))) return null;
    return plausible.find(r => r.code.split('-')[0] !== target.split('-')[0]) || null;
  }

  // Allow a dash only inside a recognised compound such as “T-shirt”.
  function joinCompound(text, dictionary) {
    if (!dictionary) return text;
    return text.replace(/([\p{L}\p{M}]+)[-\u2010-\u2015\u2212\ufe63\uff0d]([\p{L}\p{M}]+)/gu, (word, a, b) => {
      const form = lower(a + ' ' + b, dictionary.code);
      return dictionary.forms.has(form) ? form : word;
    });
  }

  // Index each meaning once. Direction determines how we read the cue
  // and which forms can express it in the answer. A new family needs
  // vocabulary and inherits the comparisons for each language pair.
  const meaningGroups = globalThis.RecallMeanings;
  const descriptionLanguages = Object.keys(meaningGroups.colour);
  const concepts = Object.entries(meaningGroups).flatMap(([family, languages]) =>
    languages.en.map((_, column) => ({ family, variants: code => languages[code][column].split('|').filter(Boolean) })));
  const descriptors = new Map();
  function descriptorTable(code) {
    if (!descriptionLanguages.includes(code)) return null;
    if (descriptors.has(code)) return descriptors.get(code);
    const forms = new Map();
    let longest = 1;
    for (const concept of concepts) {
      for (const form of concept.variants(code)) {
        const parts = tokens(normalise(form), true);
        longest = Math.max(longest, parts.length);
        const key = parts.join(' ');
        // Never guess a sense when a spelling occurs in two families.
        forms.set(key, forms.has(key) ? null : concept);
      }
    }
    const result = { code, forms, longest, articles: new Set() };
    descriptors.set(code, result);
    return result;
  }

  // Negation, quantities, and alternatives need more context.
  const descriptionModifiers = {
    en: 'nor or neither', it: 'o oppure né', es: 'o ni', ca: 'o ni no', fr: 'ne ou plus', pt: 'ou nem',
    nl: 'of noch', de: 'oder weder keine keinen', da: 'ikke eller', no: 'ikke eller', nb: 'ikke eller',
    nn: 'ikkje eller', sv: 'ej inte eller', fi: 'ei eikä tai', is: 'ekki eða', ru: 'не нет или',
    uk: 'не ні або', cs: 'není ne nebo', sk: 'nie ani alebo', sl: 'ni ali', hr: 'ne nije ili',
    pl: 'nie lub albo', hu: 'nem nincs vagy', ro: 'nu sau', el: 'δεν ή', tr: 'yok değil veya',
    id: 'tidak bukan atau', ms: 'tak tidak bukan atau', vi: 'không hoặc', ar: 'لا ليس ليست غير أو',
    he: 'לא או', hi: 'नहीं या', bn: 'না বা', cy: 'dim neu', ga: 'ní nó', gd: 'chan no',
    mi: 'kāore rānei', haw: 'ʻaʻole aʻole', eo: 'ne aŭ', et: 'ei ega või', lt: 'ne nėra arba', lv: 'ne nav vai'
  };
  // Colour words inside compounds can be figurative (红茶 is black tea).
  // Look for a predicate, or a short phrase with a recognised head noun.
  const linkingVerbs = {
    en: 'is are', it: 'è sono', fr: 'est sont', es: 'es son está están', ca: 'és són', pt: 'é são',
    de: 'ist sind', nl: 'is zijn', da: 'er', no: 'er', nn: 'er', nb: 'er', sv: 'är', fi: 'on ovat',
    is: 'er eru', eo: 'estas', el: 'είναι', hr: 'je su', pl: 'jest są', sk: 'je sú', sl: 'je so',
    cs: 'je jsou', et: 'on', lt: 'yra', lv: 'ir', ro: 'este e sunt', hi: 'है हैं', cy: 'mae ydy',
    gd: 'tha', ga: 'tá'
  };
  function hasPredicate(parts, hit, code) {
    const end = hit.index + hit.length;
    const verbs = linkingVerbs[code]?.split(' ');
    if (verbs) return parts.some(part => verbs.includes(part));
    if (code === 'zh' || code === 'zh-Hant') return /[是很]/u.test(parts[hit.index - 1]);
    if (code === 'ja') return parts[hit.index - 1] === 'は' || parts[hit.index - 1] === 'が';
    return hit.index === 0 || end === parts.length;
  }

  function readDescription(text, code, reply) {
    const table = descriptorTable(code);
    if (!table) return null;
    const parts = tokens(lower(normalise(text), code), true);
    if (!parts.length || parts.length > 32) return null;
    const reading = analyse(text, table, parts);
    const entries = new Map();
    let head;
    if (!reading.found.length) return null;
    const alone = reading.found[0].length === parts.length;
    if (!alone) {
      const blocked = descriptionModifiers[code]?.split(' ') || [];
      const clause = reply ? parts.slice(1) : parts;
      if (clause.some(w => modifiers.get(code)?.has(w) || blocked.includes(w)) ||
          /n't|(?:^|[^\p{L}])n'|[没沒无無不非]|ない|ません|않|아니|ไม่|หรือ/iu.test(normalise(text))) return null;
    }
    for (const hit of reading.found) {
      if (entries.has(hit.sense.family)) return null;
      if (!alone && !hasPredicate(parts, hit, code)) {
        const nouns = lexicon(code);
        if (!nouns || reading.found.length !== 1) return null;
        const remainder = parts.slice();
        remainder.splice(hit.index, hit.length);
        const phrase = analyse('', nouns, remainder);
        if (!phrase.short) return null;
        head = phrase.found[0].sense;
      }
      // Words such as “orange” may also name a fruit. “A little” can
      // express quantity rather than size.
      if (lexicon(code)?.forms.has(hit.form) && !['is', 'are', 'est', 'sont', 'es', 'son', 'ist', 'sind',
        'é', 'são'].includes(parts[hit.index - 1])) return null;
      if (code === 'en' && hit.form === 'little' && parts[hit.index - 1] === 'a') return null;
      entries.set(hit.sense.family, hit);
    }
    return { entries, parts, alone, head, reply };
  }

  // Protect near spellings independently of the auto-correction setting.
  // An uncertain real-word typo should get a retry, never an automatic fix.
  function possibleSlip(a, b) {
    const fold = text => Array.from(text.normalize('NFD').replace(/\p{M}/gu, ''));
    let x = fold(a), y = fold(b);
    if (x.join('') === y.join('')) return true;
    if (x.length < y.length) [x, y] = [y, x];
    if (x.length < 4 || x.length - y.length > 1) return false;
    let i = 0;
    while (i < y.length && x[i] === y[i]) i++;
    if (x.length !== y.length) return x.slice(i + 1).join('') === y.slice(i).join('');
    if (x.slice(i + 1).join('') === y.slice(i + 1).join('')) return true;
    return x[i] === y[i + 1] && x[i + 1] === y[i] && x.slice(i + 2).join('') === y.slice(i + 2).join('');
  }

  const wording = {
    en: ['grey gray', 'big large', 'small little', 'fast quick', 'closed shut'],
    it: ['grande grosso grossa', 'grandi grossi grosse', 'veloce rapido rapida', 'veloci rapidi rapide'],
    de: ['weiß weiss', 'groß gross', 'heiß heiss', 'offen geöffnet'],
    nl: ['langzaam traag', 'open geopend', 'gesloten dicht'],
    fr: ['grand gros', 'grande grosse', 'grands gros', 'grandes grosses'],
    vi: ['lớn to', 'nhỏ bé']
  };
  function interchangeable(code, from, to) {
    return wording[code]?.some(group => {
      const forms = group.split(' ');
      return forms.includes(from) && forms.includes(to);
    });
  }

  // Require a single subject and a single description.
  // Read the whole noun independently of adjective order and tile boundaries.
  function describedNoun(reading, code) {
    const lex = lexicon(languageKey(code));
    if (!lex || reading.entries.size !== 1 || reading.alone) return null;
    const hit = reading.entries.values().next().value;
    const words = reading.parts.slice();
    words.splice(hit.index, hit.length);
    if (reading.reply) words.shift();
    const link = linkingVerbs[code]?.split(' ') || [];
    if (/^zh/.test(code)) link.push('是', '很');
    if (code === 'ja') link.push('は', 'が');
    if (link.includes(words.at(-1))) words.pop();
    if (lex.articles.has(words[0])) words.shift();
    const form = words.join(words.some(w => compact.test(w)) ? '' : ' ');
    const sense = lex.forms.get(form);
    const index = reading.parts.indexOf(words[0]);
    if (!sense || descriptorTable(code).forms.has(form) ||
        !words.every((word, i) => reading.parts[index + i] === word)) return null;
    return { sense, form, index, length: words.length };
  }

  function pairedContrast(question, description, origin, code, cue, answer, labels, bank) {
    const expected = describedNoun(question, origin);
    const typed = describedNoun(description, code);
    if (!expected || !typed || expected.sense === typed.sense) return null;
    const target = lexicon(languageKey(code));
    const nouns = vocabulary[target.code][expected.sense]?.split('|');
    const forms = cue.sense.variants(code);
    if (!nouns || nouns.some(form => possibleSlip(typed.form, form)) ||
        forms.some(form => possibleSlip(answer.form, form))) return null;
    if (assemble(description.parts, bank)) return null;

    // Only the complete trial counts as evidence. Never return its indices
    // to the lesson, even if a distractor supplies one of the wrong words.
    for (const noun of nouns) {
      for (const form of forms) {
        const trial = description.parts.slice();
        const edits = [[typed, noun], [answer, form]].sort(([a], [b]) => b.index - a.index);
        for (const [hit, value] of edits) trial.splice(hit.index, hit.length, ...tokens(value, true));
        if (assemble(trial, bank)) {
          return wrongOption(labels.map(label => analyse(label, target)), [expected.sense], target);
        }
      }
    }
    return null;
  }

  // A matching introductory “No,” is a reply. Without the second comma,
  // require an article so “no dress” still counts as negation.
  function sharedReply(prompt, draft, code) {
    const opening = /^no\s*[,،，]\s*\p{L}/iu;
    if (!opening.test(normalise(prompt))) return false;
    const answer = lower(normalise(draft), code);
    if (opening.test(answer)) return true;
    const [first, second] = answer.split(' ', 2);
    return first === 'no' && articles[code]?.split(' ').includes(second);
  }

  function descriptionMatch(prompt, draft, labels, source, lang, strict) {
    const code = replyProfile(lang);
    if (!strict && !wording[code]) return null;
    if (/[?？؟\p{N}]/u.test(prompt + draft)) return null;
    // Keep the reply in the tile trial and check both clauses for negation.
    const reply = strict && sharedReply(prompt, draft, code);
    const description = readDescription(strict ? joinCompound(draft, lexicon(languageKey(lang))) : draft, code, reply);
    if (!description) return null;
    let origin = replyProfile(source);
    let question;
    if (!source) {
      // Several languages share standalone terms such as “grande”.
      // Accept a shared reading only if every interpretation agrees.
      for (const key of descriptionLanguages) {
        const candidate = readDescription(prompt, key, reply);
        if (!candidate) continue;
        if (key === code || (question && (!question.alone || !candidate.alone ||
            question.entries.values().next().value.sense !== candidate.entries.values().next().value.sense))) return null;
        origin = key;
        question = candidate;
      }
    } else if (origin && origin !== code) {
      question = readDescription(strict ? joinCompound(prompt, lexicon(languageKey(source))) : prompt, origin, reply);
    }
    if (!question || question.alone !== description.alone ||
        question.entries.size !== description.entries.size) return null;
    // Align concepts, not word positions. A description can change order
    // between languages. Require exactly one differing descriptor in strict mode.
    const differences = [];
    for (const [family, term] of description.entries) {
      const cue = strict && question.entries.size === 1
        ? question.entries.values().next().value : question.entries.get(family);
      if (!cue) return null;
      if (cue.sense !== term.sense) differences.push([cue, term]);
    }
    if (differences.length !== (strict ? 1 : 0) || (!strict && description.entries.size !== 1)) return null;
    const [cue, answer] = strict ? differences[0] : [question.entries.values().next().value,
      description.entries.values().next().value];

    const target = strict && lexicon(languageKey(lang));
    const bank = labels.map(label => tokens(lower(joinCompound(normalise(label), target), code), true));
    if (!question.alone && cue.sense.family !== answer.sense.family) {
      // Across categories (e.g. price and colour), require a single
      // description of the same recognised subject in both languages.
      const subject = describedNoun(question, origin);
      if (!subject || subject.sense !== describedNoun(description, code)?.sense) return null;
    } else {
      if (strict && !question.alone) {
        const pair = pairedContrast(question, description, origin, code, cue, answer, labels, bank);
        if (pair) return pair;
      }
      if (question.head !== description.head) return null;
      // A single description error requires matching nouns.
      if (!question.alone && lexicon(origin) && lexicon(code)) {
        const nouns = (text, key) => analyse(text, lexicon(key)).found
          .filter(item => !descriptorTable(key).forms.has(item.form)).map(item => item.sense).sort().join(' ');
        if (nouns(prompt, origin) !== nouns(draft, code)) return null;
      }
    }

    const table = descriptorTable(code);
    const variants = cue.sense.variants(code);
    if (strict) {
      // Never penalise a possible slip or substitute an available choice.
      if (variants.some(form => possibleSlip(answer.form, form)) ||
          bank.some(parts => analyse('', table, parts).found.some(hit => hit.sense === answer.sense)) ||
          answer.sense.variants(code).some(form => assemble(tokens(form, true), bank))) return null;
    } else {
      // Inflected forms can share a meaning without being interchangeable.
      // Only use an explicitly supported alternative in the answer language.
      if (assemble(tokens(answer.form, true), bank)) return null;
    }
    let result = null;
    for (const form of variants) {
      if (!strict && !interchangeable(code, answer.form, form)) continue;
      const trial = description.parts.slice();
      trial.splice(answer.index, answer.length, ...tokens(form, true));
      const indices = assemble(trial, bank);
      if (!indices) continue;
      if (result && !strict) return null;
      result = { indices, from: answer.form, to: form };
      if (strict) break;
    }
    if (!result || !strict) return result;

    // In strict practice the completed trial is evidence only. Never
    // submit the opposite of what the learner wrote as a correct answer.
    const choices = bank.map(parts => table.forms.get(parts.join(' ')));
    const other = choices.findIndex(sense => sense?.family === cue.sense.family && sense !== cue.sense && sense !== answer.sense);
    const article = bank.findIndex(parts => parts.length === 1 && articles[code]?.split(' ').includes(parts[0]));
    return { index: other >= 0 ? other : article >= 0 ? article : null };
  }

  function contrast(prompt, draft, labels, lang, source) {
    const target = lexicon(languageKey(lang));
    if (typeof prompt !== 'string' || typeof draft !== 'string' ||
        prompt.length > 300 || draft.length > 300 || !Array.isArray(labels) ||
        !labels.length || labels.length > 100 || labels.some(s => typeof s !== 'string' || !s.trim()) ||
        labels.join(' ').length > 2500) return null;
    const mismatch = descriptionMatch(prompt, draft, labels, source, lang, true);
    if (mismatch || !target) return mismatch;
    draft = joinCompound(draft, target);
    if (source) prompt = joinCompound(prompt, lexicon(languageKey(source)));
    if (![prompt, draft].every(s => /^[\p{L}\p{M} ’',.!?。！？、¿¡،؟।]+$/u.test(s))) return null;
    const answer = analyse(draft, target);
    if (!answer.found.length) return null;
    const italian = target.code === 'en' && (!source || languageKey(source) === 'it');
    const garment = italian && garmentMatch(prompt, draft, labels, true);
    const question = readPrompt(prompt, source || (garment ? 'it' : ''), target.code);
    if (!question || question.short !== answer.short || question.found.length !== answer.found.length) return null;
    const expected = question.found.map(item => item.sense);
    if (!question.short && question.code === 'it' && target.code === 'en' &&
        expected.some(sense => garments.has(sense)) && !garment) return null;
    const typed = answer.found.map(item => item.sense);
    if (new Set(typed).size !== typed.length || new Set(expected).size !== expected.length) return null;
    const different = typed.flatMap((sense, i) => sense === expected[i] ? [] : [i]);
    if (different.length !== 1 || expected.includes(typed[different[0]])) return null;

    const i = different[0];
    const options = labels.map(label => analyse(label, target));
    const available = options.flatMap(option => option.found);
    if (available.some(item => item.sense === typed[i])) return null;
    // A compound can also be split over several buttons. A partial noun in
    // another phrase is insufficient evidence for an isolated prompt.
    const variants = vocabulary[target.code][typed[i]].split('|');
    if (variants.some(form => form.includes(' ') && exactBank(form, labels, lang))) return null;
    if (available.some(item => item.sense === expected[i] && possibleSlip(item.form, answer.found[i].form))) return null;
    if (garment) return wrongOption(options, expected, target);
    const usable = question.short ? options.filter(option => option.short).flatMap(option => option.found) : available;
    const replacements = usable.filter(item => item.sense === expected[i]);
    if (!replacements.length) return null;
    // A repeated key can spell another real word, e.g. pera and perra.
    const collapse = text => text.replace(/(\p{L})\1+/gu, '$1');
    if (replacements.some(item => collapse(item.form) === collapse(answer.found[i].form))) return null;
    // Retain established number checks for language pairs with known inflections.
    if (['en', 'it'].includes(question.code) && ['en', 'it'].includes(target.code)) {
      const plural = (code, item) => vocabulary[code][item.sense].split('|').indexOf(item.form) % 2;
      const count = plural(question.code, question.found[i]);
      if (replacements.every(item => plural(target.code, item) !== count)) return null;
    }
    if (!question.short) {
      if (uncertainSentence(question) || uncertainSentence(answer) ||
          quantity.test(prompt) || quantity.test(draft) || /['’]/u.test(draft)) return null;
      // Require the rest of a sentence to fit exactly. A trial substitution
      // tests alignment only. It is never provided to the lesson.
      const { index, length } = answer.found[i];
      const candidates = new Set(replacements.map(item => item.form));
      if (candidates.size > 4 || ![...candidates].some(form => {
        const trial = answer.words.slice();
        trial.splice(index, length, form);
        if (exactBank(trial.join(' '), labels, lang)) return true;
        if (target.code !== 'en' || !/^an?$/.test(trial[index - 1])) return false;
        trial[index - 1] = trial[index - 1] === 'a' ? 'an' : 'a';
        return !!exactBank(trial.join(' '), labels, lang);
      })) return null;
    }
    return wrongOption(options, expected, target);
  }

  function wrongOption(options, expected, target) {
    const distractor = options.findIndex(option => option.short && !expected.includes(option.found[0].sense));
    // If every noun could be correct, only a standalone article is safe.
    const fragment = options.findIndex(option => option.words.length === 1 && target.articles.has(option.words[0]));
    return { index: distractor >= 0 ? distractor : fragment >= 0 ? fragment : null };
  }

  function wrongMeaning(...args) {
    return !!contrast(...args);
  }

  function mistakeTile(...args) {
    return contrast(...args)?.index ?? null;
  }

  const api = Object.freeze({
    matchBank, matchChoice, suggestBank, numberMatch, phraseMatch, typoMatch, wrongMeaning, mistakeTile, contrast,
    languageKey, wordReader, reviewWord, wordSense, agreementForms, greetingForms, meaningGroups, draftTiles,
    literalBank: exactBank, literalChoice: exactChoice, completeMeaning
  });
  globalThis.RecallMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
