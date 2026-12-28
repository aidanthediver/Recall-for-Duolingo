'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  matchChoice, matchBank, suggestBank, numberMatch, phraseMatch, typoMatch, wordSense,
  wrongMeaning, mistakeTile, reviewWord, languageKey, draftTiles, literalBank
} = require('../extension/matcher.js');

test('matches the whole choice, preserving the original index', () => {
  const choices = Object.freeze(['', 'a', 'Un café, por favor.', 'café']);
  assert.deepEqual(matchChoice('  UN\tcafe\u0301\u00A0por FAVOR! ', choices), [2]);
  assert.equal(matchChoice('Un café', choices), null);
  assert.equal(matchChoice('cafe', choices), null);
  assert.equal(matchChoice('café por', choices), null);
});

test('prefers literal choices and declines ambiguous loose matches', () => {
  assert.deepEqual(matchChoice('Sí?', ['Sí.', 'Sí?']), [1]);
  assert.deepEqual(matchChoice('sie', ['Sie', 'sie']), [1]);
  assert.deepEqual(matchChoice('sie.', ['Sie', 'sie']), [1]);
  assert.deepEqual(matchBank('sie', ['Sie', 'sie']), [1]);
  assert.deepEqual(matchChoice('好 的', ['好的', '好 的']), [1]);
  assert.equal(matchChoice('Sí', ['Sí.', 'Sí?']), null);
  assert.equal(matchChoice('SIE', ['Sie', 'sie']), null);
  assert.equal(matchChoice('same', ['same', 'same']), null);
});

test('returns an ordered set of original indices and uses each tile once', () => {
  const bank = Object.freeze(['now', 'very', '', 'good', 'very', 'it is']);
  assert.deepEqual(matchBank('It is very, very good now.', bank), [5, 1, 4, 3, 0]);
  assert.equal(matchBank('very very very', bank), null);
  assert.equal(matchBank('now good extra', bank), null);
  assert.equal(matchBank('it', bank), null);
});

test('switching selects available words in order without correcting the draft', () => {
  const labels = Object.freeze(['sono', 'scarpe', 'ci', 'Buongiorno', 'per favore', 'qui']);
  assert.deepEqual(draftTiles('buongiorno, forse CI sono!', labels, 'it'), [3, 2, 0]);
  assert.deepEqual(draftTiles('Buongiorno, ci sono scarpe qui, per favore?', labels, 'it'), [3, 2, 0, 1, 5, 4]);
  assert.deepEqual(draftTiles('per sconosciuto favore', labels, 'it'), []);
  assert.deepEqual(draftTiles('the dressing room', ['the', 'fitting', 'room'], 'en'), [0, 2]);
  assert.deepEqual(draftTiles('anda now', ['and', 'a', 'now'], 'en'), [2]);
  assert.deepEqual(draftTiles('', labels, 'it'), []);
});

test('a draft respects duplicate counts, overlapping phrases and ambiguous spellings', () => {
  assert.deepEqual(draftTiles('a a a b', ['a', 'a', 'b']), [0, 1, 2]);
  assert.deepEqual(draftTiles('a b c unknown', ['a b', 'a', 'b c']), [1, 2]);
  assert.deepEqual(draftTiles('SIE sie Sie', ['Sie', 'sie'], 'de'), [1, 0]);
  assert.deepEqual(draftTiles('IŞIK?', ['ışık'], 'tr'), [0]);
  assert.deepEqual(draftTiles('cafe', ['café'], 'fr'), []);
  assert.deepEqual(draftTiles('我爱NewYork咖啡', ['爱', 'New', '咖啡', 'York'], 'zh'), [0, 2]);
});

test('a draft cannot select only part of a contraction, compound or decimal', () => {
  assert.deepEqual(draftTiles('I can’t go', ['I', 'can', 'go'], 'en'), [0, 2]);
  assert.deepEqual(draftTiles("I'm fine", ["'m", 'fine', 'I'], 'en'), [2, 0, 1]);
  assert.deepEqual(draftTiles('re-sign 3.14', ['re', 'sign', '3', '14'], 'en'), []);
});

test('backtracks if a longest phrase or a repeated word would strand the answer', () => {
  assert.deepEqual(matchBank('a b c', ['a b', 'a', 'b c']), [1, 2]);
  assert.deepEqual(matchBank('a a b a b', ['a a', 'a b', 'a', 'a b']), [2, 1, 3]);
  assert.deepEqual(matchBank('a b', ['a', 'b', 'a b']), [2]);
});

test('preserves Latin word boundaries, diacritics, and number separators', () => {
  assert.equal(matchBank('a part', ['apart']), null);
  assert.equal(matchBank('nowhere', ['no', 'where']), null);
  assert.equal(matchBank('ou', ['où']), null);
  assert.equal(matchBank('1 000', ['1,000']), null);
  assert.equal(matchChoice('3.14', ['3,14']), null);
  assert.equal(matchChoice('año', ['ano']), null);
  assert.deepEqual(matchBank('¿Qué tal?', ['tal.', 'que', 'qué']), [2, 0]);
});

test('handles contractions and punctuation tiles without guessing missing letters', () => {
  assert.deepEqual(matchBank("L’homme n'est pas là.", ['pas', 'l\'', 'là', 'homme', 'n’est']), [1, 3, 4, 0, 2]);
  assert.deepEqual(matchBank("I'm fine!", ["'m", 'fine', 'I', '!']), [2, 0, 1, 3]);
  assert.deepEqual(matchChoice('porte‑monnaie', ['porte-monnaie']), [0]);
  assert.equal(matchBank('cant', ["can't"]), null);
  assert.equal(matchBank('re sign', ['re-sign']), null);
});

test('typed compounds can omit a tile’s hyphen without a synonym or typo correction', () => {
  const off = { typos: false, contractions: false, grammar: false, synonyms: false };
  const labels = Object.freeze(['T-shirt', 'the', 'shirt']);
  for (const draft of ['the t shirt', 'the tshirt', 'The T-SHIRT!']) {
    assert.deepEqual(matchBank(draft, labels, 'en-GB', off), [1, 0]);
    assert.deepEqual(draftTiles(draft, labels, 'en'), [1, 0]);
    assert.deepEqual(matchChoice(draft, ['the shirt', 'the T-shirt'], 'en', off), [1]);
  }
  assert.equal(literalBank('the tshirt', labels, 'en'), null);
  assert.deepEqual(matchBank('its a t shirt', ['a', 'T‑shirt', "it's"], 'en'), [2, 0, 1]);
  assert.deepEqual(matchBank('tshirts and t shirts', ['T-shirts', 'and', 'T-shirts'], 'en'), [0, 1, 2]);
  assert.deepEqual(draftTiles('the tshirt and', labels, 'en'), [1, 0]);
  assert.deepEqual(matchBank('un teeshirt', ['un tee-shirt'], 'fr'), [0]);
  assert.deepEqual(matchBank('T paita', ['T-paita'], 'fi'), [0]);
  assert.deepEqual(matchChoice('टीशर्ट', ['टी-शर्ट', 'किताब'], 'hi'), [0]);
});

test('each answer language can match a previously unseen hyphenated tile', () => {
  const { languages } = require('../extension/hints.js');
  for (const lang of languages) {
    for (const draft of ['luma nori', 'lumanori']) {
      assert.deepEqual(matchBank(draft, ['luma-nori', 'luma'], lang), [0], lang);
      assert.deepEqual(matchChoice(draft, ['luma', 'luma-nori'], lang), [1], lang);
      assert.deepEqual(draftTiles(draft, ['luma-nori', 'luma'], lang), [0], lang);
    }
  }
});

test('hyphen matching uses the supplied spelling across languages and compound lengths', () => {
  for (const [lang, label] of [
    ['en', 'mother-in-law'], ['fr', 'arc-en-ciel'], ['pt-BR', 'guarda-chuva'],
    ['de', 'E-Mail'], ['ru', 'кто-то'], ['id', 'anak-anak'], ['hi', 'धीरे-धीरे'],
    ['fil', 'araw-araw'], ['ja', 'T-シャツ'], ['he', 'בית-ספר'], ['en', '5-year-old']
  ]) {
    for (const separator of [' ', '', '-', '‑']) {
      const draft = label.replaceAll('-', separator);
      assert.deepEqual(matchBank(draft, ['other', label], lang), [1], draft);
      assert.deepEqual(matchChoice(draft, [label, 'other'], lang), [0], draft);
      assert.deepEqual(draftTiles(draft, ['other', label], lang), [1], draft);
    }
  }
  for (const draft of ['my mother-in law', 'my mother inlaw', 'my motherin-law']) {
    assert.deepEqual(matchBank(draft, ['my mother-in-law'], 'en'), [0], draft);
  }
  assert.deepEqual(matchBank('a blue green t shirt', ['T-shirt', 'a', 'blue-green'], 'en'), [1, 2, 0]);
  assert.deepEqual(matchBank("l'arc en ciel", ["l'arc-en-ciel"], 'fr'), [0]);
  assert.deepEqual(matchBank('私はTシャツを買う', ['私', 'は', 'T-シャツ', 'を', '買う'], 'ja'), [0, 1, 2, 3, 4]);
  assert.deepEqual(matchBank('我的T恤', ['我', '的', 'T-恤'], 'zh'), [0, 1, 2]);
  assert.deepEqual(matchBank('my email', ['my', 'e-mail', 'your email'], 'en'), [0, 1]);
  assert.deepEqual(matchBank('İzmir email', ['İzmir', 'e-mail'], 'en'), [0, 1]);
  assert.deepEqual(matchBank('E posta', ['e-posta'], 'tr'), [0]);
  assert.deepEqual(matchBank('בית ספר', ['בית־ספר'], 'he'), [0]);
});

test('compound matching preserves literal tiles, word boundaries, and meaning', () => {
  const labels = ['T-shirt', 'tshirt', 't', 'shirt'];
  for (const [draft, indices] of [['tshirt', [1]], ['t shirt', [2, 3]]]) {
    assert.deepEqual(matchBank(draft, labels, 'en'), indices);
    assert.deepEqual(draftTiles(draft, labels, 'en'), indices);
  }
  for (const draft of ['a tshirt tshirt', 'a tshirts', 'a t--shirt', 'a t, shirt', 'a sweater', 'a redtshirt']) {
    assert.equal(matchBank(draft, ['a', 'T-shirt'], 'en'), null, draft);
  }
  assert.equal(matchChoice('tshirt', ['T-shirt', 'T-shirt'], 'en'), null);
  assert.deepEqual(matchChoice('t shirt', ['t', 'shirt', 'T-shirt'], 'en'), [2]);
  assert.equal(matchBank('re sign', ['re-sign'], 'en'), null);
  assert.equal(matchBank('resign', ['re-sign'], 'en'), null);
  for (const [draft, tile, lang] of [
    ['recover', 're-cover', 'en'], ['resigned', 're-signed', 'en-GB'], ['coop', 'co-op', 'en'],
    ['peut être', 'peut-être', 'fr'], ['12', '1-2'], ['1 2', '1-2'], ['3', '-3'],
    ['motherinl aw', 'mother-in-law'], ['mother in, law', 'mother-in-law'],
    ['e mail', 'e--mail'], ['e mail', 'email'], ['email', 'e mail'], ['email', 'e - mail'],
    ['email', 'é-mail'], ['co oper ate', 'co-operate']
  ]) {
    assert.equal(matchBank(draft, [tile], lang || 'en'), null, draft);
    assert.deepEqual(draftTiles(draft, [tile], lang || 'en'), [], draft);
  }
  assert.deepEqual(matchBank('abc', ['ab-c', 'a-b'], 'en'), [0]);
  assert.equal(matchBank('abc', ['ab-c', 'a-bc'], 'en'), null);
  assert.equal(matchChoice('abc', ['ab-c', 'a-bc'], 'en'), null);
  assert.deepEqual(matchBank('tshirt', ['T-shirt'], 'it'), [0]);
  assert.equal(matchBank('tshirt', ['T-shirt'], ''), null);
});

test('accepts compact scripts while protecting adjacent Latin tokens', () => {
  assert.deepEqual(matchBank('ผมชอบกินข้าว', ['กิน', 'ผม', 'ข้าว', 'ชอบ']), [1, 3, 0, 2]);
  assert.deepEqual(matchBank('我爱咖啡。', ['爱', '水', '我', '咖啡']), [2, 0, 3]);
  assert.deepEqual(matchChoice('お茶 が 好き', ['お茶が好き。']), [0]);
  assert.deepEqual(matchBank('나는 학생입니다', ['입니다', '나', '는', '학생']), [1, 2, 3, 0]);
  assert.equal(matchBank('我爱NewYork', ['我', '爱', 'New', 'York']), null);
});

test('supports locale-aware case folding and invalid language tags', () => {
  assert.deepEqual(matchBank('IŞIK!', ['ışık'], 'tr'), [0]);
  assert.deepEqual(matchChoice('İstanbul', ['istanbul'], 'tr-TR'), [0]);
  assert.deepEqual(matchChoice('HELLO', ['hello'], 'a bad tag'), [0]);
});

test('an English noun with two plural forms can fit a bank in either direction', () => {
  const tiles = ['now', 'grapefruit', 'Do', 'or', 'English', 'mandarins', 'you', 'need'];
  const text = 'Do you need mandarins or grapefruits?';
  assert.deepEqual(matchBank(text, tiles, 'en-AU'), [2, 6, 7, 5, 3, 1]);
  assert.deepEqual(matchBank(text, [...tiles, 'grapefruits'], 'en'), [2, 6, 7, 5, 3, 8]);
  assert.deepEqual(matchBank('Mandarins or grapefruit?', ['grapefruits', 'mandarins or'], 'en'), [1, 0]);
  assert.deepEqual(matchBank('Two grapefruit', ['grapefruits', 'two'], 'en'), [1, 0]);
  assert.deepEqual(matchBank('Three kiwifruits.', ['three kiwifruit'], 'en'), [0]);
  assert.deepEqual(matchBank('We’re buying shrimps!', ['we', 'are buying', 'shrimp'], 'en'), [0, 1, 2]);
  assert.deepEqual(matchBank('Grapefruits', ['grapefruit']), [0]);
});

