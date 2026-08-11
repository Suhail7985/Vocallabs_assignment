DROP TRIGGER IF EXISTS protect_step_run_approval ON public.step_runs;
DROP FUNCTION IF EXISTS public.protect_step_run_approval_fields();
DROP VIEW IF EXISTS public.organization_usage_this_month;
DROP FUNCTION IF EXISTS public.release_quota_on_failure(uuid);
DROP FUNCTION IF EXISTS public.mark_quota_on_completion(uuid);
DROP FUNCTION IF EXISTS public.try_reserve_quota(uuid);
DROP FUNCTION IF EXISTS public.ensure_quota_period(uuid);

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
  END LOOP;
END;
$$;

DROP FUNCTION IF EXISTS public.set_updated_at();
