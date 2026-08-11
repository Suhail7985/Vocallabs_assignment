DELETE FROM public.workflow_triggers WHERE workflow_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
DELETE FROM public.workflow_steps WHERE workflow_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
DELETE FROM public.workflows WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
DELETE FROM public.organizations WHERE id IN (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
);
