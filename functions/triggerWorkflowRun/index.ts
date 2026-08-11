import {
  AppError,
  createExecutorFromEnv,
  extractUserIdFromHeaders,
  logger,
} from '@vocallabs/workflow-engine';

type RequestLike = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type ResponseLike = {
  status: (code: number) => ResponseLike;
  json: (body: unknown) => void;
};

/**
 * Hasura Action handler: triggerWorkflowRun
 * Body (Hasura Action): { input: { workflow_id }, session_variables }
 */
export default async function handler(req: RequestLike, res: ResponseLike) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }

    const body = (req.body || {}) as {
      input?: { workflow_id?: string; input?: Record<string, unknown> };
      session_variables?: Record<string, string>;
    };

    const headers = {
      ...req.headers,
      'x-hasura-user-id':
        body.session_variables?.['x-hasura-user-id'] ||
        req.headers['x-hasura-user-id'],
    };

    const userId = extractUserIdFromHeaders(headers);
    const workflowId = body.input?.workflow_id;
    if (!workflowId) {
      return res.status(400).json({ message: 'workflow_id is required' });
    }

    const executor = createExecutorFromEnv();
    const result = await executor.triggerManualRun({
      userId,
      workflowId,
      input: body.input?.input,
    });

    return res.status(200).json(result);
  } catch (error) {
    return handleError(res, error);
  }
}

function handleError(res: ResponseLike, error: unknown) {
  if (error instanceof AppError) {
    logger.warn('unauthorized_access', {
      code: error.code,
      message: error.message,
    });
    return res.status(error.statusCode).json({
      message: error.message,
      extensions: { code: error.code },
    });
  }
  logger.error('trigger_workflow_unhandled', {
    message: error instanceof Error ? error.message : 'unknown',
  });
  return res.status(500).json({ message: 'Internal server error' });
}
