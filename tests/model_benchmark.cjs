'use strict';

// Run with node tests/model_benchmark.cjs [project-root]. Compare builds on
// the same machine. These timings exclude the DOM, storage and browser I/O.
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const hints = require(path.join(root, 'extension/hints.js'));
const adaptive = require(path.join(root, 'extension/adaptive.js'));
const lesson = prompt => ({ source: 'it', target: 'en', prompt });
const market = lesson('C’è un mercato');
const marketTiles = ['market', 'a', 'there', 'their', 'is'];
const cup = lesson('La tazza è qui.');
const cupTiles = ['the', 'cup', 'is', 'here', 'plate', 'there'];
const correction = adaptive.observe(cup, ['The vase is here'], 'The cup is here');
const long = lesson('Ogni mattina prima di andare al lavoro compro un giornale ' +
  'e una tazza di caffè al bar vicino alla stazione.');
const answer = 'Every morning before work I buy a newspaper ' +
  'and a cup of coffee at the café near the station.';
const longTiles = [...answer.slice(0, -1).split(' '), 'tea', 'dinner', 'sleep', 'next'];

// Fill spare capacity with unrelated counts to keep the starting size
// comparable even when two builds generate different numbers of features.
let model = Array.from({ length: hints.limit }, (_, i) => [hints.feature('padding' + i), 1]);
for (const [prompt, text] of [
  ['C’è un ponte', 'There is a bridge'],
  ['C’è una casa', 'There is a house'],
  ['Hanno un cane', 'They have a dog']
]) model = hints.train(model, lesson(prompt), text);
model = adaptive.train(adaptive.train(model, correction), correction);

const word = data => hints.reviewDraft(data, market, 'Their is a market', marketTiles);
const retry = data => adaptive.review(data, cup, 'The vase is here', cupTiles);
const sentence = data => hints.reviewDraft(data, long, answer, longTiles);
const shortTrain = data => hints.train(data, cup, 'The cup is here');
const longTrain = data => hints.train(data, long, answer);
const bytes = data => Buffer.byteLength(JSON.stringify(data));
console.log('Node', process.version, 'history', model.length, 'rows,', bytes(model), 'bytes');
assert.equal(word(model)?.word, 'Their');
assert.deepEqual(retry(model), { word: 'vase', kind: 'meaning' });
for (const [name, train] of [['Short', shortTrain], ['Long', longTrain]]) {
  const single = train([]);
  console.log(name, 'lesson from empty history', single.length, 'rows,', bytes(single), 'bytes');
}

// A fresh array forces index reconstruction after a storage update.
// The timed interval excludes copying. Repeated reads share one history.
const results = [];
function measure(name, action, fresh = false) {
  const times = [];
  for (let i = -20; i < 200; i++) {
    const data = fresh ? model.slice() : model;
    const start = performance.now();
    action(data);
    const elapsed = performance.now() - start;
    if (i >= 0) times.push(elapsed);
  }
  times.sort((a, b) => a - b);
  const percentile = p => times[Math.ceil(times.length * p) - 1].toFixed(3);
  results.push({ operation: name, median_ms: percentile(0.5), p95_ms: percentile(0.95) });
}

for (const [name, action] of [['Word hint', word], ['Graded retry', retry], ['Long draft', sentence]]) {
  measure(name + ', fresh index', action, true);
  measure(name + ', reused index', action);
}
measure('Hint and retry, same fresh history', data => {
  word(data);
  retry(data);
}, true);
measure('Train short sentence', shortTrain, true);
measure('Train long sentence', longTrain, true);
console.table(results);
