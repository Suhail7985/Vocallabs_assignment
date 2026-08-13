import {
  AppError,
  createExecutorFromEnv,
  extractUserIdFromHeaders,
} from '@vocallabs/workflow-engine';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * Hasura Action handler: triggerWorkflowRun
 * Also callable directly with Authorization bearer token for local testing.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      input?: { workflow_id?: string; input?: Record<string, unknown> };
      session_variables?: Record<string, string>;
      workflow_id?: string;
      run_input?: Record<string, unknown>;
    };

    const headerMap: Record<string, string | undefined> = {};
    req.headers.forEach((value, key) => {
      headerMap[key] = value;
    });

    const userId = extractUserIdFromHeaders({
      ...headerMap,
      'x-hasura-user-id':
        body.session_variables?.['x-hasura-user-id'] ||
        headerMap['x-hasura-user-id'],
    });

    const workflowId = body.input?.workflow_id || body.workflow_id;
    if (!workflowId) {
      return NextResponse.json(
        { message: 'workflow_id is required' },
        { status: 400 }
      );
    }

    const runInput =
      body.input?.input ?? body.run_input ?? undefined;

    const executor = createExecutorFromEnv();
    const result = await executor.triggerManualRun({
      userId,
      workflowId,
      input: runInput,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { message: error.message, extensions: { code: error.code } },
        { status: error.statusCode }
      );
    }
    console.error('triggerWorkflowRun failed', error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}
