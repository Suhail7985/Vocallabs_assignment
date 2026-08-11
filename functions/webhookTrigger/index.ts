import {
  AppError,
  createExecutorFromEnv,
  logger,
} from '@vocallabs/workflow-engine';
import { HasuraAdminClient } from '@vocallabs/workflow-engine';

type RequestLike = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};

type ResponseLike = {
  status: (code: number) => ResponseLike;
  json: (body: unknown) => void;
};

/**
 * Inbound webhook trigger.
 * POST /webhookTrigger?workflow_id=...
 * Header: x-webhook-secret: <secret>
 * Or body: { workflow_id, secret, input }
 */
export default async function handler(req: RequestLike, res: ResponseLike) {
  const endpoint =
    process.env.HASURA_GRAPHQL_ENDPOINT || 'http://localhost:1337/v1/graphql';
  const adminSecret =
    process.env.HASURA_GRAPHQL_ADMIN_SECRET || process.env.NHOST_ADMIN_SECRET || '';
  const client = new HasuraAdminClient({ endpoint, adminSecret });

  let workflowId: string | undefined;

  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }

    const body = (req.body || {}) as {
      input?: {
        workflow_id?: string;
        secret?: string;
        input?: Record<string, unknown>;
      };
      workflow_id?: string;
      secret?: string;
      input?: Record<string, unknown>;
    };

    workflowId =
      body.input?.workflow_id ||
      body.workflow_id ||
      (typeof req.query?.workflow_id === 'string' ? req.query.workflow_id : undefined);

    const secret =
      body.input?.secret ||
      body.secret ||
      headerValue(req.headers, 'x-webhook-secret');

    if (!workflowId || !secret) {
      return res.status(400).json({ message: 'workflow_id and secret are required' });
    }

    const executor = createExecutorFromEnv();
    const result = await executor.triggerWebhookRun({
      workflowId,
      secret,
      input: body.input?.input || body.input,
    });

    await client.request(
      `mutation LogWebhook($workflowId: uuid!, $success: Boolean!) {
        insert_webhook_logs_one(object: {
          workflow_id: $workflowId,
          success: $success,
          status_code: 200
        }) { id }
      }`,
      { workflowId, success: true }
    );

    return res.status(200).json(result);
  } catch (error) {
    const message = error instanceof AppError ? error.message : 'Webhook failed';
    const status = error instanceof AppError ? error.statusCode : 500;
    logger.warn('webhook_trigger_failed', { workflowId, message });

    try {
      if (workflowId && adminSecret) {
        await client.request(
          `mutation LogWebhookFail($workflowId: uuid!, $error: String!, $code: Int!) {
            insert_webhook_logs_one(object: {
              workflow_id: $workflowId,
              success: false,
              status_code: $code,
              error: $error
            }) { id }
          }`,
          { workflowId, error: message, code: status }
        );
      }
    } catch {
      // ignore logging failures
    }

    return res.status(status).json({
      message,
      extensions: error instanceof AppError ? { code: error.code } : undefined,
    });
  }
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return value;
}