test('plural matching cannot remove ordinary plurals, negatives, or quantities', () => {
  for (const word of ['apple', 'mandarin', 'book', 'car']) {
    assert.equal(matchBank('two ' + word + 's', ['two', word], 'en'), null);
    assert.equal(matchBank('a ' + word, ['a', word + 's'], 'en'), null);
  }
  for (const word of ['a', 'one', 'each', 'this']) {
    assert.equal(matchBank(word + ' grapefruit', [word, 'grapefruits'], 'en'), null);
  }
  assert.equal(matchBank('grapefruit', ['grapefruits'], 'en'), null);
  assert.equal(matchBank('two grapefruits', ['three', 'grapefruit'], 'en'), null);
  assert.equal(matchBank('no grapefruits', ['grapefruit'], 'en'), null);
  assert.equal(matchBank('grapefruits', ['grapefruit'], 'it'), null);
  assert.equal(matchBank('grapefruits', ['grape', 'fruit'], 'en'), null);
  assert.equal(matchBank('grapefruits and grapefruits', ['grapefruit', 'and'], 'en'), null);
});

test('equivalent plurals also fit whole choices without a number correction', () => {
  assert.deepEqual(matchChoice('Grapefruits', ['orange', 'grapefruit'], 'en-GB'), [1]);
  assert.deepEqual(matchChoice('Two grapefruit', ['Two grapefruits.', 'One grapefruit.'], 'en'), [0]);
  assert.equal(numberMatch('grapefruits', ['grapefruit'], 'en', false), null);
  assert.equal(numberMatch('grapefruit', ['grapefruits'], 'en', true), null);
  assert.equal(numberMatch('The grapefruit', ['the', 'grapefruits'], 'en', true), null);
});

test('a separate number correction reports the exact changed noun in either direction', () => {
  assert.deepEqual(numberMatch('Apples!', ['pear', 'apple'], 'en-GB', false),
    { indices: [1], from: 'Apples', to: 'apple', fromPlural: true });
  assert.deepEqual(numberMatch('I need an apple', ['I need an apples'], 'en', false), null);
  assert.deepEqual(numberMatch('I need apples.', ['apple', 'I need', 'other'], 'en', true),
    { indices: [1, 0], from: 'apples', to: 'apple', fromPlural: true });
  assert.deepEqual(numberMatch('The child', ['The children!', 'A child'], 'en', false),
    { indices: [0], from: 'child', to: 'children', fromPlural: false });
  assert.deepEqual(numberMatch('the telescope', ['telescopes', 'the'], 'en', true),
    { indices: [1, 0], from: 'telescope', to: 'telescopes', fromPlural: false });
  for (const [from, to] of [['box', 'boxes'], ['family', 'families'], ['key', 'keys'],
    ['tomato', 'tomatoes'], ['woman', 'women'], ['knife', 'knives'], ['bus', 'buses']]) {
    assert.deepEqual(numberMatch(from, [to], 'en', true), { indices: [0], from, to, fromPlural: false });
    assert.deepEqual(numberMatch(to, [from], 'en', false), { indices: [0], from: to, to: from, fromPlural: true });
  }
});

test('Italian number changes respect the article and keep the rest of the answer', () => {
  for (const [from, to] of [['mela', 'mele'], ['pomodoro', 'pomodori'], ['pompelmo', 'pompelmi'],
    ['cetriolo', 'cetrioli'], ['cane', 'cani'], ['arancia', 'arance'], ['uomo', 'uomini'], ['figlio', 'figli']]) {
    assert.deepEqual(numberMatch(from, [to], 'it-IT', false), { indices: [0], from, to, fromPlural: false });
    assert.deepEqual(numberMatch(to, [from], 'it', true), { indices: [0], from: to, to: from, fromPlural: true });
  }
  assert.deepEqual(numberMatch('le mela', ['mele', 'le'], 'it', true),
    { indices: [1, 0], from: 'mela', to: 'mele', fromPlural: false });
  assert.equal(numberMatch('mela', ['meli'], 'it', false), null);
  assert.equal(numberMatch('meli', ['mela'], 'it', true), null);
  assert.equal(numberMatch('la mela', ['la', 'mele'], 'it', true), null);
  assert.equal(numberMatch('due mele', ['due', 'mela'], 'it', true), null);
});

test('number fallback declines exact matches, ambiguities, verb forms, and missing tiles', () => {
  for (const bank of [true, false]) {
    assert.equal(numberMatch('apple', ['apple', 'apples'], 'en', bank), null);
    assert.equal(numberMatch('apple', ['apple', 'apple', 'apples'], 'en', bank), null);
    assert.equal(numberMatch('book', ['books'], '', bank), null);
    assert.equal(numberMatch('book', ['books'], 'it', bank), null);
    assert.equal(numberMatch('apple', ['apples'], 'fr', bank), null);
    for (const [draft, option] of [['I book', 'I books'], ['need', 'needs'], ['is', 'i'],
      ['two cats', 'two cat'], ['one apple', 'one apples'], ['one of the cats', 'one of the cat'],
      ['the mice', 'the mices'], ['the cats are', 'the cat are'],
      ['an apple', 'an apples'], ['the water', 'the waters'], ['apple', 'pineapples'],
      ['see apples', 'see oranges'], ['no apples', 'apples'], ['my book', 'my bookcase']]) {
      assert.equal(numberMatch(draft, [option], 'en', bank), null, draft);
    }
    assert.equal(numberMatch('parlo', ['parli'], 'it', bank), null);
    assert.equal(numberMatch('ho', ['hi'], 'it', bank), null);
  }
  assert.equal(numberMatch('apple', ['apples', 'apples'], 'en', false), null);
  assert.equal(numberMatch('apple', ['apples!', 'Apples.'], 'en', false), null);
  assert.equal(numberMatch('cat and dog', ['cats and dog', 'cat and dogs'], 'en', false), null);
  assert.equal(numberMatch('apple and apple', ['apple', 'apples', 'and'], 'en', true), null);
  assert.equal(numberMatch('apple and apple', ['apple', 'and'], 'en', true), null);
  assert.equal(numberMatch('cats and dogs', ['cat', 'dog', 'and'], 'en', true), null);
  assert.equal(numberMatch('apple', ['apples', null], 'en', true), null);
  assert.equal(numberMatch('apple', Array(101).fill('apples'), 'en', true), null);
});

test('matches isolated English articles to the bank while preserving the noun', () => {
  const bank = ['an', 'apple', 'please', 'I'];
  assert.deepEqual(matchBank('One apple.', bank, 'en-GB'), [0, 1]);
  assert.deepEqual(matchBank('a apple', bank, 'en'), [0, 1]);
  assert.equal(suggestBank('one apple', bank, 'en'), 'an apple');
  assert.deepEqual(matchBank('an apple', ['one apple'], 'en'), [0]);
  assert.deepEqual(matchBank('One notebook', ['notebook', 'a'], 'en'), [1, 0]);
  assert.deepEqual(matchBank('an university', ['a university'], 'en'), [0]);
  assert.deepEqual(matchBank('one orange', ['orange', 'an', 'one'], 'en'), [2, 0]);
  assert.equal(matchBank('one pear', bank, 'en'), null);
  assert.equal(matchBank('one apples', ['an', 'apples'], 'en'), null);
  assert.equal(matchBank('one apple', bank, 'it'), null);
  assert.equal(matchChoice('one apple', ['an apple', 'a pear'], 'en'), null);
});

test('a short confirmation or polite ending stays intact when the article changes', () => {
  const tiles = ['carrots', 'need', 'right', 'carrot', 'A'];
  for (const draft of ['One carrot right', 'One carrot, right?', 'ONE CARROT,RIGHT?!', 'one carrot , Right?']) {
    assert.deepEqual(matchBank(draft, tiles, 'en-GB'), [4, 3, 2], draft);
  }
  assert.equal(suggestBank('One carrot, right?', tiles, 'en'), 'a carrot, right?');
  assert.deepEqual(matchBank('One carrot, right?', [...tiles, 'One'], 'en'), [5, 3, 2]);
  assert.deepEqual(matchBank('One orange, please!', ['please', 'an orange'], 'en'), [1, 0]);
  assert.deepEqual(matchBank('A ticket, thank you.', ['thank', 'one', 'ticket', 'you'], 'en'), [1, 2, 0, 3]);
  assert.deepEqual(matchBank('One notebook correct?', ['a', 'notebook', 'correct'], 'en'), [0, 1, 2]);
  assert.equal(matchBank('One carrot, right?', ['a', 'carrot'], 'en'), null);
  assert.equal(matchBank('One carrot, right?', [...tiles, 'two'], 'en'), null);
  assert.equal(matchBank('One carrot, right?', [...tiles, 'an'], 'en'), null);
  assert.equal(matchBank('One carrot, right?', tiles, 'it'), null);
  assert.equal(matchChoice('One carrot, right?', ['A carrot, right?'], 'en'), null);
  for (const phrase of ['carrots please', 'kilogram right', 'carrot left', 'carrot right now', 'carrot is enough']) {
    assert.equal(matchBank('one ' + phrase, ['a', phrase], 'en'), null, phrase);
  }
});

test('a quantity, ambiguous bank or sentence blocks an article guess', () => {
  assert.equal(matchBank('one apple', ['an', 'a', 'apple'], 'en'), null);
  assert.equal(matchBank('one apple', ['an', 'apple', 'two'], 'en'), null);
  assert.equal(matchBank('one apple', ['an apple', '2'], 'en'), null);
  for (const noun of ['more', 'half', 'hundred', 'day', 'of', 'not', 'third']) {
    assert.equal(matchBank('one ' + noun, ['a', noun], 'en'), null);
  }
  assert.equal(matchBank('only one apple', ['only', 'an', 'apple'], 'en'), null);
  assert.equal(matchBank('not one apple', ['not', 'an', 'apple'], 'en'), null);
  assert.equal(matchBank('one red apple', ['a', 'red', 'apple'], 'en'), null);
  assert.equal(matchBank('one apple', ['two', 'apples'], 'en'), null);
  assert.equal(matchBank('two apples', ['an', 'apple'], 'en'), null);
});

test('never guesses with empty input, missing labels, or incomplete banks', () => {
  for (const match of [matchBank, matchChoice]) {
    assert.equal(match(' ', [' ']), null);
    assert.equal(match('...', [' ', '']), null);
    assert.equal(match(null, ['']), null);
    assert.equal(match('hello', null), null);
    assert.equal(match('hello', []), null);
    assert.deepEqual(match('hello', [null, undefined, 'hello']), [2]);
  }
});

test('handles large repeated banks and bounds overlapping non-matches', () => {
  const words = Array(60).fill('a');
  assert.deepEqual(matchBank(words.join(' '), words), words.map((_, i) => i));
  assert.equal(matchBank(words.join(' ') + ' b', words), null);
  const overlapping = Array.from({ length: 20 }, (_, i) => words.slice(0, i + 1).join(' '));
  assert.equal(matchBank(words.join(' ') + ' b', overlapping), null);
});

test('fits a question to the available bank without replacing content words', () => {
  const labels = Object.freeze(['study', 'school', 'German', 'you', 'art', 'at', 'a', 'music', 'do']);
  const target = 'Do you study German at a school?';
  assert.equal(suggestBank('Do you study German in a school?', labels, 'en-GB'), target);
  assert.equal(suggestBank('You study German in a school?', labels), target);
  assert.equal(suggestBank('You study German in a school', labels, 'en', true), target);
  assert.equal(suggestBank('You study German at a school?', labels), target);
  assert.equal(suggestBank('You study German in a school.', labels), 'You study German at a school.');
  assert.deepEqual(matchBank(target, labels), [8, 3, 0, 2, 5, 6, 1]);
  assert.equal(suggestBank(target, labels), null);
  assert.equal(suggestBank('You study Italian in a school?', labels), null);
});

test('supports unfamiliar contexts, grouped tiles and a question implied by the prompt', () => {
  const labels = ['a school', 'Italian at', 'do you', 'music', 'study'];
  assert.equal(suggestBank('You study Italian in a school', labels, '', true), 'Do you study Italian at a school?');
  assert.equal(suggestBank('We work in the gallery?', ['the gallery', 'at', 'do we', 'work']),
    'Do we work at the gallery?');
  assert.equal(suggestBank('Do they live at this building?', ['they live', 'in this building']),
    'They live in this building?');
  assert.equal(suggestBank('I am at the museum.', ["I'm", 'at the museum']), "I'm at the museum.");
  assert.equal(suggestBank('They’re ready.', ['they are', 'ready']), 'They are ready.');
});

test('declines competing edits, missing tiles and changes of meaning', () => {
  assert.equal(suggestBank('We work in a shop in a mall.', ['we work', 'in', 'at', 'a', 'a', 'shop', 'mall']), null);
  assert.equal(suggestBank('We work in a shop in a mall.', ['we work', 'in', 'at', 'a', 'shop', 'mall']), null);
  for (const draft of ['You never work in a shop?', 'You work in two shops?', 'You work near a shop?',
    'You worked in a shop?', 'You work in the shop?', 'You work in a shóp?', 'They work in a shop?']) {
    assert.equal(suggestBank(draft, ['do', 'you', 'work', 'at', 'a', 'shop']), null, draft);
  }
  assert.equal(suggestBank('You work in a shop?', ['you', 'work', 'at', 'a', 'shop'], 'it'), null);
  assert.equal(suggestBank('You came from a shop?', ['you', 'came', 'to', 'a', 'shop']), null);
  assert.equal(suggestBank('You walk in a shop?', ['you', 'walk', 'at', 'a', 'shop'], 'unknown'), null);
  for (const labels of [null, [], [null], [''], Array(101).fill('at')]) {
    assert.equal(suggestBank('You work in a shop?', labels), null);
  }
  for (const draft of ['', null, ' ', 'a'.repeat(501)]) {
    assert.equal(suggestBank(draft, ['at']), null);
  }
});

test('a spare do tile does not change statements, negatives, past or modal questions', () => {
  for (const text of ['You study art.', 'You went home?', 'You did it?', 'You never study?',
    'You worked hard?', 'You are ready?', 'You can swim?', 'She studies art?']) {
    const labels = ['do', ...text.slice(0, -1).split(' ')];
    assert.equal(suggestBank(text, labels), null, text);
  }
  assert.equal(suggestBank('You work in a shop?', ['do you', 'you work in', 'work at', 'a shop']), null);
});

