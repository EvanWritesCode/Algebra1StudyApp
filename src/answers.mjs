const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

export function parseNumber(input) {
  const parts = input.trim().replaceAll('−', '-').replaceAll('⁄', '/').split('/');
  if (parts.length > 2 || parts.some(part => !decimal.test(part.trim()))) return null;
  const [numerator, denominator = 1] = parts.map(Number);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  const value = numerator / denominator;
  return Number.isFinite(value) ? value : null;
}

export function normalizeText(input) {
  return input.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es');
}

function withoutVowelAccents(input) {
  return input.normalize('NFD').replace(/([aeiou])\u0301/gu, '$1').normalize('NFC');
}

export function grade(question, response) {
  if (question.type === 'choice') {
    const option = question.options.find(item => item.id === response);
    if (!option) return null;
    return { correct: option.id === question.correct, answer: option.text, reason: option.feedback };
  }

  if (question.type === 'text') {
    const value = normalizeText(response);
    if (!value) return null;
    const accepted = question.accepted.map(normalizeText);
    const correct = accepted.includes(value);
    const accentOnly = !correct && accepted.some(answer =>
      withoutVowelAccents(answer) === withoutVowelAccents(value));
    const reason = accentOnly ? 'Check the placement of the written accent marks (á, é, í, ó, ú).' : question.pitfall;
    return { correct, answer: response.trim(), reason: correct ? undefined : reason };
  }

  const value = parseNumber(response);
  if (value === null) return null;
  const correct = close(value, parseNumber(question.correct));
  const mistake = question.mistakes.find(item => close(value, parseNumber(item.value)));
  return { correct, answer: response.trim(), reason: correct ? undefined : mistake?.feedback ?? question.pitfall };
}

export function close(a, b) {
  return Math.abs(a - b) <= Math.max(1, Math.abs(a), Math.abs(b)) * 1e-12;
}
