import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  const k = line.slice(0, i).trim();
  const v = line.slice(i + 1).trim();
  if (!process.env[k]) process.env[k] = v;
}

const url = 'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v2/query';
const sql = `
UPDATE auth.users
SET email_verified = true
WHERE email LIKE '%@demo.local'
RETURNING id, email, email_verified;
`;

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hasura-admin-secret': process.env.HASURA_GRAPHQL_ADMIN_SECRET,
  },
  body: JSON.stringify({
    type: 'run_sql',
    args: { source: 'default', sql },
  }),
});

const json = await res.json();
console.log(JSON.stringify(json, null, 2));

const auth = process.env.NHOST_AUTH_URL;
const signin = await fetch(`${auth}/signin/email-password`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    email: 'owner-a@demo.local',
    password: 'ChangeMe123!',
  }),
});
const body = await signin.json();
if (body.session?.user?.id) {
  console.log('signin OK', body.session.user.id);
} else {
  console.log('signin FAIL', signin.status, JSON.stringify(body).slice(0, 400));
}
