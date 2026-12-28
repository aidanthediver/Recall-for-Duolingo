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

const italian = { source: 'en', target: 'it', prompt: 'Now I eat a pear.' };
const original = 'Ora mangio una mela';
const corrected = 'Ora mangio una pera';
const tiles = ['pera', 'mangio', 'una', 'Ora'];

test('an approved substitution belongs to its prompt, draft, and exact translation direction', () => {
  const rule = propose(original, corrected, 'it', italian);
  assert.match(rule.scope, /^[0-9a-f]{16}$/);
  assert.deepEqual(rule, { from: 'mela', to: 'pera', before: '', after: '',
    source: 'en', target: 'it', scope: rule.scope });
  assert.equal(suggest(original + '!', tiles, 'it', [rule], italian), corrected + '!');
  assert.equal(suggest(original, [...tiles, 'mela'], 'it', [rule], italian), null);
  assert.equal(suggest(original, tiles.slice(1), 'it', [rule], italian), null);
  assert.equal(suggest('Oggi mangio una mela', [...tiles, 'Oggi'], 'it', [rule], italian), null);
  for (const context of [null, {}, { ...italian, prompt: 'Now I eat an apple.' },
    { ...italian, source: 'en-GB' }, { ...italian, source: 'de' }, { ...italian, target: 'it-IT' },
    { ...italian, target: 'fr' }, { ...italian, source: 'it' }, { ...italian, source: 'invalid_tag' }]) {
    assert.equal(suggest(original, tiles, 'it', [rule], context), null);
  }
  for (const entry of [{ ...rule, to: 'non' }, { ...rule, to: 'pera 2' }, { ...rule, scope: '' },
    { ...rule, source: undefined }, { ...rule, after: 'unrelated' }, { ...rule, from: 'ela', to: 'ora' }]) {
    assert.equal(suggest(original, [...tiles, 'non', 'pera 2', 'mora'], 'it', [entry], italian), null);
  }
  const other = propose(original, 'Ora mangio una pesca', 'it', italian);
  assert.equal(suggest(original, [...tiles, 'pesca'], 'it', [rule, other], italian), null);
});

test('corrections preserve script, punctuation, and short phrases without relying on spaces', () => {
  for (const [target, draft, answer, labels] of [
    ['it', 'Ora prendo il treno.', 'Ora prendo il bus.', ['Ora', 'prendo', 'il', 'bus']],
    ['es', 'Quiero comprar un billete.', 'Quiero comprar un boleto.', ['Quiero comprar', 'un', 'boleto']],
    ['fr', 'Je prends le train.', 'Je prends le métro.', ['Je prends le', 'métro']],
    ['de', 'Ich esse eine Birne.', 'Ich esse eine Orange.', ['Ich esse eine', 'Orange']],
    ['pt', 'Prefiro tomar um chá.', 'Prefiro tomar um café preto.', ['Prefiro tomar um', 'café', 'preto']],
    ['zh-Hans', '我喜欢吃苹果。', '我喜欢吃梨。', ['我', '喜欢', '吃', '梨']],
    ['ja', '私は毎朝お茶を飲む。', '私は毎朝水を飲む。', ['私は', '毎朝', '水', 'を飲む']],
    ['th', 'ฉันกินข้าวทุกวัน', 'ฉันกินปลาทุกวัน', ['ฉันกิน', 'ปลา', 'ทุกวัน']],
    ['ar', 'أنا أحب قهوة الصباح', 'أنا أحب شاي الصباح', ['أنا أحب', 'شاي', 'الصباح']],
    ['he', 'אני אוכל תפוח היום', 'אני אוכל בננה היום', ['אני אוכל', 'בננה', 'היום']]
  ]) {
    const context = { source: 'en', target, prompt: 'Example' };
    const edit = propose(draft, labels.join(['zh-Hans', 'ja', 'th'].includes(target) ? '' : ' '), target, context);
    assert.ok(edit, target);
    assert.equal(suggest(draft, labels, target, [edit], context), answer, target);
  }
});

test('scoped corrections reject names, negative or numerical changes, and unrelated revisions', () => {
  for (const [draft, answer, target = 'it'] of [
    ['Io vedo Paolo', 'Io vedo Marco'], ['Due mele', 'Tre mele'],
    ['Ho due mele', 'Ho tre mele'], ['Ho 2 mele', 'Ho 3 mele'],
    ['Io non mangio', 'Io ora mangio'], ['Io bevo acqua', 'Loro mangiano pane'],
    ['Ora mangio una mela', 'Ora mangio una mela verde'], ['Io vedo il mare', 'Io vedo il mare'],
    ['Io vedo il mare', 'Io vedo il mare@casa.it'], ['我喜欢吃苹果。', '我不吃苹果。', 'zh'],
    ['I love the sea', 'I hate the sea', 'en'], ['I lock the door', 'I unlock the door', 'en']
  ]) {
    assert.equal(propose(draft, answer, target, { ...italian, source: 'fr', target }), null, draft);
  }
  assert.equal(propose(original, corrected, 'fr', italian), null);
  assert.equal(propose(original, corrected, 'it', { ...italian, source: '' }), null);
  assert.equal(propose(original, corrected, 'it', { ...italian, prompt: '' }), null);
  assert.equal(propose(original, corrected, 'it'), null);
});

test('legacy English entries still work in English while new ones require the original language pair', () => {
  const context = { source: 'de', target: 'en-GB', prompt: 'Wir fahren immer mit dem Bus zur Schule.' };
  const answer = 'We always take the bus to school.';
  const rule = propose(draft, answer, context.target, context);
  assert.equal(suggest(draft, bank, context.target, [example], context), answer);
  assert.equal(suggest(draft, bank, context.target, [example, rule], context), answer);
  assert.equal(suggest(draft, bank, context.target, [rule]), null);
  assert.equal(suggest(draft, bank, context.target, [rule], { ...context, source: 'it' }), null);
  assert.equal(suggest(draft, bank, 'en-US', [rule], { ...context, target: 'en-US' }), null);
  assert.equal(suggest(draft, bank, 'it', [example], italian), null);
});

test('every supported direction can reuse its own correction, including scoped English entries', () => {
  const { languages } = require('../extension/hints.js');
  const scopes = new Set();
  // The same artificial exercise isolates direction handling from vocabulary.
  for (const source of languages) for (const target of languages) {
    if (source === target) continue;
    const context = { source, target, prompt: 'A sample exercise' };
    const rule = propose('I ride the bus', 'I take the bus', target, context);
    assert.ok(rule, source + '/' + target);
    assert.equal(suggest('I ride the bus', ['I', 'take', 'the', 'bus'], target, [rule], context),
      'I take the bus', source + '/' + target);
    scopes.add(rule.scope);
  }
  assert.equal(scopes.size, 2162);
});
