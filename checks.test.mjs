import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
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

const calculationKeys = [
  [
    3, 30, '5√3/3', '1/16', '3/5', 20, 'A positive association.', 'ŷ = 2x + 5', 0.745, 3, 31, 7,
    8, 'x = (4y − 7)/3', 'x = 2 or x = 6', 3, -9, 2, 'y = −2x + 5', '{−3, 7}', 3, '(−3 ± √41)/4',
    'Dashed boundary y = 2x − 4, shaded below.', 'aₙ = 5 + 3(n − 1)', 'F(x) = 3·4^x', 3, 5, -2, 2,
    21, '(−1, 8] ∪ {10}', 'x > 2.', 'f is narrower, and only g opens downward.', 'g(x) = |x − 2| + 3',
    'Quadratic', 1, -5, 8, 5, -2,
  ],
  [
    5, 24, '7√2/2', '1/27', 0.64, 25, 'A negative association.', 'ŷ = 3x + 2', 0.913, -4, 24, 8,
    -4, 'x = (3y − 2)/5', 'x = −4 or x = 6', 8, 9, 7, 'y = 2x + 3', '{−4, 9}', 8, '(2 ± √28)/6',
    'Solid boundary y = 2x − 5, shaded above.', 'aₙ = 16 − 2(n − 1)', 'F(x) = 7·2^x', 4, 5, 4, 9,
    28, '{−2, 1, 4}', 'x < −1.', 'f is narrower, and only f opens downward.', 'g(x) = −2|x + 2| + 4',
    'Absolute value', 2, -7, -2, 9, 3,
  ],
  [
    4, 30, '11√5/5', 0.04, 0.6, 30, 'A positive association.', 'ŷ = −2x + 16', -0.745, 5, 19, 7,
    7, 'x = (6y − 9)/2', 'x = −3 or x = 9', 9, 5, 7, 'y = −2x − 4', '{−6, 4}', 3, '(5 ± √17)/4',
    'Solid boundary y = −3x − 2, shaded below.', 'aₙ = 7 + 4(n − 1)', 'F(x) = 4·3^x', 2, 8, 3, 3,
    22, '[−5, 4) ∪ {9}', 'x > 3.', 'g is narrower, and both open downward.', 'g(x) = 2|x − 3| − 1',
    'Exponential', 5, 2, 1, 9, 4,
  ],
];

const multipleChoiceKeys = [
  [
    '24 8/7 3 1/216 45 20 0.9 4 0.859 19 38 7',
    '4 −7 −3 5 3 2 −3 6 −11 4/3 5 5 3 5 −2 4 37',
    '2 −4 2 −5 3 3 3 8 10 7 5',
  ],
  [
    '30 15/11 5 1/32 70 30 −0.9 −4 −0.745 28 17 7',
    '−2 −9 −4 3 5 2 3 8 −3 3 4 −4 2 9 2 −3 67',
    '40 −7 −2 −7 −2 4 4 7 1 5 7',
  ],
  [
    '30 10/6 3 1/125 40 35 0.9 5 0.913 12 35 9',
    '5 −8 −3 7 −3 11 −2 2 −14 4/5 6 3 4 7 −2 2 24',
    '47 −3 3 −6 4 2 2 10 7 13 4',
  ],
  [
    '7 5 6 27 60 35 0.9 3 0.8 3 7 5',
    '4 16 −5 6 4 1 7 −2 5 9 3 12 14 2 2 2 3',
    '14 2 5 −2 3 1 1 4 3 3 4',
  ],
  [
    '8 6 12 9 75 35 −0.9 −2 −0.6 −2 8 5',
    '2 20 −7 5 3 −3 9 2 7 16 3 12 22 3 3 3 5',
    '11 3 6 3 4 2 1 5 2 2 3',
  ],
  [
    '9 8 10 64 70 30 0.9 2 0.9 4 12 5',
    '6 15 −3 7 5 5 11 −3 6 25 4/3 17 22 2 4 4 4',
    '14 4 8 −5 2 3 3 3 4 4 3',
  ],
];

const indicatorGroups = [['DPSR.1', 4], ['DPSR.2', 3], ['MGSR.1', 1], ['NR.1', 1], ['NR.2', 1],
  ['PAFR.1', 4], ['PAFR.2', 10], ['PAFR.3', 4], ['PAFR.4', 3]];
const blueprintIndicators = indicatorGroups.flatMap(([prefix, count]) =>
  Array.from({ length: count }, (_, i) => `A1.${prefix}.${i + 1}`)).sort();

