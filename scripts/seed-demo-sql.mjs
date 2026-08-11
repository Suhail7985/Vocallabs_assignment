/**
 * Seed org memberships using auth.users + Hasura SQL (avoids Auth rate limits).
 * Also verifies demo emails and creates missing auth users via signup when needed.
 */
import fs from 'fs';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  if (!line || line.trim().startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  const k = line.slice(0, i).trim();
  const v = line.slice(i + 1).trim();
  if (!process.env[k]) process.env[k] = v;
}

const AUTH = process.env.NHOST_AUTH_URL;
const ADMIN = process.env.HASURA_GRAPHQL_ADMIN_SECRET;
const PASSWORD = process.env.DEMO_PASSWORD || 'ChangeMe123!';
const SQL_URL =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v2/query';
const GQL =
  process.env.HASURA_GRAPHQL_ENDPOINT ||
  'https://gnljtjxsuqjbqxunmyww.graphql.ap-south-1.nhost.run/v1';

const ORG_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const USERS = [
  { email: 'owner-a@demo.local', role: 'owner', orgId: ORG_A },
  { email: 'editor-a@demo.local', role: 'editor', orgId: ORG_A },
  { email: 'viewer-a@demo.local', role: 'viewer', orgId: ORG_A },
  { email: 'owner-b@demo.local', role: 'owner', orgId: ORG_B },
  { email: 'editor-b@demo.local', role: 'editor', orgId: ORG_B },
  { email: 'viewer-b@demo.local', role: 'viewer', orgId: ORG_B },
];

async function runSql(sql) {
  const res = await fetch(SQL_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': ADMIN,
    },
    body: JSON.stringify({
      type: 'run_sql',
      args: { source: 'default', sql },
    }),
  });
  const json = await res.json();
  if (json.error) throw new Error(JSON.stringify(json));
  return json.result || [];
}

async function ensureSignup(email) {
  const res = await fetch(`${AUTH}/signup/email-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  // 200 created, 409 already exists — both fine
  const text = await res.text();
  return { status: res.status, text: text.slice(0, 120) };
}

async function main() {
  console.log('Creating/ensuring auth users...');
  for (const u of USERS) {
    const r = await ensureSignup(u.email);
    console.log(` signup ${u.email}: ${r.status}`);
    await new Promise((r) => setTimeout(r, 800));
  }

  console.log('Verifying emails...');
  await runSql(
    `UPDATE auth.users SET email_verified = true WHERE email LIKE '%@demo.local';`
  );

  console.log('Linking org memberships...');
  for (const u of USERS) {
    const rows = await runSql(
      `SELECT id::text FROM auth.users WHERE email = '${u.email}' LIMIT 1;`
    );
    const userId = rows[1]?.[0];
    if (!userId) {
      console.error(` missing user ${u.email}`);
      continue;
    }

    await runSql(`
      INSERT INTO public.org_members (org_id, user_id, role)
      VALUES ('${u.orgId}'::uuid, '${userId}'::uuid, '${u.role}')
      ON CONFLICT (org_id, user_id) DO UPDATE SET role = EXCLUDED.role;
    `);
    console.log(`✓ ${u.email} → ${u.role} @ ${u.orgId} (${userId})`);
  }

  // ensure demo workflow owned context still present
  const wf = await runSql(
    `SELECT id::text, name FROM public.workflows WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';`
  );
  console.log('Demo workflow:', wf[1] || 'MISSING');
  console.log('Done. Password:', PASSWORD);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
