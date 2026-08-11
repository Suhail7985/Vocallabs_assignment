#!/usr/bin/env tsx
/**
 * Seed demo users into Nhost Auth and link them to Org A / Org B.
 *
 * Usage:
 *   npx tsx scripts/seed-demo.ts
 *
 * Reads E:\Vocallabs_assignment\.env automatically.
 *
 * Creates (if missing):
 *   owner-a@demo.local, editor-a@demo.local, viewer-a@demo.local
 *   owner-b@demo.local, editor-b@demo.local, viewer-b@demo.local
 */

import fs from 'fs';
import path from 'path';

function loadEnvFile() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i < 0) continue;
    const key = trimmed.slice(0, i).trim();
    let value = trimmed.slice(i + 1).trim();
    // strip surrounding quotes if present
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile();

const AUTH_URL = process.env.NHOST_AUTH_URL || process.env.NEXT_PUBLIC_NHOST_AUTH_URL;
// Nhost GraphQL URL is typically ...graphql.<region>.nhost.run/v1  (NOT /v1/graphql)
const GRAPHQL =
  process.env.HASURA_GRAPHQL_ENDPOINT ||
  process.env.NEXT_PUBLIC_NHOST_GRAPHQL_URL ||
  '';

const ADMIN = process.env.HASURA_GRAPHQL_ADMIN_SECRET || '';
const PASSWORD = process.env.DEMO_PASSWORD || 'ChangeMe123!';

const ORG_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const USERS = [
  { email: 'owner-a@demo.local', role: 'owner', orgId: ORG_A },
  { email: 'editor-a@demo.local', role: 'editor', orgId: ORG_A },
  { email: 'viewer-a@demo.local', role: 'viewer', orgId: ORG_A },
  { email: 'owner-b@demo.local', role: 'owner', orgId: ORG_B },
  { email: 'editor-b@demo.local', role: 'editor', orgId: ORG_B },
  { email: 'viewer-b@demo.local', role: 'viewer', orgId: ORG_B },
] as const;

async function gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(GRAPHQL!, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': ADMIN,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (!json.data) {
    throw new Error(JSON.stringify(json.errors || json));
  }
  return json.data;
}

async function ensureUser(email: string): Promise<string> {
  const signup = await fetch(`${AUTH_URL}/signup/email-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const signupText = await signup.text();
  let signupJson: {
    session?: { user?: { id?: string } };
    error?: string | { message?: string };
    message?: string;
  } = {};
  try {
    signupJson = signupText ? JSON.parse(signupText) : {};
  } catch {
    signupJson = { message: signupText.slice(0, 200) };
  }

  if (signupJson.session?.user?.id) {
    await verifyDemoEmails();
    return signupJson.session.user.id;
  }

  await verifyDemoEmails();

  const signin = await fetch(`${AUTH_URL}/signin/email-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const signinText = await signin.text();
  let signinJson: {
    session?: { user?: { id?: string } };
    error?: string | { message?: string };
    message?: string;
  } = {};
  try {
    signinJson = signinText ? JSON.parse(signinText) : {};
  } catch {
    signinJson = { message: signinText.slice(0, 200) };
  }

  if (signinJson.session?.user?.id) {
    return signinJson.session.user.id;
  }

  // brief retry for rate limits / eventual consistency
  await new Promise((r) => setTimeout(r, 1500));
  await verifyDemoEmails();
  const retry = await fetch(`${AUTH_URL}/signin/email-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const retryText = await retry.text();
  const retryJson = retryText ? JSON.parse(retryText) : {};
  if (retryJson.session?.user?.id) return retryJson.session.user.id;

  throw new Error(
    `Could not resolve user ${email}: signup=${signup.status} signin=${signin.status} ${signinText.slice(0, 200)}`
  );
}

async function verifyDemoEmails(): Promise<void> {
  const hasuraSql =
    'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v2/query';
  await fetch(hasuraSql, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': ADMIN,
    },
    body: JSON.stringify({
      type: 'run_sql',
      args: {
        source: 'default',
        sql: `UPDATE auth.users SET email_verified = true WHERE email LIKE '%@demo.local';`,
      },
    }),
  });
}

async function upsertMembership(userId: string, orgId: string, role: string) {
  await gql(
    `mutation UpsertMember($orgId: uuid!, $userId: uuid!, $role: String!) {
      insert_org_members_one(
        object: { org_id: $orgId, user_id: $userId, role: $role }
        on_conflict: {
          constraint: org_members_org_user_unique
          update_columns: [role]
        }
      ) { id }
    }`,
    { orgId, userId, role }
  );
}

async function main() {
  if (!AUTH_URL || !GRAPHQL || !ADMIN) {
    throw new Error('Set NHOST_AUTH_URL, HASURA_GRAPHQL_ENDPOINT, HASURA_GRAPHQL_ADMIN_SECRET');
  }

  console.log('Seeding demo users…');
  for (const user of USERS) {
    const userId = await ensureUser(user.email);
    await upsertMembership(userId, user.orgId, user.role);
    console.log(`✓ ${user.email} → ${user.role} @ ${user.orgId} (${userId})`);
  }
  console.log('Done. Demo password:', PASSWORD);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
