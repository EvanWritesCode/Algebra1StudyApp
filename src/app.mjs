import { grade } from './answers.mjs';
import { defaultSubject, subjects } from './subjects.mjs';

const main = document.querySelector('#practice');
const picker = document.querySelector('#test-select');
const subjectPicker = document.querySelector('#subject-select');
const sectionPanel = document.querySelector('#section-panel');
const sections = document.querySelector('#sections');
const reviewButton = document.querySelector('#review');
const progress = document.querySelector('#progress');
const progressCount = document.querySelector('#progress-count');
const storageKey = 'algebra-final-practice-v1';
const graphColors = ['#224ed0', '#a34018', '#14805f'];
const cached = new Map();
let catalog;
let test;
let questions = [];
let mode = 'practice';
let reviewIndex = 0;
let loading = 0;
let storageAvailable = true;
let saved = { active: null, activeSubject: defaultSubject, activeBySubject: {}, tests: {} };

try {
  const value = JSON.parse(localStorage.getItem(storageKey));
  if (value && typeof value.tests === 'object' && value.tests !== null) {
    saved = { ...saved, ...value, activeBySubject: { ...value.activeBySubject } };
  }
} catch {
  storageAvailable = false;
}

function persist() {
  if (!storageAvailable) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    storageAvailable = false;
  }
}

function element(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, className, handler) {
  const node = element('button', className, label);
  node.type = 'button';
  if (handler) node.addEventListener('click', handler);
  return node;
}

async function readJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw Error(`Could not load ${path}`);
  return response.json();
}

function showLoadError(retry, focus = false) {
  const message = element('p', 'error', 'Practice could not load. Check your connection and try again.');
  message.setAttribute('role', 'alert');
  const retryButton = button('Try loading again', 'primary', retry);
  main.replaceChildren(message, retryButton);
  if (focus) retryButton.focus();
}

function reviewLabel() {
  return `Review missed ${subjects[test.subject ?? defaultSubject].item.toLowerCase()}s`;
}

function currentState() {
  return saved.tests[test.id];
}

function attemptFor(question) {
  return currentState().attempts[question.id];
}

function missed() {
  return questions.filter(question => attemptFor(question)?.firstCorrect === false);
}

function validateSavedTest(data, available) {
  const candidate = Object.hasOwn(saved.tests, data.id) ? saved.tests[data.id] : null;
  const attempts = Object.create(null);
  let cursor = available[0].id;
  if (candidate?.revision === data.revision) {
    if (available.some(question => question.id === candidate.cursor)) cursor = candidate.cursor;
    for (const question of available) {
      const attempt = candidate.attempts?.[question.id];
      if (typeof attempt?.response === 'string' && typeof attempt.firstCorrect === 'boolean' && grade(question, attempt.response)) {
        attempts[question.id] = attempt;
      }
    }
  }
  return { revision: data.revision, cursor, attempts };
}

async function openTest(id, focus = false) {
  const request = ++loading;
  picker.value = id;
  const item = catalog.find(entry => entry.id === id);
  const pending = element('p', 'loading', 'Loading practice…');
  pending.setAttribute('role', 'status');
  main.replaceChildren(pending);
  sections.replaceChildren();
  reviewButton.disabled = true;
  progressCount.textContent = '0 / 0';
  progress.value = 0;
  progress.max = 1;
  try {
    const data = cached.get(id) ?? await readJson('./tests/' + encodeURIComponent(item.file));
    if (request !== loading) return;
    cached.set(id, data);
    questions = data.sections.flatMap(section => section.questions.map(question => ({ ...question, section })));
    test = data;
    saved.tests = Object.assign(Object.create(null), saved.tests);
    saved.tests[id] = validateSavedTest(data, questions);
    if (item.subject === defaultSubject) saved.active = id;
    saved.activeSubject = item.subject;
    saved.activeBySubject[item.subject] = id;
    mode = 'practice';
    persist();
    render(focus);
  } catch {
    if (request !== loading) return;
    showLoadError(() => openTest(id, true), focus);
  }
}

