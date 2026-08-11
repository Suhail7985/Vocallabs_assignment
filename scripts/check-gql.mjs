import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  const k = line.slice(0, i).trim();
  const v = line.slice(i + 1).trim();
  if (!process.env[k]) process.env[k] = v;
}

let gql = process.env.HASURA_GRAPHQL_ENDPOINT;
if (gql.endsWith('/v1')) gql += '/graphql';

const res = await fetch(gql, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hasura-admin-secret': process.env.HASURA_GRAPHQL_ADMIN_SECRET,
  },
  body: JSON.stringify({
    query: `{
      __type(name: "mutation_root") {
        fields { name }
      }
      organizations(limit: 2) { id name slug }
      org_members(limit: 2) { id }
    }`,
  }),
});

const json = await res.json();
const fields = json.data?.__type?.fields?.map((f) => f.name) || [];
console.log(
  'mutations with org_members:',
  fields.filter((n) => n.includes('org_member')).slice(0, 20)
);
console.log('orgs', json.data?.organizations);
console.log('errors', json.errors);
