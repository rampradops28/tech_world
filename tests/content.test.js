// Checks what every district says: each card has its diagram and lesson step, each quiz question is sound, and the
// length of an option does not give the answer away. No packages needed:  node --test tests/content.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..', 'districts');
const load = (...p) => import(pathToFileURL(path.join(root, ...p)).href);
const MOST = 0.35; // by chance, with four options, the right answer is the longest about a quarter of the time

for (const id of fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory())) {
  test(id, async () => {
    const { content } = await load(id, 'content.js');
    const { diagrams } = await load(id, 'diagrams.js');
    const taught = new Set(Object.values(content.levels).flatMap((l) => l.lesson.map((s) => s.card)));
    for (const card of taught) assert.ok(content.cards[card], `a lesson uses a card that does not exist: ${card}`);
    for (const card of Object.keys(content.cards)) {
      assert.ok(taught.has(card), `no lesson teaches ${card}`);
      assert.doesNotMatch(diagrams[card](), /NaN|undefined/, `the diagram of ${card} is broken`);
    }
    for (const [level, pool] of Object.entries(content.quiz)) {
      let longest = 0, shortest = 0;
      for (const { q, options, answer, why } of pool) {
        assert.ok(options[answer] && why, `no answer or reason: ${q}`);
        assert.equal(new Set(options).size, options.length, `an option appears twice: ${q}`);
        const others = options.filter((_, i) => i !== answer).map((o) => o.length);
        if (options[answer].length >= Math.max(...others)) longest++;
        if (options[answer].length <= Math.min(...others)) shortest++;
      }
      assert.ok(pool.length >= 6, `${level}: a quiz needs 6 questions`);
      assert.ok(longest / pool.length <= MOST, `${level}: the right answer is the longest in ${longest} of ${pool.length}`);
      assert.ok(shortest / pool.length <= MOST, `${level}: the right answer is the shortest in ${shortest} of ${pool.length}`);
    }
  });
}
