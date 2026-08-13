import {
  AppError,
  createExecutorFromEnv,
  HasuraAdminClient,
} from '@vocallabs/workflow-engine';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

/** Hasura Action / inbound webhook: webhookTrigger */
export async function POST(req: NextRequest) {
  const endpoint =
    process.env.HASURA_GRAPHQL_ENDPOINT ||
    process.env.NEXT_PUBLIC_NHOST_GRAPHQL_URL ||
    '';
  const adminSecret = process.env.HASURA_GRAPHQL_ADMIN_SECRET || '';
  const client = new HasuraAdminClient({ endpoint, adminSecret });

  let workflowId: string | undefined;

  try {
    const body = (await req.json()) as {
      input?: {
        workflow_id?: string;
        secret?: string;
        input?: Record<string, unknown>;
      };
      workflow_id?: string;
      secret?: string;
      run_input?: Record<string, unknown>;
    };

    workflowId =
      body.input?.workflow_id ||
      body.workflow_id ||
      req.nextUrl.searchParams.get('workflow_id') ||
      undefined;

    const secret =
      body.input?.secret ||
      body.secret ||
      req.headers.get('x-webhook-secret') ||
      undefined;

    if (!workflowId || !secret) {
      return NextResponse.json(
        { message: 'workflow_id and secret are required' },
        { status: 400 }
      );
    }

    const runInput = body.input?.input ?? body.run_input ?? undefined;

    const executor = createExecutorFromEnv();
    const result = await executor.triggerWebhookRun({
      workflowId,
      secret,
      input: runInput,
    });

    if (adminSecret) {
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
    }

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof AppError ? error.message : 'Webhook failed';
    const status = error instanceof AppError ? error.statusCode : 500;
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
      // ignore
    }
    return NextResponse.json(
      {
        message,
        extensions: error instanceof AppError ? { code: error.code } : undefined,
      },
      { status }
    );
  }
}
