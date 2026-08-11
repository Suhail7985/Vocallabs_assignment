-- Multi-tenant AI Workflow Builder schema
-- Migration: 001_init_schema
-- Idempotent where practical; designed for Nhost/Hasura PostgreSQL.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  quota_limit integer NOT NULL DEFAULT 100 CHECK (quota_limit >= 0),
  quota_used integer NOT NULL DEFAULT 0 CHECK (quota_used >= 0),
  quota_period_start timestamptz NOT NULL DEFAULT date_trunc('month', now()),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organizations_slug_unique UNIQUE (slug),
  CONSTRAINT organizations_quota_used_lte_limit CHECK (quota_used <= quota_limit + 1000)
  -- soft upper bound; hard enforcement is atomic UPDATE ... WHERE quota_used < quota_limit
);

CREATE INDEX IF NOT EXISTS organizations_slug_idx ON public.organizations (slug);

-- ---------------------------------------------------------------------------
-- org_members
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.org_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT org_members_role_check CHECK (role IN ('owner', 'editor', 'viewer')),
  CONSTRAINT org_members_org_user_unique UNIQUE (org_id, user_id)
);

CREATE INDEX IF NOT EXISTS org_members_user_org_idx ON public.org_members (user_id, org_id);
CREATE INDEX IF NOT EXISTS org_members_org_id_idx ON public.org_members (org_id);

-- ---------------------------------------------------------------------------
-- workflows
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workflows_status_check CHECK (status IN ('draft', 'active', 'archived'))
);

CREATE INDEX IF NOT EXISTS workflows_org_id_idx ON public.workflows (org_id);
CREATE INDEX IF NOT EXISTS workflows_org_status_idx ON public.workflows (org_id, status);

-- ---------------------------------------------------------------------------
-- workflow_steps
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows (id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  name text NOT NULL,
  type text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workflow_steps_type_check CHECK (
    type IN (
      'llm_call',
      'http_request',
      'db_write',
      'notify',
      'conditional_branch',
      'approval_gate'
    )
  ),
  CONSTRAINT workflow_steps_workflow_position_unique UNIQUE (workflow_id, position)
);

CREATE INDEX IF NOT EXISTS workflow_steps_workflow_position_idx
  ON public.workflow_steps (workflow_id, position);

-- ---------------------------------------------------------------------------
-- workflow_triggers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_triggers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows (id) ON DELETE CASCADE,
  type text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workflow_triggers_type_check CHECK (
    type IN ('manual', 'webhook', 'scheduled', 'database_event')
  )
);

CREATE INDEX IF NOT EXISTS workflow_triggers_workflow_id_idx
  ON public.workflow_triggers (workflow_id);
CREATE INDEX IF NOT EXISTS workflow_triggers_type_enabled_idx
  ON public.workflow_triggers (type, enabled)
  WHERE enabled = true;

-- ---------------------------------------------------------------------------
-- workflow_runs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows (id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  trigger_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  started_at timestamptz,
  completed_at timestamptz,
  paused_at timestamptz,
  error text,
  created_by uuid,
  quota_counted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workflow_runs_trigger_type_check CHECK (
    trigger_type IN ('manual', 'webhook', 'scheduled', 'database_event')
  ),
  CONSTRAINT workflow_runs_status_check CHECK (
    status IN ('pending', 'running', 'paused', 'completed', 'failed', 'cancelled')
  )
);

CREATE INDEX IF NOT EXISTS workflow_runs_org_created_idx
  ON public.workflow_runs (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS workflow_runs_workflow_created_idx
  ON public.workflow_runs (workflow_id, created_at DESC);
CREATE INDEX IF NOT EXISTS workflow_runs_status_idx
  ON public.workflow_runs (status)
  WHERE status IN ('running', 'paused', 'pending');

-- ---------------------------------------------------------------------------
-- step_runs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.step_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_run_id uuid NOT NULL REFERENCES public.workflow_runs (id) ON DELETE CASCADE,
  workflow_step_id uuid NOT NULL REFERENCES public.workflow_steps (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  output jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  approved_by uuid,
  approved_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT step_runs_status_check CHECK (
    status IN ('pending', 'running', 'paused', 'completed', 'failed', 'skipped')
  ),
  CONSTRAINT step_runs_run_step_unique UNIQUE (workflow_run_id, workflow_step_id)
);

CREATE INDEX IF NOT EXISTS step_runs_workflow_run_created_idx
  ON public.step_runs (workflow_run_id, created_at);
CREATE INDEX IF NOT EXISTS step_runs_workflow_step_id_idx
  ON public.step_runs (workflow_step_id);
CREATE INDEX IF NOT EXISTS step_runs_status_idx
  ON public.step_runs (status)
  WHERE status IN ('running', 'paused', 'pending');

-- ---------------------------------------------------------------------------
-- Supporting tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_run_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_run_id uuid NOT NULL REFERENCES public.workflow_runs (id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_run_events_run_idx
  ON public.workflow_run_events (workflow_run_id, created_at);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  workflow_run_id uuid REFERENCES public.workflow_runs (id) ON DELETE SET NULL,
  step_run_id uuid REFERENCES public.step_runs (id) ON DELETE SET NULL,
  channel text NOT NULL DEFAULT 'slack',
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  delivery_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_status_check CHECK (
    status IN ('pending', 'sent', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS notifications_org_created_idx
  ON public.notifications (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_status_pending_idx
  ON public.notifications (status)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.db_write_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  workflow_run_id uuid NOT NULL REFERENCES public.workflow_runs (id) ON DELETE CASCADE,
  step_run_id uuid NOT NULL REFERENCES public.step_runs (id) ON DELETE CASCADE,
  operation text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT db_write_results_operation_check CHECK (
    operation IN ('insert_execution_result', 'upsert_analysis_result')
  )
);

CREATE INDEX IF NOT EXISTS db_write_results_org_created_idx
  ON public.db_write_results (org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.organizations (id) ON DELETE SET NULL,
  workflow_id uuid REFERENCES public.workflows (id) ON DELETE SET NULL,
  trigger_id uuid REFERENCES public.workflow_triggers (id) ON DELETE SET NULL,
  request_id text,
  status_code integer,
  success boolean NOT NULL DEFAULT false,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webhook_logs_workflow_created_idx
  ON public.webhook_logs (workflow_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  workflow_run_id uuid NOT NULL REFERENCES public.workflow_runs (id) ON DELETE CASCADE,
  units integer NOT NULL DEFAULT 1 CHECK (units > 0),
  reason text NOT NULL DEFAULT 'workflow_completed',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT usage_events_run_unique UNIQUE (workflow_run_id)
);

CREATE INDEX IF NOT EXISTS usage_events_org_created_idx
  ON public.usage_events (org_id, created_at DESC);
