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
 * Hasura Action handler: approveStep
 */
export default async function handler(req: RequestLike, res: ResponseLike) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }

    const body = (req.body || {}) as {
      input?: { step_run_id?: string };
      session_variables?: Record<string, string>;
    };

    const headers = {
      ...req.headers,
      'x-hasura-user-id':
        body.session_variables?.['x-hasura-user-id'] ||
        req.headers['x-hasura-user-id'],
    };

    const userId = extractUserIdFromHeaders(headers);
    const stepRunId = body.input?.step_run_id;
    if (!stepRunId) {
      return res.status(400).json({ message: 'step_run_id is required' });
    }

    const executor = createExecutorFromEnv();
    const result = await executor.approveStep({ userId, stepRunId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof AppError) {
      logger.warn('approval_denied_or_failed', {
        code: error.code,
        message: error.message,
      });
      return res.status(error.statusCode).json({
        message: error.message,
        extensions: { code: error.code },
      });
    }
    logger.error('approve_step_unhandled', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return res.status(500).json({ message: 'Internal server error' });
  }
}