function checkQuestions(form, expectedAnswers) {
  const questions = form.sections.flatMap(section => section.questions);
  assert.equal(questions.length, expectedAnswers.length, form.id);
  for (const [index, question] of questions.entries()) {
    const context = `${form.id}/${question.id}`;
    assert.equal(question.steps.length, 3, context);
    assert.ok(question.steps.every(step => step.title.trim() && step.text.trim()), context);
    if (question.type === 'number') {
      assert.equal(grade(question, String(expectedAnswers[index])).correct, true, context);
      for (const mistake of question.mistakes) {
        assert.deepEqual(grade(question, mistake.value), { correct: false, answer: mistake.value, reason: mistake.feedback }, context);
      }
      assert.equal(grade(question, 'abc'), null, context);
      assert.equal(grade(question, '99999').reason, question.pitfall, context);
    } else {
      assert.equal(grade(question, question.correct).answer, expectedAnswers[index], context);
      for (const option of question.options.filter(item => item.id !== question.correct)) {
        assert.deepEqual(grade(question, option.id), { correct: false, answer: option.text, reason: option.feedback }, context);
      }
    }
  }
  return questions;
}

test('accepts equivalent numeric answers and rejects invalid ones', () => {
  for (const value of ['.6', '0.60', '+.6', '3/5', ' 6 ⁄ 10 ']) assert.equal(parseNumber(value), 0.6);
  assert.equal(parseNumber('−3'), -3);
  for (const value of ['', 'three', '1/0', '1/2/3', '0x10', 'NaN', '1/' + '9'.repeat(310)]) {
    assert.equal(parseNumber(value), null);
  }
});

test('grades Spanish text with accent and spelling feedback', () => {
  const verb = { type: 'text', accepted: ['compró'], pitfall: 'Check the verb form.' };
  for (const response of [' COMPRÓ ', 'compro\u0301']) assert.equal(grade(verb, response).correct, true);
  assert.equal(grade(verb, '   '), null);
  assert.match(grade(verb, 'compro').reason, /accent marks/);
  assert.equal(grade(verb, 'compraron').reason, verb.pitfall);
  const phrase = { type: 'text', accepted: ['tiene quince años', 'ella tiene quince años'], pitfall: 'Check the spelling.' };
  assert.equal(grade(phrase, ' ELLA   tiene quince an\u0303os ').correct, true);
  assert.equal(grade(phrase, 'tiene quince anos').reason, phrase.pitfall);
});

test('Spanish II has three complete tests with reviewed answer keys and passage coverage', async () => {
  const keys = [
    ['soy', 'están', 'me levanto', 'compró', 'comimos', 'rojas'],
    ['quiere', 'vamos', 'fui', 'escribió', 'tengo que', 'blancos'],
    ['tiene', 'estoy', 'se acuestan', 'visité', 'hice', 'Fui al parque'],
  ];
  for (const [index, key] of keys.entries()) {
    const form = await readJson(`tests/spanish-2-practice-${index + 1}.json`);
    assert.equal(form.subject, 'spanish-2');
    assert.deepEqual(form.sections.map(section => section.questions.length), [8, 8, 8]);
    assert.equal(form.passages.length, 2);
    const [vocabulary, grammar, reading] = form.sections.map(section => section.questions);
    assert.ok(vocabulary.every(question => question.type === 'choice' && !question.passage));
    assert.ok(grammar.every(question => !question.passage));
    const typed = grammar.filter(question => question.type === 'text');
    assert.equal(typed.length, key.length);
    for (const [i, question] of typed.entries()) {
      assert.equal(grade(question, key[i]).correct, true);
      assert.equal(grade(question, 'incorrecto').correct, false);
    }
    assert.ok(reading.every(question => question.type === 'choice' && question.passage));
    for (const passage of form.passages) {
      assert.equal(reading.filter(question => question.passage === passage.id).length, 4);
    }
    for (const question of [...vocabulary, ...grammar, ...reading].filter(question => question.type === 'choice')) {
      assert.equal(question.options.length, 4);
      assert.equal(grade(question, question.correct).correct, true);
      for (const option of question.options.filter(option => option.id !== question.correct)) {
        assert.equal(grade(question, option.id).reason, option.feedback);
      }
    }
  }
});

test('the three 20-question forms have correct answers, feedback, and combined blueprint coverage', async () => {
  const indicators = new Set();
  for (const [i, key] of answerKeys.entries()) {
    const form = await readJson(`tests/practice-${i + 1}.json`);
    assert.deepEqual(form.sections.map(section => section.questions.length), [6, 8, 6]);
    const questions = checkQuestions(form, key);
    questions.flatMap(question => question.sc).forEach(indicator => indicators.add(indicator));
  }
  assert.deepEqual([...indicators].sort(), blueprintIndicators);
});

