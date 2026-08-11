import { describe, expect, it } from 'vitest';
import { renderTemplate, withRetry } from '@vocallabs/workflow-engine';

describe('template rendering', () => {
  it('interpolates nested paths', () => {
    const out = renderTemplate('Hello {{input.text}} / {{previous.output.text}}', {
      input: { text: 'world' },
      previous: { output: { text: 'APPROVED' } },
    });
    expect(out).toBe('Hello world / APPROVED');
  });
});

describe('retry helper', () => {
  it('retries once then succeeds', async () => {
    let calls = 0;
    const { result, attempts } = await withRetry(
      async () => {
        calls += 1;
        if (calls === 1) throw new Error('fail once');
        return 'ok';
      },
      { retries: 1, delayMs: 1 }
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
  });

  it('fails after retries exhausted', async () => {
    await expect(
      withRetry(
        async () => {
          throw new Error('always');
        },
        { retries: 1, delayMs: 1 }
      )
    ).rejects.toThrow('always');
  });
});
