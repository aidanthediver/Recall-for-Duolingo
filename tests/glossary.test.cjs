'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fit, supports } = require('../extension/glossary.js');

const context = Object.freeze({ source: 'it-IT', target: 'en-GB', prompt: 'Scusi, dov’è il camerino?' });
const group = Object.freeze({ term: 'camerino', meanings: Object.freeze(['fitting room', 'dressing room']) });
const draft = 'Excuse me, where is the Dressing Room?';
const bank = Object.freeze(['room', 'is', 'Excuse me', 'the fitting', 'where', 'please']);
const result = { indices: [2, 4, 1, 3, 0], from: 'Dressing Room', to: 'fitting room', term: 'camerino' };

test('a linked definition can span tiles and keeps the surrounding sentence intact', () => {
  assert.deepEqual(fit(context, draft, bank, [group]), result);
  assert.deepEqual(fit(context, draft, bank, [group, group]), result);
  assert.deepEqual(fit(context, 'Excuse me where is the fitting room?', ['where', 'Excuse me', 'is the', 'dressing room'], [group]),
    { indices: [1, 0, 2, 3], from: 'fitting room', to: 'dressing room', term: 'camerino' });
  assert.equal(fit(context, draft, [...bank, 'dressing room'], [group]), null);
  assert.equal(fit(context, draft, bank.slice(1), [group]), null);
  assert.equal(fit(context, 'Excuse me where is the dressing?', bank, [group]), null);
  assert.equal(fit(context, 'Excuse me where are the dressing room?', bank, [group]), null);
});

test('a linked phrase can protect a learner without completing an unrelated error', () => {
  assert.equal(supports(context, 'I cannot remember where the dressing room is.', [group], bank), true);
  assert.equal(supports(context, 'the dressing', [group], bank), false);
  assert.equal(supports(context, 'a dressing roommate', [group], bank), false);
  assert.equal(supports(context, 'a re-dressing room', [group], bank), false);
  assert.equal(supports(context, 'a dressing, room', [group], bank), false);
  assert.equal(supports(context, draft, [], bank), false);
});

test('an available meaning cannot shield a separate strict vocabulary mistake', () => {
  const lesson = { ...context, prompt: 'La maglietta è nera.' };
  const groups = [{ term: 'La', meanings: ['the', 'her'] }];
  const draft = 'The sweater is black';
  for (const labels of [['the', 'shirt', 'is', 'black'], ['the shirt', 'is black'], [], null, [false]]) {
    assert.equal(supports(lesson, draft, groups, labels), false);
  }
  assert.equal(supports(context, 'I need a dressing room', [group], ['a dressing room']), false);
  assert.equal(supports(context, 'I need a dressing room', [group], ['a fitting room']), true);
});

test('the source term must occur once as a whole phrase in the same directed context', () => {
  for (const prompt of ['il camerino e il camerino', 'il camerinoide', 'il pre-camerino', 'il teatro']) {
    const changed = { ...context, prompt };
    assert.equal(fit(changed, draft, bank, [group]), null);
    assert.equal(supports(changed, draft, [group], bank), false);
  }
  for (const scope of [{ source: 'fr' }, { target: 'en-US' }, { prompt: 'il camerino' }]) {
    assert.equal(fit(context, draft, bank, [{ ...group, ...scope }]), null);
  }
  for (const scope of [{ source: '' }, { target: 'en_bad' }, { target: 'it-IT' }, { source: 'bad_tag' }]) {
    assert.equal(fit({ ...context, ...scope }, draft, bank, [group]), null);
  }
});

