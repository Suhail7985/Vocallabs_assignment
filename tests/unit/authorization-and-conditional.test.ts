import { describe, expect, it } from 'vitest';
import {
  canApproveStep,
  canCreateRestrictedStep,
  canCreateRestrictedTrigger,
  canTriggerWorkflow,
} from '@vocallabs/workflow-engine';
import { executeConditionalBranch } from '@vocallabs/workflow-engine';

describe('authorization helpers', () => {
  it('allows owners to create restricted steps and webhook triggers', () => {
    expect(canCreateRestrictedStep('owner')).toBe(true);
    expect(canCreateRestrictedTrigger('owner')).toBe(true);
  });

  it('blocks editors from restricted step/trigger creation', () => {
    expect(canCreateRestrictedStep('editor')).toBe(false);
    expect(canCreateRestrictedTrigger('editor')).toBe(false);
  });

  it('allows owner/editor to trigger and approve, not viewer', () => {
    expect(canTriggerWorkflow('owner')).toBe(true);
    expect(canTriggerWorkflow('editor')).toBe(true);
    expect(canTriggerWorkflow('viewer')).toBe(false);
    expect(canApproveStep('viewer')).toBe(false);
    expect(canApproveStep('editor')).toBe(true);
  });
});

describe('conditional branch', () => {
  it('matches contains APPROVED and continues', () => {
    const result = executeConditionalBranch(
      {
        operator: 'contains',
        value: 'APPROVED',
        on_true: 'next',
        on_false: 'skip',
      },
      { text: 'APPROVED — looks good' }
    );
    expect(result.matched).toBe(true);
    expect(result.action).toBe('next');
  });

  it('skips remaining when false branch configured to skip', () => {
    const result = executeConditionalBranch(
      {
        operator: 'contains',
        value: 'APPROVED',
        on_true: 'next',
        on_false: 'skip',
      },
      { text: 'REJECTED — needs work' }
    );
    expect(result.matched).toBe(false);
    expect(result.action).toBe('skip');
  });
});
