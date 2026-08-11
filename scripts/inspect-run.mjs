import fs from 'fs';
for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  process.env[line.slice(0, i).trim()] ||= line.slice(i + 1).trim();
}

const runId = '598c4742-b31a-4c58-8c33-287e8d233ac8';
const res = await fetch(process.env.HASURA_GRAPHQL_ENDPOINT, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hasura-admin-secret': process.env.HASURA_GRAPHQL_ADMIN_SECRET,
  },
  body: JSON.stringify({
    query: `
      query ($runId: uuid!) {
        step_runs(
          where: { workflow_run_id: { _eq: $runId } }
          order_by: { created_at: asc }
        ) {
          status
          output
          error
          workflow_step { name type position }
        }
      }
    `,
    variables: { runId },
  }),
});
console.log(JSON.stringify(await res.json(), null, 2));
