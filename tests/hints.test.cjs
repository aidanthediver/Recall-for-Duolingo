'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { train, predict, active, save } = require('../extension/hints.js');

const context = prompt => ({ prompt, source: 'it', target: 'en' });
const market = context('C’è un mercato');
const labels = ['market', 'a', 'there', 'their', 'is'];
const draft = 'Their is a market';
const examples = [
  ['C’è un ponte', 'There is a bridge'],
  ['C’è una casa', 'There is a house'],
  ['Hanno un cane', 'They have a dog']
];
const learn = (model, [prompt, answer]) => train(model, context(prompt), answer);
const counts = examples.reduce(learn, []);

test('a new translation needs evidence from both the source and neighbouring words', () => {
  assert.equal(predict([], market, draft, labels), null);
  assert.equal(predict(counts, market, draft, labels), 'Their');
  assert.equal(predict(counts, market, draft, [...labels].reverse()), 'Their');
  assert.equal(predict(counts, market, 'There is a market', labels), null);
  assert.equal(predict(counts, market, 'Their market is open', labels), null);
  assert.equal(predict(counts, context('Hanno un mercato'), draft, labels), null);
  assert.equal(predict(counts, market, draft, labels.filter(w => w !== 'there')), null);
  assert.equal(predict(counts, { ...market, source: 'es' }, draft, labels), null);
  assert.equal(predict(counts, { ...market, source: '' }, draft, labels), null);
  assert.equal(predict(counts, { ...market, target: 'fr' }, draft, labels), null);
});

test('two equally supported alternatives leave the wording to the learner', () => {
  const both = [
    ['C’è una porta', 'Here is a door'],
    ['C’è una sedia', 'Here is a chair']
  ].reduce(learn, counts);
  assert.equal(predict(both, market, draft, [...labels, 'here']), null);
});

test('source associations can distinguish two equally fluent readings', () => {
  const direction = prompt => ({ source: 'en', target: 'nl', prompt });
  let model = [];
  for (const city of ['Utrecht', 'Leiden', 'Rotterdam']) {
    model = train(model, direction('She lives in ' + city), 'Zij woont in ' + city);
    model = train(model, direction('They live in ' + city), 'Zij wonen in ' + city);
  }
  const words = ['Zij', 'woont', 'in', 'wonen', 'Delft'];
  const answer = 'Zij wonen in Delft';
  assert.equal(predict(model, direction('She lives in Delft'), answer, words), 'wonen');
  assert.equal(predict(model, direction('They live in Delft'), answer, words), null);
});

test('a different script uses the same local model without an English word list', () => {
  const direction = prompt => ({ source: 'en', target: 'ja', prompt });
  let model = [];
  for (const [q, answer] of [
    ['I like dogs', '私は犬が好きです'], ['I like cats', '私は猫が好きです'],
    ['You have a book', 'あなたは本を持っています']
  ]) model = train(model, direction(q), answer);
  assert.equal(predict(model, direction('I like tea'), '彼はお茶が好きです',
    ['は', '私', '彼', 'お茶', 'が', '好き', 'です']), '彼');
});

test('only bounded numeric features persist and retries cannot inflate evidence', () => {
  assert.equal(learn(counts, examples[1]), counts);
  assert.equal(train(counts, context(''), 'a phrase'), counts);
  assert.equal(train(counts, market, 'x '.repeat(21)), counts);
  assert.equal(predict(counts, market, draft, [null]), null);
  assert.equal(predict([null, ['bad', 'value']], market, draft, labels), null);
  let model = counts;
  for (let i = 0; i < 360; i++) {
    model = train(model, context('Un esempio ' + i), 'An example ' + i + ' is here');
  }
  assert.equal(model.length, 4096);
  for (const [key, value] of model) {
    assert.match(key, /^[0-9a-f]{16}$/);
    assert.ok(Number.isInteger(value) && value >= 1 && value <= 65535);
  }
  assert.ok(JSON.stringify(model).length < 110000);
});

