/**
 * Fire non-manual triggers for the demo workflow (local).
 * Usage: node scripts/fire-demo-triggers.mjs
 */
import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  process.env[line.slice(0, i).trim()] ||= line.slice(i + 1).trim();
}

const WORKFLOW = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const ORG_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BASE = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
const GQL = process.env.HASURA_GRAPHQL_ENDPOINT;
const ADMIN = process.env.HASURA_GRAPHQL_ADMIN_SECRET;
const SQL =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v2/query';

// 1) Webhook
const secretRes = await fetch(GQL, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hasura-admin-secret': ADMIN,
  },
  body: JSON.stringify({
    query: `{
      workflow_triggers(
        where: {
          workflow_id: { _eq: "${WORKFLOW}" }
          type: { _eq: "webhook" }
        }
        limit: 1
      ) { id config }
    }`,
  }),
});
const secretJson = await secretRes.json();
const secret = secretJson.data?.workflow_triggers?.[0]?.config?.secret;
console.log('Webhook secret found:', Boolean(secret));

if (secret) {
  const wh = await fetch(`${BASE}/api/actions/webhookTrigger`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      workflow_id: WORKFLOW,
      secret,
      input: { text: 'Webhook-triggered demo content' },
    }),
  });
  console.log('webhook', wh.status, await wh.text());
}

// 2) Database event: insert inbound_events then call handler
await fetch(SQL, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hasura-admin-secret': ADMIN,
  },
  body: JSON.stringify({
    type: 'run_sql',
    args: {
      source: 'default',
      sql: `INSERT INTO public.inbound_events (org_id, payload)
            VALUES ('${ORG_A}', '{"source":"demo"}'::jsonb)
            RETURNING id::text, org_id::text;`,
    },
  }),
});

const dbEvent = await fetch(`${BASE}/api/actions/databaseEventTrigger`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(process.env.NHOST_WEBHOOK_SECRET
      ? { 'x-webhook-secret': process.env.NHOST_WEBHOOK_SECRET }
      : {}),
  },
  body: JSON.stringify({
    table: { schema: 'public', name: 'inbound_events' },
    event: {
      op: 'INSERT',
      data: {
        new: { org_id: ORG_A, payload: { source: 'demo' } },
      },
    },
  }),
});
console.log('database_event', dbEvent.status, await dbEvent.text());

// 3) Scheduled processor (will no-op unless due)
const sched = await fetch(`${BASE}/api/actions/processScheduledTriggers`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
});
console.log('scheduled', sched.status, await sched.text());
