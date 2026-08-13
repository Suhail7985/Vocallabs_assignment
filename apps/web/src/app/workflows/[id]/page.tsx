'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@apollo/client';
import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { GET_WORKFLOW } from '@/graphql/queries';
import {
  DELETE_STEP,
  DELETE_TRIGGER,
  INSERT_STEP,
  INSERT_TRIGGER,
  UPDATE_STEP,
  UPDATE_TRIGGER,
  UPDATE_WORKFLOW,
} from '@/graphql/mutations';
import { triggerWorkflowRunApi } from '@/lib/actions-client';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  STEP_TYPE_LABELS,
  canCreateRestricted,
  canRun,
  type StepType,
  type TriggerType,
} from '@/lib/types';
import { StepEditor } from '@/components/workflow/step-editor';
import { TriggerEditor } from '@/components/workflow/trigger-editor';

export default function WorkflowDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { push } = useToast();
  const { role, currentOrg, refresh } = useOrg();
  const workflowId = params.id;

  const { data, loading, refetch } = useQuery(GET_WORKFLOW, {
    variables: { id: workflowId },
  });

  const [updateWorkflow] = useMutation(UPDATE_WORKFLOW);
  const [insertStep] = useMutation(INSERT_STEP);
  const [updateStep] = useMutation(UPDATE_STEP);
  const [deleteStep] = useMutation(DELETE_STEP);
  const [insertTrigger] = useMutation(INSERT_TRIGGER);
  const [updateTrigger] = useMutation(UPDATE_TRIGGER);
  const [deleteTrigger] = useMutation(DELETE_TRIGGER);
  const [running, setRunning] = useState(false);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);

  const workflow = data?.workflows_by_pk;
  const steps = useMemo(
    () => [...(workflow?.workflow_steps ?? [])].sort(
      (a: { position: number }, b: { position: number }) => a.position - b.position
    ),
    [workflow]
  );

  const usage = currentOrg?.organization.usage_this_month;
  const quotaUsed = usage?.quota_used ?? currentOrg?.organization.quota_used ?? 0;
  const quotaLimit = usage?.quota_limit ?? currentOrg?.organization.quota_limit ?? 0;
  const quotaExhausted = quotaLimit > 0 && quotaUsed >= quotaLimit;

  if (loading) {
    return (
      <AppShell>
        <p className="text-sm text-slate-500">Loading workflow…</p>
      </AppShell>
    );
  }

  if (!workflow) {
    return (
      <AppShell>
        <div className="panel p-6">
          <h1 className="font-display text-xl font-semibold">Workflow not found</h1>
          <p className="text-sm text-slate-600 mt-2">
            This workflow is not visible to your organization (cross-org isolation).
          </p>
          <Link href="/workflows" className="text-teal-700 text-sm mt-4 inline-block">
            Back to workflows
          </Link>
        </div>
      </AppShell>
    );
  }

  async function onRun() {
    setRunning(true);
    try {
      const result = await triggerWorkflowRunApi(workflowId, {
        text: 'Launch announcement draft for Q3 product release.',
      });
      const runId = result.run_id;
      push('Workflow run started', 'success');
      refresh();
      if (runId) router.push(`/runs/${runId}`);
    } catch (error) {
      push(error instanceof Error ? error.message : 'Failed to trigger run', 'error');
    } finally {
      setRunning(false);
    }
  }

  async function onAddStep(type: StepType) {
    if (
      (type === 'db_write' || type === 'notify') &&
      !canCreateRestricted(role)
    ) {
      push('You do not have permission to create this step type.', 'error');
      return;
    }
    try {
      await insertStep({
        variables: {
          workflowId,
          position: steps.length,
          name: STEP_TYPE_LABELS[type],
          type,
          config: defaultConfig(type),
        },
      });
      await refetch();
      push('Step added', 'success');
    } catch (error) {
      push(error instanceof Error ? error.message : 'Failed to add step', 'error');
    }
  }

  async function onMove(stepId: string, direction: -1 | 1) {
    const index = steps.findIndex((s: { id: string }) => s.id === stepId);
    const swapWith = index + direction;
    if (index < 0 || swapWith < 0 || swapWith >= steps.length) return;
    const a = steps[index];
    const b = steps[swapWith];
    try {
      await updateStep({
        variables: {
          id: a.id,
          name: a.name,
          type: a.type,
          position: b.position,
          config: a.config,
        },
      });
      await updateStep({
        variables: {
          id: b.id,
          name: b.name,
          type: b.type,
          position: a.position,
          config: b.config,
        },
      });
      await refetch();
    } catch (error) {
      push(error instanceof Error ? error.message : 'Reorder failed', 'error');
    }
  }

  const availableStepTypes = (
    [
      'llm_call',
      'http_request',
      'conditional_branch',
      'approval_gate',
      'db_write',
      'notify',
    ] as StepType[]
  ).filter((t) => canCreateRestricted(role) || (t !== 'db_write' && t !== 'notify'));

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500 mb-1">
              Workflow
            </p>
            <h1 className="font-display text-2xl font-semibold">{workflow.name}</h1>
            <p className="text-sm text-slate-600 mt-1">{workflow.description}</p>
            <div className="mt-3 flex gap-2">
              <StatusBadge status={workflow.status} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canRun(role) && (
              <>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const next =
                      workflow.status === 'active' ? 'draft' : 'active';
                    await updateWorkflow({
                      variables: {
                        id: workflowId,
                        name: workflow.name,
                        description: workflow.description,
                        status: next,
                      },
                    });
                    await refetch();
                  }}
                >
                  Mark {workflow.status === 'active' ? 'draft' : 'active'}
                </Button>
                <Button
                  onClick={onRun}
                  disabled={
                    running ||
                    workflow.status !== 'active' ||
                    quotaExhausted ||
                    steps.length === 0
                  }
                >
                  {running ? 'Starting…' : quotaExhausted ? 'Quota exhausted' : 'Run Workflow'}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6">
          <section className="panel p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-semibold text-lg">Steps</h2>
              {canRun(role) && (
                <select
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                  defaultValue=""
                  onChange={(e) => {
                    const value = e.target.value as StepType;
                    e.target.value = '';
                    if (value) void onAddStep(value);
                  }}
                >
                  <option value="" disabled>
                    Add step…
                  </option>
                  {availableStepTypes.map((t) => (
                    <option key={t} value={t}>
                      {STEP_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="step-rail space-y-3">
              {steps.map((step: {
                id: string;
                name: string;
                type: StepType;
                position: number;
                config: Record<string, unknown>;
              }, idx: number) => (
                <div key={step.id} className="relative pl-12">
                  <div className="absolute left-2 top-3 h-6 w-6 rounded-full bg-teal-700 text-white text-xs grid place-items-center z-10">
                    {idx + 1}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white/90 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{step.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {STEP_TYPE_LABELS[step.type]}
                        </p>
                      </div>
                      {canRun(role) && (
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => onMove(step.id, -1)}>
                            ↑
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => onMove(step.id, 1)}>
                            ↓
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setEditingStepId(
                                editingStepId === step.id ? null : step.id
                              )
                            }
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={async () => {
                              if (!confirm('Delete this step?')) return;
                              try {
                                await deleteStep({ variables: { id: step.id } });
                                await refetch();
                              } catch (error) {
                                push(
                                  error instanceof Error
                                    ? error.message
                                    : 'Delete failed',
                                  'error'
                                );
                              }
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      )}
                    </div>
                    {editingStepId === step.id && (
                      <StepEditor
                        step={step}
                        onSave={async (next) => {
                          try {
                            await updateStep({
                              variables: {
                                id: step.id,
                                name: next.name,
                                type: next.type,
                                position: step.position,
                                config: next.config,
                              },
                            });
                            setEditingStepId(null);
                            await refetch();
                            push('Step saved', 'success');
                          } catch (error) {
                            push(
                              error instanceof Error
                                ? error.message
                                : 'Save failed',
                              'error'
                            );
                          }
                        }}
                      />
                    )}
                  </div>
                </div>
              ))}
              {steps.length === 0 && (
                <p className="text-sm text-slate-500 pl-12">No steps yet.</p>
              )}
            </div>
          </section>

          <section className="space-y-6">
            <div className="panel p-5">
              <h2 className="font-display font-semibold text-lg mb-3">Triggers</h2>
              <TriggerEditor
                workflowId={workflowId}
                triggers={workflow.workflow_triggers || []}
                role={role}
                onInsert={async (vars) => {
                  await insertTrigger({ variables: vars });
                  await refetch();
                }}
                onUpdate={async (vars) => {
                  await updateTrigger({ variables: vars });
                  await refetch();
                }}
                onDelete={async (id) => {
                  await deleteTrigger({ variables: { id } });
                  await refetch();
                }}
              />
            </div>

            <div className="panel p-5">
              <h2 className="font-display font-semibold text-lg mb-3">Recent runs</h2>
              <ul className="space-y-2">
                {(workflow.workflow_runs || []).map(
                  (run: {
                    id: string;
                    status: string;
                    trigger_type: TriggerType;
                    created_at: string;
                  }) => (
                    <li key={run.id}>
                      <Link
                        href={`/runs/${run.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50"
                      >
                        <span className="text-sm text-slate-700">
                          {run.trigger_type} ·{' '}
                          {new Date(run.created_at).toLocaleString()}
                        </span>
                        <StatusBadge status={run.status} />
                      </Link>
                    </li>
                  )
                )}
                {(workflow.workflow_runs || []).length === 0 && (
                  <p className="text-sm text-slate-500">No runs yet.</p>
                )}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

function defaultConfig(type: StepType): Record<string, unknown> {
  switch (type) {
    case 'llm_call':
      return {
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        system_prompt: 'You are a helpful assistant.',
        prompt: '{{input.text}}',
        temperature: 0.2,
      };
    case 'http_request':
      return {
        method: 'GET',
        url: 'https://httpbin.org/get',
        headers: {},
        body: {},
      };
    case 'conditional_branch':
      return {
        operator: 'contains',
        value: 'APPROVED',
        on_true: 'next',
        on_false: 'skip',
      };
    case 'approval_gate':
      return { message: 'Approval required.' };
    case 'db_write':
      return {
        operation: 'insert_execution_result',
        data: { note: '{{previous.output}}' },
      };
    case 'notify':
      return {
        channel: 'slack',
        message: 'Workflow update: {{previous.output}}',
      };
    default:
      return {};
  }
}