function updateSidebar(activeSection) {
  const answered = questions.filter(question => attemptFor(question)).length;
  progressCount.textContent = `${answered} / ${questions.length}`;
  progress.max = questions.length;
  progress.value = answered;
  sections.replaceChildren(...test.sections.map(section => {
    const sectionAnswered = section.questions.filter(question => attemptFor(question)).length;
    const node = button('', 'section-button', () => {
      const target = section.questions.find(question => !attemptFor(question)) ?? section.questions[0];
      if (matchMedia('(max-width: 760px)').matches) sectionPanel.open = false;
      navigate(target.id);
    });
    node.append(element('strong', '', section.title), element('span', '', `${sectionAnswered} of ${section.questions.length} answered`));
    if (section.id === activeSection) node.setAttribute('aria-current', 'true');
    return node;
  }));
  reviewButton.disabled = missed().length === 0;
}

function navigate(id) {
  mode = 'practice';
  currentState().cursor = id;
  persist();
  render(true);
}

function startReview() {
  if (!missed().length) return;
  reviewIndex = 0;
  mode = 'review';
  render(true);
}

function showSummary() {
  mode = 'summary';
  render(true);
}

function renderSummary() {
  const header = element('div', 'work-header');
  const title = element('h1', '', 'Test results');
  title.tabIndex = -1;
  header.append(title, element('span', 'counter', test.title));
  const card = element('section', 'card');
  const totalCorrect = questions.filter(question => attemptFor(question)?.firstCorrect).length;
  const totalAnswered = questions.filter(question => attemptFor(question)).length;
  card.append(element('h2', 'prompt', `${totalCorrect} of ${totalAnswered} correct on the first try`));
  const item = subjects[test.subject ?? defaultSubject].item.toLowerCase();
  if (totalAnswered < questions.length) card.append(element('p', 'format', `${questions.length - totalAnswered} ${item}s still unanswered.`));
  const report = element('ul', 'report');
  for (const section of test.sections) {
    const answered = section.questions.filter(question => attemptFor(question)).length;
    const correct = section.questions.filter(question => attemptFor(question)?.firstCorrect).length;
    const row = element('li');
    const result = answered ? `${correct}/${answered} correct · ${Math.round(100 * correct / answered)}%` : 'Unanswered';
    row.append(element('span', '', section.title), element('strong', '', result));
    report.append(row);
  }
  const actions = element('div', 'actions');
  const firstUnanswered = questions.find(question => !attemptFor(question));
  actions.append(button(firstUnanswered ? 'Continue practice' : 'Back to practice', 'secondary',
    () => navigate(firstUnanswered?.id ?? currentState().cursor)));
  if (missed().length) actions.append(button(reviewLabel(), 'primary', startReview));
  card.append(report, actions);
  main.replaceChildren(header, card);
  return title;
}

function workedSteps(question) {
  const list = element('ol', 'worked');
  for (const step of question.steps) {
    const item = element('li');
    item.append(element('strong', '', step.title), element('p', '', step.text));
    list.append(item);
  }
  return list;
}

function feedbackFor(question, attempt) {
  if (!attempt) return null;
  const result = grade(question, attempt.response);
  const panel = element('section', result.correct ? 'feedback correct' : 'feedback');
  const title = element('h3', '', result.correct ? 'Correct' : 'Let’s work through it');
  title.id = 'feedback-title';
  title.tabIndex = -1;
  panel.setAttribute('aria-labelledby', title.id);
  const response = element('span', '', result.answer);
  if (test.subject === 'spanish-2') response.lang = 'es';
  const responseLine = element('p', '', 'Your answer · ');
  responseLine.append(response);
  panel.append(title, responseLine);
  if (result.correct) {
    const details = element('details', 'solution');
    details.append(element('summary', '', 'See the worked solution'), workedSteps(question));
    panel.append(details);
  } else {
    panel.append(element('p', '', result.reason), workedSteps(question));
    const correct = question.type === 'choice' ? question.options.find(option => option.id === question.correct).text
      : question.type === 'text' ? question.accepted[0] : question.correct;
    const answer = element('span', '', correct);
    if (test.subject === 'spanish-2') answer.lang = 'es';
    const line = element('p');
    line.append(element('strong', '', 'Answer · '), answer);
    panel.append(line);
  }
  if (!attempt.firstCorrect && result.correct) {
    panel.append(element('p', 'format', 'Retry correct. Your first-try result is saved separately.'));
  }
  return panel;
}

