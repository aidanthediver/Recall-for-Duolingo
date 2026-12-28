// Only definitions linked to the current prompt can support a proposal.
// The caller owns their lifetime and asks the learner before using one.
(() => {
  'use strict';

  const matcher = globalThis.RecallMatch || (typeof module !== 'undefined' && require('./matcher.js'));
  const hints = globalThis.RecallHints || (typeof module !== 'undefined' && require('./hints.js'));
  const clean = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const fold = (text, lang) => text.toLocaleLowerCase(lang).replace(/[’‘ʼ＇]/gu, "'").replace(/[‐‑﹣－]/gu, '-');
  const valid = (text, limit) => typeof text === 'string' && text.length <= limit && !!text.trim() &&
    !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(text);
  const phrase = text => valid(text, 80) && /^[\p{L}\p{M}]+(?:[ '’‘ʼ＇\-‐‑﹣－][\p{L}\p{M}]+)*$/u.test(clean(text));

  // Definitions are lexical phrases. Do not rewrite digits, common number
  // words, or negations. Their surrounding context must still fit exactly.
  const reserved = new Set(('no not never none nothing neither nor without cannot dont non mai nessun nessuno ' +
    'nunca sin ne pas jamais sans não nem sem nicht nie kein keine keinen ohne niet geen nooit inte ikke ikkje ' +
    'ei ekki не нет ні ніщо není nincs nu δεν μη όχι değil yok tidak bukan tak không لا ليس ليست غير ' +
    'לא नहीं मत না dim ní chan kāore wont cant isnt arent wasnt werent doesnt didnt ' +
    'couldnt shouldnt wouldnt mustnt mightnt neednt havent hasnt hadnt shant nobody nowhere ' +
    'once twice thrice half quarter dozen double triple both few many several all each every more less fewer ' +
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen ' +
    'eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion ' +
    'uno due tre quattro cinque sei sette otto nove dieci dos tres cuatro cinco seis siete ocho nueve diez ' +
    'deux trois quatre cinq sept huit neuf dix zwei drei vier fünf sechs sieben acht neun zehn').split(' '));
  function protectedPhrase(key) {
    return /n't|(?:^| )n'|[没沒无無不非一二三四五六七八九十百千萬万零两兩]|ない|ません|않|아니|없|못|ไม่/iu.test(key) ||
      key.split(/[ '-]/u).some(part => reserved.has(part));
  }

  // Intl.Segmenter supplies boundaries even where spaces are optional.
  // Use the original offsets so a case fold cannot shift the replacement.
  function lookup(text, lang) {
    const starts = [], ends = new Set();
    const join = /['’‘ʼ＇\-‐‑﹣－]/u;
    for (const part of new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)) {
      if (!part.isWordLike) continue;
      const end = part.index + part.segment.length;
      if (!join.test(text[part.index - 1])) starts.push(part.index);
      if (!join.test(text[end])) ends.add(end);
    }
    return value => {
      const key = fold(value, lang);
      let match = null;
      for (const start of starts) {
        const end = start + value.length;
        if (!ends.has(end)) continue;
        const raw = text.slice(start, end);
        if (fold(raw, lang) !== key) continue;
        if (match) return null;
        match = { start, end, raw };
      }
      return match;
    };
  }

  function alternatives(context, draft, groups) {
    const { prompt, source, target } = context || {};
    if (!valid(prompt, 400) || !valid(draft, 400) || !Array.isArray(groups) ||
        !groups.length || groups.length > 24 || typeof Intl.Segmenter !== 'function') return null;
    const pair = hints.direction(source, target);
    if (!pair) return null;
    const text = clean(draft);
    const cue = lookup(clean(prompt), source), locate = lookup(text, target);
    const matches = [];
    let count = 0;
    for (const group of groups) {
      if (!group || !phrase(group.term) || !Array.isArray(group.meanings) ||
          group.meanings.length < 2 || group.meanings.length > 8 ||
          (group.source != null && hints.locale(group.source) !== pair.source.tag) ||
          (group.target != null && hints.locale(group.target) !== pair.target.tag) ||
          (group.prompt != null && group.prompt !== prompt)) return null;
      count += group.meanings.length;
      if (count > 64) return null;
      const term = cue(clean(group.term));
      if (!term || protectedPhrase(fold(term.raw, source))) continue;
      const options = new Map();
      for (const meaning of group.meanings) {
        if (!phrase(meaning)) return null;
        const value = clean(meaning);
        const key = fold(value, target);
        if (options.has(key) && options.get(key) !== value) return null;
        if (!protectedPhrase(key)) options.set(key, value);
      }
      if (options.size < 2) continue;
      const hits = Array.from(options, ([key, meaning]) => ({ key, hit: locate(meaning) }))
        .filter(entry => entry.hit);
      for (const { key, hit } of hits) {
        // If the learner wrote a listed phrase, never rewrite just one
        // word inside it, even when that word is also a definition.
        if (hits.some(entry => entry.hit !== hit && entry.hit.start <= hit.start && entry.hit.end >= hit.end)) continue;
        for (const [other, to] of options) {
          if (other !== key) matches.push({ term: term.raw, hit, to });
        }
      }
    }
    return { text, matches, target };
  }

  function validBank(labels) {
    return Array.isArray(labels) && labels.length && labels.length <= 100 &&
      Array.from(labels).every(label => valid(label, 250)) && labels.join(' ').length <= 2500;
  }

  // A different part of the answer may still need revision. A word that
  // already occurs in a tile cannot shield an unrelated vocabulary error.
  function supports(context, draft, groups, labels) {
    if (!validBank(labels)) return false;
    const plan = alternatives(context, draft, groups);
    if (!plan || !plan.matches.length) return false;
    const read = matcher.wordReader(plan.target);
    const present = new Set(labels.flatMap(label => read(label).map(w => w.key)));
    const phrases = new Set(plan.matches.map(({ hit }) => hit.raw));
    for (const phrase of phrases) {
      if (read(phrase).some(w => !present.has(w.key)) && !matcher.literalBank(phrase, labels, plan.target)) return true;
    }
    return false;
  }

  function fit(context, draft, labels, groups) {
    if (!validBank(labels)) return null;
    const plan = alternatives(context, draft, groups);
    if (!plan || !plan.matches.length || plan.matches.length > 16) return null;
    const { text, target, matches } = plan;
    if (matcher.literalBank(text, labels, target)) return null;
    const fits = [];
    for (const { term, hit, to } of matches) {
      if (matcher.literalBank(hit.raw, labels, target)) continue;
      const trial = text.slice(0, hit.start) + to + text.slice(hit.end);
      const indices = matcher.literalBank(trial, labels, target);
      if (!indices) continue;
      fits.push({ indices, from: hit.raw, to, term });
    }
    return matcher.completeMeaning(fits, target);
  }

  const api = Object.freeze({ fit, supports, protectedPhrase });
  globalThis.RecallGlossary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