test('saving honours consent, clears stale counts and never saves raw answers', async () => {
  const data = { enabled: true, personalised: false, hintGeneration: 'new', hintEpoch: 'old', hintModel: counts };
  const writes = [];
  const local = {
    get: async defaults => ({ ...defaults, ...data }),
    set: async diff => { writes.push(diff); Object.assign(data, diff); }
  };
  const attempt = generation => save(local, market, 'There is a market', generation);
  await attempt('new');
  data.personalised = true;
  await attempt('old');
  data.enabled = false;
  await attempt('new');
  assert.deepEqual(writes, []);
  data.enabled = true;
  assert.deepEqual(active(data), []);
  await attempt('new');
  assert.equal(writes.length, 1);
  assert.deepEqual(active(data), train([], market, 'There is a market'));
  assert.doesNotMatch(JSON.stringify(writes), /mercato|market|there/i);
  data.hints = false;
  assert.deepEqual(active(data), []);
  await save(local, context('C’è un ponte'), 'There is a bridge', 'new');
  assert.equal(writes.length, 1);
  data.hints = true;
  assert.ok(active(data).length);
  data.personalised = false;
  assert.deepEqual(active(data), []);
});

test('a clear during a pending write cannot revive old patterns', async () => {
  const data = { enabled: true, personalised: true, hintGeneration: '', hintEpoch: '', hintModel: counts };
  const local = {
    get: async defaults => ({ ...defaults, ...data }),
    set: async diff => {
      data.hintGeneration = 'reset';
      Object.assign(data, diff);
      assert.deepEqual(active(data), []);
    }
  };
  await save(local, market, 'There is a market', '');
  assert.deepEqual(data.hintModel, []);
});

test('every named direction learns separately from its reverse and neighbouring courses', () => {
  const { languages, direction } = require('../extension/hints.js');
  const keys = new Set();
  // Artificial labels isolate routing from linguistic accuracy.
  const tiles = ['lum', 'rem', 'pis', 'bos'];
  for (const source of languages) {
    for (const target of languages) {
      if (source === target) continue;
      const pair = direction(source, target);
      assert.equal(pair.source.tag, source);
      assert.equal(pair.target.tag, target);
      keys.add(pair.key);
      const context = { source, target, prompt: 'dak gu' };
      let model = [];
      for (const [q, a] of [['dak ta', 'lum rem tu'], ['dak ra', 'lum rem ri'], ['san ro', 'bos fal ti']]) {
        model = train(model, { source, target, prompt: q }, a);
      }
      const probe = options => predict(model, { ...context, ...options }, 'bos rem pis', tiles);
      assert.equal(probe({}), 'bos', pair.key);
      assert.equal(probe({ source: target, target: source }), null);
      const other = languages.find(code => code !== source && code !== target);
      assert.equal(probe({ source: other }), null);
      assert.equal(probe({ target: other }), null);
    }
  }
  assert.equal(keys.size, languages.length * (languages.length - 1));
  assert.equal(keys.size, 2162);
});

test('known structural differences are directional, uncertain descriptions stay neutral', () => {
  const { direction } = require('../extension/hints.js');
  assert.deepEqual(direction('ja', 'en').changes, ['clause', 'adposition']);
  assert.deepEqual(direction('it', 'en').changes, ['adjective']);
  assert.equal(direction('en', 'ja').target.clause, 'SOV');
  assert.equal(direction('ja', 'en').target.clause, 'SVO');
  assert.equal(direction('zh-Hant', 'en').key, 'zh-Hant/en');
  assert.equal(direction('zh-Hans', 'en').key, 'zh-Hans/en');
  assert.deepEqual(direction('eo', 'ms').changes, []);
  assert.equal(direction('', 'en'), null);
  assert.equal(direction('und', 'it'), null);
  assert.equal(direction('en', 'en'), null);
  assert.equal(train(counts, { ...market, source: '' }, 'A translation'), counts);
});