function characterKeys(input) {
  const keys = element('div', 'characters');
  keys.setAttribute('role', 'group');
  keys.setAttribute('aria-label', 'Spanish characters');
  for (const character of 'áéíóúüñ') {
    const key = button(character, 'secondary', () => {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      if (input.value.length - (end - start) < input.maxLength) {
        input.setRangeText(character, start, end, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      input.focus();
    });
    key.lang = 'es';
    keys.append(key);
  }
  return keys;
}

function responseForm(question, attempt) {
  const form = element('form');
  form.noValidate = true;
  form.setAttribute('aria-labelledby', 'prompt');
  let focusTarget;
  if (question.type === 'choice') {
    const field = element('fieldset');
    field.append(element('legend', '', 'Choose one answer'));
    const choices = element('div', 'choices');
    question.options.forEach((option, i) => {
      const label = element('label', 'option');
      const input = element('input');
      input.type = 'radio';
      input.name = 'response';
      input.value = option.id;
      input.checked = attempt?.response === option.id;
      focusTarget ??= input;
      const letter = element('span', 'letter', String.fromCharCode(65 + i));
      letter.setAttribute('aria-hidden', 'true');
      const text = element('span', '', option.text);
      if (test.subject === 'spanish-2') text.lang = 'es';
      label.append(input, letter, text);
      choices.append(label);
    });
    field.setAttribute('aria-describedby', 'input-error');
    field.append(choices);
    form.append(field);
  } else {
    const label = element('label', 'input-label', 'Your answer');
    label.htmlFor = 'response';
    const input = element('input', 'answer-input');
    input.id = 'response';
    input.name = 'response';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = 64;
    input.value = attempt?.response ?? '';
    input.setAttribute('aria-describedby', 'answer-format input-error');
    const isText = question.type === 'text';
    if (isText) input.lang = 'es';
    const hint = element('p', 'format', isText ? 'Type your answer in Spanish. Include any required accent marks.'
      : 'Use a number, decimal, or fraction such as 3/4.');
    hint.id = 'answer-format';
    form.append(label, input, hint);
    if (isText) form.append(characterKeys(input));
    focusTarget = input;
  }
  const error = element('p', 'error');
  error.id = 'input-error';
  error.setAttribute('role', 'alert');
  form.append(error);
  const actions = element('div', 'actions');
  const check = button('Check answer', 'primary');
  check.type = 'submit';
  actions.append(check);
  if (attempt) actions.append(button('Clear answer', 'secondary', () => {
    form.querySelectorAll('input').forEach(input => {
      if (input.type === 'radio') input.checked = false;
      else input.value = '';
    });
    error.textContent = '';
    focusTarget.focus();
  }));
  form.append(actions);
  form.addEventListener('input', () => { error.textContent = ''; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const response = String(new FormData(form).get('response') ?? '').trim();
    const result = grade(question, response);
    if (!result) {
      const errors = {
        choice: 'Choose an answer first.',
        number: 'Enter a valid number, decimal, or fraction.',
        text: 'Enter your answer in Spanish.',
      };
      error.textContent = errors[question.type];
      focusTarget.focus();
      return;
    }
    currentState().attempts[question.id] = { response, firstCorrect: attempt?.firstCorrect ?? result.correct };
    persist();
    render(false);
    document.querySelector('#feedback-title')?.focus();
  });
  return form;
}

function renderTable(data) {
  const wrapper = element('div', 'visual table-wrap');
  const table = element('table');
  const head = element('thead');
  const headings = element('tr');
  for (const label of data.headers) {
    const cell = element('th', '', label);
    cell.scope = 'col';
    headings.append(cell);
  }
  head.append(headings);
  const body = element('tbody');
  for (const values of data.rows) {
    const row = element('tr');
    row.append(...values.map(value => element('td', '', value)));
    body.append(row);
  }
  table.append(head, body);
  wrapper.append(table);
  return wrapper;
}

function drawGraph(canvas, graph) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = 960;
  canvas.height = 500;
  ctx.scale(2, 2);
  const [xMin, xMax, yMin, yMax] = graph.bounds;
  const area = { left: 58, right: 453, top: 15, bottom: 198 };
  const px = x => area.left + (x - xMin) * (area.right - area.left) / (xMax - xMin);
  const py = y => area.bottom - (y - yMin) * (area.bottom - area.top) / (yMax - yMin);
  const drawLine = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  function ticks(min, max) {
    const step = Math.max(1, Math.ceil((max - min) / 8));
    return Array.from({ length: 1 + Math.floor((max - min) / step) }, (_, i) => min + step * i);
  }
  ctx.fillStyle = '#f8faff';
  ctx.fillRect(0, 0, 480, 250);
  ctx.fillStyle = '#33466a';
  ctx.strokeStyle = '#d6dfef';
  ctx.font = '13px system-ui';
  ctx.textAlign = 'center';
  for (const x of ticks(xMin, xMax)) {
    drawLine(px(x), area.top, px(x), area.bottom);
    ctx.fillText(x, px(x), 215);
  }
  ctx.textAlign = 'right';
  for (const y of ticks(yMin, yMax)) {
    drawLine(area.left, py(y), area.right, py(y));
    ctx.fillText(y, 50, py(y) + 4);
  }
  ctx.strokeStyle = '#66799c';
  drawLine(area.left, area.bottom, area.right, area.bottom);
  drawLine(area.left, area.top, area.left, area.bottom);
  ctx.textAlign = 'center';
  ctx.fillText(graph.xLabel, (area.left + area.right) / 2, 235);
  ctx.save();
  ctx.translate(17, (area.top + area.bottom) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(graph.yLabel, 0, 0);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.left - 4, area.top - 4, area.right - area.left + 8, area.bottom - area.top + 8);
  ctx.clip();
  graph.series.forEach((series, i) => {
    ctx.strokeStyle = graphColors[i % graphColors.length];
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(i % 2 ? [7, 4] : []);
    if (series.mode === 'line') {
      ctx.beginPath();
      series.points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(px(x), py(y));
        else ctx.lineTo(px(x), py(y));
      });
      ctx.stroke();
    } else {
      for (const [x, y] of series.points) {
        ctx.beginPath();
        ctx.arc(px(x), py(y), 4, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  });
  ctx.restore();
}

function renderVisual(data) {
  if (data.kind === 'table') return renderTable(data);
  const figure = element('figure', 'visual');
  const canvas = element('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Graph of ${data.series.map(series => series.name).join(' and ')}. Horizontal axis: ${data.xLabel}. Vertical axis: ${data.yLabel}. Coordinates follow the graph.`);
  drawGraph(canvas, data);
  const caption = element('figcaption', 'graph-info');
  caption.append(element('div', '', data.series.map((series, i) =>
    `${series.name}${data.series.length > 1 ? (i % 2 ? ' (dashed)' : ' (solid)') : ''}`).join(' · ')));
  const details = element('details');
  details.append(element('summary', '', 'Graph coordinates'));
  for (const series of data.series) {
    const points = series.points.length > 15
      ? series.points.filter(([x], i) => i === 0 || i === series.points.length - 1 || Number.isInteger(x))
      : series.points;
    details.append(element('p', '', `${series.name}: ${points.map(([x, y]) => `(${Number(x.toFixed(2))}, ${Number(y.toFixed(2))})`).join(', ')}`));
  }
  caption.append(details);
  figure.append(canvas, caption);
  return figure;
}

function renderProblem(list, index) {
  const question = list[index];
  const attempt = attemptFor(question);
  const header = element('div', 'work-header');
  const item = subjects[test.subject ?? defaultSubject].item;
  const heading = element('h1', '', mode === 'review' ? reviewLabel() : test.title);
  const counter = element('span', 'counter', `${item} ${index + 1} of ${list.length}`);
  header.append(heading, counter);
  const card = element('article', 'card');
  const prompt = element('h2', 'prompt', question.prompt);
  prompt.id = 'prompt';
  prompt.tabIndex = -1;
  if (test.subject === 'spanish-2') prompt.lang = 'es';
  card.append(element('p', 'skill', question.skill));
  const passage = test.passages?.find(entry => entry.id === question.passage);
  let focusTarget = prompt;
  if (passage) {
    const figure = element('figure', 'passage');
    figure.lang = 'es';
    const caption = element('figcaption', '', passage.title);
    caption.tabIndex = -1;
    figure.append(caption, element('p', '', passage.text));
    card.append(figure);
    focusTarget = caption;
  }
  card.append(prompt);
  if (question.visual) card.append(renderVisual(question.visual));
  card.append(responseForm(question, attempt));
  const feedback = feedbackFor(question, attempt);
  if (feedback) card.append(feedback);
  if (!storageAvailable) card.append(element('p', 'storage-note', 'Progress is available while this page stays open.'));
  const pager = element('div', 'pager');
  const back = button('Previous', 'secondary', () => {
    if (mode === 'review') { reviewIndex--; render(true); }
    else navigate(list[index - 1].id);
  });
  back.disabled = index === 0;
  pager.append(back);
  if (mode === 'review') pager.append(button('Back to practice', 'secondary', () => navigate(currentState().cursor)));
  else if (index < list.length - 1) pager.append(button('Test results', 'secondary', showSummary));
  const next = button(index === list.length - 1 ? 'Test results' : `Next ${item.toLowerCase()}`, 'secondary', () => {
    if (index === list.length - 1) showSummary();
    else if (mode === 'review') { reviewIndex++; render(true); }
    else navigate(list[index + 1].id);
  });
  pager.append(next);
  main.replaceChildren(header, card, pager);
  return focusTarget;
}

function render(focus) {
  const list = mode === 'review' ? missed() : questions;
  const index = mode === 'review' ? reviewIndex : questions.findIndex(question => question.id === currentState().cursor);
  updateSidebar(mode === 'summary' ? null : list[index].section.id);
  const heading = mode === 'summary' ? renderSummary() : renderProblem(list, index);
  if (focus) heading.focus();
}

function selectSubject(id, focus = false) {
  const subject = subjects[id];
  subjectPicker.value = id;
  document.querySelector('#subject-title').textContent = subject.title;
  document.querySelector('#subject-subtitle').textContent = subject.subtitle;
  document.querySelector('#subject-mark').textContent = subject.mark;
  const title = `${subject.title} ${id === defaultSubject ? 'Final Practice' : 'Practice'}`;
  document.querySelector('#footer-title').textContent = title;
  document.title = title;
  document.querySelectorAll('.site-footer [data-subject]').forEach(details => {
    details.hidden = details.dataset.subject !== id;
  });
  reviewButton.textContent = `Review missed ${subject.item.toLowerCase()}s`;
  const available = catalog.filter(item => item.subject === id);
  picker.replaceChildren(...available.map(item => new Option(item.title, item.id)));
  picker.disabled = false;
  const previous = saved.activeBySubject[id] ?? (id === defaultSubject ? saved.active : null);
  const active = available.find(item => item.id === previous) ?? available[0];
  return openTest(active.id, focus);
}

async function start() {
  try {
    catalog = await readJson('./catalog.json');
    const available = Object.keys(subjects).filter(id => catalog.some(item => item.subject === id));
    if (!available.length) throw Error('No practice tests');
    subjectPicker.replaceChildren(...available.map(id => new Option(subjects[id].title, id)));
    subjectPicker.disabled = available.length < 2;
    await selectSubject(available.includes(saved.activeSubject) ? saved.activeSubject : available[0]);
  } catch {
    showLoadError(start);
  }
}

if (matchMedia('(max-width: 760px)').matches) sectionPanel.open = false;
reviewButton.addEventListener('click', startReview);
subjectPicker.addEventListener('change', () => selectSubject(subjectPicker.value, true));
picker.addEventListener('change', () => openTest(picker.value, true));
start();
