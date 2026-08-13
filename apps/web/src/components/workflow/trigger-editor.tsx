'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import {
  canCreateRestricted,
  canRun,
  type Role,
  type TriggerType,
} from '@/lib/types';

interface TriggerRow {
  id: string;
  type: TriggerType;
  enabled: boolean;
  config: Record<string, unknown>;
}

interface TriggerEditorProps {
  workflowId: string;
  triggers: TriggerRow[];
  role: Role | null;
  onInsert: (vars: {
    workflowId: string;
    type: string;
    config: Record<string, unknown>;
    enabled: boolean;
  }) => Promise<void>;
  onUpdate: (vars: {
    id: string;
    type: string;
    config: Record<string, unknown>;
    enabled: boolean;
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function TriggerEditor({
  workflowId,
  triggers,
  role,
  onInsert,
  onUpdate,
  onDelete,
}: TriggerEditorProps) {
  const { push } = useToast();
  const functionsBase =
    process.env.NEXT_PUBLIC_NHOST_FUNCTIONS_URL ||
    'http://localhost:1337/v1/functions';

  const [busy, setBusy] = useState(false);

  async function addTrigger(type: TriggerType) {
    if (!canRun(role)) return;
    if (type === 'webhook' && !canCreateRestricted(role)) {
      push('You do not have permission to create webhook triggers.', 'error');
      return;
    }
    setBusy(true);
    try {
      const config =
        type === 'webhook'
          ? {
              secret: `whsec_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
              path_token: 'demo',
            }
          : {};
      await onInsert({ workflowId, type, config, enabled: true });
      push('Trigger added', 'success');
    } catch (error) {
      push(error instanceof Error ? error.message : 'Failed to add trigger', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {triggers.map((trigger) => {
        const secret = String((trigger.config as { secret?: string }).secret || '');
        return (
          <div
            key={trigger.id}
            className="rounded-lg border border-slate-200 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm">{trigger.type}</span>
                <StatusBadge status={trigger.enabled ? 'active' : 'draft'} />
              </div>
              {canRun(role) && (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await onUpdate({
                        id: trigger.id,
                        type: trigger.type,
                        config: trigger.config,
                        enabled: !trigger.enabled,
                      });
                    }}
                  >
                    {trigger.enabled ? 'Disable' : 'Enable'}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      if (!confirm('Delete trigger?')) return;
                      await onDelete(trigger.id);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              )}
            </div>
            {trigger.type === 'webhook' && (
              <div className="text-xs text-slate-600 space-y-1">
                <p>
                  Endpoint:{' '}
                  <code className="bg-slate-100 px-1 rounded break-all">
                    {functionsBase}/webhookTrigger
                  </code>
                </p>
                <p>
                  Header: <code>x-webhook-secret</code>
                </p>
                <p>
                  Body:{' '}
                  <code className="break-all">
                    {`{ "workflow_id": "${workflowId}", "secret": "${secret ? '••••' + secret.slice(-4) : 'n/a'}", "input": { "text": "..." } }`}
                  </code>
                </p>
                {canCreateRestricted(role) && secret && (
                  <p className="text-amber-800">
                    Secret (owner view): <code>{secret}</code>
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}

      {canRun(role) && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => addTrigger('manual')}
          >
            Add manual
          </Button>
          {canCreateRestricted(role) && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => addTrigger('webhook')}
            >
              Add webhook
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
