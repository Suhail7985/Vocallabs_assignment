'use client';

import { nhost } from '@/lib/nhost';

async function authHeaders(): Promise<HeadersInit> {
  const token = nhost.auth.getAccessToken();
  const user = nhost.auth.getUser();
  return {
    'content-type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(user?.id ? { 'x-hasura-user-id': user.id } : {}),
  };
}

/**
 * Calls the Action handlers hosted on this Next.js app.
 * Same handlers are also registered as Hasura Actions for cloud deployment.
 */
export async function triggerWorkflowRunApi(
  workflowId: string,
  input?: Record<string, unknown>
): Promise<{ run_id: string; status: string }> {
  const res = await fetch('/api/actions/triggerWorkflowRun', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({
      input: { workflow_id: workflowId, input },
      session_variables: {
        'x-hasura-user-id': nhost.auth.getUser()?.id || '',
      },
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || 'Failed to trigger workflow');
  }
  return json;
}

export async function approveStepApi(
  stepRunId: string
): Promise<{ run_id: string; status: string }> {
  const res = await fetch('/api/actions/approveStep', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({
      input: { step_run_id: stepRunId },
      session_variables: {
        'x-hasura-user-id': nhost.auth.getUser()?.id || '',
      },
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || 'Failed to approve step');
  }
  return json;
}
