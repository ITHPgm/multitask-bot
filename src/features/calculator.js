import { Parser } from 'expr-eval';
const parser = new Parser({ operators: {
  add: true, subtract: true, multiply: true, divide: true, remainder: true,
  power: true, factorial: false, comparison: false, logical: false,
  conditional: false, assignment: false
}});
export function calculate(value) {
  const input = String(value || '').trim();
  if (!input || input.length > 150 || !/^[0-9+\-*/().,%^\s]+$/.test(input)) {
    throw new Error('Use numbers and basic arithmetic operators only. Example: /calc (12 + 4) * 2');
  }
  const normalized = input.replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');
  let result;
  try { result = parser.evaluate(normalized); } catch { throw new Error('That calculation is invalid.'); }
  if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('The result is not a finite number.');
  return Number(result.toPrecision(12)).toString();
}
