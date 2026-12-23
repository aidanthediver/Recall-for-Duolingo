'use strict';

// Matched pairs keep the target draft and bank fixed while changing the
// source. These synthetic regression cases do not estimate course accuracy.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const hints = require('../extension/hints.js');
const adaptive = require('../extension/adaptive.js');

function exercise(direction, family, train, probes) {
  const [source, target] = direction.split('/');
  const context = prompt => ({ source, target, prompt });
  let model = [];
  for (const [prompt, answer, draft] of train) {
    const c = context(prompt);
    model = hints.train(model, c, answer);
    if (draft) model = adaptive.train(model, adaptive.observe(c, [draft], answer));
  }
  for (const [name, prompt, draft, labels, expected] of probes) {
    assert.ok(!train.some(row => row[0] === prompt));
    const bank = labels.split('|');
    const c = context(prompt);
    test([direction, family, name].join(' '), () => {
      const got = family === 'literal' ? hints.reviewDraft(model, c, draft, bank) : adaptive.review(model, c, draft, bank);
      const observed = got ? (got.kind || 'word') + ' ' + got.word : '-';
      assert.equal(observed, expected);
    });
  }
}

// A fluent, literal draft is valid for one prompt and wrong for the
// other. Both have the same draft, bank, and surrounding grammatical cues.
function literal(direction, train, mismatch, correct, draft, option, word) {
  const labels = draft.replace(/[.!?]$/, '').replaceAll(' ', '|') + '|' + option;
  exercise(direction, 'literal', train, [
    ['wrong noun', mismatch, draft, labels, 'word ' + word],
    ['valid noun', correct, draft, labels, '-']
  ]);
}
literal('it/en', [
  ['La tazza è qui.', 'The cup is here.'],
  ['La tazza è rossa.', 'The cup is red.'],
  ['Un cane nero.', 'A black dog.']
], 'La tazza è gialla.', 'La borsa è gialla.', 'The bag is yellow', 'cup', 'bag');
literal('es/en', [
  ['La ventana está abierta.', 'The window is open.'],
  ['La ventana está rota.', 'The window is broken.'],
  ['Un árbol pequeño.', 'A small tree.']
], 'La ventana está cerrada.', 'La puerta está cerrada.', 'The door is closed', 'window', 'door');
literal('en/it', [
  ['The garden is green.', 'Il giardino è verde.'],
  ['The garden is small.', 'Il giardino è piccolo.'],
  ['A white house.', 'Una casa bianca.']
], 'The garden is beautiful.', 'The balcony is beautiful.', 'Il balcone è bello', 'giardino', 'balcone');
literal('zh/en', [
  ['这只猫很大。', 'The cat is big.'],
  ['这只猫很小。', 'The cat is small.'],
  ['我喝水。', 'I drink water.']
], '这只猫很可爱。', '这只狗很可爱。', 'The dog is cute', 'cat', 'dog');
literal('fr/es', [
  ['Le manteau est rouge.', 'El abrigo es rojo.'],
  ['Le manteau est blanc.', 'El abrigo es blanco.'],
  ['Une jeune fille.', 'Una chica joven.']
], 'Le manteau est noir.', 'La robe est noire.', 'El vestido es negro', 'abrigo', 'vestido');

// The missing word could be a valid synonym of another tile. Do not
// infer a prior confusion just because the same interrogative recurs.
exercise('it/en', 'retry', [
  ['Dov’è la tazza blu?', 'Where is the blue cup?', 'Where is the blue bag?'],
  ['Dov’è la tazza rossa?', 'Where is the red cup?', 'Where is the red bag?']
], [
  ['recurring noun', 'Dov’è la tazza grande?', 'Where is the big bag?', 'where|is|the|big|cup|purse', 'meaning bag'],
  ['different noun', 'Dov’è la borsa grande?', 'Where is the big bag?', 'where|is|the|big|cup|purse', '-']
]);
exercise('en/de', 'retry', [
  ['Where is the little horse?', 'Wo ist das kleine Pferd?', 'Wo ist das kleine Rad?'],
  ['Where is the brown horse?', 'Wo ist das braune Pferd?', 'Wo ist das braune Rad?']
], [
  ['recurring noun', 'Where is the new horse?', 'Wo ist das neue Rad?', 'wo|ist|das|neue|Pferd|Fahrrad', 'meaning Rad'],
  ['different noun', 'Where is the new bicycle?', 'Wo ist das neue Rad?', 'wo|ist|das|neue|Pferd|Fahrrad', '-']
]);
exercise('zh/en', 'retry', [
  ['这辆自行车是红色的。', 'The bike is red.', 'The car is red.'],
  ['这辆自行车是白色的。', 'The bike is white.', 'The car is white.']
], [
  ['recurring noun', '这辆自行车是黑色的。', 'The car is black.', 'the|bike|automobile|is|black', 'meaning car'],
  ['different noun', '这辆汽车是黑色的。', 'The car is black.', 'the|bike|automobile|is|black', '-']
]);

const first = ['La tazza è qui.', 'The cup is here.', 'The vase is here.'];
for (const [name, second, expected] of [
  ['two sources', ['Voglio la tazza.', 'I want the cup.', 'I want the vase.'], 'meaning vase'],
  ['only punctuation', ['La tazza è qui!', first[1], first[2]], '-'],
  ['only case', ['LA TAZZA È QUI.', first[1], first[2]], '-']
]) exercise('it/en', 'evidence', [first, second], [
  [name, 'Una tazza nuova.', 'A new vase', 'a|new|cup', expected]
]);
const cup = [first, ['Voglio la tazza.', 'I want the cup.', 'I want the vase.']];
exercise('it/en', 'grouped', cup, [
  ['phrase fits', 'Una tazza nuova.', 'A new vase', 'a|new cup', 'meaning vase'],
  ['unusable fragment', 'Una tazza nuova.', 'A new vase', 'a|new|cup of|mug', '-'],
  ['wrong order', 'Una tazza nuova.', 'A new vase', 'a|cup new|mug', '-']
]);
exercise('it/en', 'spelling', [
  ['La giacca è bianca.', 'The jacket is white.', 'The jacket is whiet.'],
  ['La casa è bianca.', 'The house is white.', 'The house is whiet.']
], [
  ['transposition', 'La borsa è bianca.', 'The bag is whiet.', 'the|bag|is|white', 'spelling whiet'],
  ['absent correction', 'La borsa è bianca.', 'The bag is whiet.', 'the|bag|is|ivory', '-']
]);

exercise('es/en', 'short word', [
  ['Quiero un té verde.', 'I want a green tea.', 'I want a green drink.'],
  ['Quiero un té negro.', 'I want a black tea.', 'I want a black drink.']
], [
  ['recurring noun', 'Quiero un té frío.', 'I want a cold drink', 'I|want|a|cold|tea|beverage', 'meaning drink'],
  ['different noun', 'Quiero un refresco frío.', 'I want a cold drink', 'I|want|a|cold|tea|beverage', '-']
]);
