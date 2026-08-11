import { AppError } from './types';
import type { HasuraAdminClient } from './hasura';
import { logger } from './logger';

/**
 * Quota unit = one workflow execution attempt that successfully reserves capacity.
 * Reservation happens atomically before the run starts.
 * On successful completion we record usage_events once (idempotent).
 * On failure/cancel we release the reserved unit once.
 * Retries and approval resumes do NOT consume additional quota.
 *
 * Uses run_sql because boolean-returning SQL functions cannot be tracked in Hasura GraphQL.
 */
export async function reserveQuotaOrThrow(
  client: HasuraAdminClient,
  orgId: string
): Promise<void> {
  const result = await client.runSql(
    `SELECT public.try_reserve_quota('${orgId}'::uuid);`
  );
  // result: [["try_reserve_quota"], ["t"|"f"]]
  const value = result[1]?.[0];
  const ok = value === 't' || value === 'true' || value === 'True';

  if (!ok) {
    logger.warn('quota_exceeded', { orgId });
    throw new AppError(
      'Organization quota exhausted.',
      'QUOTA_EXHAUSTED',
      429
    );
  }
}

export async function markQuotaOnCompletion(
  client: HasuraAdminClient,
  runId: string
): Promise<void> {
  await client.runSql(
    `SELECT public.mark_quota_on_completion('${runId}'::uuid);`
  );
}

export async function releaseQuotaOnFailure(
  client: HasuraAdminClient,
  runId: string
): Promise<void> {
  await client.runSql(
    `SELECT public.release_quota_on_failure('${runId}'::uuid);`
  );
}
