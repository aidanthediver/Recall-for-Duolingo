// Pure helpers. The caller decides whether a proposed edit may be saved.
(() => {
  'use strict';

  const matcher = globalThis.RecallMatch || (typeof module !== 'undefined' && require('./matcher.js'));
  const protectedWords = new Set((
    'i me my mine we us our ours you your yours he him his she her hers they them their theirs it its ' +
    'can could will would may might must shall should do does did am is are was were be being been have has had ' +
    'not cannot never no none nobody nothing nowhere without neither nor only always all each every some any ' +
    'many few more less most least much both either half double dozen several enough little fewer another ' +
    'first second third fourth fifth sixth seventh eighth ninth tenth once twice pair single triple ' +
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen ' +
    'seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion ' +
    'love hate like dislike yes true false good bad name address street postcode phone email account password secret ' +
    'before after from into over under with until for out off up down by below above inside outside'
  ).split(' '));
  const safe = word => /^[a-z]{2,16}$/.test(word || '') && !protectedWords.has(word);
  const article = /^(?:a|an|the)$/;
  const place = /^(?:in|at|on)$/;
  const spelling = word => word.replace(/our(ites?|s)?$/, 'or$1')
    .replace(/ise([sd]?)$/, 'ize$1').replace(/tre(s?)$/, 'ter$1');

  function parse(value, lang) {
    if ((lang && !/^en(?:-[a-z\d]{1,8})*$/i.test(lang)) || typeof value !== 'string' ||
        value.length > 350 || !/^[a-z ]+[.?!]?$/i.test(value.trim())) return null;
    const text = value.trim().replace(/ +/g, ' ');
    if (!lang && !/\b(?:i|you|we|she|they|the|this|are|does|did|with|from|which|where)\b/i.test(text)) return null;
    const words = text.match(/[a-z]+/gi);
    return words && words.length >= 4 && words.length <= 48 ? words : null;
  }

  // Retain only a short local phrase. Open-vocabulary changes require a
  // subject or adverb before the verb and the same article and object after it.
  function fragment(words, i, to) {
    const from = words[i], previous = words[i - 1], next = words[i + 1];
    if (!i || from === to || !safe(from) || !safe(to)) return null;
    if (spelling(from) === spelling(to) && from.length >= 5 && to.length >= 5) {
      if (article.test(previous)) return { from, to, before: previous, after: '' };
      if (safe(next)) return { from, to, before: '', after: next };
      return null;
    }
    const noun = words[i + 2];
    if (!article.test(next) || !safe(noun)) return null;
    if (!(place.test(from) && place.test(to))) {
      if (!/^(?:i|you|we|they|often|sometimes|always|[a-z]+ly)$/i.test(previous) ||
          ![from, to].every(w => w.length >= 3 && !/^(?:un|dis|mis|non)|(?:ing|ed|s)$/.test(w) && !article.test(w))) return null;
    }
    return { from, to, before: '', after: next + ' ' + noun };
  }

  function propose(draft, corrected, lang) {
    const words = parse(draft, lang);
    const revised = parse(corrected, lang);
    if (!words || !revised || words.length !== revised.length) return null;
    const changed = words.flatMap((w, i) => w.toLowerCase() === revised[i].toLowerCase() ? [] : [i]);
    if (changed.length !== 1) return null;
    const i = changed[0];
    // A title-cased or otherwise unsafe anchor on either side disqualifies it.
    return fragment(revised, i, words[i]) && fragment(words, i, revised[i]);
  }

  function suggest(draft, labels, lang, edits) {
    const words = parse(draft, lang);
    if (!words || !matcher || !Array.isArray(edits) || !edits.length || edits.length > 50 ||
        !Array.isArray(labels) || !labels.length || labels.length > 100 ||
        labels.some(s => typeof s !== 'string' || !s.trim() || s.length > 100) ||
        labels.join(' ').length > 2000 || matcher.matchBank(draft, labels, lang)) return null;
    let result = null;
    for (const edit of edits) {
      if (!edit || typeof edit.to !== 'string') continue;
      for (let i = 1; i < words.length; i++) {
        if (words[i] !== edit.from) continue;
        // Validate even a stored rule against the same contextual constraints.
        const rule = fragment(words, i, edit.to);
        if (!rule || rule.before !== edit.before || rule.after !== edit.after) continue;
        const revised = words.slice();
        revised[i] = rule.to;
        const candidate = revised.join(' ') + (draft.trim().match(/[?!.]$/)?.[0] || '');
        if (result && result !== candidate) return null;
        result = candidate;
      }
    }
    return result && matcher.matchBank(result, labels, lang) ? result : null;
  }

  const api = Object.freeze({ propose, suggest });
  globalThis.RecallLearn = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
