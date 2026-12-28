// Layouts depend only on the answer language, never the prompt or hidden tiles.
(() => {
  'use strict';

  // Keep each button a single code point. Longer cycles need no extra buttons.
  const rows = new Map(Object.entries({
    it: 'àèéìòù', es: 'áéíóúüñ¿¡', fr: 'àâæçéèêëîïôœùûüÿ', de: 'äöüß',
    pt: 'áàâãçéêíóôõú', ca: 'àçèéíïòóúü·', ro: 'ăâîșț', tr: 'çğıiöşü',
    nl: 'áéèëïöü', sv: 'åäö', fi: 'äöå', no: 'æøå', nb: 'æøå', nn: 'æøå', da: 'æøå',
    is: 'áéíóúýðþæö', ga: 'áéíóú', cy: 'âêîôûŵŷ', gd: 'àèìòù', pl: 'ąćęłńóśźż',
    cs: 'áčďéěíňóřšťúůýž', sk: 'áäčďéíĺľňóôŕšťúýž', hu: 'áéíóöőúüű', hr: 'čćđšž',
    sl: 'čšž', et: 'äöõüšž', lt: 'ąčęėįšųūž', lv: 'āčēģīķļņšūž', eo: 'ĉĝĥĵŝŭ',
    el: 'άέήίόύώϊϋΐΰ', vi: 'ăâđêôơư', haw: 'āēīōūʻ', mi: 'āēīōū',
    ru: 'ёй', uk: 'їйґ', ar: 'أإآؤئ', hi: 'क़ख़ग़ज़ड़ढ़फ़य़', bn: 'ড়ঢ়য়',
    'zh-Latn': 'āáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ'
  }));

  // Use explicit keyboard associations for letters without a canonical
  // decomposition. Punctuation such as ¿ is still available by clicking.
  const bases = new Map(Object.entries({
    æ: 'a', œ: 'o', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 't', ı: 'i', ß: 's', ґ: 'г'
  }));

  function layout(tag) {
    if (typeof tag !== 'string' || tag.length > 80) return null;
    if (!tag) return ''; // An identified native row can supply its own layout.
    if (!/^[a-z]{2,3}(?:[-_]|$)/i.test(tag)) return null;
    try {
      const { language, script } = new Intl.Locale(tag.replaceAll('_', '-'));
      if (!language || ['en', 'mul', 'zxx', 'mis'].includes(language)) return null;
      if (script && script !== new Intl.Locale(language).maximize().script) return language + '-' + script;
      return language;
    } catch {
      return null;
    }
  }

  function letters(tag) {
    return rows.get(layout(tag)) || '';
  }

  function fallback(code) {
    let variants = rows.get(code) || '';
    if (code === 'vi') {
      for (const vowel of 'aăâeêioôơuưy') {
        for (const tone of '\u0301\u0300\u0309\u0303\u0323') variants += (vowel + tone).normalize();
      }
    }
    if (code === 'ja') {
      variants += 'がぎぐげござじずぜぞだぢづでどばぱびぴぶぷべぺぼぽゔガギグゲゴザジズゼゾダヂヅデドバパビピブプベペボポヴ';
    }
    return variants;
  }

  const thaiLetter = /^([ก-ฮ][ัิีึืุู]?)([่้๊๋]?)$/u;

  function build(code, variants) {
    const groups = new Map();
    for (const [item] of variants.matchAll(/\p{L}\p{M}*/gu)) {
      const value = (code === 'tr' ? item.toLocaleLowerCase('tr') : item.toLowerCase()).normalize();
      const root = bases.get(value) || thaiLetter.exec(value)?.[1] || value.normalize('NFD').replace(/\p{M}/gu, '');
      if (root === value || !/^\p{L}\p{M}*$/u.test(root)) continue;
      if (!groups.has(root)) groups.set(root, new Set([root]));
      groups.get(root).add(value);
    }
    const cycles = new Map();
    function add(items) {
      const values = [...new Set(items)];
      if (values.length < 2) return;
      values.forEach((letter, i) => cycles.set(letter, values[(i + 1) % values.length]));
    }
    for (const group of groups.values()) {
      const values = [...group];
      add(values);
      add(values.map(value => {
        if (value === 'ß') return 'ẞ';
        if (code === 'tr') return value.toLocaleUpperCase('tr');
        return value.toUpperCase().normalize();
      }));
    }
    return cycles;
  }

  // Combining marks stay attached to their base. Preserve a Thai vowel and
  // leave complex clusters, punctuation, and unrelated scripts untouched.
  function marked(letter, code) {
    const match = code === 'th' ? thaiLetter.exec(letter)
      : code === 'he' && /^([א-ת])([\u05b0-\u05b9\u05bb]?)$/u.exec(letter);
    if (!match) return '';
    const marks = code === 'th' ? '่้๊๋' : '\u05b7\u05b8\u05b6\u05b5\u05b4\u05b9\u05bb\u05b0\u05b1\u05b2\u05b3';
    const [, base, mark] = match;
    return base + marks.charAt(mark ? marks.indexOf(mark) + 1 : 0);
  }

  // Cache just the active layout. Never store the learner's text.
  let active;
  function next(letter, tag, keys) {
    if (typeof letter !== 'string' || !letter || letter.length > 8 ||
        (keys !== undefined && (typeof keys !== 'string' || keys.length > 256))) return '';
    if (!active || active.tag !== tag || active.keys !== keys) {
      const code = layout(tag);
      if (code === null) return '';
      // An empty row has no usable keys. Only a missing row uses the language defaults.
      active = { tag, keys, code, cycles: build(code, keys ?? fallback(code)) };
    }
    const value = letter.normalize();
    return active.cycles.get(value) || (keys === undefined ? marked(value, active.code) : '');
  }

  const api = Object.freeze({ letters, next });
  globalThis.RecallAccents = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
