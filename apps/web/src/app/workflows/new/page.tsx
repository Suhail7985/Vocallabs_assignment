'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@apollo/client';
import { AppShell } from '@/components/app-shell';
import { useOrg } from '@/lib/org-context';
import { CREATE_WORKFLOW, INSERT_STEP, INSERT_TRIGGER } from '@/graphql/mutations';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { canRun } from '@/lib/types';

const DEMO_STEPS = [
  {
    name: 'Classify Content',
    type: 'llm_call',
    config: {
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      system_prompt:
        'You are a content classifier. Reply with exactly APPROVED or REJECTED and a short reason.',
      prompt: 'Classify this content for publication readiness: {{input.text}}',
      temperature: 0.2,
    },
  },
  {
    name: 'Enrich via HTTP',
    type: 'http_request',
    config: {
      method: 'GET',
      url: 'https://httpbin.org/get?source=vocallabs-demo',
      headers: { Accept: 'application/json' },
      body: {},
    },
  },
  {
    name: 'Check Approval Keyword',
    type: 'conditional_branch',
    config: {
      operator: 'contains',
      value: 'APPROVED',
      on_true: 'next',
      on_false: 'skip',
    },
  },
  {
    name: 'Human Approval',
    type: 'approval_gate',
    config: { message: 'Please approve publishing this classified content.' },
  },
  {
    name: 'Persist Result',
    type: 'db_write',
    config: {
      operation: 'insert_execution_result',
      data: { source: 'ai_content_analyzer', summary: '{{previous.output}}' },
    },
  },
];

export default function NewWorkflowPage() {
  const router = useRouter();
  const { push } = useToast();
  const { currentOrg, role } = useOrg();
  const [name, setName] = useState('AI Content Analyzer');
  const [description, setDescription] = useState(
    'LLM → HTTP → Conditional → Approval → DB Write'
  );
  const [seedDemo, setSeedDemo] = useState(true);
  const [busy, setBusy] = useState(false);

  const [createWorkflow] = useMutation(CREATE_WORKFLOW);
  const [insertStep] = useMutation(INSERT_STEP);
  const [insertTrigger] = useMutation(INSERT_TRIGGER);

  if (!canRun(role)) {
    return (
      <AppShell>
        <div className="panel p-6 text-slate-600">
          Viewers cannot create workflows.
        </div>
      </AppShell>
    );
  }

  async function onCreate() {
    if (!currentOrg) return;
    setBusy(true);
    try {
      if (seedDemo && role !== 'owner') {
        push(
          'Demo template includes db_write (owner-only). Sign in as owner or disable the template.',
          'error'
        );
        setBusy(false);
        return;
      }

      const result = await createWorkflow({
        variables: {
          orgId: currentOrg.org_id,
          name,
          description,
          status: 'active',
        },
      });
      const workflowId = result.data?.insert_workflows_one?.id as string;

      if (seedDemo) {
        for (let i = 0; i < DEMO_STEPS.length; i += 1) {
          const step = DEMO_STEPS[i];
          await insertStep({
            variables: {
              workflowId,
              position: i,
              name: step.name,
              type: step.type,
              config: step.config,
            },
          });
        }
        await insertTrigger({
          variables: {
            workflowId,
            type: 'manual',
            config: {},
            enabled: true,
          },
        });
        if (role === 'owner') {
          await insertTrigger({
            variables: {
              workflowId,
              type: 'webhook',
              config: {
                secret: `whsec_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
                path_token: 'demo',
              },
              enabled: true,
            },
          });
        }
      }

      push('Workflow created', 'success');
      router.push(`/workflows/${workflowId}`);
    } catch (error) {
      push(
        error instanceof Error ? error.message : 'Failed to create workflow',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="max-w-xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold">Create workflow</h1>
          <p className="text-sm text-slate-600 mt-1">
            New workflows are scoped to your current organization.
          </p>
        </div>
        <div className="panel p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name</label>
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 min-h-24"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={seedDemo}
              onChange={(e) => setSeedDemo(e.target.checked)}
            />
            Seed required demo steps (LLM → HTTP → Conditional → Approval → DB Write)
          </label>
          <Button onClick={onCreate} disabled={busy || !name.trim()}>
            {busy ? 'Creating…' : 'Create'}
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