test('each 40-question form has verified answers, a numeric majority, and all 31 blueprint indicators', async () => {
  const promptsWithVisuals = new Set();
  for (const [index, key] of calculationKeys.entries()) {
    const form = await readJson(`tests/practice-${index + 4}.json`);
    assert.deepEqual(form.sections.map(section => section.questions.length), [12, 17, 11], form.id);
    const questions = checkQuestions(form, key);
    assert.equal(questions.filter(question => question.type === 'number').length, 24, form.id);
    const indicators = new Set(questions.flatMap(question => question.sc));
    assert.deepEqual([...indicators].sort(), blueprintIndicators, form.id);
    for (const question of questions) {
      const context = `${form.id}/${question.id}`;
      assert.ok(question.cc.length, `${context}: missing Common Core tags`);
      const displayedProblem = JSON.stringify([question.prompt, question.visual]);
      assert.ok(!promptsWithVisuals.has(displayedProblem), `${context}: duplicate problem`);
      promptsWithVisuals.add(displayedProblem);
    }
  }
});

test('each MC form has 40 questions, four distinct numeric choices, and full blueprint coverage', async () => {
  const displayedProblems = new Set();
  for (const [index, sections] of multipleChoiceKeys.entries()) {
    const formNumber = index + 7;
    const form = await readJson(`tests/practice-${formNumber}.json`);
    const title = formNumber < 10 ? 'Honors Practice Test' : 'Honors Core Review';
    assert.equal(form.title, `${title} ${formNumber} MC`);
    assert.deepEqual(form.sections.map(section => section.questions.length), [12, 17, 11], form.id);
    const questions = checkQuestions(form, sections.flatMap(section => section.split(' ')));
    const indicators = new Set(questions.flatMap(question => question.sc));
    assert.deepEqual([...indicators].sort(), blueprintIndicators, form.id);
    for (const question of questions) {
      const context = `${form.id}/${question.id}`;
      assert.equal(question.type, 'choice', context);
      assert.equal(question.options.length, 4, context);
      const values = question.options.map(option => parseNumber(option.text));
      assert.ok(values.every(value => value !== null), `${context}: nonnumeric choice`);
      assert.equal(new Set(values).size, 4, `${context}: equivalent choices`);
      assert.ok(question.cc.length, `${context}: missing Common Core tags`);
      const displayedProblem = JSON.stringify([question.prompt, question.visual]);
      assert.ok(!displayedProblems.has(displayedProblem), `${context}: duplicate problem`);
      displayedProblems.add(displayedProblem);
    }
  }
});

test('discovers an extra test and reports invalid answer references', async () => {
  const parent = await realpath(tmpdir());
  const fixture = await mkdtemp(join(parent, 'algebra-build-check-'));
  try {
    for (const path of ['src', 'tests', 'test.schema.json']) {
      await cp(path, join(fixture, path), { recursive: true });
    }
    const form = await readJson(join(fixture, 'tests/practice-1.json'));
    form.id = 'practice-fixture';
    form.title = 'Practice Test Fixture';
    const file = join(fixture, 'tests/practice-fixture.json');
    await writeFile(file, JSON.stringify(form));
    await build(fixture);
    const catalog = await readJson(join(fixture, 'dist/catalog.json'));
    const files = await readdir(join(fixture, 'tests'));
    assert.deepEqual(catalog.map(item => item.file).sort(), files.filter(name => name.endsWith('.json')).sort());
    const numberedIds = catalog.map(item => item.id).filter(id => /^practice-\d+$/.test(id));
    assert.deepEqual(numberedIds.slice(0, 12), Array.from({ length: 12 }, (_, index) => `practice-${index + 1}`));
    const added = catalog.find(item => item.id === form.id);
    assert.equal(added.file, 'practice-fixture.json');
    assert.equal(added.subject, 'algebra-1');
    assert.equal(catalog.filter(item => item.subject === 'spanish-2').length, 3);
    assert.equal((await readJson(join(fixture, 'dist', 'tests', added.file))).id, form.id);
    const spanishFile = join(fixture, 'tests/spanish-2-practice-1.json');
    const spanish = await readJson(spanishFile);
    const readingQuestion = spanish.sections[2].questions[0];
    const passage = readingQuestion.passage;
    readingQuestion.passage = 'missing-passage';
    await writeFile(spanishFile, JSON.stringify(spanish));
    await assert.rejects(build(fixture), /\.passage: references an unknown passage/);
    readingQuestion.passage = passage;
    const typed = spanish.sections[1].questions[0];
    typed.accepted.push(' SOY ');
    await writeFile(spanishFile, JSON.stringify(spanish));
    await assert.rejects(build(fixture), /\.accepted\[1\]: duplicate value soy/);
    typed.accepted.pop();
    await writeFile(spanishFile, JSON.stringify(spanish));
    form.sections[0].questions[2].correct = 'missing-option';
    await writeFile(file, JSON.stringify(form));
    await assert.rejects(build(fixture), /tests\/practice-fixture\.json \$\.sections\[0\]\.questions\[2\]\.correct: references an unknown choice/);
  } finally {
    const target = await realpath(fixture);
    assert.equal(dirname(target), parent);
    await rm(target, { recursive: true });
  }
});
