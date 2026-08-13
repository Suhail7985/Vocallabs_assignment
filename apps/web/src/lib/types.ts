export type Role = 'owner' | 'editor' | 'viewer';

export type StepType =
  | 'llm_call'
  | 'http_request'
  | 'db_write'
  | 'notify'
  | 'conditional_branch'
  | 'approval_gate';

export type TriggerType = 'manual' | 'webhook' | 'scheduled' | 'database_event';

export type WorkflowStatus = 'draft' | 'active' | 'archived';

export type WorkflowRunStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type StepRunStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'skipped';

export const RESTRICTED_STEP_TYPES: StepType[] = ['db_write', 'notify'];
export const RESTRICTED_TRIGGER_TYPES: TriggerType[] = ['webhook'];

export function canRun(role: Role | null | undefined): boolean {
  return role === 'owner' || role === 'editor';
}

export function canApprove(role: Role | null | undefined): boolean {
  return role === 'owner' || role === 'editor';
}

export function canManageMembers(role: Role | null | undefined): boolean {
  return role === 'owner';
}

export function canCreateRestricted(role: Role | null | undefined): boolean {
  return role === 'owner';
}

export const STEP_TYPE_LABELS: Record<StepType, string> = {
  llm_call: 'LLM Call',
  http_request: 'HTTP Request',
  db_write: 'DB Write',
  notify: 'Notify',
  conditional_branch: 'Conditional Branch',
  approval_gate: 'Approval Gate',
};
