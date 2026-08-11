import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  process.env[line.slice(0, i).trim()] ||= line.slice(i + 1).trim();
}

const SQL =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v2/query';
const ADMIN = process.env.HASURA_GRAPHQL_ADMIN_SECRET;

async function runSql(sql) {
  const res = await fetch(SQL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': ADMIN,
    },
    body: JSON.stringify({
      type: 'run_sql',
      args: { source: 'default', sql, cascade: true },
    }),
  });
  const json = await res.json();
  if (json.error) throw new Error(JSON.stringify(json));
  return json;
}

// Support table for database_event demos
await runSql(`
CREATE TABLE IF NOT EXISTS public.inbound_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inbound_events_org_created_idx
  ON public.inbound_events (org_id, created_at DESC);
`);

// Add scheduled + database_event triggers on demo workflow if missing
await runSql(`
INSERT INTO public.workflow_triggers (id, workflow_id, type, config, enabled)
VALUES
(
  'eeeeeeee-eeee-eeee-eeee-eeeeeeee0003',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'scheduled',
  jsonb_build_object('every_minutes', 60, 'input_text', 'Scheduled demo content'),
  true
),
(
  'eeeeeeee-eeee-eeee-eeee-eeeeeeee0004',
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'database_event',
  jsonb_build_object('table', 'inbound_events', 'ops', jsonb_build_array('INSERT')),
  true
)
ON CONFLICT (id) DO UPDATE
SET config = EXCLUDED.config, enabled = true, type = EXCLUDED.type;
`);

console.log('Added scheduled + database_event triggers and inbound_events table');

// Track inbound_events
const META =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v1/metadata';
async function meta(body) {
  const res = await fetch(META, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': ADMIN,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

const track = await meta({
  type: 'pg_track_table',
  args: {
    source: 'default',
    table: { schema: 'public', name: 'inbound_events' },
  },
});
console.log('track inbound_events', track.message || track.error || 'ok');

await meta({
  type: 'pg_create_object_relationship',
  args: {
    source: 'default',
    table: { schema: 'public', name: 'inbound_events' },
    name: 'organization',
    using: { foreign_key_constraint_on: 'org_id' },
  },
});

await meta({
  type: 'pg_create_insert_permission',
  args: {
    source: 'default',
    table: { schema: 'public', name: 'inbound_events' },
    role: 'user',
    permission: {
      check: {
        organization: {
          org_members: {
            _and: [
              { user_id: { _eq: 'X-Hasura-User-Id' } },
              { role: { _in: ['owner', 'editor'] } },
            ],
          },
        },
      },
      columns: ['org_id', 'payload'],
    },
  },
});

await meta({
  type: 'pg_create_select_permission',
  args: {
    source: 'default',
    table: { schema: 'public', name: 'inbound_events' },
    role: 'user',
    permission: {
      columns: ['id', 'org_id', 'payload', 'created_at'],
      filter: {
        organization: {
          org_members: { user_id: { _eq: 'X-Hasura-User-Id' } },
        },
      },
    },
  },
});

console.log('Permissions for inbound_events applied');
