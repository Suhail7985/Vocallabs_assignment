import { AppError } from '../types';
import { conditionalConfigSchema } from '../validation/schemas';
import { stringifyOutput } from '../utils';

export interface ConditionalResult {
  matched: boolean;
  branch: 'true' | 'false';
  action: 'next' | 'skip';
  comparedAgainst: unknown;
  previousText: string;
}

export function executeConditionalBranch(
  configRaw: Record<string, unknown>,
  previousOutput: unknown
): ConditionalResult {
  const parsed = conditionalConfigSchema.safeParse(configRaw);
  if (!parsed.success) {
    throw new AppError(
      'Invalid conditional step configuration.',
      'INVALID_CONDITIONAL_CONFIG'
    );
  }

  const config = parsed.data;
  const previousText = extractComparableText(previousOutput);
  const matched = evaluate(config.operator, previousText, previousOutput, config.value);
  const action = matched ? config.on_true : config.on_false;

  return {
    matched,
    branch: matched ? 'true' : 'false',
    action,
    comparedAgainst: config.value ?? null,
    previousText,
  };
}

function extractComparableText(previousOutput: unknown): string {
  if (previousOutput === null || previousOutput === undefined) return '';
  if (typeof previousOutput === 'string') return previousOutput;
  if (typeof previousOutput === 'object') {
    const obj = previousOutput as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.output === 'string') return obj.output;
    if (obj.body !== undefined) return stringifyOutput(obj.body);
  }
  return stringifyOutput(previousOutput);
}

function evaluate(
  operator: string,
  text: string,
  raw: unknown,
  value: unknown
): boolean {
  switch (operator) {
    case 'exists':
      return text.length > 0 || (raw !== null && raw !== undefined);
    case 'equals':
      return text === String(value);
    case 'not_equals':
      return text !== String(value);
    case 'contains':
      return text.toLowerCase().includes(String(value ?? '').toLowerCase());
    case 'not_contains':
      return !text.toLowerCase().includes(String(value ?? '').toLowerCase());
    case 'greater_than':
      return Number(text) > Number(value);
    case 'less_than':
      return Number(text) < Number(value);
    default:
      throw new AppError(`Unsupported operator: ${operator}`, 'INVALID_OPERATOR');
  }
}
