import { AppError } from '../types';
import { notifyConfigSchema } from '../validation/schemas';
import { renderTemplate } from '../utils';
import type { HasuraAdminClient } from '../hasura';

/**
 * Notify inserts a notifications row. Delivery is handled by a Hasura Event Trigger
 * (see nhost/metadata/databases/default/tables/public_notifications.yaml).
 */
export async function executeNotify(
  client: HasuraAdminClient,
  args: {
    orgId: string;
    workflowRunId: string;
    stepRunId: string;
    configRaw: Record<string, unknown>;
    context: Record<string, unknown>;
  }
): Promise<{ notificationId: string; message: string; channel: string }> {
  const parsed = notifyConfigSchema.safeParse(args.configRaw);
  if (!parsed.success) {
    throw new AppError('Invalid notify configuration.', 'INVALID_NOTIFY_CONFIG');
  }

  const message = renderTemplate(parsed.data.message, args.context);

  const data = await client.request<{
    insert_notifications_one: { id: string };
  }>(
    `mutation InsertNotification(
      $orgId: uuid!,
      $runId: uuid!,
      $stepRunId: uuid!,
      $channel: String!,
      $message: String!
    ) {
      insert_notifications_one(object: {
        org_id: $orgId,
        workflow_run_id: $runId,
        step_run_id: $stepRunId,
        channel: $channel,
        message: $message,
        status: "pending"
      }) {
        id
      }
    }`,
    {
      orgId: args.orgId,
      runId: args.workflowRunId,
      stepRunId: args.stepRunId,
      channel: parsed.data.channel,
      message,
    }
  );

  return {
    notificationId: data.insert_notifications_one.id,
    message,
    channel: parsed.data.channel,
  };
}
