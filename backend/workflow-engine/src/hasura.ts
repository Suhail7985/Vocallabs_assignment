import { AppError, type Role, isRole } from './types';

export interface GraphQLClientOptions {
  endpoint: string;
  adminSecret: string;
}

export class HasuraAdminClient {
  constructor(private readonly options: GraphQLClientOptions) {}

  private get queryEndpoint(): string {
    // Nhost GraphQL: *.graphql.*.nhost.run/v1[/graphql]
    // Nhost run_sql:  *.hasura.*.nhost.run/v2/query
    const base = this.options.endpoint
      .replace(/\/v1\/graphql$/, '')
      .replace(/\/v1$/, '')
      .replace('.graphql.', '.hasura.');
    return `${base}/v2/query`;
  }

  async request<T>(
    query: string,
    variables?: Record<string, unknown>
  ): Promise<T> {
    const response = await fetch(this.options.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hasura-admin-secret': this.options.adminSecret,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      throw new AppError(
        `Hasura request failed: ${response.status}`,
        'HASURA_ERROR',
        502
      );
    }

    const json = (await response.json()) as {
      data?: T;
      errors?: Array<{ message: string }>;
    };

    if (json.errors?.length) {
      throw new AppError(json.errors[0].message, 'HASURA_GRAPHQL_ERROR', 400);
    }

    if (!json.data) {
      throw new AppError('Empty Hasura response.', 'HASURA_EMPTY', 502);
    }

    return json.data;
  }

  async runSql(sql: string): Promise<string[][]> {
    const response = await fetch(this.queryEndpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hasura-admin-secret': this.options.adminSecret,
      },
      body: JSON.stringify({
        type: 'run_sql',
        args: { source: 'default', sql },
      }),
    });

    if (!response.ok) {
      throw new AppError(
        `Hasura SQL failed: ${response.status}`,
        'HASURA_SQL_ERROR',
        502
      );
    }

    const json = (await response.json()) as {
      result_type?: string;
      result?: string[][];
      error?: string;
    };

    if (json.error) {
      throw new AppError(json.error, 'HASURA_SQL_ERROR', 400);
    }

    return json.result ?? [];
  }
}

export async function getMembership(
  client: HasuraAdminClient,
  userId: string,
  orgId: string
): Promise<{ id: string; role: Role } | null> {
  const data = await client.request<{
    org_members: Array<{ id: string; role: string }>;
  }>(
    `query GetMembership($userId: uuid!, $orgId: uuid!) {
      org_members(where: { user_id: { _eq: $userId }, org_id: { _eq: $orgId } }, limit: 1) {
        id
        role
      }
    }`,
    { userId, orgId }
  );

  const row = data.org_members[0];
  if (!row || !isRole(row.role)) return null;
  return { id: row.id, role: row.role };
}

export async function requireMembership(
  client: HasuraAdminClient,
  userId: string,
  orgId: string
): Promise<{ id: string; role: Role }> {
  const membership = await getMembership(client, userId, orgId);
  if (!membership) {
    throw new AppError(
      'You do not have access to this organization.',
      'ORG_ACCESS_DENIED',
      403
    );
  }
  return membership;
}