test('a present-tense question with need keeps the specified quantity', () => {
  const bank = ['you', 'strawberries', 'apples', 'need', 'Do', 'three'];
  assert.equal(suggestBank('You need strawberries', bank, 'en', true), 'Do you need strawberries?');
  assert.equal(suggestBank('You need two strawberries', bank, 'en', true), null);
  assert.equal(suggestBank('You need three strawberries', bank, 'en', true), 'Do you need three strawberries?');
  assert.equal(suggestBank('You needed strawberries', [...bank, 'needed'], 'en', true), null);
});

test('does not change a preposition governed by the verb', () => {
  assert.equal(suggestBank('I look in a box.', ['i', 'look', 'at', 'a', 'box'], 'en'), null);
  assert.equal(suggestBank('They shout at a man.', ['they', 'shout', 'in', 'a', 'man'], 'en'), null);
});

test('handles punctuation and apostrophe variants without losing the market tiles', () => {
  const market = ['there', 'is', 'a', 'over', 'market', 'goodbye'];
  for (const draft of ["There's a market.", 'There’s a market!', 'thereʼs a market',
    'THERE＇S A MARKET…', 'There ’ s a market?', '“There’s a market.”', "'There's a market'"]) {
    assert.deepEqual(matchBank(draft, market, 'en-GB'), [0, 1, 2, 4], draft);
  }
  assert.deepEqual(matchBank('There is a market', ['a market', 'there', '’s']), [1, 2, 0]);
  assert.deepEqual(matchChoice('There’s a market', ['There is a shop', 'There is a market.']), [1]);
  assert.equal(matchBank('Theres a market', market), null);
  assert.equal(matchBank('There’s a market', market, 'it'), null);
  assert.equal(matchBank('There’s a market', ['there', 'has', 'a', 'market']), null);
});

test('restores the apostrophe in theres before expanding is or has', () => {
  const market = ['right', 'market', "There's", 'a'];
  for (const draft of ['theres a market right', 'Theres a market, right?', 'There’s a market, right?',
    "there's a market right", 'there is a market right']) {
    assert.deepEqual(matchBank(draft, market, 'en'), [2, 3, 1, 0], draft);
  }
  assert.deepEqual(matchBank('theres a market right', [...market, 'there', 'is'], 'en'), [2, 3, 1, 0]);
  assert.deepEqual(matchBank('theres a market', ['has', 'there', 'is', 'a market'], 'en-GB'), [1, 2, 3]);
  assert.deepEqual(matchBank('theres been a delay', ['there', 'is', 'has', 'been a delay'], 'en'), [0, 2, 3]);
  assert.deepEqual(matchChoice('theres a market', ['There’s a shop', 'There’s a market'], 'en'), [1]);
  assert.deepEqual(matchBank('Theres a market right', [...market, 'Theres'], 'en'), [4, 3, 1, 0]);
  assert.equal(matchBank('theres a market', ['there', 'has', 'a market'], 'en'), null);
  assert.equal(matchBank('theres been a delay', ['there', 'is', 'been a delay'], 'en'), null);
  assert.equal(matchBank('theres a market right', market, 'it'), null);
  for (const draft of ['theirs a market right', 'theres no market right', 'theres a museum right']) {
    assert.equal(matchBank(draft, market, 'en'), null, draft);
  }
});

test('English contractions match exact words, phrase tiles and whole choices', () => {
  const bank = ['from', 'I', 'am', 'Milan', 'No', 'Rome'];
  for (const draft of ["No, I'm from Rome.", 'no i’m from rome', 'No, Iʼm from Rome',
    'No, I´m from Rome', 'No, I`m from Rome', 'No, I ’ m from Rome', 'no, im from rome']) {
    assert.deepEqual(matchBank(draft, bank, 'en-GB'), [4, 1, 2, 0, 5], draft);
    assert.deepEqual(matchChoice(draft, ['No, I am from Milan', 'No, I am from Rome'], 'en'), [1], draft);
  }
  assert.deepEqual(matchBank('no, im from milan', ['No', 'I am', 'from', 'Milan'], 'en'), [0, 1, 2, 3]);
  assert.deepEqual(matchBank('im here', ['I', '’m', 'here'], 'en'), [0, 1, 2]);
  assert.deepEqual(matchBank('Im here', ['I', 'am', 'here', 'Im'], 'en'), [3, 2]);
  assert.deepEqual(matchBank('theyre sure youve left', ['they', 'are', 'sure', 'you have', 'left'], 'en'),
    [0, 1, 2, 3, 4]);
  assert.deepEqual(matchChoice('i dont know', ['I know', 'I do not know'], 'en'), [1]);
  assert.equal(matchBank('no im not from rome', bank, 'en'), null);
  assert.equal(matchBank('no im from paris', bank, 'en'), null);
  assert.equal(matchBank('im here', ['I', 'am', 'here'], 'de'), null);
  assert.equal(matchBank('im here', ['I', 'am', 'here']), null);
});

test('English contractions accept an omitted apostrophe in tiles and choices', () => {
  const groups = [
    ['m', 'am', 'i', 'here'], ['s', 'us', 'let', 'go'],
    ['re', 'are', 'we you they there what where who how', 'ready'],
    ['ve', 'have', 'i you we they should could would might must who what where how', 'left'],
    ['ll', 'will', 'i you he she it we they there that what where who how when why', 'go'],
    ['s', 'is', 'he she it there here that what where who how when why', 'here'],
    ['s', 'has', 'he she it there that what where who how', 'been'],
    ['d', 'would', 'i you he she it we they there that what where who how when why', 'like'],
    ['d', 'had', 'i you he she it we they there that what where who how when why', 'seen'],
    ['d', 'did', 'what where who how when why', 'you']
  ];
  const cases = groups.flatMap(([suffix, verb, subjects, next]) =>
    subjects.split(' ').map(subject => [subject + "'" + suffix, subject + ' ' + verb, next]));
  for (const verb of 'is are was were do does did have has had could would should must might need dare may ought'.split(' ')) {
    cases.push([verb + "n't", verb + ' not', 'go']);
  }
  cases.push(["won't", 'will not', 'go'], ["can't", 'can not', 'go'], ["shan't", 'shall not', 'go']);
  for (const [short, full, next] of cases) {
    const omitted = short.replaceAll("'", '');
    const draft = omitted + ' ' + next;
    assert.deepEqual(matchBank(draft, [next, short], 'en-US'), [1, 0], draft);
    assert.deepEqual(matchBank(draft, [...full.split(' '), next], 'en'), [0, 1, 2], draft);
    assert.deepEqual(matchChoice(draft, ['other', full + ' ' + next], 'en-GB'), [1], draft);
    assert.deepEqual(matchChoice(omitted, [short], 'en'), [0], omitted);
  }
});

