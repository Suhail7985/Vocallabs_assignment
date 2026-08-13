import {
  AppError,
  createExecutorFromEnv,
  extractUserIdFromHeaders,
} from '@vocallabs/workflow-engine';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

/** Hasura Action handler: approveStep */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      input?: { step_run_id?: string };
      session_variables?: Record<string, string>;
      step_run_id?: string;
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

    const stepRunId = body.input?.step_run_id || body.step_run_id;
    if (!stepRunId) {
      return NextResponse.json(
        { message: 'step_run_id is required' },
        { status: 400 }
      );
    }

    const executor = createExecutorFromEnv();
    const result = await executor.approveStep({ userId, stepRunId });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { message: error.message, extensions: { code: error.code } },
        { status: error.statusCode }
      );
    }
    console.error('approveStep failed', error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}
