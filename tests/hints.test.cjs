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