test('literal words take precedence and contraction guesses preserve meaning', () => {
  for (const [literal, short] of [['well', 'we’ll'], ['were', 'we’re'], ['ill', 'I’ll'], ['cant', 'can’t'],
    ['wont', 'won’t'], ['its', 'it’s'], ['id', 'I’d'], ['shed', 'she’d'], ['hell', 'he’ll'], ['lets', 'let’s']]) {
    assert.deepEqual(matchChoice(literal, [short, literal], 'en'), [1], literal);
    assert.deepEqual(matchBank(literal, [short, literal], 'en'), [1], literal);
  }
  assert.deepEqual(matchBank('ill go', ['I', 'will', 'go', 'I’ll'], 'en'), [3, 2]);
  assert.deepEqual(matchChoice('i cant go', ['I can go', 'I cannot go'], 'en'), [1]);
  assert.equal(matchChoice('i cant go', ['I can go'], 'en'), null);
  assert.equal(matchChoice('they wont come', ['They will come'], 'en'), null);
  assert.equal(matchChoice('hed read it', ['He had read it', 'He would read it'], 'en'), null);
  assert.deepEqual(matchBank('id need help', ['I', 'had', 'would', 'need', 'help'], 'en'), [0, 2, 3, 4]);
  assert.deepEqual(matchChoice('shed listen', ['She would listen', 'She had listen'], 'en'), [0]);
  assert.deepEqual(matchChoice('its red', ['It is red'], 'en'), [0]);
  assert.equal(matchChoice('Where did you go?', ['Where would you go?'], 'en'), null);
  assert.equal(matchBank('What would he say', ['what', 'did', 'he', 'say'], 'en'), null);
  assert.deepEqual(matchChoice('Where did you go?', ['Where’d you go?'], 'en'), [0]);
  assert.equal(matchChoice('whered you go', ['Where did you go?', 'Where would you go?'], 'en'), null);
  assert.deepEqual(matchBank('howd you know', ['you', 'know', 'how', 'did'], 'en'), [2, 3, 0, 1]);
  assert.equal(matchBank('shes gone', ['she', 'is', 'has', 'gone'], 'en'), null);
  assert.equal(matchBank('the chefs knife', ['the', 'chef', 'is', 'knife'], 'en'), null);
  assert.equal(matchBank('well go', ['we', 'will', 'go'], 'de'), null);
  assert.deepEqual(matchBank('im sure youre right and theyre glad its here',
    ['I', 'am', 'sure', 'you', 'are', 'right', 'and', 'they', 'are', 'glad', 'it', 'is', 'here'], 'en'),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('compound contractions can omit either or both marks', () => {
  for (const word of ['wouldntve', 'wouldnt’ve', 'wouldn’tve']) {
    assert.deepEqual(matchBank('I ' + word + ' known', ['I', 'would', 'not', 'have', 'known'], 'en'), [0, 1, 2, 3, 4]);
    assert.deepEqual(matchChoice('I ' + word + ' known', ['I wouldn’t’ve known'], 'en'), [0]);
  }
  assert.deepEqual(matchBank('yall shouldve left', ['you', 'all', 'should', 'have', 'left'], 'en'), [0, 1, 2, 3, 4]);
  assert.deepEqual(matchBank('idve known', ['I', 'would', 'have', 'known'], 'en'), [0, 1, 2, 3]);
  assert.deepEqual(matchBank('I aint ready', ['I', 'ain’t', 'ready'], 'en'), [0, 1, 2]);
  assert.deepEqual(matchBank('cè un mercato', ['un', 'mercato', 'c’è'], 'it'), [2, 0, 1]);
  assert.deepEqual(matchChoice('jai faim', ['J’ai faim', 'Il a faim'], 'fr'), [0]);
  assert.equal(matchBank('ce un mercato', ['un', 'mercato', 'c’è'], 'it'), null);
});

test('restores omitted apostrophes without stripping marks from the answer', () => {
  const bank = ['I', 'am', 'here', 'and', 'you', 'are', 'not'];
  assert.deepEqual(matchBank('im here and you arent', bank, 'en'), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(matchChoice('im here and you arent', ['I am here and you are', bank.join(' ')], 'en'), [1]);
  assert.equal(matchBank("i''m here and you aren''t", bank, 'en'), null);
  assert.equal(matchBank('im here and you arent', bank.slice(0, -1), 'en'), null);
});

test('matches several independent contractions, including negatives and split tiles', () => {
  assert.deepEqual(matchBank('I’m sure they’ll come.', ['I', 'am', 'sure', 'they will', 'come']), [0,1,2,3,4]);
  assert.deepEqual(matchBank("I don't think that's right", ['that', 'right', 'think', 'not', 'do', 'I', 'is']),
    [5,4,3,2,0,6,1]);
  assert.deepEqual(matchBank("There's been a delay", ['there', 'has', 'been a delay']), [0,1,2]);
  assert.deepEqual(matchChoice('She has been here', ['She’s been here']), [0]);
  assert.deepEqual(matchChoice('She’s lived here', ['She is lived here', 'She has lived here']), [1]);
  assert.deepEqual(matchChoice('He’s studied hard', ['He has studied hard', 'He is studied hard']), [0]);
  assert.equal(matchChoice('She’s read the book', ['She is read the book']), null);
  assert.equal(matchChoice('He’s finished', ['He is finished', 'He has finished']), null);
  assert.deepEqual(matchChoice('Let us go!', ['Let’s go.']), [0]);
  assert.deepEqual(matchChoice('We cannot stay', ['we can’t stay']), [0]);
  assert.deepEqual(matchBank("I won't go.", ['will', 'not', 'go', 'I']), [3,0,1,2]);
  assert.deepEqual(matchBank('We are not going', ['we', "aren't", 'going']), [0,1,2]);
  assert.equal(matchBank('He’s gone', ['he', 'has', 'is', 'gone']), null);
  assert.equal(matchBank("There's no market", ['there', 'is', 'a', 'market']), null);
  assert.equal(matchBank("The chef's knife", ['the', 'chef', 'is', 'knife']), null);
  assert.equal(matchBank('He isn’t here', ['he', 'is', 'here']), null);
  assert.equal(matchChoice("I can't go", ['I cannot go', 'I can not go']), null);
});

test('English OK and okay are alternate spellings even with corrections off', () => {
  const off = { typos: false, contractions: false, grammar: false, synonyms: false };
  const bank = ['Okay', 'the', 'dress', 'is', 'here', 'sweater'];
  assert.deepEqual(draftTiles('ok, the', bank, 'en'), [0, 1]);
  assert.deepEqual(draftTiles('okay', ['OK'], 'en'), [0]);
  assert.deepEqual(draftTiles('OK', ['Okay', 'OK'], 'en'), [1]);
  assert.deepEqual(draftTiles('ok', ['Okay'], 'it'), []);
  assert.deepEqual(matchBank('ok, the dress is here', bank, 'en', off), [0, 1, 2, 3, 4]);
  assert.deepEqual(matchBank('Okay, the dress is here!', ['here', 'OK', 'the dress', 'is'], 'en-GB', off), [1, 2, 3, 0]);
  assert.deepEqual(matchBank('OK, the dress is here', [...bank, 'ok'], 'en'), [6, 1, 2, 3, 4]);
  assert.deepEqual(matchChoice('Is it okay?', ['Is it OK?', 'It is OK.'], 'en', off), [0]);
  assert.equal(matchBank('OK, the coat is here', bank, 'en'), null);
  for (const text of ['o', 'okey', 'okays', 'book', 'non-OK', 'okayish']) {
    assert.equal(matchBank(text, ['OK', 'okay'], 'en'), null, text);
  }
  for (const lang of ['it', 'fr', '']) assert.equal(matchBank('ok', ['okay'], lang), null);
});

test('opening oh and ah are interchangeable only when the rest of the sentence fits', () => {
  const labels = ['Ah', 'I', 'need', 'a', 'mandarin', 'you', 'good evening'];
  assert.deepEqual(matchBank('Oh, I need a mandarin.', labels, 'en'), [0, 1, 2, 3, 4]);
  assert.deepEqual(matchBank('OH! I need a mandarin!', [...labels, 'Oh']), [7, 1, 2, 3, 4]);
  assert.deepEqual(matchBank('Ah I need a mandarin', ['Oh, I', 'need a', 'mandarin']), [0, 1, 2]);
  assert.deepEqual(matchBank('Oh, there’s a market!', ['ah', 'there is', 'a market']), [0, 1, 2]);
  assert.equal(matchBank('A, I need a mandarin', labels), null);
  assert.equal(matchBank('Oh, I need a tomato', labels), null);
  assert.equal(matchBank('Oh, I do not need a mandarin', labels), null);
  assert.equal(matchBank('Oh, I need a mandarin', labels, 'fr'), null);
  assert.equal(matchChoice('oh', ['ah']), null);
  assert.equal(matchChoice('Say oh to me', ['Say ah to me']), null);
});

test('an opening acknowledgement and plural agreement can change together', () => {
  const bank = Object.freeze(['strawberries', 'are', 'you', 'there', 'any', 'Sure']);
  for (const opening of ['Of course, ', 'Certainly ', 'Sure! ']) {
    for (const verb of ['there’s', "there's", 'there is', 'theres']) {
      const draft = opening + verb + ' strawberries!';
      assert.deepEqual(phraseMatch(draft, bank, 'en-GB'), { indices: [5, 3, 1, 0], agreement: true }, draft);
    }
  }
  for (const verb of ['there’re', 'there are']) {
    assert.deepEqual(phraseMatch('Of course, ' + verb + ' strawberries!', bank, 'en'),
      { indices: [5, 3, 1, 0], agreement: false });
  }
  assert.deepEqual(phraseMatch("Sure, there's strawberries", [...bank, 'is'], 'en'),
    { indices: [5, 3, 1, 0], agreement: true });
  assert.deepEqual(phraseMatch("There's two children here.", ['here', 'two children', 'there are'], 'en'),
    { indices: [2, 1, 0], agreement: true });
});

test('an affirmative reply needs one complete alternative and preserves the rest', () => {
  assert.deepEqual(phraseMatch('Sure, three apples!', ['three', 'of course', 'apples'], 'en'),
    { indices: [1, 0, 2], agreement: false });
  assert.deepEqual(phraseMatch('Of course three apples', ['Sure', 'three', 'apples'], 'en'),
    { indices: [0, 1, 2], agreement: false });
  assert.deepEqual(phraseMatch('Sure I can help', ['can help', 'certainly', 'I'], 'en'),
    { indices: [1, 2, 0], agreement: false });
  assert.deepEqual(phraseMatch('Certainly!', ['course', 'of'], 'en'), { indices: [1, 0], agreement: false });
  assert.equal(phraseMatch('Certainly!', ['of course', 'sure'], 'en'), null);
  assert.equal(phraseMatch('Of course!', ['of course', 'sure'], 'en'), null);
  assert.equal(phraseMatch('Sure, three apples', ['of course', 'two apples'], 'en'), null);
  assert.equal(phraseMatch('Sure, three apples', ['of course', 'three pears'], 'en'), null);
  assert.equal(phraseMatch('Sure!', ['of course'], 'fr'), null);
  assert.equal(phraseMatch('Sure!', ['of course'], ''), null);
});

test('agreement and affirmative matching reject uncertain meanings and malformed banks', () => {
  for (const [draft, candidate] of [
    ['I am sure', 'I am certainly'], ['Sure of it', 'Certainly of it'], ['Sure thing', 'Of course thing'],
    ['Of course not!', 'Sure not'], ['Sure is nice', 'Certainly is nice'],
    ['There is a strawberry', 'There are a strawberry'], ['There’s news', 'There are news'],
    ['There’s no strawberries', 'There are strawberries'], ['There’s two apples', 'There are three apples'],
    ['There’s been changes', 'There are been changes'], ['There is fruit', 'There are fruit']
  ]) assert.equal(phraseMatch(draft, [candidate], 'en'), null, draft);
  for (const labels of [null, [], [''], [null], Array(101).fill('sure')]) {
    assert.equal(phraseMatch('Certainly!', labels, 'en'), null);
  }
});

test('literal answers survive every setting and mixed rewrites require each enabled rule', () => {
  const allOff = { contractions: false, grammar: false, synonyms: false };
  const text = 'Oh, we’re buying shrimps!';
  const alternative = ['Ah we are buying shrimp'];
  for (const match of [matchChoice, matchBank]) {
    assert.deepEqual(match(text, ["Oh we're buying shrimps"], 'en', allOff), [0]);
    assert.deepEqual(match(text, alternative, 'en'), [0]);
    for (const key of Object.keys(allOff)) {
      assert.equal(match(text, alternative, 'en', { [key]: false }), null, key);
    }
    assert.deepEqual(match('Oh, I know', ['Ah I know'], 'en', { ...allOff, synonyms: true }), [0]);
    assert.deepEqual(match('grapefruits', ['grapefruit'], 'en', { ...allOff, grammar: true }), [0]);
    assert.deepEqual(match('theres a market', ["There's a market"], 'en', { ...allOff, contractions: true }), [0]);
    assert.equal(match('theres a market', ["There's a market"], 'en', allOff), null);
    assert.equal(match('there is a market', ["There's a market"], 'en', allOff), null);
    assert.equal(match('cest', ["c'est"], 'fr', { contractions: false }), null);
  }
});

test('question, article and preposition suggestions respect disabled rules on every pass', () => {
  const noGrammar = { grammar: false };
  const school = ['Do', 'you', 'study', 'at', 'a', 'school'];
  assert.equal(matchBank('one apple', ['an apple'], 'en', noGrammar), null);
  assert.equal(suggestBank('one apple', ['an apple'], 'en', false, noGrammar), null);
  assert.equal(suggestBank('You study at a school', school, 'en', true, noGrammar), null);
  assert.equal(suggestBank('Do you study in a school?', school, 'en', false, noGrammar), null);
  assert.equal(suggestBank('They’re ready.', ['they are', 'ready'], 'en', false, noGrammar), 'They are ready.');
  for (const [draft, labels] of [
    ['We’re studying in a school', ['We are studying', 'at a school']],
    ['You know it’s here?', ['Do you know', 'it is here']]
  ]) {
    assert.ok(suggestBank(draft, labels, 'en'));
    assert.equal(suggestBank(draft, labels, 'en', false, { contractions: false }), null);
  }
});

test('acknowledgements, agreement and contractions can be switched independently', () => {
  const bank = ['Sure', 'there', 'are', 'strawberries'];
  const indices = [0, 1, 2, 3];
  for (const key of ['contractions', 'grammar', 'synonyms']) {
    assert.equal(phraseMatch('Of course, theres strawberries', bank, 'en', { [key]: false }), null, key);
  }
  assert.deepEqual(phraseMatch('Sure, there is strawberries', bank, 'en', { synonyms: false, contractions: false }),
    { indices, agreement: true });
  assert.deepEqual(phraseMatch('Certainly there are strawberries', bank, 'en', { grammar: false, contractions: false }),
    { indices, agreement: false });
  assert.equal(phraseMatch('Certainly there’re strawberries', bank, 'en', { contractions: false }), null);
  assert.equal(phraseMatch('Sure, there’s strawberries', bank, 'en', { contractions: false }), null);
});

test('final swaps recover a known word without repairing a wrong meaning', () => {
  const labels = ['the', 'hat', 'is', 'white'];
  for (const draft of ['whiet', 'WHIET', 'whiite']) {
    assert.deepEqual(typoMatch('The hat is ' + draft, labels, 'en-GB', true),
      { indices: [0, 1, 2, 3], from: draft, to: 'white' });
  }
  for (const word of ['yellow', 'whyte', 'wight', 'whit', 'whiiet']) {
    assert.equal(typoMatch('The hat is ' + word, labels, 'en', true), null);
  }
  for (const [lang, draft, tile] of [
    ['it', 'bianoc', 'bianco'], ['fr', 'roueg', 'rouge'], ['tr', 'byeaz', 'beyaz'],
    ['es', 'amarilol', 'amarillo'], ['en', 'bleu', 'blue'], ['de', 'schwraz', 'schwarz'],
    ['en', 'sweaetr', 'sweater'], ['it', 'maglinoe', 'maglione'], ['uk', 'біилй', 'білий']
  ]) assert.deepEqual(typoMatch(draft, [tile], lang, true), { indices: [0], from: draft, to: tile });
  assert.equal(typoMatch('whiet', ['white', 'whiet'], 'en', true), null);
  assert.equal(typoMatch('the hut is whiet', labels, 'en', true), null);
  assert.equal(typoMatch('quiet', ['quite'], 'en', true), null);
});

test('one repeated letter or adjacent swap can recover a complete answer', () => {
  const labels = Object.freeze(['of course', 'strawberry', 'now', 'a']);
  for (const word of ['strawberryy', 'sstrawberry', 'strawwberry', 'strawberrry', 'strwaberry']) {
    assert.deepEqual(typoMatch('A ' + word + '!', labels, 'en-GB', true),
      { indices: [3, 1], from: word, to: 'strawberry' });
  }
  assert.deepEqual(typoMatch('Of course, three appples', ['three apples', 'of course'], 'en', true),
    { indices: [1, 0], from: 'appples', to: 'apples' });
  assert.deepEqual(typoMatch('Una fraogla', ['una pera', 'una fragola'], 'it', false),
    { indices: [1], from: 'fraogla', to: 'fragola' });
  assert.deepEqual(typoMatch('Un cafe\u0301é', ['un café', 'un cafe'], 'fr', false),
    { indices: [0], from: 'caféé', to: 'café' });
});

test('one missing space recovers a full answer with the available tiles or a unique choice', () => {
  const input = 'A daughter, anda sister!';
  assert.deepEqual(typoMatch(input, ['sister', 'a', 'and', 'a', 'daughter'], 'en-GB', true),
    { indices: [1, 4, 2, 3, 0], from: 'anda', to: 'and a' });
  assert.deepEqual(typoMatch(input, ['a daughter and a brother', 'a daughter and a sister'], 'en', false),
    { indices: [1], from: 'anda', to: 'and a' });
  assert.deepEqual(typoMatch('I need anapple.', ['an apple', 'need', 'I'], 'en', true),
    { indices: [2, 1, 0], from: 'anapple', to: 'an apple' });
  assert.deepEqual(typoMatch('Ho una mela euna pera', ['una', 'mela', 'ho', 'pera', 'e', 'una'], 'it', true),
    { indices: [2, 0, 1, 4, 5, 3], from: 'euna', to: 'e una' });
});

test('missing spaces cannot reuse tiles, change meanings, or choose between ambiguous splits', () => {
  for (const [text, labels] of [
    ['a daughter anda sister', ['a', 'daughter', 'and', 'sister']],
    ['a daughter anda sister', ['a', 'daughter', 'and', 'a', 'sister', 'an', 'da']],
    ['a daughter anda sister', ['a', 'daughter', 'and', 'a', 'sister', 'anda']],
    ['a daughter anda sisterr', ['a', 'daughter', 'and', 'a', 'sister']],
    ['anda', ['and', 'a']], ['stay apart', ['stay', 'a', 'part']],
    ['go nowhere', ['go', 'now', 'here']], ['look into it', ['look', 'in', 'to', 'it']],
    ['I donot know', ['I', 'do', 'not', 'know']], ['I need twoapples', ['I', 'need', 'two', 'apples']]
  ]) assert.equal(typoMatch(text, labels, 'en', true), null, text);
  assert.equal(typoMatch('a daughter anda sister', ['a daughter and a sister', 'A daughter and a sister!'], 'en', false), null);
});

test('a typo must be unique, leave all other words intact, and preserve accents', () => {
  for (const [text, labels] of [
    ['a strawberryy', ['a', 'strawberryy', 'strawberry']],
    ['aapplee', ['applee', 'aapple']],
    ['a strawberryyy', ['a', 'strawberry']],
    ['appples and pearr', ['apples', 'pears', 'pear', 'and']],
    ['an appple', ['a', 'apple']],
    ['threee apples', ['three', 'apples']],
    ['11 strawberries', ['1', 'strawberries']],
    ['I neverr eat cake', ['I never eat cake']],
    ['dessert', ['desert']], ['latter', ['later']], ['quiet', ['quite']],
    ['discuss', ['discus']], ['escapee', ['escape']],
    ['glass', ['glas']], ['caffèè', ['caffe']], ['banana', ['banána']],
    ['Blueberries or strdsadasawberries', ['Blueberries', 'or', 'strawberries']]
  ]) assert.equal(typoMatch(text, labels, 'en', true), null, text);
  assert.equal(typoMatch('strawberryy', ['strawberry', 'Strawberry'], 'en', false), null);
  assert.equal(typoMatch('strawberryy', ['strawberry pie'], 'en', false), null);
  for (const labels of [[], null, [null], [''], Array(101).fill('strawberry')]) {
    assert.equal(typoMatch('strawberryy', labels, 'en', true), null);
  }
});

test('opening greetings preserve the question and isolate an unrelated mistake', () => {
  const prompt = 'Salve, ci sono scarpe?';
  const labels = ['shoes', 'Hello', 'there', 'are'];
  for (const source of ['it-IT', '']) {
    const match = (draft, bank = labels, settings) => wordSense(prompt, draft, bank, 'en-GB', source, settings);
    assert.deepEqual(match('Hi, are there shoes?'), { indices: [1, 3, 2, 0], from: 'Hi', to: 'hello' });
    assert.deepEqual(match('hi are there any shoes')?.indices, [1, 3, 2, 0]);
    assert.deepEqual(match('Hello, are there any shoes?')?.indices, [1, 3, 2, 0]);
    assert.deepEqual(match('Hi, are there any shoes?', [...labels, 'any'])?.indices, [1, 3, 2, 4, 0]);
    assert.deepEqual(match('Hi, where’s the shoes?'), { review: "where's" });
    assert.deepEqual(match('Hi, where are the shoes?'), { review: 'where' });
    assert.deepEqual(match('Hi, are there boots?'), { review: 'boots' });
    assert.equal(match('Hi, are there no shoes?')?.indices, undefined);
    assert.equal(match('Hi, are there any shoes?', labels, { grammar: false })?.indices, undefined);
    assert.equal(match('Hi, are there shoes?', labels, { synonyms: false }), null);
    assert.equal(match('Hi, are there shoes?', [...labels, 'hi']), null);
    assert.equal(match('Hi'), null);
    assert.equal(match('Hiromi, are there shoes?'), null);
    assert.equal(match('Goodbye, are there shoes?'), null);
  }
  assert.deepEqual(wordSense('Salve!', 'Hello!', ['Hi'], 'en', 'it')?.indices, [0]);
  assert.equal(wordSense('Buonasera!', 'Hi', ['Hello'], 'en', 'it'), null);
  assert.equal(wordSense('Salve!', 'Hi', ['Hello'], 'en', 'es'), null);
  assert.equal(wordSense('Salve!', 'Hi', ['Hello'], 'en', 'en'), null);
  assert.equal(wordSense('Salve!', 'Hi', ['Hello'], 'en', 'invalid tag'), null);
  assert.equal(wordSense('Do you say hi?', 'Hi', ['Hello'], 'en', 'it'), null);
});

test('greeting profiles recognise openings in every direction and preserve the remainder', () => {
  const { languages, direction } = require('../extension/hints.js');
  const { greetingForms } = require('../extension/matcher.js');
  assert.deepEqual(Object.keys(greetingForms).sort(), [...languages].sort());
  const checked = new Set();
  for (const source of languages) {
    for (const target of languages) {
      if (source === target) continue;
      const pair = direction(source, target);
      const cue = greetingForms[source][0];
      const forms = greetingForms[target];
      const fit = (question, text) => wordSense(question, text, ['Alex', forms[0]], pair.target.tag, pair.source.tag);
      const draft = forms.at(-1) + ', Alex!';
      const prompt = cue + ', Alex!';
      if (forms.length > 1) {
        assert.deepEqual(fit(prompt, draft)?.indices, [1, 0], pair.key);
        assert.equal(fit('Alex!', draft), null, pair.key);
      } else {
        // A profile with one opening has no evidence for inventing a second.
        assert.deepEqual(matchBank(draft, ['Alex', forms[0]], pair.target.tag), [1, 0], pair.key);
        assert.equal(fit(prompt, 'xyz, Alex!'), null, pair.key);
      }
      assert.equal(fit(prompt, forms.at(-1) + ', Max!')?.indices, undefined, pair.key);
      checked.add(pair.key);
    }
  }
  assert.equal(checked.size, 2162);
});

test('greetings handle scripts, punctuation, grouped tiles, and conflicting alternatives', () => {
  for (const [prompt, draft, bank, target, source] of [
    ['你好，Alex！', 'Hi, Alex!', ['Hello Alex'], 'en', 'zh-Hant'],
    ['Hello, Alex!', 'Ciao, Alex!', ['Salve Alex'], 'it', 'en'],
    ['Hola, Alex.', 'Dia dhuit, Alex!', ['Dia', 'duit', 'Alex'], 'ga', 'es'],
    ['こんにちは、Alex！', 'Salut Alex', ['Bonjour', 'Alex'], 'fr', 'ja'],
    ['Salut, Alex !', 'أهلا، Alex', ['مرحبا', 'Alex'], 'ar', 'fr'],
    ['¡Hola, Alex!', 'Hallo, Alex!', ['Hoi', 'Alex'], 'nl', 'es']
  ]) {
    assert.deepEqual(wordSense(prompt, draft, bank, target, source)?.indices, bank.map((_, i) => i), prompt);
  }
  assert.equal(wordSense('Hello!', 'أهلا', ['مرحبا', 'مرحبًا'], 'ar', 'en'), null);
});

test('agreement replies use the source and target profiles in every named direction', () => {
  const { languages, direction } = require('../extension/hints.js');
  const { agreementForms } = require('../extension/matcher.js');
  assert.deepEqual(Object.keys(agreementForms).sort(), [...languages].sort());
  const checked = new Set();
  for (const source of languages) {
    const [yes, cue] = agreementForms[source];
    for (const target of languages) {
      if (source === target) continue;
      const pair = direction(source, target);
      const forms = agreementForms[target];
      const [prefix, phrase] = forms;
      const draft = forms.at(-1);
      const bank = [phrase, prefix];
      const prompt = yes + ', ' + cue;
      const typed = prefix + ', ' + draft;
      const fit = (question, text) => wordSense(question, text, bank, pair.target.tag, pair.source.tag);
      assert.deepEqual(fit(prompt, typed)?.indices, [1, 0], pair.key);
      assert.equal(fit(prompt, draft), null, pair.key);
      assert.equal(fit(cue, typed), null, pair.key);
      assert.equal(fit(prompt + '?', typed), null, pair.key);
      checked.add(pair.key);
    }
  }
  assert.equal(checked.size, 2162);
});

test('equivalent replies keep script, punctuation, and direction separate', () => {
  for (const [prompt, draft, tiles, source, target] of [
    ['نعم، حسنًا.', 'はい、オッケー。', ['はい', 'オーケー'], 'ar', 'ja-JP'],
    ['はい、オーケー。', 'نعم، تمام', ['نعم', 'حسنًا'], 'ja', 'ar'],
    ['是的，好的。', 'Sí, de acuerdo.', ['Sí', 'está bien'], 'zh-Hant', 'es-MX'],
    ['Yes, okay.', '是的，可以。', ['是的', '好的'], 'en-AU', 'zh-TW'],
    ['Oui, d’accord.', 'Ja, greitt!', ['Ja', 'i orden'], 'fr', 'nn'],
    ['Evet, tamam.', 'Oui, ça me va.', ['Oui', 'd’accord'], 'tr', 'fr']
  ]) {
    assert.deepEqual(wordSense(prompt, draft, tiles, target, source)?.indices, [0, 1], prompt);
    assert.equal(wordSense(prompt, draft, tiles, source, target), null, prompt);
    assert.equal(wordSense(prompt, draft, tiles, target, source, { synonyms: false }), null);
  }
  const bank = ['Sí', 'está bien'];
  for (const [prompt, draft, source] of [
    ['Yes, okay.', 'Sí, de acuerdo.', 'fr'], ['Yes, okay.', 'Sí, no estoy de acuerdo.', 'en'],
    ['Yes, okay.', 'Sí, de acuerdo.', 'und'], ['Yes, okay.', 'Sí, de acuerdo.', 'es'],
    ['نعم، تمام؟', 'Sí, de acuerdo.', 'ar'], ['OK', 'de acuerdo', ''],
    ['Sì, va bene.', 'Sí, de acuerdo.', 'en'], ['是的，不可以。', 'Sí, de acuerdo.', 'zh']
  ]) assert.equal(wordSense(prompt, draft, bank, 'es', source), null);
});

test('va bene prefers a complete equivalent reply and preserves an explicit yes', () => {
  const bank = ['fine', 'Yes', 'No', 'that’s', 'here'];
  for (const draft of ['yes, okay', 'Yes OK!', 'yes, it’s fine.']) {
    assert.deepEqual(wordSense('Sì, va bene.', draft, bank, 'en-GB', 'it-IT').indices, [1, 3, 0]);
  }
  assert.deepEqual(wordSense('Sì, va bene.', 'Yes, that’s fine!', ['Yes Okay'], 'en', ''),
    { indices: [0], from: "that's fine", to: 'okay' });
  assert.deepEqual(wordSense('Va bene.', 'OK', ['That is', 'fine'], 'en', 'it'),
    { indices: [0, 1], from: 'OK', to: 'that is fine' });
  assert.deepEqual(wordSense('Sì va bene!', 'Yes, okay.', ['Fine', 'Yes'], 'en', 'it'),
    { indices: [1, 0], from: 'okay', to: 'fine' });
  assert.deepEqual(wordSense('Va bene.', 'Fine.', ['OK'], 'en', 'it').indices, [0]);
});

test('va bene leaves literal wording, questions, negatives and unrelated uses alone', () => {
  const prompt = 'Sì, va bene.';
  const bank = ['Yes', 'that’s', 'fine'];
  for (const [question, answer, labels = bank, target = 'en', source = 'it', settings] of [
    [prompt, 'Yes okay', [...bank, 'OK']], [prompt, 'Yes fine'], [prompt, 'Okay'],
    [prompt, 'No, okay'], [prompt, 'Yes, that is not fine'], [prompt, 'Yes, okay?'],
    [prompt, 'Yes okay', ['fine']], [prompt, 'Yes okay', ['Yes', 'not fine']],
    ['Va bene.', 'Yes, okay'], ['Sì, va bene?', 'Yes okay'], ['Sì, non va bene.', 'Yes okay'],
    ['Sì, va bene così.', 'Yes okay'], ['Sì, tutto va bene.', 'Yes okay'],
    [prompt, 'Yes okay', bank, 'es'], [prompt, 'Yes okay', bank, 'en', 'fr'],
    [prompt, 'Yes okay', bank, 'en', 'it', { synonyms: false }],
    [prompt, 'Yes, it’s fine', ['Yes Okay'], 'en', 'it', { contractions: false }]
  ]) assert.equal(wordSense(question, answer, labels, target, source, settings), null, String([question, answer]));
});

test('cassa accepts checkout in a matching location question without opening a definition', () => {
  const prompt = 'Buongiorno, dov’è la cassa?';
  const draft = 'Good morning, where is the checkout?';
  const bank = ['register', 'Good', 'where', 'the', 'is', 'cash', 'morning'];
  const answer = { indices: [1, 6, 2, 4, 3, 5, 0], from: 'checkout', to: 'cash register' };
  for (const source of ['it-IT', '']) {
    assert.deepEqual(wordSense(prompt, draft, bank, 'en-GB', source), answer);
    assert.deepEqual(wordSense(prompt, 'Good morning, where’s the checkout?', bank, 'en', source), answer);
  }
  assert.deepEqual(wordSense(prompt, draft, ['cash register', 'where’s', 'the', 'Good morning'], 'en', 'it'),
    { ...answer, indices: [3, 1, 2, 0] });
  for (const [question, text, labels, source = 'it', settings] of [
    [prompt, draft, bank, 'it', { synonyms: false }],
    [prompt, draft, bank, 'es'], [prompt, draft, [...bank, 'checkout']],
    [prompt, 'Good morning, where is the cashier?', bank],
    [prompt, 'Good morning, where is a checkout?', [...bank, 'a']],
    [prompt, 'Where is the checkout?', bank],
    ['Buongiorno, dov’è la casa?', draft, bank],
    ['Scusi, dov’è la cassa?', draft, bank],
    ['Buongiorno, dov’è la cassa di legno?', draft, bank]
  ]) assert.equal(wordSense(question, text, labels, 'en', source, settings), null, String([question, text]));
});

test('camerino accepts the complete equivalent room phrase in a location question', () => {
  const prompt = 'Scusi, dov’è il camerino?';
  const bank = ['Good', 'where', 'me', 'room', 'Excuse', 'Hello', 'fitting', 'the', 'is'];
  const answer = { indices: [4, 2, 1, 8, 7, 6, 3], from: 'dressing room', to: 'fitting room' };
  for (const source of ['', 'it-IT']) {
    for (const draft of ['excuse me where is the dressing room', 'Excuse me, where’s the dressing room?',
      'excuse me wheres the dressing room']) {
      assert.deepEqual(wordSense(prompt, draft, bank, 'en-GB', source), answer);
    }
  }
  assert.deepEqual(wordSense('Dove è il camerino?', 'Where is the fitting room?',
    ['the dressing room', 'Where’s'], 'en', 'it'),
    { indices: [1, 0], from: 'fitting room', to: 'dressing room' });
  assert.deepEqual(wordSense('Scusa, dove sono i camerini?', 'Excuse me, where are the dressing rooms?',
    ['fitting rooms', 'Excuse me', 'where are', 'the'], 'en', 'it'),
    { indices: [1, 2, 3, 0], from: 'dressing rooms', to: 'fitting rooms' });
  assert.equal(wordSense(prompt, 'Excuse me, where’s the dressing room?', bank, 'en', 'it',
    { contractions: false }), null);
  assert.deepEqual(wordSense(prompt, 'Excuse me, where is the dressing room?', bank, 'en', 'it',
    { contractions: false }), answer);
});

test('standalone room phrases keep their article and number across tile boundaries', () => {
  for (const [prompt, draft, labels, indices] of [
    ['il camerino', 'the dressing room', ['room', 'the', 'fitting'], [1, 2, 0]],
    ['un camerino', 'a dressing room', ['a', 'fitting room'], [0, 1]],
    ['i camerini', 'the fitting rooms', ['rooms', 'the dressing'], [1, 0]],
    ['dei camerini', 'some dressing rooms', ['some fitting rooms'], [0]]
  ]) assert.deepEqual(wordSense(prompt, draft, labels, 'en', '').indices, indices);
});

test('room equivalents do not replace literal terms or change the sentence meaning', () => {
  const prompt = 'Scusi, dov’è il camerino?';
  const draft = 'Excuse me, where is the dressing room?';
  const bank = ['Excuse', 'me', 'where', 'is', 'the', 'fitting', 'room'];
  for (const [question, answer, labels, target = 'en', source = 'it', settings] of [
    [prompt, draft, bank, 'en', 'it', { synonyms: false }],
    [prompt, draft, bank, 'fr'], [prompt, draft, bank, 'en', 'es'],
    [prompt, draft, [...bank, 'dressing']], [prompt, draft, [...bank, 'the dressing room']],
    [prompt, draft, bank.slice(1)], [prompt, draft, [...bank.slice(0, -1), 'rooms']],
    [prompt, 'Excuse me, where is the dressing?', bank],
    [prompt, 'Excuse me, where is the dressing gown?', [...bank, 'gown']],
    [prompt, 'Excuse me, where is the dressing room key?', [...bank, 'key']],
    [prompt, 'Excuse me, where is the dressing room not?', [...bank, 'not']],
    [prompt, 'Where is the dressing room?', bank],
    ['Scusi, dov’è il camerino del teatro?', draft, bank],
    ['Scusi, dov’è la sala?', draft, bank], ['Dove non è il camerino?', draft, bank],
    ['il camerino', 'a dressing room', ['a fitting room']],
    ['un camerino', 'the dressing room', bank],
    ['il camerino', 'the dressing rooms', ['the fitting rooms']],
    ['i camerini', 'the dressing room', bank],
    ['dove sono i camerini?', 'where is the dressing room?', bank]
  ]) assert.equal(wordSense(question, answer, labels, target, source, settings), null, String([question, answer]));
});

test('a clear headwear sense can fit an otherwise unmatched English bank', () => {
  const bank = Object.freeze(['red', 'The', 'coat', 'hat', 'is', 'hat']);
  for (const source of ['it-IT', '']) {
    assert.deepEqual(wordSense('Il cappello è rosso.', 'The CAP is red!', bank, 'en-GB', source),
      { indices: [1, 3, 4, 0], from: 'CAP', to: 'hat' });
  }
  assert.deepEqual(wordSense('I cappelli sono verdi.', 'the hats are green',
    ['green', 'The caps', 'are'], 'en', 'it'), { indices: [1, 2, 0], from: 'hats', to: 'caps' });
  assert.deepEqual(wordSense('Il cappello non è rosso.', 'the cap is not red',
    [...bank, 'not'], 'en', 'it'), { indices: [1, 3, 4, 6, 0], from: 'cap', to: 'hat' });
  assert.deepEqual(wordSense('Indosso un cappello.', 'I wear a cap.',
    ['I', 'a hat', 'wear'], 'en', 'it'), { indices: [0, 2, 1], from: 'cap', to: 'hat' });
});

test('a related head covering warrants a hint only when a single alternative fits', () => {
  const prompt = 'Il cappello è rosso.';
  const bank = ['The', 'hat', 'is', 'red'];
  for (const from of ['Beanie', 'helmet']) {
    const draft = 'The ' + from + ' is red.';
    assert.deepEqual(wordSense(prompt, draft, bank, 'en', 'it'), { from });
    assert.equal(wordSense(prompt, draft, [...bank, 'cap'], 'en', 'it'), null);
    assert.equal(wordSense(prompt, draft, bank.slice(1), 'en', 'it'), null);
  }
  assert.deepEqual(wordSense('I cappelli sono rossi', 'the helmets are red',
    ['The', 'hats', 'are red'], 'en', 'it'), { from: 'helmets' });
});

test('word senses leave literal tiles, conflicting language and unsupported contexts alone', () => {
  const prompt = 'Il cappello è rosso.';
  const draft = 'The cap is red.';
  const bank = ['The', 'hat', 'is', 'red'];
  const literal = [...bank, 'cap'];
  assert.deepEqual(matchBank(draft, literal, 'en'), [0, 4, 2, 3]);
  for (const [question, answer, labels, target = 'en', source = 'it'] of [
    [prompt, draft, literal], [prompt, draft, [...bank, 'the cap']],
    [prompt, draft, bank, 'de'], [prompt, draft, bank, 'en', 'es'], [prompt, draft, bank, 'en', 'bad_tag'],
    [prompt, draft, bank, ''], [prompt, draft, null], [prompt, draft, [...bank, 4]],
    [prompt, draft, bank.slice(1)], [prompt, draft, ['The', 'hats', 'is', 'red']],
    ['Il cappello non è rosso.', draft, bank], [prompt, 'The cap is not red.', [...bank, 'not']],
    ['I cappelli sono rossi.', draft, bank], [prompt, 'The caps are red.', ['the hats are red']],
    ['Il cappello è verde.', draft, bank], [prompt, 'The scarf is red.', bank],
    ['Il cappello del fungo è rosso.', draft, bank], ['Il tetto è rosso.', draft, bank],
    [prompt, 'The spending cap is red.', [...bank, 'spending']],
    ['Indosso un cappello.', 'I wear a cap.', ['I wear a hat'], 'en', ''],
    ['Un cappello', 'a cap', ['a hat'], 'en', '']
  ]) assert.equal(wordSense(question, answer, labels, target, source), null, String([question, answer, labels]));
});

test('jumper and pullover fit a maglione only in a matching clothing context', () => {
  const prompt = 'Va bene, il maglione è qui.';
  const bank = ['Okay', 'the', 'sweater', 'is', 'here'];
  for (const from of ['jumper', 'pullover']) {
    assert.deepEqual(wordSense(prompt, 'OK, the ' + from + ' is here.', bank, 'en-GB', ''),
      { indices: [0, 1, 2, 3, 4], from, to: 'sweater' });
  }
  assert.deepEqual(wordSense('I maglioni sono qui.', 'The sweaters are here.', ['The jumpers', 'are here'], 'en', 'it'),
    { indices: [0, 1], from: 'sweaters', to: 'jumpers' });
  assert.deepEqual(wordSense('Il maglione', 'the pullover', ['the sweater'], 'en', 'it').indices, [0]);
  const draft = 'Okay, the jumper is here';
  for (const text of ['Okay, the dress is here', 'Okay, the T-shirt is here', 'Okay, the jumpers is here',
    'Okay, the jumper is not here', 'The jumper is here']) {
    assert.equal(wordSense(prompt, text, bank, 'en', 'it'), null);
  }
  assert.equal(wordSense(prompt, draft, bank, 'en', 'it', { synonyms: false }), null);
  assert.equal(wordSense(prompt, draft, bank, 'en', 'fr'), null);
  assert.equal(wordSense(prompt, draft, [...bank, 'jumper'], 'en', 'it'), null);
  assert.equal(wordSense('Va bene, il saltatore è qui.', draft, bank, 'en', 'it'), null);
});

test('strict practice distinguishes a T-shirt or dress from a sweater without grading other errors', () => {
  const prompt = 'Va bene, il maglione è qui.';
  const bank = ['Okay', 'the', 'sweater', 'is', 'here'];
  for (const tag of ['it-IT', '']) {
    for (const noun of ['T-shirt', 't\u2011shirt', 'T\u2013shirt', 't shirt', 'tshirt', 'dress']) {
      assert.equal(mistakeTile(prompt, 'ok, the ' + noun + ' is here.', bank, 'en', tag), 1, noun);
    }
    for (const draft of ['Okay, the jumper is here', 'Okay, the pullover is here', 'Okay, the sweater is here',
      'Okay, the t-shirts is here', 'Okay, the t-shirt are here', 'Okay, the t-shirt is not here',
      'Okay, the t-shirt is', 'The t-shirt is here', 'Okay, the t--shirt is here', 'Okay, the -dress is here',
      'Okay, the t-shrit is here', 'Okay, the t-shirt is here?']) {
      assert.equal(wrongMeaning(prompt, draft, bank, 'en', tag), false, draft);
    }
  }
  const draft = 'Okay, the t-shirt is here';
  assert.equal(wrongMeaning(prompt, draft, bank, 'en', 'fr'), false);
  assert.equal(wrongMeaning(prompt, draft, [...bank, 'T-shirt'], 'en', 'it'), false);
  assert.equal(wrongMeaning(prompt, draft, bank.slice(1), 'en', 'it'), false);
  assert.equal(wrongMeaning('Va bene, il maglione non è qui.', draft, bank, 'en', 'it'), false);
  assert.equal(wrongMeaning('Va bene, il maglione è lì.', draft, bank, 'en', 'it'), false);
});

test('a black maglietta accepts shirt and T-shirt without dropping anche', () => {
  const prompt = 'Anche la maglietta è nera.';
  const bank = ['black', 'too', 'the', 'is', 'T-shirt'];
  const draft = 'Also the shirt is black.';
  for (const tag of ['', 'it-IT']) {
    assert.deepEqual(wordSense(prompt, draft, bank, 'en', tag),
      { indices: [2, 4, 3, 0, 1], from: 'shirt', to: 't-shirt' });
    assert.deepEqual(wordSense(prompt, 'The T-shirt is black too', ['The shirt', 'is also', 'black'], 'en', tag).indices,
      [0, 1, 2]);
    assert.equal(wordSense(prompt, 'Also the sweater is black', bank, 'en', tag), null);
    assert.equal(wordSense(prompt, 'The shirt is black', bank, 'en', tag), null);
  }
  assert.equal(wordSense(prompt, draft, bank, 'en', 'it', { synonyms: false }), null);
  assert.equal(wordSense('Anche la camicia è nera.', draft, bank, 'en', 'it'), null);
  assert.equal(wordSense(prompt, draft, bank, 'en', 'es'), null);
});

test('strict practice distinguishes a sweater from a black maglietta only when the rest fits', () => {
  const prompt = 'Anche la maglietta è nera.';
  const draft = 'Also the sweater is black';
  const bank = ['black', 'too', 'the', 'is', 'T-shirt'];
  for (const tag of ['it', '']) {
    assert.equal(mistakeTile(prompt, draft, bank, 'en', tag), 2);
    assert.equal(wrongMeaning(prompt, draft, ['Also', 'the shirt', 'is black'], 'en', tag), true);
    assert.equal(wrongMeaning(prompt, 'The jumper is also black', bank, 'en', tag), true);
    for (const text of ['The sweater is black', 'Also the sweater is black too', 'Also the sweater is not black',
      'Also the sweater is white', 'Also the sweaters are black', 'Also the shirt is black', 'The T-shirt is black too',
      'Also the sweatter is black', 'The sweater is black too?']) {
      assert.equal(wrongMeaning(prompt, text, bank, 'en', tag), false, text);
    }
  }
  for (const options of [bank.slice(1), bank.slice(0, -1), [...bank, 'sweater'], ['the T-shirt is black']]) {
    assert.equal(wrongMeaning(prompt, draft, options, 'en', 'it'), false);
  }
  assert.equal(wrongMeaning(prompt, draft, bank, 'en', 'fr'), false);
  assert.equal(wrongMeaning('Anche la maglietta non è nera.', draft, bank, 'en', 'it'), false);
});

test('garment descriptions compose across articles, colours, number, location, and acknowledgements', () => {
  for (const [prompt, draft, labels] of [
    ['Anche il maglione è nero.', 'The pullover is also black.', ['Also the sweater', 'is black']],
    ['Va bene, la maglietta è qui.', 'OK, the shirt is here.', ['Okay', 'the T-shirt', 'is here']],
    ['Va bene, anche le magliette sono bianche.', 'Okay, the shirts are white too.', ['OK also', 'the T-shirts are white']],
    ['I maglioni sono lì.', 'The jumpers are there.', ['The sweaters', 'are there']]
  ]) assert.deepEqual(wordSense(prompt, draft, labels, 'en', '').indices, labels.map((_, i) => i));
  const bank = ['The', 'T-shirts', 'are', 'red'];
  const draft = 'The sweaters are red.';
  assert.equal(wrongMeaning('Le magliette sono rosse.', draft, bank, 'en'), true);
  for (const prompt of ['Le magliette sono rossi.', 'Le magliette sono nere.', 'Le magliette è rossa.',
    'I magliette sono rosse.', 'Anche le magliette sono rosse.', 'Le magliette sono rosse?']) {
    assert.equal(wrongMeaning(prompt, draft, bank, 'en', 'it'), false, prompt);
  }
});

test('strict practice requires two distinct, recognised meanings and evidence in the bank', () => {
  const bank = ['a', 'pear', 'today', 'please'];
  assert.equal(wrongMeaning('Una pera.', 'A tomato', bank, 'en-GB'), true);
  assert.equal(wrongMeaning('a pear', 'un pomodoro', ['una', 'pera', 'tre'], 'it'), true);
  assert.equal(wrongMeaning('un pomodoro', 'a pear', ['a tomato', 'market'], 'en'), true);
  assert.equal(wrongMeaning('le fragole', 'the carrots', ['the', 'strawberries'], 'en'), true);
  for (const draft of ['a pear', 'pears', 'a pearr', 'one pear', 'a fruit', 'a green tomato',
    'two tomatoes', 'not a pear', 'I like a tomato', 'a tomatto', 'a tomato and a pear', '-tomato', '', null]) {
    assert.equal(wrongMeaning('una pera', draft, bank, 'en'), false, draft);
  }
  for (const args of [
    ['un pomodoro', 'a tomato', bank, 'en'],
    ['una pera', 'a tomato', [...bank, 'tomato'], 'en'],
    ['una pera', 'a tomato', ['a', 'home'], 'en'],
    ['una pera', 'a tomato', ['a', 'pears'], 'en'],
    ['una pera', 'a tomato', bank, 'es'],
    ['una pera', 'a tomato', bank, ''],
    ['una pera', 'a tomato', null, 'en'],
    ['una pera o un pomodoro?', 'a tomato', bank, 'en'],
    ['non una pera', 'a tomato', bank, 'en']
  ]) assert.equal(wrongMeaning(...args), false, String(args));
});

test('a strict vocabulary miss can use a distractor or a lone article when Skip is absent', () => {
  const prompt = 'Io ho bisogno di una pera e una mela.';
  const bank = ['or', 'and', 'banana', 'apple', 'pear', 'a', 'I', 'need', 'an'];
  assert.equal(mistakeTile(prompt, 'I need a tomato and an apple.', bank, 'en'), 2);
  assert.equal(mistakeTile(prompt, 'I need a pear and a tomato.', bank, 'en'), 2);
  assert.equal(mistakeTile('un pomodoro', 'a pear', ['a', 'tomato'], 'en'), 0);
  assert.equal(mistakeTile('un pomodoro', 'a pear', ['a tomato'], 'en'), null);
  assert.equal(mistakeTile('a pear', 'un pomodoro', ['una', 'pera', 'mela'], 'it'), 2);
  for (const draft of ['I need a pear and an apple', 'I need a banana and an apple',
    'I need a tomato', 'I need two tomatoes and an apple', 'I never need a tomato and an apple',
    'I need a tomato and some grapes', 'I need a peear and an apple', 'I need an apple and a pear',
    'I need a pear and a fruit', 'I need a pear and a pear']) {
    assert.equal(mistakeTile(prompt, draft, bank, 'en'), null, draft);
  }
});

test('strict vocabulary compares recognised nouns across course directions', () => {
  for (const [source, target, prompt, draft, expected, distractor] of [
    ['fr-CA', 'es-MX', 'une pomme', 'un perro', 'manzana', 'libro'],
    ['es', 'fr', 'el gato', 'un chien', 'chat', 'livre'],
    ['fr', 'de', 'la pomme', 'eine Katze', 'Apfel', 'Buch'],
    ['de', 'en', 'eine Katze', 'a dog', 'cat', 'book'],
    ['en-AU', 'pt-BR', 'a dog', 'um gato', 'cachorro', 'livro'],
    ['ja', 'de', '猫', 'Hund', 'Katze', 'Buch'],
    ['ar', 'ja', 'قطة', '犬', '猫', '本'],
    ['de', 'ar', 'der Hund', 'قطة', 'كلب', 'كتاب'],
    ['ru', 'fr', 'яблоко', 'chien', 'pomme', 'livre'],
    ['zh-Hans', 'th', '猫', 'สุนัข', 'แมว', 'หนังสือ'],
    ['th', 'ko', 'แมว', '개', '고양이', '책'],
    ['ko', 'zh-TW', '고양이', '狗', '貓', '書'],
    ['hi', 'ja', 'कुत्ता', '猫', '犬', '本']
  ]) {
    const bank = [expected, distractor];
    const name = source + ' to ' + target;
    assert.equal(wrongMeaning(prompt, draft, bank, target, source), true, name);
    assert.equal(mistakeTile(prompt, draft, bank, target, source), 1, name);
    assert.equal(wrongMeaning(prompt, expected, bank, target, source), false, name);
    assert.equal(wrongMeaning(prompt, draft, [...bank, draft], target, source), false, name);
    assert.equal(wrongMeaning(prompt, 'xyz', bank, target, source), false, name);
    assert.equal(wrongMeaning(prompt, draft, bank, target, 'zz'), false, name);
  }
});

test('strict checks reject language conflicts, similar wording and incomplete evidence', () => {
  const bank = ['gato', 'libro'];
  assert.equal(wrongMeaning('le chat', 'el perro', bank, 'es'), true);
  assert.equal(wrongMeaning('le chat', 'el perro', bank, 'es', 'ja'), false);
  assert.equal(wrongMeaning('el gato', 'el perro', bank, 'es', 'es'), false);
  assert.equal(wrongMeaning('chat', 'perro', bank, 'es', 'not-a-locale'), false);
  assert.equal(wrongMeaning('chat', 'perro', bank, '??', 'fr'), false);
  assert.equal(wrongMeaning('chat', 'perro', bank, 'es', 'fr'), true);
  assert.equal(wrongMeaning('un chat', 'un gatoo', bank, 'es', 'fr'), false);
  assert.equal(wrongMeaning('un chat', 'dos perros', bank, 'es', 'fr'), false);
  assert.equal(wrongMeaning('deux chats', 'perro', bank, 'es', 'fr'), false);
  assert.equal(wrongMeaning('un chat', 'una perra', ['gato', 'perro'], 'es', 'fr'), false);
  assert.equal(wrongMeaning('un chat', 'un perro', ['perro pequeño', 'gato'], 'es', 'fr'), false);
  assert.equal(wrongMeaning('un chat', 'perro', ['libro'], 'es', 'fr'), false);
  assert.equal(wrongMeaning('猫', 'un chien', ['chien', 'chat'], 'fr', 'ja'), false);
  assert.equal(wrongMeaning('un chat', 'un perro', bank, 'es', 'constructor'), false);
  assert.equal(mistakeTile('un chat', 'perro', ['gato'], 'es', 'fr'), null);
});

test('compound nouns keep their meaning even when the first word is also a noun', () => {
  assert.equal(wrongMeaning('un maglione', 'un tee-shirt', ['pull'], 'fr', 'it'), true);
  assert.equal(wrongMeaning('ein T-Shirt', 'a dress', ['T-shirt'], 'en', 'de'), true);
  assert.equal(wrongMeaning('un maglione', 'un-chien', ['pull'], 'fr', 'it'), false);
  assert.equal(wrongMeaning('une pomme de terre', 'a potato', ['apple', 'dog'], 'en', 'fr'), false);
  assert.equal(wrongMeaning('a potato', 'une pomme de terre', ['pomme', 'de', 'terre'], 'fr', 'en'), false);
  assert.equal(wrongMeaning('une pomme de terre', 'a dog', ['potato', 'cat'], 'en', 'fr'), true);
  assert.equal(wrongMeaning('I need a tomato', 'Necesito un gato', ['Necesito', 'un', 'tomate'], 'es', 'en'), true);
});

test('strict practice distinguishes big from small in every translation direction', () => {
  const { languages, direction } = require('../extension/hints.js');
  const { meaningGroups: { size } } = require('../extension/matcher.js');
  const checked = new Set();
  for (const from of languages) {
    const prompt = size[from][0].split('|')[0];
    for (const to of languages) {
      if (from === to) continue;
      const { source, target, key } = direction(from, to);
      const [big, small] = size[to].map(forms => forms.split('|')[0]);
      const mistake = (text, tiles) => wrongMeaning(prompt, text, tiles, target.tag, source.tag);
      assert.equal(mistake(small, [big]), true, key);
      assert.equal(mistake(big, [big]), false, key);
      assert.equal(mistake(small, [big, small]), false, key);
      checked.add(key);
    }
  }
  assert.equal(checked.size, 2162);
});

test('strict practice compares price with colour in every translation direction', () => {
  const { languages } = require('../extension/hints.js');
  const { meaningGroups: { price, colour } } = require('../extension/matcher.js');
  let count = 0;
  for (const source of languages) {
    const prompt = price[source][0].split('|')[0];
    for (const target of languages) {
      if (source === target) continue;
      const expected = price[target][0].split('|')[0];
      const yellow = colour[target][3].split('|')[0];
      const pair = source + '/' + target;
      assert.equal(wrongMeaning(prompt, yellow, [expected], target, source), true, pair);
      assert.equal(wrongMeaning(prompt, yellow, [expected, yellow], target, source), false, pair);
      count++;
    }
  }
  assert.equal(count, 2162);
});

test('strict practice distinguishes a leading reply from a negated price or colour', () => {
  const prompt = 'No, il vestito è caro!';
  const draft = 'no the dress is yellow';
  const bank = ['No', 'the', 'dress', 'is', 'expensive'];
  for (const tag of ['it-IT', '']) {
    assert.equal(mistakeTile(prompt, draft, bank, 'en-GB', tag), 1);
    assert.equal(wordSense(prompt, draft, bank, 'en', tag), null);
    assert.equal(wrongMeaning(prompt, 'No, the dress is yellow!', ['No', 'the dress', 'is expensive'], 'en', tag), true);
    for (const term of ['expensive', 'pricey', 'expensvie', 'eexpensive', 'yelow', 'unusual', 'yellow or blue']) {
      assert.equal(wrongMeaning(prompt, 'no the dress is ' + term, bank, 'en', tag), false, term);
    }
    for (const labels of [bank.slice(1), bank.slice(0, -1), [...bank, 'yellow'], ['No', 'the dress', 'is dear']]) {
      assert.equal(wrongMeaning(prompt, draft, labels, 'en', tag), false, labels.join(' '));
    }
    assert.equal(wrongMeaning(prompt, 'No dress is yellow', bank, 'en', tag), false);
    assert.equal(wrongMeaning(prompt, 'No, the dress is not yellow', [...bank, 'not'], 'en', tag), false);
    assert.equal(wrongMeaning('No, il vestito non è caro.', draft, bank, 'en', tag), false);
    assert.equal(wrongMeaning('Il vestito è caro.', draft, bank, 'en', tag), false);
  }
  assert.equal(wrongMeaning(prompt, draft, bank, 'en', 'es'), false);
  assert.equal(wrongMeaning('No, il vestito è bianco.', 'Non, la robe est noire',
    ['Non', 'la', 'robe', 'est', 'blanche'], 'fr', 'it'), true);
});

test('a change of category needs a shared subject and a complete tile match', () => {
  for (const [source, target, prompt, draft, bank] of [
    ['it', 'en', 'Il vestito è caro.', 'The dress is cheap', ['the dress', 'is', 'expensive']],
    ['it', 'en', 'Il vestito è giallo.', 'The dress is expensive', ['the', 'dress is', 'yellow']],
    ['en', 'it', 'No, the dress is expensive!', 'No il vestito è giallo', ['No', 'il vestito', 'è', 'caro']],
    ['fr', 'es', 'Le livre est cher.', 'El libro es rojo', ['El', 'libro', 'es', 'caro']],
    ['es', 'fr', 'El libro es pequeño.', 'Le livre est cher', ['Le livre', 'est', 'petit']],
    ['en', 'es', 'The dog is slow.', 'El perro es pequeño', ['El perro', 'es lento']],
    ['en', 'zh', 'The dress is expensive.', '连衣裙很黄', ['连衣裙', '很', '贵']]
  ]) {
    assert.equal(wrongMeaning(prompt, draft, bank, target, source), true, draft);
    assert.equal(wordSense(prompt, draft, bank, target, source), null, draft);
  }
  const bank = ['the', 'dress', 'is', 'expensive'];
  for (const prompt of ['Il libro è caro.', 'Il vestito è caro?', 'Il vestito è grande e caro.', 'Caro amico']) {
    assert.equal(wrongMeaning(prompt, 'the dress is yellow', bank, 'en', 'it'), false, prompt);
  }
  assert.equal(wrongMeaning('expensive', 'saor', ['daor'], 'ga', 'en'), false);
});

test('strict practice protects equivalent forms and spelling slips across meaning groups', () => {
  const { meaningGroups } = require('../extension/matcher.js');
  // Check each variant once against a different language. An empty cell
  // makes no claim, and a variant need not be a safe automatic correction.
  for (const [group, table] of Object.entries(meaningGroups)) {
    for (const [target, row] of Object.entries(table)) {
      const source = target === 'en' ? 'it' : 'en';
      assert.equal(row.length, group === 'colour' ? 11 : 2, group + '/' + target);
      for (const [index, entry] of row.entries()) {
        if (!entry) continue;
        const cue = table[source][index].split('|')[0];
        const variants = entry.split('|');
        for (const form of variants) {
          const name = group + '/' + target + '/' + form;
          assert.ok(form && form === form.trim(), name);
          assert.equal(wrongMeaning(cue, form, [variants[0]], target, source), false, name);
        }
      }
    }
  }
  // Use independent examples for clear contrasts, without assuming that
  // every apparent opposite is distinct enough to justify a penalty.
  for (const [prompt, expected, opposite, slip] of [
    ['grande', 'large', 'small', 'smal'],
    ['caldo', 'hot', 'cold', 'clod'],
    ['veloce', 'fast', 'slow', 'slwo'],
    ['aperto', 'open', 'closed', 'clsoed']
  ]) {
    assert.equal(wrongMeaning(prompt, opposite, [expected], 'en', 'it'), true, prompt);
    assert.equal(wrongMeaning(prompt, slip, [expected], 'en', 'it'), false, prompt);
    assert.equal(wrongMeaning(prompt, opposite, [expected, opposite], 'en', 'it'), false, prompt);
  }
});

test('descriptions compare the same meaning independently of word order and direction', () => {
  for (const [source, target, prompt, draft, bank] of [
    ['it', 'en', 'Il cappello è grande.', 'The hat is small', ['the', 'hat', 'is', 'big']],
    ['fr', 'en', 'Un petit chat', 'a big cat', ['a', 'cat', 'small']],
    ['en', 'it', 'A large dog', 'Un cane piccolo', ['grande', 'un', 'cane']],
    ['en', 'it', 'The hat is small.', 'Il cappello è grande', ['Il', 'cappello', 'è', 'piccolo']],
    ['fr', 'es', 'La porte est ouverte.', 'La puerta está cerrada', ['La puerta', 'está abierta']],
    ['it', 'en', 'Il gatto bianco è grande.', 'The white cat is small', ['the', 'white cat', 'is', 'big']],
    ['en', 'zh', 'The tea is cold.', '茶很热', ['茶', '很', '冷']],
    ['zh', 'en', '这辆车很快。', 'The car is slow', ['The', 'car', 'is', 'fast']]
  ]) assert.equal(wrongMeaning(prompt, draft, bank, target, source), true, prompt);
  const bank = ['The', 'hat', 'is', 'large'];
  assert.equal(wrongMeaning('Il cappello è grande.', 'The hat is small', bank, 'en'), true);
  assert.equal(wrongMeaning('grande', 'small', ['big'], 'en'), true);
  assert.equal(wrongMeaning('كبير؟', 'small', ['big'], 'en', 'ar'), false);
  for (const draft of ['The hat is large', 'The hat is big', 'The hat is smal', 'The hat is hot',
    'The hat is a little small', 'The hat is not small', 'The hat is small or big', 'The coat is small']) {
    assert.equal(wrongMeaning('Il cappello è grande.', draft, bank, 'en', 'it'), false, draft);
  }
  assert.equal(wrongMeaning('小学生', 'big', ['small'], 'en', 'zh'), false);
  assert.equal(wrongMeaning('Il gatto bianco è grande.', 'The yellow cat is small',
    ['the', 'yellow', 'cat', 'is', 'big'], 'en', 'it'), false);
});

test('only an equivalent description can replace an unavailable word', () => {
  for (const [source, target, prompt, draft, bank] of [
    ['it', 'en', 'Un gatto grande', 'a large cat', ['a', 'big', 'cat']],
    ['it', 'en', 'Il cappello è grande.', 'The hat is large', ['The', 'hat', 'is', 'big']],
    ['zh', 'en', '这辆车很快。', 'The car is quick', ['the car', 'is', 'fast']],
    ['en', 'it', 'Laika is fast.', 'Laika è rapida', ['Laika', 'è', 'veloce']],
    ['it', 'de', 'La porta è aperta.', 'Die Tür ist geöffnet', ['Die Tür', 'ist', 'offen']]
  ]) {
    assert.deepEqual(wordSense(prompt, draft, bank, target, source)?.indices, bank.map((_, i) => i), draft);
    assert.equal(wordSense(prompt, draft, bank, target, source, { synonyms: false }), null);
  }
  assert.equal(wordSense('The hat is small.', 'Il cappello è piccola', ['Il cappello è piccolo'], 'it', 'en'), null);
});

test('all listed colours are distinct in simple descriptions', () => {
  const colours = [
    ['bianco', 'white'], ['nero', 'black'], ['rosso', 'red'], ['giallo', 'yellow'],
    ['verde', 'green'], ['blu', 'blue'], ['arancione', 'orange'], ['viola', 'purple'],
    ['rosa', 'pink'], ['marrone', 'brown'], ['grigio', 'grey']
  ];
  for (const [cue, expected] of colours) {
    for (const [, typed] of colours) {
      assert.equal(wrongMeaning('Il cappello è ' + cue, 'The hat is ' + typed,
        ['the', 'hat', 'is', expected], 'en', 'it'), expected !== typed, cue + '/' + typed);
    }
  }
});

test('strict practice checks colour contrasts in every translation direction', () => {
  const { languages, direction } = require('../extension/hints.js');
  const { meaningGroups: { colour: colourForms } } = require('../extension/matcher.js');
  assert.deepEqual(Object.keys(colourForms).sort(), [...languages].sort());
  const checked = new Set();
  for (const source of languages) {
    const prompt = colourForms[source][0].split('|')[0];
    for (const target of languages) {
      if (source === target) continue;
      const pair = direction(source, target);
      const white = colourForms[target][0].split('|')[0];
      const yellow = colourForms[target][3].split('|')[0];
      const mistake = (draft, bank) => wrongMeaning(prompt, draft, bank, pair.target.tag, pair.source.tag);
      assert.equal(mistake(yellow, [white]), true, pair.key);
      assert.equal(mistake(white, [white]), false, pair.key);
      assert.equal(mistake(yellow, [white, yellow]), false, pair.key);
      checked.add(pair.key);
    }
  }
  assert.equal(checked.size, 2162);

  // Check meanings independently of the order of the colour tables.
  for (const [prompt, draft, expected, target, source] of [
    ['bianco', 'yellow', 'white', 'en', 'it'],
    ['rot', 'noir', 'rouge', 'fr', 'de'],
    ['negro', 'rosso', 'nero', 'it', 'es'],
    ['yellow', 'blanco', 'amarillo', 'es', 'en']
  ]) {
    assert.equal(wrongMeaning(prompt, draft, [expected], target, source), true, prompt);
    assert.equal(wrongMeaning(prompt, expected, [expected], target, source), false, prompt);
  }
});

test('colour mistakes require an unambiguous prompt, a real colour, and a full matching bank', () => {
  const bank = ['the', 'hat', 'is', 'white'];
  const prompt = 'Il cappello è bianco.';
  const draft = 'The hat is yellow';
  for (const tag of ['it-IT', '']) {
    for (const colour of ['yellow', 'black', 'blue', 'orange', 'green', 'red', 'purple', 'pink', 'grey', 'brown']) {
      assert.equal(mistakeTile(prompt, 'the hat is ' + colour, bank, 'en-GB', tag), 0, colour);
    }
    for (const term of ['white', 'whiet', 'whit', 'whiite', 'whote', 'elloyw', 'yelloww', 'yellow and white', 'not yellow']) {
      assert.equal(wrongMeaning(prompt, 'the hat is ' + term, bank, 'en', tag), false, term);
    }
    for (const question of ['Il cappello è bianco?', 'Il cappello non è bianco.', 'Il cappello è rosa e bianco.',
      'Il cappello è giallo.', 'Il cappello è qui.']) {
      assert.equal(wrongMeaning(question, draft, bank, 'en', tag), false, question);
    }
    for (const labels of [bank.slice(1), bank.slice(0, -1), [...bank, 'yellow'], [...bank, 'yellow hat']]) {
      assert.equal(wrongMeaning(prompt, draft, labels, 'en', tag), false);
    }
  }
  assert.equal(wrongMeaning(prompt, draft, bank, 'en', 'es'), false);
  assert.equal(wrongMeaning(prompt, 'The cap is yelow', bank, 'en', 'it'), false);
  assert.equal(wrongMeaning(prompt, 'the coat is yellow', bank, 'en', 'it'), false);
  assert.equal(wrongMeaning('An orange', 'Un rojo', ['un', 'naranja'], 'es', 'en'), false);
});

test('colour checks follow the direction, inflection, and grouping of the tiles', () => {
  for (const [source, target, prompt, draft, bank] of [
    ['en', 'it', 'The hats are white.', 'I cappelli sono gialli.', ['I cappelli', 'sono', 'bianchi']],
    ['it', 'es', 'La maglietta è nera.', 'La camiseta es verde.', ['La', 'camiseta', 'es negra']],
    ['zh', 'en', '帽子是白色的。', 'The hat is red.', ['the', 'hat', 'is', 'white']],
    ['en', 'zh-Hant', 'The hat is red.', '帽子是白色的。', ['帽子', '是', '紅', '色', '的']],
    ['fr', 'vi', 'rouge', 'xanh lá cây', ['màu', 'đỏ']],
    ['de', 'id', 'weiß', 'merah muda', ['putih']]
  ]) assert.equal(wrongMeaning(prompt, draft, bank, target, source), true, source + '/' + target);
  assert.equal(wrongMeaning('rose', 'merah muda', ['merah'], 'id', 'fr'), false);
  for (const [prompt, source] of [
    ['Mon pantalon n’est plus blanc.', 'fr'], ["The shirt isn't white.", 'en'], ['Il maglione è bianco.', 'it']
  ]) assert.equal(wrongMeaning(prompt, 'Der Hut ist rot', ['Der Hut', 'ist', 'weiß'], 'de', source), false);
});

test('strict practice recognises both a wrong garment and a wrong colour', () => {
  const prompt = 'Il maglione è bianco.';
  const bank = ['The', 'sweater', 'is', 'white'];
  for (const source of ['it-IT', '']) {
    for (const noun of ['T-shirt', 't‑shirt', 't shirt', 'tshirt', 'sweater']) {
      const draft = 'The ' + noun + ' is black';
      assert.equal(mistakeTile(prompt, draft, bank, 'en', source), 0, draft);
      assert.equal(wordSense(prompt, draft, bank, 'en', source), null);
      assert.equal(matchBank(draft, bank, 'en'), null);
    }
    const draft = 'The T-shirt is black';
    for (const extra of ['black', 'T-shirt']) {
      assert.equal(wrongMeaning(prompt, draft, [...bank, extra], 'en', source), true);
    }
    for (const labels of [bank.slice(1), bank.slice(0, -1), ['The', 'is', 'white'], [...bank, 'T-shirt', 'black']]) {
      assert.equal(wrongMeaning(prompt, draft, labels, 'en', source), false);
    }
    for (const answer of ['The T-shrit is black', 'The T-shirt is whiet', 'The T-shirt is not black',
      'The T-shirt is black or red', 'The sweater is white', 'The T-shirt is black?', 'Two T-shirts are black']) {
      assert.equal(wrongMeaning(prompt, answer, bank, 'en', source), false, answer);
    }
    assert.equal(wrongMeaning('Il maglione non è bianco.', draft, bank, 'en', source), false);
  }
});

test('paired contrasts follow the noun and descriptor across languages and word orders', () => {
  for (const [source, target, prompt, draft, bank] of [
    ['fr', 'en', 'Le chat est petit.', 'The dog is big', ['The cat', 'is', 'small']],
    ['en', 'es', 'The white cat', 'El perro negro', ['el', 'gato', 'blanco']],
    ['de', 'en', 'Das Buch ist weiß.', 'The chair is black', ['The', 'book is white']],
    ['it', 'en', 'La maglietta è bianca.', 'The sweater is black', ['The', 'T-shirt', 'is', 'white']],
    ['it', 'en', 'La maglietta è bianca.', 'The T-shirt is black', ['The', 'T-shirt', 'is', 'white']],
    ['zh', 'en', '毛衣是白色。', 'The T-shirt is black', ['the', 'sweater', 'is', 'white']],
    ['en', 'zh', 'The sweater is white.', '连衣裙是黑色', ['毛衣', '是', '白色']]
  ]) assert.equal(wrongMeaning(prompt, draft, bank, target, source), true, prompt);
  for (const [prompt, draft, bank] of [
    ['The white pear', 'La perra negra', ['la', 'pera', 'blanca']],
    ['The white cat', 'El perro grande', ['el', 'gato', 'blanco']],
    ['The white cat and dog', 'El caballo negro', ['el', 'gato', 'negro', 'blanco']]
  ]) assert.equal(wrongMeaning(prompt, draft, bank, 'es', 'en'), false, draft);
});

test('a literal colour inside an idiom or compound cannot trigger a penalty', () => {
  for (const [source, target, prompt, draft, bank] of [
    ['zh', 'en', '红茶', 'black tea', ['red', 'tea']],
    ['ja', 'en', '青信号', 'green light', ['blue', 'light']],
    ['en', 'es', 'A black eye', 'un ojo morado', ['un', 'ojo', 'negro']],
    ['fr', 'en', 'Le chat est blanc.', "The cat isn't yellow.", ['The', 'cat', "isn't", 'white']]
  ]) assert.equal(wrongMeaning(prompt, draft, bank, target, source), false, prompt);
});

test('a penalty requires trustworthy evidence about both the noun and its surroundings', () => {
  for (const [prompt, draft, labels, target, source] of [
    ['un gato', 'un chien', ['chat noir', 'livre'], 'fr', 'es'],
    ['a pear', 'una perra', ['una', 'pera', 'libro'], 'es', 'en'],
    ['an apple', 'une pomme de terre', ['pomme', 'de', 'terre'], 'fr', 'en'],
    ['deux chats', 'drei Hunde', ['drei', 'Katzen', 'Buch'], 'de', 'fr'],
    ['kein Hund', 'pas de chat', ['pas', 'de', 'chien'], 'fr', 'de'],
    ['un chat', 'un perro', ['un', 'gato', 'perros'], 'es', 'fr']
  ]) assert.equal(wrongMeaning(prompt, draft, labels, target, source), false, draft);
});

test('all language tables have consistent forms and support both directions', () => {
  const tables = require('../extension/vocabulary.js');
  const codes = Object.keys(tables);
  for (const code of codes) {
    const entries = tables[code];
    const seen = new Set();
    for (const [sense, variants] of Object.entries(entries)) {
      assert.ok(Object.hasOwn(tables.en, sense));
      for (const form of variants.split('|')) {
        assert.ok(form && form === form.trim().normalize('NFC'));
        assert.ok(!seen.has(form), code + ' repeats ' + form);
        seen.add(form);
      }
    }
    for (const target of codes) {
      if (code.split('-')[0] === target.split('-')[0]) continue;
      const term = (lang, sense) => tables[lang][sense].split('|')[0];
      const prompt = term(code, 'cat');
      const answer = term(target, 'cat');
      const wrong = term(target, 'dog');
      const bank = [term(target, 'book'), answer];
      const pair = code + ' to ' + target;
      assert.equal(mistakeTile(prompt, wrong, bank, target, code), 0, pair);
      assert.equal(wrongMeaning(prompt, answer, bank, target, code), false, pair);
      assert.equal(wrongMeaning(prompt, wrong, [...bank, wrong], target, code), false, pair);
      assert.deepEqual(matchBank(answer, bank, target), [1], pair);
    }
  }
});

test('a review hint quotes just the unmatched word in the draft', () => {
  for (const [draft, labels, lang, word] of [
    ['Their is a market', ['there', 'is', 'a', 'market'], 'en', 'Their'],
    ['their is a market', ['there’s', 'a', 'market'], 'en', 'their'],
    ['im frum Rome', ['I', 'am', 'from', 'Rome'], 'en', 'frum'],
    ['Les chens courent', ['les chiens', 'courent'], 'fr', 'chens'],
    ['Il mercatto è qui', ['il', 'mercato', 'è', 'qui'], 'it', 'mercatto'],
    ['IŞIK çok güzel', ['ışık', 'çok', 'iyi'], 'tr', 'güzel'],
    ['Я читаю книу', ['я', 'читаю', 'книгу'], 'ru', 'книу'],
    ['أنا أحب القطة', ['أنا', 'أحب', 'الكلب'], 'ar', 'القطة'],
    ['我喜欢咖啡', ['我', '喜欢', '茶'], 'zh', '咖啡'],
    ['私は猫です', ['私', 'は', '犬', 'です'], 'ja', '猫'],
    ['ฉันชอบชา', ['ฉัน', 'ชอบ', 'กาแฟ'], 'th', 'ชา']
  ]) assert.equal(reviewWord(draft, labels, lang, true), word, lang);
});

test('a review hint declines conflicting positions, repeats and incomplete evidence', () => {
  assert.equal(reviewWord('A red cat', ['A blue cat', 'A green cat'], 'en', false), 'red');
  assert.equal(reviewWord('A red cat', ['A blue cat', 'A red dog'], 'en', false), null);
  assert.equal(reviewWord('A red cat', ['A red cat', 'A red dog'], 'en', false), null);
  assert.equal(reviewWord('one one cat', ['cat', 'one'], 'en', true), null);
  assert.equal(reviewWord('a blou catt', ['a', 'blue', 'cat'], 'en', true), null);
  assert.equal(reviewWord('She can go', ['She', 'can’t', 'go'], 'en', true), null);
  assert.equal(reviewWord('...', ['cat'], 'en', true), null);
  assert.equal(reviewWord('x'.repeat(501), ['cat'], 'en', true), null);
  assert.equal(reviewWord('hello', [null], 'en', true), null);
});

test('a numeral in one language can be a noun in another', () => {
  assert.deepEqual(typoMatch('un fourr', ['un', 'four'], 'fr', true),
    { indices: [0, 1], from: 'fourr', to: 'four' });
  assert.equal(typoMatch('fourr', ['four'], 'en', true), null);
  assert.equal(typoMatch('quattroo', ['quattro'], 'it', true), null);
  assert.equal(typoMatch('cincoo', ['cinco'], 'es', true), null);
});

test('an unspecified language does not identify a course', () => {
  for (const code of ['und', 'und-Latn', 'mul', 'zxx', 'mis', '']) assert.equal(languageKey(code), '');
});

test('long draft pruning leaves overlapping phrase matches and tile reuse intact', () => {
  const { literalBank } = require('../extension/matcher.js');
  const tiles = ['a a a', 'a a a', 'a a', 'last', 'a'];
  assert.deepEqual(literalBank('a a a a a a a a last', tiles, 'en'), [0, 1, 2, 3]);
  assert.equal(literalBank('a a a a a a a a missing', tiles, 'en'), null);
  assert.equal(literalBank('a a a a a a a a last last', tiles, 'en'), null);
});
