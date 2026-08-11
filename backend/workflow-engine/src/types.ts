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

export const OWNER_ROLES: Role[] = ['owner'];
export const RUN_ROLES: Role[] = ['owner', 'editor'];
export const APPROVE_ROLES: Role[] = ['owner', 'editor'];
export const READ_ROLES: Role[] = ['owner', 'editor', 'viewer'];

export interface Organization {
  id: string;
  name: string;
  slug: string;
  quota_limit: number;
  quota_used: number;
  quota_period_start: string;
}

export interface OrgMember {
  id: string;
  org_id: string;
  user_id: string;
  role: Role;
}

export interface Workflow {
  id: string;
  org_id: string;
  name: string;
  description: string;
  status: WorkflowStatus;
  created_by: string | null;
}

export interface WorkflowStep {
  id: string;
  workflow_id: string;
  position: number;
  name: string;
  type: StepType;
  config: Record<string, unknown>;
}

export interface WorkflowTrigger {
  id: string;
  workflow_id: string;
  type: TriggerType;
  config: Record<string, unknown>;
  enabled: boolean;
}

export interface WorkflowRun {
  id: string;
  workflow_id: string;
  org_id: string;
  trigger_type: TriggerType;
  status: WorkflowRunStatus;
  started_at: string | null;
  completed_at: string | null;
  paused_at: string | null;
  error: string | null;
  created_by: string | null;
  quota_counted: boolean;
}

export interface StepRun {
  id: string;
  workflow_run_id: string;
  workflow_step_id: string;
  status: StepRunStatus;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  error: string | null;
  attempt_count: number;
  approved_by: string | null;
  approved_at: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode = 400
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function isRole(value: string): value is Role {
  return value === 'owner' || value === 'editor' || value === 'viewer';
}

export function canCreateRestrictedStep(role: Role): boolean {
  return role === 'owner';
}

export function canCreateRestrictedTrigger(role: Role): boolean {
  return role === 'owner';
}

export function canTriggerWorkflow(role: Role): boolean {
  return role === 'owner' || role === 'editor';
}

export function canApproveStep(role: Role): boolean {
  return role === 'owner' || role === 'editor';
}
