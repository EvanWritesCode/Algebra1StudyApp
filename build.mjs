import { cp, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { close, normalizeText, parseNumber } from './src/answers.mjs';
import { defaultSubject, subjects } from './src/subjects.mjs';

const defaultRoot = fileURLToPath(new URL('.', import.meta.url));

function validate(value, rule, field, definitions) {
  if (rule.$ref) return validate(value, definitions[rule.$ref.split('/').at(-1)], field, definitions);
  if (rule.oneOf) {
    const candidates = rule.oneOf.filter(candidate => {
      const tag = candidate.properties?.type?.const ?? candidate.properties?.kind?.const;
      return tag === (value?.type ?? value?.kind);
    });
    if (candidates.length !== 1) throw Error(`${field}: unrecognized question or visual type`);
    return validate(value, candidates[0], field, definitions);
  }
  const typeChecks = {
    object: () => value !== null && typeof value === 'object' && !Array.isArray(value),
    array: () => Array.isArray(value),
    integer: () => Number.isInteger(value),
    number: () => Number.isFinite(value),
    string: () => typeof value === 'string',
  };
  if (rule.type && !typeChecks[rule.type]()) throw Error(`${field}: expected ${rule.type}`);
  if ('const' in rule && value !== rule.const) throw Error(`${field}: expected ${rule.const}`);
  if (rule.enum && !rule.enum.includes(value)) throw Error(`${field}: expected one of ${rule.enum.join(', ')}`);
  if (rule.type === 'object') {
    for (const key of rule.required) if (!Object.hasOwn(value, key)) throw Error(`${field}.${key}: required`);
    for (const [key, item] of Object.entries(value)) {
      if (!Object.hasOwn(rule.properties, key)) throw Error(`${field}.${key}: unknown property`);
      validate(item, rule.properties[key], `${field}.${key}`, definitions);
    }
  }
  if (rule.type === 'array') {
    if (value.length < rule.minItems) throw Error(`${field}: needs at least ${rule.minItems} items`);
    if (value.length > rule.maxItems) throw Error(`${field}: accepts at most ${rule.maxItems} items`);
    value.forEach((item, index) => validate(item, rule.items, `${field}[${index}]`, definitions));
  }
  if (rule.minLength && value.trim().length < rule.minLength) throw Error(`${field}: text cannot be blank`);
  if (rule.pattern && !new RegExp(rule.pattern).test(value)) throw Error(`${field}: invalid format`);
  if ('minimum' in rule && value < rule.minimum) throw Error(`${field}: must be at least ${rule.minimum}`);
}

function unique(ids, id, field) {
  if (ids.has(id)) throw Error(`${field}: duplicate value ${id}`);
  ids.add(id);
}

function validateQuestion(question, field, subject, passages) {
  if (subject === defaultSubject) {
    if (question.type === 'text' || question.passage) throw Error(`${field}: Spanish question in Algebra test`);
    for (const key of ['sc', 'cc']) {
      if (!Object.hasOwn(question, key)) throw Error(`${field}.${key}: required`);
    }
  } else if (question.type === 'number' || question.sc || question.cc || question.visual) {
    throw Error(`${field}: Algebra question fields in Spanish test`);
  }
  if (question.passage && !passages.has(question.passage)) {
    throw Error(`${field}.passage: references an unknown passage`);
  }
  if (question.type === 'choice') {
    const ids = new Set();
    const labels = new Set();
    question.options.forEach((option, i) => {
      unique(ids, option.id, `${field}.options[${i}].id`);
      unique(labels, option.text.trim(), `${field}.options[${i}].text`);
    });
    if (!ids.has(question.correct)) throw Error(`${field}.correct: references an unknown choice`);
    question.options.forEach((option, i) => {
      if (option.id !== question.correct && !option.feedback) throw Error(`${field}.options[${i}].feedback: required for an incorrect answer`);
    });
  } else if (question.type === 'text') {
    const answers = new Set();
    question.accepted.forEach((answer, i) => {
      unique(answers, normalizeText(answer), `${field}.accepted[${i}]`);
    });
  } else {
    const correct = parseNumber(question.correct);
    if (correct === null) throw Error(`${field}.correct: expected a number or fraction`);
    const values = [correct];
    question.mistakes.forEach((mistake, i) => {
      const value = parseNumber(mistake.value);
      if (value === null || values.some(previous => close(previous, value))) {
        throw Error(`${field}.mistakes[${i}].value: expected a distinct incorrect number or fraction`);
      }
      values.push(value);
    });
  }
  const visual = question.visual;
  if (visual?.kind === 'table' && visual.rows.some(row => row.length !== visual.headers.length)) {
    throw Error(`${field}.visual.rows: each row must match the number of headers`);
  }
  if (visual?.kind === 'graph') {
    const [xMin, xMax, yMin, yMax] = visual.bounds;
    if (xMin >= xMax || yMin >= yMax) throw Error(`${field}.visual.bounds: maximum must exceed minimum on each axis`);
  }
}

export async function build(root = defaultRoot) {
  const source = join(root, 'tests');
  const dist = join(root, 'dist');
  const files = (await readdir(source)).filter(name => name.endsWith('.json'))
    .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));
  const schema = JSON.parse(await readFile(join(root, 'test.schema.json'), 'utf8'));
  if (!files.length) throw Error('tests: add at least one .json test');
  const tests = [];
  const testIds = new Set();
  for (const file of files) {
    try {
      const test = JSON.parse(await readFile(join(source, file), 'utf8'));
      validate(test, schema, '$', schema.$defs);
      unique(testIds, test.id, '$.id');
      const subject = test.subject ?? defaultSubject;
      if (!Object.hasOwn(subjects, subject)) throw Error('$.subject: unknown subject');
      if (subject === defaultSubject && test.passages) throw Error('$.passages: only Spanish tests support passages');
      const passages = new Set();
      test.passages?.forEach((passage, i) => unique(passages, passage.id, `$.passages[${i}].id`));
      const sections = new Set();
      const questions = new Set();
      for (const [i, section] of test.sections.entries()) {
        const field = `$.sections[${i}]`;
        unique(sections, section.id, `${field}.id`);
        section.questions.forEach((question, j) => {
          const questionField = `${field}.questions[${j}]`;
          unique(questions, question.id, `${questionField}.id`);
          validateQuestion(question, questionField, subject, passages);
        });
      }
      tests.push({ id: test.id, title: test.title, file, subject });
    } catch (error) {
      throw Error(`tests/${file} ${error.message}`);
    }
  }

  const outputTests = join(dist, 'tests');
  await mkdir(outputTests, { recursive: true });
  await cp(join(root, 'src'), dist, { recursive: true });
  await cp(join(root, 'test.schema.json'), join(dist, 'test.schema.json'));
  for (const entry of await readdir(outputTests, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json') && !files.includes(entry.name)) await unlink(join(outputTests, entry.name));
  }
  for (const file of files) await cp(join(source, file), join(outputTests, file));
  await writeFile(join(dist, 'catalog.json'), JSON.stringify(tests, null, 2) + '\n');
  return tests;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tests = await build();
  console.log(`Built ${tests.length} test${tests.length === 1 ? '' : 's'} in dist/`);
}
