import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { build } from './build.mjs';
import { grade, parseNumber } from './src/answers.mjs';

const readJson = async path => JSON.parse(await readFile(path, 'utf8'));

const answerKeys = [
  [
    'Robotics members volunteered at twice the rate of other students.', 23, 'Fit A, 24 points.',
    'Integers from 0 through 12', '5√5', 16,
    'x = −1 or x = 5 because the expression inside the bars can be −9 or 9.',
    'b₂ = 2A/h − b₁', 7, 'x² + 7x + 10', 'x = 3 and x = 4', 'aₙ = 8 + 3(n − 1)', '0 ≤ x ≤ 3.',
    4, 11, '[−3, 3) ∪ {5}',
    'The maximum height is 3 m at t = 2 s.', 'Right 3, up 2, vertical stretch by 2, and opens down.',
    'Linear', 'g starts higher, and f has the greater average rate.',
  ],
  [
    'Both groups had a 60% volunteer rate.', 2, 'An increase of 9 cm and a height of 24.6 cm.',
    'Integers from 0 through 9', '6√3', 9,
    5, 'Dashed boundary y = 2x − 4, shaded below.',
    'The report is inconsistent because it would require 20/3 adult tickets.', 'x² + 10x + 21', 'x = 1 and x = −7',
    'aₙ = 5·4^(n − 1)', '2 < x < 6.', 'L first reaches it at x = 3. E first reaches it at x = 2.',
    13, 'Range {3, 5, 7}. A 5 kg parcel costs $3.',
    'The maximum height is 2 m at t = 3 s.', 'Right 4, up 1, vertical stretch by 2, and opens down.',
    'Exponential', 'g has the lower minimum, and f has the greater average rate.',
  ],
  [
    12, 29, 'ŷ = 2x + 3 and the residual is −1.', 'Integers from 0 through 15', '7√2', 25,
    'For k ≠ 3, x = (2k + 4)/(k − 3). For k = 3 there is no solution.',
    'x ≤ −3', 6, 'x² + 13x + 36', '(−1 ± √33)/4', 'aₙ = 11 + 2(n − 1)', 'x = 1, 2, or 3.',
    'Both decrease by 18 on this interval, though L has a constant difference and E has a constant ratio.',
    22, '[0, 3]',
    'The maximum height is 4 m at t = 1 s.', 'Right 2, up 5, vertical stretch by 2, and opens down.',
    'Quadratic', 'f has the greater signed average rate, and g has the greater magnitude of change.',
  ],
];

test('accepts equivalent numeric answers and rejects invalid ones', () => {
  for (const value of ['.6', '0.60', '+.6', '3/5', ' 6 ⁄ 10 ']) assert.equal(parseNumber(value), 0.6);
  assert.equal(parseNumber('−3'), -3);
  for (const value of ['', 'three', '1/0', '1/2/3', '0x10', 'NaN', '1/' + '9'.repeat(310)]) {
    assert.equal(parseNumber(value), null);
  }
});

test('all 60 keyed answers, distractors, and blueprint indicators', async () => {
  const indicators = new Set();
  for (const [i, key] of answerKeys.entries()) {
    const form = await readJson(`tests/practice-${i + 1}.json`);
    assert.deepEqual(form.sections.map(section => section.questions.length), [6, 8, 6]);
    const questions = form.sections.flatMap(section => section.questions);
    for (const [j, question] of questions.entries()) {
      const context = `${form.id}/${question.id}`;
      question.sc.forEach(indicator => indicators.add(indicator));
      assert.equal(question.steps.length, 3, context);
      if (question.type === 'number') {
        assert.equal(grade(question, String(key[j])).correct, true, context);
        for (const mistake of question.mistakes) {
          assert.deepEqual(grade(question, mistake.value), { correct: false, answer: mistake.value, reason: mistake.feedback }, context);
        }
        assert.equal(grade(question, 'abc'), null, context);
        assert.equal(grade(question, '99999').reason, question.pitfall, context);
      } else {
        assert.equal(grade(question, question.correct).answer, key[j], context);
        for (const option of question.options.filter(item => item.id !== question.correct)) {
          assert.deepEqual(grade(question, option.id), { correct: false, answer: option.text, reason: option.feedback }, context);
        }
      }
    }
  }
  const expected = [['DPSR.1', 4], ['DPSR.2', 3], ['MGSR.1', 1], ['NR.1', 1], ['NR.2', 1],
    ['PAFR.1', 4], ['PAFR.2', 10], ['PAFR.3', 4], ['PAFR.4', 3]];
  assert.deepEqual([...indicators].sort(), expected.flatMap(([prefix, n]) =>
    Array.from({ length: n }, (_, i) => `A1.${prefix}.${i + 1}`)).sort());
});

test('discovers a fourth test and reports invalid answer references', async () => {
  const parent = await realpath(tmpdir());
  const fixture = await mkdtemp(join(parent, 'algebra-build-check-'));
  try {
    for (const path of ['src', 'tests', 'test.schema.json']) {
      await cp(path, join(fixture, path), { recursive: true });
    }
    const form = await readJson(join(fixture, 'tests/practice-1.json'));
    form.id = 'practice-4';
    form.title = 'Practice Test 4';
    const file = join(fixture, 'tests/practice-4.json');
    await writeFile(file, JSON.stringify(form));
    await build(fixture);
    const catalog = await readJson(join(fixture, 'dist/catalog.json'));
    assert.deepEqual(catalog.map(item => item.id), ['practice-1', 'practice-2', 'practice-3', 'practice-4']);
    assert.equal((await readJson(join(fixture, 'dist', 'tests', catalog[3].file))).id, form.id);
    form.sections[0].questions[2].correct = 'missing-option';
    await writeFile(file, JSON.stringify(form));
    await assert.rejects(build(fixture), /tests\/practice-4\.json \$\.sections\[0\]\.questions\[2\]\.correct: references an unknown choice/);
  } finally {
    const target = await realpath(fixture);
    assert.equal(dirname(target), parent);
    await rm(target, { recursive: true });
  }
});
