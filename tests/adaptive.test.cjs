'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const hints = require('../extension/hints.js');
const { observe, train, review, approve, recall } = require('../extension/adaptive.js');

const lesson = { prompt: 'La tazza è qui.', source: 'it', target: 'en' };
const draft = 'The vase is here';
const answer = 'The cup is here';
const labels = ['cup', 'is', 'here', 'The'];
const attempt = observe(lesson, [draft], answer);
const twice = sample => train(train([], sample), sample);

test('repeated corrections teach hints without treating a series of guesses as separate grades', () => {
  const many = observe(lesson, [draft, 'The glass is here', draft, draft], answer);
  const model = train([], many);
  assert.equal(review(model, lesson, draft, labels), null);
  assert.equal(review(model, lesson, 'The glass is here', labels), null);
  assert.deepEqual(review(train(model, attempt), lesson, draft, labels), { word: 'vase', kind: 'meaning' });
  assert.equal(review(twice(attempt), lesson, draft, ['The', 'glass', 'is', 'here']), null);
  assert.equal(review(twice(attempt), lesson, answer, labels), null);
  assert.equal(review(twice(attempt), lesson, draft, ['the cup', 'is here']).word, 'vase');
  assert.equal(recall(twice(attempt), lesson, draft, labels), null);
  const conflict = observe(lesson, [draft], 'The case is here');
  assert.equal(review(train(twice(attempt), conflict), lesson, draft, labels), null);
});

test('misspellings, transpositions and accent edits never reinforce a meaning warning', () => {
  for (const [typed, corrected] of [['whiet', 'white'], ['whit', 'white'], ['cafe', 'café'], ['blacck', 'black'],
    ['swaeterz', 'sweater'], ['sombrerroo', 'sombrero']]) {
    const model = twice(observe(lesson, ['A ' + typed], 'A ' + corrected));
    assert.deepEqual(review(model, lesson, 'A ' + typed, ['a', corrected]), { word: typed, kind: 'spelling' });
  }
  assert.equal(observe(lesson, ['The same'], 'The same'), null);
  assert.equal(observe(lesson, ['I want two cups'], 'You have three plates'), null);
  assert.equal(observe(lesson, ['I want 2'], 'I want 3'), null);
  assert.equal(observe(lesson, ['A cup'], 'A green cup'), null);
});

test('transfer requires distinct graded prompts sharing a cue, direction and replacement', () => {
  const before = twice(attempt);
  const fresh = { ...lesson, prompt: 'Una tazza nuova.' };
  const check = model => review(model, fresh, 'A new vase', ['cup', 'new', 'a']);
  assert.equal(check(before), null);
  const model = train(before, observe({ ...lesson, prompt: 'Voglio la tazza.' }, ['I want the vase'], 'I want the cup'));
  assert.deepEqual(check(model), { word: 'vase', kind: 'meaning' });
  for (const different of [
    { prompt: 'Un vaso alto.' }, { source: 'es' }, { target: 'en-GB' }, { source: 'en', target: 'it' }
  ]) assert.equal(review(model, { ...fresh, ...different }, draft, labels), null);
});

test('word boundaries and course direction work without spaces or a fixed translation list', () => {
  const en = { source: 'en', target: 'zh', prompt: 'I want a sweater.' };
  const model = twice(observe(en, ['我要鞋子'], '我要毛衣'));
  assert.deepEqual(review(model, en, '我要鞋子', ['我', '要', '毛衣']), { word: '鞋子', kind: 'meaning' });
  assert.equal(review(model, { ...en, target: 'zh-Hant' }, '我要鞋子', ['我', '要', '毛衣']), null);
  assert.equal(observe({ ...en, source: '' }, [draft], answer), null);
});