test('a complete phrase can be matched in either direction across writing systems', () => {
  const fromChinese = { source: 'zh-Hans', target: 'en', prompt: '我爱猫。' };
  const toChinese = { source: 'en', target: 'zh-Hans', prompt: 'I love cats.' };
  const group = { term: '猫', meanings: ['cats', 'kitties'] };
  assert.deepEqual(fit(fromChinese, 'I love kitties!', ['cats', 'love', 'I'], [group]),
    { indices: [2, 1, 0], from: 'kitties', to: 'cats', term: '猫' });
  assert.deepEqual(fit(toChinese, '我爱猫咪。', ['猫', '我爱'], [{ term: 'cats', meanings: ['猫', '猫咪'] }]),
    { indices: [1, 0], from: '猫咪', to: '猫', term: 'cats' });
  assert.equal(fit(toChinese, 'I love kitties!', ['cats', 'love', 'I'], [group]), null);
  assert.deepEqual(fit({ source: 'en', target: 'ar', prompt: 'the house' }, 'البيت', ['المنزل'],
    [{ term: 'house', meanings: ['البيت', 'المنزل'] }]), { indices: [0], from: 'البيت', to: 'المنزل', term: 'house' });
});

test('a linked definition needs no syntactic profile for its language', () => {
  const context = { source: 'sw', target: 'en', prompt: 'gari' };
  const group = { term: 'gari', meanings: ['car', 'automobile'] };
  assert.deepEqual(fit(context, 'automobile', ['car'], [group]), { indices: [0], from: 'automobile', to: 'car', term: 'gari' });
});

test('only one meaning and one span can explain the complete draft', () => {
  const three = { ...group, meanings: [...group.meanings, 'changing room'] };
  assert.equal(fit(context, draft, [...bank, 'the changing room'], [three]), null);
  assert.equal(fit(context, draft, bank, [group, { ...group, term: 'il camerino' }]), null);
  assert.equal(fit(context, 'dressing room and dressing room', ['dressing room', 'and', 'fitting room'], [group]), null);
  assert.equal(fit(context, draft, bank, [{ term: 'camerino', meanings: ['fitting room', 'changing room'] }]), null);
});

test('the substitution cannot remove a negative or change the rest of the sentence', () => {
  const draft = 'This is not the dressing room.';
  const bank = ['the', 'room', 'this', 'is', 'fitting'];
  assert.equal(fit(context, draft, bank, [group]), null);
  assert.deepEqual(fit(context, draft, [...bank, 'not'], [group]).indices, [2, 3, 5, 0, 4, 1]);
  for (const [from, to] of [['not open', 'open'], ['open', 'not open'], ["isn't open", 'open'], ['no', 'yes'],
    ['two doors', 'three doors'], ['2 doors', '4 doors'], ['zero', 'ten'], ['shouldnt go', 'go'],
    ['mightnt come', 'come'], ['twice', 'once'], ['dozen', 'many']]) {
    assert.equal(fit(context, from, [to], [{ term: 'camerino', meanings: [from, to] }]), null);
  }
  assert.equal(fit({ source: 'en', target: 'zh', prompt: 'open' }, '不开', ['开'],
    [{ term: 'open', meanings: ['开', '不开'] }]), null);
});

test('malformed, oversized, or unlinked inputs fail closed', () => {
  for (const groups of [null, [], [null], [false], [{}], [42], Array(25).fill(group),
    [{ ...group, term: 'x'.repeat(81) }], [{ ...group, meanings: [null, 'dressing room'] }],
    [{ ...group, meanings: ['fitting room', 'dressing room', '<script>'] }],
    [{ ...group, meanings: ['dressing room'] }], [{ ...group, meanings: Array(9).fill('dressing room') }]]) {
    assert.equal(fit(context, draft, bank, groups), null);
    assert.equal(supports(context, draft, groups, bank), false);
  }
  for (const labels of [null, [], [false], [''], ['x'.repeat(251)], Array(101).fill('tile')]) {
    assert.equal(fit(context, draft, labels, [group]), null);
  }
  assert.equal(fit(null, draft, bank, [group]), null);
  assert.equal(fit(context, 'x'.repeat(401), bank, [group]), null);
});
