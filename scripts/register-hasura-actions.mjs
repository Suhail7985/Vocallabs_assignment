/**
 * Register Hasura Actions pointing at a public ACTION_BASE_URL.
 * For local demo the Next.js API routes are called directly by the frontend.
 * When deploying, set ACTION_BASE_URL=https://your-app.vercel.app/api/actions
 * and run: node scripts/register-hasura-actions.mjs
 */
import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  process.env[line.slice(0, i).trim()] ||= line.slice(i + 1).trim();
}

const ADMIN = process.env.HASURA_GRAPHQL_ADMIN_SECRET;
const META =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v1/metadata';
const BASE =
  process.env.ACTION_BASE_URL ||
  'http://localhost:3000/api/actions';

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
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) throw new Error(JSON.stringify(json));
  return json;
}

async function upsertAction(name, handler, args, outputType) {
  try {
    await meta({
      type: 'drop_action',
      args: { name, clear_data_dependencies: true },
    });
  } catch {
    // may not exist
  }

  await meta({
    type: 'create_action',
    args: {
      name,
      definition: {
        kind: 'synchronous',
        handler,
        forward_client_headers: true,
        timeout: 120,
        arguments: args,
        output_type: outputType,
        type: 'mutation',
      },
    },
  });

  await meta({
    type: 'create_action_permission',
    args: {
      action: name,
      role: 'user',
      definition: { filter: {} },
    },
  });

  console.log('registered', name, '→', handler);
}

async function main() {
  // custom types
  try {
    await meta({
      type: 'set_custom_types',
      args: {
        scalars: [],
        enums: [],
        input_objects: [],
        objects: [
          {
            name: 'TriggerWorkflowRunOutput',
            fields: [
              { name: 'run_id', type: 'uuid!' },
              { name: 'status', type: 'String!' },
            ],
          },
          {
            name: 'ApproveStepOutput',
            fields: [
              { name: 'run_id', type: 'uuid!' },
              { name: 'status', type: 'String!' },
            ],
          },
          {
            name: 'WebhookTriggerOutput',
            fields: [
              { name: 'run_id', type: 'uuid!' },
              { name: 'status', type: 'String!' },
            ],
          },
        ],
      },
    });
    console.log('custom types set');
  } catch (e) {
    console.log('custom types warn', String(e.message || e).slice(0, 200));
  }

  await upsertAction(
    'triggerWorkflowRun',
    `${BASE}/triggerWorkflowRun`,
    [
      { name: 'workflow_id', type: 'uuid!' },
      { name: 'input', type: 'jsonb' },
    ],
    'TriggerWorkflowRunOutput'
  );

  await upsertAction(
    'approveStep',
    `${BASE}/approveStep`,
    [{ name: 'step_run_id', type: 'uuid!' }],
    'ApproveStepOutput'
  );

  await upsertAction(
    'webhookTrigger',
    `${BASE}/webhookTrigger`,
    [
      { name: 'workflow_id', type: 'uuid!' },
      { name: 'secret', type: 'String!' },
      { name: 'input', type: 'jsonb' },
    ],
    'WebhookTriggerOutput'
  );

  // anonymous can call webhook action too
  try {
    await meta({
      type: 'create_action_permission',
      args: {
        action: 'webhookTrigger',
        role: 'anonymous',
        definition: { filter: {} },
      },
    });
  } catch {
    // ignore
  }

  console.log('Done. ACTION_BASE_URL=', BASE);
  console.log(
    'Note: for local demo the UI calls /api/actions/* directly (Hasura cloud cannot reach localhost).'
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
