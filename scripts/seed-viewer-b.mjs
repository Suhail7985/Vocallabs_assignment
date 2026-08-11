import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  process.env[line.slice(0, i).trim()] ||= line.slice(i + 1).trim();
}

const email = 'viewer-b@demo.local';
const password = 'ChangeMe123!';
const auth = process.env.NHOST_AUTH_URL;
const admin = process.env.HASURA_GRAPHQL_ADMIN_SECRET;
const sqlUrl =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v2/query';

async function sql(s) {
  const r = await fetch(sqlUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': admin,
    },
    body: JSON.stringify({
      type: 'run_sql',
      args: { source: 'default', sql: s },
    }),
  });
  return r.json();
}

const signup = await fetch(`${auth}/signup/email-password`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
console.log('signup', signup.status, (await signup.text()).slice(0, 150));

await sql(
  `UPDATE auth.users SET email_verified = true WHERE email = '${email}'`
);
const rows = await sql(
  `SELECT id::text FROM auth.users WHERE email = '${email}'`
);
console.log(rows);
const id = rows.result?.[1]?.[0];
if (!id) {
  console.error('user still missing — wait a minute for rate limit and retry');
  process.exit(1);
}

await sql(`
  INSERT INTO public.org_members (org_id, user_id, role)
  VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '${id}', 'viewer')
  ON CONFLICT (org_id, user_id) DO UPDATE SET role = EXCLUDED.role;
`);
console.log('linked viewer-b', id);
