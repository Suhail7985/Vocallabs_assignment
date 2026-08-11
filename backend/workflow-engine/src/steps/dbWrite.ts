import { AppError } from '../types';
import { dbWriteConfigSchema } from '../validation/schemas';
import { renderTemplate } from '../utils';
import type { HasuraAdminClient } from '../hasura';

export interface DbWriteResult {
  id: string;
  operation: string;
  payload: Record<string, unknown>;
}

/**
 * Allowlisted DB write operations only — never arbitrary SQL from config.
 */
export async function executeDbWrite(
  client: HasuraAdminClient,
  args: {
    orgId: string;
    workflowRunId: string;
    stepRunId: string;
    configRaw: Record<string, unknown>;
    context: Record<string, unknown>;
  }
): Promise<DbWriteResult> {
  const parsed = dbWriteConfigSchema.safeParse(args.configRaw);
  if (!parsed.success) {
    throw new AppError('Invalid DB write configuration.', 'INVALID_DB_WRITE_CONFIG');
  }

  const renderedData: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed.data.data)) {
    if (typeof value === 'string') {
      renderedData[key] = renderTemplate(value, args.context);
    } else {
      renderedData[key] = value;
    }
  }

  const operation = parsed.data.operation;

  if (
    operation !== 'insert_execution_result' &&
    operation !== 'upsert_analysis_result'
  ) {
    throw new AppError('DB write operation not allowlisted.', 'DB_WRITE_FORBIDDEN', 403);
  }

  const data = await client.request<{
    insert_db_write_results_one: { id: string };
  }>(
    `mutation InsertDbWriteResult(
      $orgId: uuid!,
      $runId: uuid!,
      $stepRunId: uuid!,
      $operation: String!,
      $payload: jsonb!
    ) {
      insert_db_write_results_one(object: {
        org_id: $orgId,
        workflow_run_id: $runId,
        step_run_id: $stepRunId,
        operation: $operation,
        payload: $payload
      }) {
        id
      }
    }`,
    {
      orgId: args.orgId,
      runId: args.workflowRunId,
      stepRunId: args.stepRunId,
      operation,
      payload: renderedData,
    }
  );

  return {
    id: data.insert_db_write_results_one.id,
    operation,
    payload: renderedData,
  };
}