test('an approval only recalls a complete path in the exact exercise, even with duplicate tiles', () => {
  const prompt = { ...lesson, prompt: 'Il divano e il letto.' };
  const text = 'The couch and the bed';
  const tiles = ['the', 'sofa', 'and', 'the', 'bed', 'seat'];
  const receipt = approve(prompt, text, tiles, [0, 1, 2, 3, 4]);
  const model = train([], receipt);
  const shuffled = tiles.slice().reverse();
  assert.deepEqual(recall(model, prompt, text, shuffled), [2, 4, 3, 5, 1]);
  assert.equal(recall(model, prompt, text + '?', tiles), null);
  assert.equal(recall(model, { ...prompt, source: 'fr' }, text, tiles), null);
  assert.equal(recall(model, lesson, text, tiles), null);
  assert.equal(recall(model, prompt, text, tiles.slice(0, -1)), null);
  assert.equal(recall(model.slice(1), prompt, text, tiles), null);
  assert.equal(recall(model.slice(0, -1), prompt, text, tiles), null);
  assert.equal(approve(prompt, text, tiles, [0, 1, 0]), null);
  assert.equal(approve(prompt, text, tiles, [, 1]), null);
  assert.equal(train(model, null), model);
  const conflict = train(model, approve(prompt, text, tiles, [0, 5, 2, 3, 4]));
  assert.equal(recall(conflict, prompt, text, tiles), null);
});

test('bounded local counts, repeated graded answers, opt-out and reset share the same lifecycle', async () => {
  const settings = { personalised: true };
  const local = { get: defaults => ({ ...defaults, ...settings }), set: values => Object.assign(settings, values) };
  const save = () => hints.save(local, lesson, answer, '', attempt);
  await save();
  const check = () => review(settings.hintModel, lesson, draft, labels);
  for (const field of ['personalised', 'enabled', 'hints']) {
    settings[field] = false;
    await save();
    settings[field] = true;
    assert.equal(check(), null);
  }
  await save();
  assert.equal(check().kind, 'meaning');
  assert.doesNotMatch(JSON.stringify([attempt, settings.hintModel]), /vase|cup|tazza/i);
  assert.equal(hints.table(settings.hintModel).size, settings.hintModel.length);
  settings.hintGeneration = 'reset';
  settings.hintModel = [];
  await save();
  assert.deepEqual(settings.hintModel, []);
  const full = Array.from({ length: hints.limit }, (_, i) => [hints.feature(String(i)), 1]);
  assert.equal(train(full, attempt).length, hints.limit);
});

test('every supported ordered pair keeps its own revisions and approvals', () => {
  // Use the same invented strings in all profiles to isolate the direction
  // check from the quality of any particular translation.
  for (const source of hints.languages) for (const target of hints.languages) {
    if (source === target) continue;
    const context = { source, target, prompt: 'Tava' };
    const reverse = { source: target, target: source, prompt: 'Tava' };
    const example = observe(context, ['zako'], 'bela');
    const model = train(twice(example), approve(context, 'bello', ['bela'], [0]));
    assert.equal(review(model, context, 'zako', ['bela'])?.kind, 'meaning');
    assert.equal(review(model, reverse, 'zako', ['bela']), null);
    assert.deepEqual(recall(model, context, 'bello', ['bela']), [0]);
    assert.equal(recall(model, reverse, 'bello', ['bela']), null);
  }
});

test('one grading pass preserves both kinds of evidence without mutating the reader', () => {
  const start = Object.freeze(hints.train([], lesson, answer));
  const prior = hints.index(start);
  const next = hints.train(start, lesson, answer, attempt);
  assert.deepEqual(next, train(start, attempt));
  assert.equal(hints.index(start), prior);
  assert.deepEqual(prior, hints.table(start));
  assert.notEqual(hints.index(next), prior);
  assert.equal(review(start, lesson, draft, labels), null);
  const again = hints.train(next, lesson, answer, attempt);
  assert.equal(review(again, lesson, draft, labels)?.kind, 'meaning');
  assert.equal(review(next, lesson, draft, labels), null);
});

test('a hint preserves the learner’s exact spelling, hyphen and case', () => {
  const text = 'The T-shirt is here';
  const model = twice(observe(lesson, [text], answer));
  assert.deepEqual(review(model, lesson, text, labels), { word: 'T-shirt', kind: 'meaning' });
});

test('a revision cannot turn a grouped tile fragment or duplicate into a valid correction', () => {
  const model = twice(attempt);
  assert.equal(review(model, lesson, draft, ['The', 'cup of', 'is', 'here']), null);
  assert.equal(review(model, lesson, 'The cup is a vase', ['The', 'cup', 'is', 'a']), null);
  assert.equal(review(model, lesson, 'The cup is a vase', ['The', 'cup', 'is', 'a', 'cup'])?.word, 'vase');
});