test('Mandarin questions support English agreement and inversion on a new verb', () => {
  const zh = prompt => ({ prompt, source: 'zh', target: 'en' });
  const { reviewDraft } = require('../extension/hints.js');
  let model = [];
  for (const [verb, meaning] of [['学习', 'study'], ['工作', 'work'], ['吃饭', 'eat']]) {
    model = train(model, zh('她在哪里' + verb + '？'), 'Where does she ' + meaning + '?');
    model = train(model, zh('你在哪里' + verb + '？'), 'Where do you ' + meaning + '?');
  }
  const lesson = zh('她在哪里游泳？');
  const labels = ['does', 'swim', 'do', 'where', 'she'];
  assert.equal(predict(model, lesson, 'Where do she swim?', labels), 'do');
  assert.equal(reviewDraft(model, lesson, 'Where she does swim?', labels).order, true);
  assert.equal(predict(model, lesson, 'Where does she swim?', labels), null);
  assert.equal(predict(model, { ...lesson, source: 'ja' }, 'Where do she swim?', labels), null);
});

test('a Japanese verb can occupy one tile but several word segments', () => {
  const ja = prompt => ({ prompt, source: 'en', target: 'ja' });
  let model = [];
  for (const [en, name] of [['Yuki', 'ユキ'], ['Rei', 'レイ'], ['Rina', 'リナ']]) {
    model = train(model, ja(en + ' buys a book.'), name + 'は本を買います。');
    model = train(model, ja(en + ' reads a book.'), name + 'は本を読みます。');
  }
  const labels = ['は', '本', 'を', '買います', '読みます', 'ミキ'];
  const draft = 'ミキは本を読みます。';
  assert.equal(predict(model, ja('Miki buys a book.'), draft, labels), '読みます');
  assert.equal(predict(model, ja('Miki reads a book.'), draft, labels), null);
});

test('learned Turkish endings can transfer to an unfamiliar verb', () => {
  const tr = prompt => ({ prompt, source: 'en', target: 'tr' });
  let model = [];
  for (const [en, root] of [['write', 'yazar'], ['call', 'arar'], ['wash', 'yıkar']]) {
    model = train(model, tr('I ' + en), 'Ben ' + root + 'ım');
    model = train(model, tr('You ' + en), 'Sen ' + root + 'sın');
  }
  const labels = ['Ben', 'kapıyı', 'açarım', 'açarsın'];
  assert.equal(predict(model, tr('I open the door'), 'Ben kapıyı açarsın', labels), 'açarsın');
  assert.equal(predict(model, tr('I open the door'), 'Ben kapıyı açarım', labels), null);
});

test('idle prediction can stop without yielding a partial hint', () => {
  const { reviewDraft } = require('../extension/hints.js');
  let visits = 0;
  assert.equal(reviewDraft(counts, market, draft, labels, () => ++visits >= 5), null);
  assert.equal(visits, 5);
});

test('unrelated nouns sharing a few letters do not teach an inflection', () => {
  const es = prompt => ({ source: 'es', target: 'en', prompt });
  let model = [];
  for (const [prompt, answer] of [
    ['Tengo un coche', 'I have a car'], ['Tengo un temporizador', 'I have a timer'],
    ['Tengo un ordenador', 'I have a computer'], ['Quiero un sombrero', 'I want a hat'],
    ['Quiero un abrigo', 'I want a coat'], ['Quiero un bote', 'I want a boat']
  ]) model = train(model, es(prompt), answer);
  const check = () => predict(model, es('Tengo un gato'), 'I have a cat', ['I', 'have', 'a', 'car', 'cat']);
  assert.equal(check(), null);
  model = train(model, es('Tengo un gato'), 'I have a cat');
  assert.equal(check(), null);
});

test('an accepted translation takes precedence over a strong prediction', () => {
  const model = train(counts, market, draft);
  assert.equal(predict(model, market, draft, labels), null);
});

test('a shared history index validates every key and count and rejects oversized histories', () => {
  const { index, limit } = require('../extension/hints.js');
  const valid = ['0123456789abcdef', 65535];
  const rows = [valid, null, ['a'.repeat(15), 1], ['a'.repeat(17), 1], ['b'.repeat(15) + 'g', 1],
    ['A'.repeat(16), 1], ['c'.repeat(16), 0], ['d'.repeat(16), 65536], ['e'.repeat(16), 1.1]];
  assert.deepEqual([...index(rows)], [valid]);
  assert.equal(index(Array(limit + 1).fill(valid)).size, 0);
});
