import { logger } from '@vocallabs/workflow-engine';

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
 * Hasura Event Trigger handler for notifications inserts.
 * Delivers to Slack webhook when SLACK_WEBHOOK_URL is configured.
 */
export default async function handler(req: RequestLike, res: ResponseLike) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }

    // Optional shared secret from Hasura event trigger
    const expected = process.env.NHOST_WEBHOOK_SECRET;
    if (expected) {
      const got =
        (req.headers['x-webhook-secret'] as string) ||
        (req.headers['X-Webhook-Secret'] as string);
      if (got !== expected) {
        return res.status(401).json({ message: 'Unauthorized event' });
      }
    }

    const body = (req.body || {}) as {
      event?: {
        data?: {
          new?: {
            id: string;
            message: string;
            channel: string;
            org_id: string;
          };
        };
      };
    };

    const notification = body.event?.data?.new;
    if (!notification) {
      return res.status(400).json({ message: 'Invalid event payload' });
    }

    const slackUrl = process.env.SLACK_WEBHOOK_URL;
    let deliveryError: string | null = null;
    let status: 'sent' | 'failed' = 'sent';

    if (notification.channel === 'slack' && slackUrl) {
      try {
        const response = await fetch(slackUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            text: notification.message,
          }),
        });
        if (!response.ok) {
          status = 'failed';
          deliveryError = `Slack responded ${response.status}`;
        }
      } catch (error) {
        status = 'failed';
        deliveryError = error instanceof Error ? error.message : 'Slack delivery failed';
      }
    } else {
      // log channel or missing slack URL — mark sent after structured log
      logger.info('notification_delivered_log', {
        notificationId: notification.id,
        orgId: notification.org_id,
        message: notification.message,
      });
    }

    const endpoint =
      process.env.HASURA_GRAPHQL_ENDPOINT || 'http://localhost:1337/v1/graphql';
    const adminSecret =
      process.env.HASURA_GRAPHQL_ADMIN_SECRET ||
      process.env.NHOST_ADMIN_SECRET ||
      '';

    if (adminSecret) {
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hasura-admin-secret': adminSecret,
        },
        body: JSON.stringify({
          query: `mutation UpdateNotification($id: uuid!, $status: String!, $error: String) {
            update_notifications_by_pk(
              pk_columns: { id: $id },
              _set: { status: $status, delivery_error: $error }
            ) { id }
          }`,
          variables: {
            id: notification.id,
            status,
            error: deliveryError,
          },
        }),
      });
    }

    return res.status(200).json({ ok: true, status });
  } catch (error) {
    logger.error('notify_handler_failed', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return res.status(500).json({ message: 'Internal server error' });
  }
}
