'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { letters, next } = require('../extension/accents.js');
const { direction, languages } = require('../extension/hints.js');

// Independent first presses. A language with no applicable marks keeps
// the typed character for its usual keyboard or input method.
const examples = {
  ar: ['ا', 'أ'], bn: ['ড', 'ড়'], ca: ['c', 'ç'], cs: ['r', 'ř'], cy: ['w', 'ŵ'],
  da: ['o', 'ø'], de: ['s', 'ß'], el: ['α', 'ά'], en: ['e', ''], eo: ['h', 'ĥ'],
  es: ['n', 'ñ'], et: ['o', 'ö'], fi: ['a', 'ä'], fr: ['c', 'ç'], ga: ['i', 'í'],
  gd: ['i', 'ì'], haw: ['o', 'ō'], he: ['ב', 'בַ'], hi: ['क', 'क़'], hr: ['d', 'đ'],
  hu: ['a', 'á'], id: ['e', ''], is: ['d', 'ð'], it: ['e', 'è'], ja: ['か', 'が'],
  ko: ['한', ''], lt: ['i', 'į'], lv: ['k', 'ķ'], mi: ['a', 'ā'], ms: ['e', ''],
  nb: ['o', 'ø'], nl: ['i', 'ï'], nn: ['a', 'æ'], no: ['a', 'æ'], pl: ['l', 'ł'],
  pt: ['c', 'ç'], ro: ['t', 'ț'], ru: ['е', 'ё'], sk: ['l', 'ĺ'], sl: ['z', 'ž'],
  sv: ['a', 'å'], th: ['ก', 'ก่'], tr: ['i', 'ı'], uk: ['і', 'ї'], vi: ['d', 'đ'],
  zh: ['书', ''], 'zh-Hant': ['書', '']
};

test('the answer language determines the accent in all translation directions', () => {
  const content = readFileSync(require.resolve('../extension/content.js'), 'utf8');
  const read = vm.runInNewContext(content.replace(/\}\)\(\);\s*$/, 'return answerLanguage; })();'), {
    document: {}, window: { addEventListener() {} }, MutationObserver: class { observe() {} },
    queueMicrotask() {}, RecallMatch: require('../extension/matcher.js')
  });
  const tagged = tag => ({ getAttribute: name => name === 'lang' ? tag : null, querySelectorAll: () => [] });
  const pairs = new Set();
  for (const source of languages) {
    for (const target of languages) {
      if (source === target) continue;
      const pair = direction(source, target);
      const [letter, expected] = examples[target];
      const root = tagged(pair.source.tag);
      const bank = tagged(pair.target.tag);
      const { accentLang } = read(root, bank, []);
      assert.equal(next(letter, accentLang), expected, pair.key);
      assert.equal(letters(accentLang), letters(target), pair.key);
      pairs.add(pair.key);
    }
  }
  assert.equal(pairs.size, 2162);
});

function cycle(tag, forms, keys) {
  for (const [i, letter] of forms.entries()) {
    assert.equal(next(letter, tag, keys), forms[(i + 1) % forms.length], tag + '/' + letter);
  }
}

test('cycling preserves the case, allows repeated taps, and returns to the original', () => {
  assert.equal(letters('it-IT'), 'àèéìòù');
  cycle('it', ['e', 'è', 'é']);
  cycle('IT_it', ['E', 'È', 'É']);
  cycle('es-MX', ['U', 'Ú', 'Ü']);
  cycle('tr', ['I', 'İ']);
  cycle('tr', ['ı', 'i']);
  cycle('de', ['S', 'ẞ']);
  cycle('fr', ['o', 'ô', 'œ']);
  cycle('el', ['Α', 'Ά']);
  cycle('ja', ['ハ', 'バ', 'パ']);
  cycle('th', ['กิ', 'กิ่', 'กิ้', 'กิ๊', 'กิ๋']);
  assert.equal(next('e\u0300', 'it'), 'é');
  assert.equal(next('n\u0303', 'es'), 'n');
  assert.equal(next('Ọ', 'vi'), 'Ố');
  assert.equal(next('ơ\u0301', 'vi'), 'ờ');
  assert.equal(next('U', 'zh-Latn-pinyin'), 'Ū');
});

test('a character row determines the available accents and their order for that exercise', () => {
  cycle('', ['e', 'è', 'é'], 'ÀÁÈÉÌÍÒÓÙÚ');
  cycle('', ['क', 'क़'], 'क़');
  cycle('it', ['a', 'á', 'à'], 'ÁÀàá');
  cycle('it', ['e', 'é'], 'àéìòù');
  cycle('it', ['E', 'É'], 'é');
  assert.equal(next('e', 'it', 'àò'), '');
  assert.equal(next('e', 'it', ''), '');
  assert.equal(next('e', 'it'), 'è');
  cycle('it', ['a', 'à']);
  cycle('id', ['e', 'é'], 'É');
  assert.equal(next('e', 'id'), '');
  assert.equal(next('e', 'en-US', 'ÈÉ'), '');
  assert.equal(next('e', ''), '');
  assert.equal(next('i', 'ru-Latn'), '');
  assert.equal(letters('it-Cyrl'), '');
  assert.equal(letters('zh-Hant-TW'), '');
});

test('a restricted row also takes precedence over generated variants and combining marks', () => {
  cycle('vi', ['a', 'ă', 'â'], letters('vi'));
  cycle('ja', ['ハ', 'パ'], 'パ');
  cycle('he', ['ב', 'בִ'], 'בִ');
  cycle('th', ['กิ', 'กิ่'], 'กิ่');
  assert.equal(next('ก', 'th', 'กิ่'), '');
  for (const [tag, letter] of [['vi', 'y'], ['ja', 'か'], ['he', 'ב'], ['th', 'ก']]) {
    assert.equal(next(letter, tag, ''), '');
    assert.ok(next(letter, tag));
  }
});

test('an unsupported letter or an invalid tag never consumes a shortcut', () => {
  for (const tag of [null, 42, {}, 'it!', 'und', 'zxx', 'mul', 'en', 'undefined']) {
    assert.equal(letters(tag), '');
    assert.equal(next('a', tag, 'À'), '');
  }
  for (const raw of [null, '', 'ae', '1', '?', '!', '😊', 'a\u0308', '\u0301']) {
    assert.equal(next(raw, 'it'), '');
  }
  assert.equal(next('ה\u05bc', 'he'), '');
  assert.equal(next('ก', 'it'), '');
  assert.equal(next('a', 'ru'), '');
  assert.equal(next('a', 'it', 'À'.repeat(257)), '');
});
