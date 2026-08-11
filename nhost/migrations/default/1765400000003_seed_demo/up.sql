-- Seed demo organizations, memberships, and the Org A demo workflow.
-- User IDs are placeholders; seed script replaces them after Nhost Auth signup.
-- For local/demo, run scripts/seed-demo.ts after creating auth users.

-- Demo org placeholders (stable UUIDs for documentation / cross-org tests)
INSERT INTO public.organizations (id, name, slug, quota_limit, quota_used, quota_period_start)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Organization A', 'org-a', 100, 0, date_trunc('month', now())),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Organization B', 'org-b', 50, 0, date_trunc('month', now()))
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    quota_limit = EXCLUDED.quota_limit;

-- Demo workflow for Org A (created_by filled by seed script)
INSERT INTO public.workflows (id, org_id, name, description, status)
VALUES (
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'AI Content Analyzer',
  'LLM → HTTP → Conditional → Approval → DB Write demo workflow',
  'active'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    status = EXCLUDED.status,
    org_id = EXCLUDED.org_id;

DELETE FROM public.workflow_steps WHERE workflow_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

INSERT INTO public.workflow_steps (id, workflow_id, position, name, type, config) VALUES
(
  'dddddddd-dddd-dddd-dddd-dddddddd0001',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  0,
  'Classify Content',
  'llm_call',
  jsonb_build_object(
    'provider', 'groq',
    'model', 'llama-3.3-70b-versatile',
    'system_prompt', 'You are a content classifier. Reply with exactly APPROVED or REJECTED and a short reason.',
    'prompt', 'Classify this content for publication readiness: {{input.text}}',
    'temperature', 0.2
  )
),
(
  'dddddddd-dddd-dddd-dddd-dddddddd0002',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  1,
  'Enrich via HTTP',
  'http_request',
  jsonb_build_object(
    'method', 'GET',
    'url', 'https://httpbin.org/get?source=vocallabs-demo',
    'headers', jsonb_build_object('Accept', 'application/json'),
    'body', jsonb_build_object()
  )
),
(
  'dddddddd-dddd-dddd-dddd-dddddddd0003',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  2,
  'Check Approval Keyword',
  'conditional_branch',
  jsonb_build_object(
    'operator', 'contains',
    'value', 'APPROVED',
    'on_true', 'next',
    'on_false', 'skip'
  )
),
(
  'dddddddd-dddd-dddd-dddd-dddddddd0004',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  3,
  'Human Approval',
  'approval_gate',
  jsonb_build_object(
    'message', 'Please approve publishing this classified content.'
  )
),
(
  'dddddddd-dddd-dddd-dddd-dddddddd0005',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  4,
  'Persist Result',
  'db_write',
  jsonb_build_object(
    'operation', 'insert_execution_result',
    'data', jsonb_build_object(
      'source', 'ai_content_analyzer',
      'summary', '{{previous.output}}'
    )
  )
);

DELETE FROM public.workflow_triggers WHERE workflow_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

INSERT INTO public.workflow_triggers (id, workflow_id, type, config, enabled) VALUES
(
  'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'manual',
  '{}'::jsonb,
  true
),
(
  'eeeeeeee-eeee-eeee-eeee-eeeeeeee0002',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'webhook',
  jsonb_build_object(
    'secret', 'demo-webhook-secret-org-a',
    'path_token', 'org-a-ai-content-analyzer'
  ),
  true
);
