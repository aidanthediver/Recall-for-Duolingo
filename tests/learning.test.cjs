'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { propose, suggest } = require('../extension/learning.js');

const example = Object.freeze({ from: 'ride', to: 'take', before: '', after: 'the bus' });
const draft = 'We always ride the bus to school.';
const bank = Object.freeze(['to school', 'take', 'walk', 'we', 'the bus', 'always']);

test('keeps just the changed word and local context, then applies the approved fragment elsewhere', () => {
  const rule = propose('I usually ride the bus to work', 'I usually take the bus to work', 'en-AU');
  assert.deepEqual(rule, example);
  assert.equal(suggest(draft, bank, '', [rule]), 'We always take the bus to school.');
  assert.equal(suggest(draft, bank, 'en', []), null);
  assert.equal(suggest(draft, [...bank, 'ride'], 'en', [rule]), null);
  assert.equal(suggest(draft, bank.slice(1), 'en', [rule]), null);
  assert.equal(suggest('We always ride the train to school.', [...bank, 'the train'], 'en', [rule]), null);
});

test('uses a short context for a preposition or regional spelling', () => {
  const place = propose('Do you study Italian in a school?', 'do you study Italian at a school', 'en');
  assert.deepEqual(place, { from: 'in', to: 'at', before: '', after: 'a school' });
  assert.equal(suggest('They work in a school?', ['they work', 'at', 'a school'], 'en', [place]),
    'They work at a school?');
  const spelling = propose('I like the colour blue', 'I like the color blue', '');
  assert.deepEqual(spelling, { from: 'colour', to: 'color', before: 'the', after: '' });
  assert.equal(suggest('We know the colour', ['we know', 'the', 'color'], 'en', [spelling]), 'We know the color');
});

test('does not retain personal details, numbers, names, full answers or unsupported languages', () => {
  for (const text of ['I ride the bus at 12', 'I ride the bus for name@example.test',
    'I ride the bus to example.org', 'I ride the bus #tag', 'I ride the Lincoln bus', 'I ride the subway123',
    'I ride the phone today', 'ride the bus', 'I ride the bus '.repeat(60)]) {
    assert.equal(propose(text, text.replace('ride', 'take'), 'en'), null, text);
  }
  assert.equal(propose(draft, draft.replace('ride', 'take'), 'it'), null);
  assert.equal(suggest(draft, bank, 'es', [example]), null);
  assert.equal(propose(null, 'I take the bus', 'en'), null);
});

test('rejects role, negation or quantity changes, multiple edits and arbitrary insertions', () => {
  for (const [a, b] of [
    ['I ride the bus', 'I ride the bus now'],
    ['You take the bus', 'I take the bus'],
    ['We never ride the bus', 'We always ride the bus'],
    ['I love the sea', 'I hate the sea'],
    ['I lock the door', 'I unlock the door'],
    ['I take the bus', 'I ride the Bus'],
    ['They took two cars home', 'They took three cars home'],
    ['They study German at school', 'They study Italian at school'],
    ['I ride the bus', 'I take the train'],
    ['They see the sea', 'They see the car'],
    ['We ride the bus', 'We rode the bus yesterday'],
    ['We walk to school', 'We walk from school'],
    [draft, draft]
  ]) assert.equal(propose(a, b, 'en'), null, a);
});

test('refuses competing rules or repeated locations and validates stored values', () => {
  const repeated = 'I ride the bus and you ride the bus';
  assert.equal(suggest(repeated, ['I', 'take', 'the bus', 'and you', 'ride', 'the bus'], 'en', [example]), null);
  assert.equal(suggest(draft, [...bank, 'use'], 'en', [example, { ...example, to: 'use' }]), null);
  for (const edits of [null, {}, [null], Array(51).fill(example), [{ ...example, after: '' }],
    [{ ...example, to: 'never' }], [{ ...example, to: 'take extra' }], [{ ...example, to: 'Take' }]]) {
    assert.equal(suggest(draft, [...bank, 'extra', 'never'], 'en', edits), null);
  }
});
