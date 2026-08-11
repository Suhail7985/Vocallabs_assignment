-- Helpers: updated_at triggers, quota reset/consume, aggregation view

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organizations',
    'org_members',
    'workflows',
    'workflow_steps',
    'workflow_triggers',
    'workflow_runs',
    'step_runs',
    'notifications'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      t
    );
  END LOOP;
END;
$$;

-- Ensure monthly quota period is current before consuming.
CREATE OR REPLACE FUNCTION public.ensure_quota_period(p_org_id uuid)
RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.organizations
  SET
    quota_used = 0,
    quota_period_start = date_trunc('month', now())
  WHERE id = p_org_id
    AND quota_period_start < date_trunc('month', now());
  RETURN true;
END;
$$;

-- Atomic reserve of one execution unit before starting a run.
-- Returns true if reserved successfully.
CREATE OR REPLACE FUNCTION public.try_reserve_quota(p_org_id uuid)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  updated_count integer;
BEGIN
  PERFORM public.ensure_quota_period(p_org_id);

  UPDATE public.organizations
  SET quota_used = quota_used + 1
  WHERE id = p_org_id
    AND quota_used < quota_limit;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count = 1;
END;
$$;

-- Idempotent completion accounting.
-- Quota is reserved up-front; this records usage_events once and marks run counted.
-- If a run fails after reserve, we release the reserved unit (once).
CREATE OR REPLACE FUNCTION public.mark_quota_on_completion(p_run_id uuid)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  v_org_id uuid;
  v_already boolean;
BEGIN
  SELECT org_id, quota_counted
    INTO v_org_id, v_already
  FROM public.workflow_runs
  WHERE id = p_run_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_already THEN
    RETURN true;
  END IF;

  INSERT INTO public.usage_events (org_id, workflow_run_id, units, reason)
  VALUES (v_org_id, p_run_id, 1, 'workflow_completed')
  ON CONFLICT (workflow_run_id) DO NOTHING;

  UPDATE public.workflow_runs
  SET quota_counted = true
  WHERE id = p_run_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_quota_on_failure(p_run_id uuid)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  v_org_id uuid;
  v_already boolean;
  v_status text;
BEGIN
  SELECT org_id, quota_counted, status
    INTO v_org_id, v_already, v_status
  FROM public.workflow_runs
  WHERE id = p_run_id
  FOR UPDATE;

  IF NOT FOUND OR v_already THEN
    RETURN false;
  END IF;

  -- Only release if terminal failure/cancel and never completed successfully.
  IF v_status IN ('failed', 'cancelled') THEN
    UPDATE public.organizations
    SET quota_used = GREATEST(quota_used - 1, 0)
    WHERE id = v_org_id;

    UPDATE public.workflow_runs
    SET quota_counted = true
    WHERE id = p_run_id;
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- Organization-level aggregation: current month usage (preferred for UI).
CREATE OR REPLACE VIEW public.organization_usage_this_month AS
SELECT
  o.id AS organization_id,
  o.quota_limit,
  o.quota_used,
  o.quota_period_start,
  GREATEST(o.quota_limit - o.quota_used, 0) AS quota_remaining,
  COALESCE(u.completed_runs, 0)::integer AS completed_runs_this_month
FROM public.organizations o
LEFT JOIN LATERAL (
  SELECT COUNT(*)::integer AS completed_runs
  FROM public.usage_events ue
  WHERE ue.org_id = o.id
    AND ue.created_at >= date_trunc('month', now())
) u ON true;

COMMENT ON VIEW public.organization_usage_this_month IS
  'Current-month organization quota usage for Hasura aggregation exposure.';

-- Prevent clients from mutating approval fields directly.
CREATE OR REPLACE FUNCTION public.protect_step_run_approval_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('hasura.user', true) IS NOT NULL
     AND current_setting('hasura.user', true) <> '' THEN
    IF NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'Direct mutation of approval fields is not allowed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_step_run_approval ON public.step_runs;
CREATE TRIGGER protect_step_run_approval
  BEFORE UPDATE ON public.step_runs
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_step_run_approval_fields();
