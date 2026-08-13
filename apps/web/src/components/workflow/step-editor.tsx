'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { StepType } from '@/lib/types';

interface StepEditorProps {
  step: {
    id: string;
    name: string;
    type: StepType;
    config: Record<string, unknown>;
  };
  onSave: (next: {
    name: string;
    type: StepType;
    config: Record<string, unknown>;
  }) => Promise<void>;
}

export function StepEditor({ step, onSave }: StepEditorProps) {
  const [name, setName] = useState(step.name);
  const [configText, setConfigText] = useState(
    JSON.stringify(step.config ?? {}, null, 2)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Name</label>
        <input
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <ConfigFields
        type={step.type}
        configText={configText}
        setConfigText={setConfigText}
      />
      {error && <p className="text-xs text-rose-700">{error}</p>}
      <Button
        size="sm"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          setError(null);
          try {
            const config = JSON.parse(configText) as Record<string, unknown>;
            await onSave({ name, type: step.type, config });
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Invalid JSON config');
          } finally {
            setSaving(false);
          }
        }}
      >
        {saving ? 'Saving…' : 'Save step'}
      </Button>
    </div>
  );
}

function ConfigFields({
  type,
  configText,
  setConfigText,
}: {
  type: StepType;
  configText: string;
  setConfigText: (v: string) => void;
}) {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(configText) as Record<string, unknown>;
  } catch {
    parsed = {};
  }

  function update(patch: Record<string, unknown>) {
    setConfigText(JSON.stringify({ ...parsed, ...patch }, null, 2));
  }

  if (type === 'llm_call') {
    return (
      <div className="grid gap-2">
        <Field
          label="Provider"
          value={String(parsed.provider ?? 'groq')}
          onChange={(v) => update({ provider: v })}
        />
        <Field
          label="Model"
          value={String(parsed.model ?? '')}
          onChange={(v) => update({ model: v })}
        />
        <Field
          label="System prompt"
          value={String(parsed.system_prompt ?? '')}
          onChange={(v) => update({ system_prompt: v })}
          multiline
        />
        <Field
          label="Prompt"
          value={String(parsed.prompt ?? '')}
          onChange={(v) => update({ prompt: v })}
          multiline
        />
        <Field
          label="Temperature"
          value={String(parsed.temperature ?? 0.2)}
          onChange={(v) => update({ temperature: Number(v) })}
        />
      </div>
    );
  }

  if (type === 'http_request') {
    return (
      <div className="grid gap-2">
        <label className="text-xs font-medium text-slate-600">
          Method
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={String(parsed.method ?? 'GET')}
            onChange={(e) => update({ method: e.target.value })}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
          </select>
        </label>
        <Field
          label="URL"
          value={String(parsed.url ?? '')}
          onChange={(v) => update({ url: v })}
        />
        <Field
          label="Headers (JSON)"
          value={JSON.stringify(parsed.headers ?? {}, null, 2)}
          onChange={(v) => {
            try {
              update({ headers: JSON.parse(v) });
            } catch {
              /* keep typing */
            }
          }}
          multiline
        />
        <Field
          label="Body (JSON)"
          value={JSON.stringify(parsed.body ?? {}, null, 2)}
          onChange={(v) => {
            try {
              update({ body: JSON.parse(v) });
            } catch {
              /* keep typing */
            }
          }}
          multiline
        />
      </div>
    );
  }

  if (type === 'conditional_branch') {
    return (
      <div className="grid gap-2">
        <label className="text-xs font-medium text-slate-600">
          Operator
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={String(parsed.operator ?? 'contains')}
            onChange={(e) => update({ operator: e.target.value })}
          >
            {[
              'equals',
              'not_equals',
              'contains',
              'not_contains',
              'greater_than',
              'less_than',
              'exists',
            ].map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Comparison value"
          value={String(parsed.value ?? '')}
          onChange={(v) => update({ value: v })}
        />
        <label className="text-xs font-medium text-slate-600">
          On true
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={String(parsed.on_true ?? 'next')}
            onChange={(e) => update({ on_true: e.target.value })}
          >
            <option value="next">next</option>
            <option value="skip">skip remaining</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          On false
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={String(parsed.on_false ?? 'skip')}
            onChange={(e) => update({ on_false: e.target.value })}
          >
            <option value="next">next</option>
            <option value="skip">skip remaining</option>
          </select>
        </label>
      </div>
    );
  }

  if (type === 'approval_gate') {
    return (
      <Field
        label="Approval message"
        value={String(parsed.message ?? '')}
        onChange={(v) => update({ message: v })}
        multiline
      />
    );
  }

  if (type === 'db_write') {
    return (
      <div className="grid gap-2">
        <label className="text-xs font-medium text-slate-600">
          Operation
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={String(parsed.operation ?? 'insert_execution_result')}
            onChange={(e) => update({ operation: e.target.value })}
          >
            <option value="insert_execution_result">insert_execution_result</option>
            <option value="upsert_analysis_result">upsert_analysis_result</option>
          </select>
        </label>
        <Field
          label="Data mapping (JSON)"
          value={JSON.stringify(parsed.data ?? {}, null, 2)}
          onChange={(v) => {
            try {
              update({ data: JSON.parse(v) });
            } catch {
              /* ignore */
            }
          }}
          multiline
        />
      </div>
    );
  }

  return (
    <Field
      label="Config JSON"
      value={configText}
      onChange={setConfigText}
      multiline
    />
  );
}

function Field({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  return (
    <label className="block text-xs font-medium text-slate-600">
      {label}
      {multiline ? (
        <textarea
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono min-h-20"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
