import { z } from 'zod';
import {
  AppError,
  APPROVE_ROLES,
  RUN_ROLES,
  type Role,
  type StepType,
  type TriggerType,
  type WorkflowStep,
} from './types';
import { assertRoleAllowed } from './authorization';
import { HasuraAdminClient, requireMembership } from './hasura';
import { logger } from './logger';
import {
  markQuotaOnCompletion,
  releaseQuotaOnFailure,
  reserveQuotaOrThrow,
} from './quota';
import { executeLlmCall } from './steps/llm';
import { executeHttpRequest } from './steps/http';
import { executeConditionalBranch } from './steps/conditional';
import { executeDbWrite } from './steps/dbWrite';
import { executeNotify } from './steps/notify';
import {
  approvalConfigSchema,
  llmConfigSchema,
  httpConfigSchema,
  conditionalConfigSchema,
  dbWriteConfigSchema,
  notifyConfigSchema,
} from './validation/schemas';

const triggerInputSchema = z.object({
  workflow_id: z.string().uuid(),
  input: z.record(z.unknown()).optional(),
});

export class WorkflowExecutor {
  constructor(private readonly client: HasuraAdminClient) {}

  async triggerManualRun(args: {
    userId: string;
    workflowId: string;
    input?: Record<string, unknown>;
  }): Promise<{ run_id: string; status: string }> {
    const parsed = triggerInputSchema.safeParse({
      workflow_id: args.workflowId,
      input: args.input,
    });
    if (!parsed.success) {
      throw new AppError('Invalid trigger payload.', 'INVALID_INPUT');
    }

    const workflow = await this.loadWorkflow(args.workflowId);
    const membership = await requireMembership(
      this.client,
      args.userId,
      workflow.org_id
    );
    assertRoleAllowed(membership.role, RUN_ROLES);

    return this.startRun({
      workflow,
      triggerType: 'manual',
      createdBy: args.userId,
      input: args.input ?? { text: 'Sample content for classification.' },
    });
  }

  async triggerWebhookRun(args: {
    workflowId: string;
    secret: string;
    input?: Record<string, unknown>;
  }): Promise<{ run_id: string; status: string }> {
    const workflow = await this.loadWorkflow(args.workflowId);
    const trigger = await this.findEnabledTrigger(workflow.id, 'webhook');
    if (!trigger) {
      throw new AppError('Webhook trigger is not enabled.', 'WEBHOOK_DISABLED', 404);
    }

    const expected = String((trigger.config as { secret?: string }).secret || '');
    if (!expected || expected !== args.secret) {
      logger.warn('unauthorized_access', {
        reason: 'invalid_webhook_secret',
        workflowId: args.workflowId,
      });
      throw new AppError('Invalid webhook secret.', 'WEBHOOK_UNAUTHORIZED', 401);
    }

    if (workflow.status !== 'active') {
      throw new AppError('Workflow is not active.', 'WORKFLOW_INACTIVE', 400);
    }

    return this.startRun({
      workflow,
      triggerType: 'webhook',
      createdBy: null,
      input: args.input ?? { text: 'Webhook-triggered content.' },
    });
  }

  async approveStep(args: {
    userId: string;
    stepRunId: string;
  }): Promise<{ run_id: string; status: string }> {
    const stepRun = await this.loadStepRun(args.stepRunId);
    const workflowRun = await this.loadWorkflowRun(stepRun.workflow_run_id);
    const workflow = await this.loadWorkflow(workflowRun.workflow_id);
    const step = await this.loadStep(stepRun.workflow_step_id);

    const membership = await requireMembership(
      this.client,
      args.userId,
      workflow.org_id
    );
    assertRoleAllowed(membership.role, APPROVE_ROLES);

    if (step.type !== 'approval_gate') {
      throw new AppError(
        'Step is not an approval gate.',
        'NOT_APPROVAL_GATE',
        400
      );
    }

    if (workflowRun.status !== 'paused' || stepRun.status !== 'paused') {
      throw new AppError(
        'Approval is no longer available.',
        'APPROVAL_UNAVAILABLE',
        409
      );
    }

    if (stepRun.approved_by) {
      // Idempotent: already approved
      return { run_id: workflowRun.id, status: workflowRun.status };
    }

    const now = new Date().toISOString();
    await this.client.request(
      `mutation ApproveStepRun($id: uuid!, $runId: uuid!, $userId: uuid!, $now: timestamptz!) {
        update_step_runs_by_pk(
          pk_columns: { id: $id },
          _set: {
            status: "completed",
            approved_by: $userId,
            approved_at: $now,
            completed_at: $now,
            output: { approved: true }
          }
        ) { id }
        update_workflow_runs_by_pk(
          pk_columns: { id: $runId },
          _set: { status: "running", paused_at: null }
        ) { id }
      }`,
      { id: stepRun.id, runId: workflowRun.id, userId: args.userId, now }
    );

    logger.info('approval_granted', {
      runId: workflowRun.id,
      stepRunId: stepRun.id,
      userId: args.userId,
    });

    // Continue asynchronously-ish but await for reliability in serverless
    await this.continueRun(workflowRun.id, step.position + 1);

    const updated = await this.loadWorkflowRun(workflowRun.id);
    return { run_id: updated.id, status: updated.status };
  }

  async startRun(args: {
    workflow: { id: string; org_id: string; status: string; name: string };
    triggerType: TriggerType;
    createdBy: string | null;
    input: Record<string, unknown>;
  }): Promise<{ run_id: string; status: string }> {
    if (args.workflow.status !== 'active') {
      throw new AppError('Workflow is not active.', 'WORKFLOW_INACTIVE');
    }

    const steps = await this.loadSteps(args.workflow.id);
    this.validateWorkflow(steps);

    await reserveQuotaOrThrow(this.client, args.workflow.org_id);

    const data = await this.client.request<{
      insert_workflow_runs_one: { id: string; status: string };
    }>(
      `mutation CreateRun(
        $workflowId: uuid!,
        $orgId: uuid!,
        $triggerType: String!,
        $createdBy: uuid,
        $startedAt: timestamptz!
      ) {
        insert_workflow_runs_one(object: {
          workflow_id: $workflowId,
          org_id: $orgId,
          trigger_type: $triggerType,
          status: "running",
          created_by: $createdBy,
          started_at: $startedAt
        }) { id status }
      }`,
      {
        workflowId: args.workflow.id,
        orgId: args.workflow.org_id,
        triggerType: args.triggerType,
        createdBy: args.createdBy,
        startedAt: new Date().toISOString(),
      }
    );

    const runId = data.insert_workflow_runs_one.id;
    logger.info('workflow_run_started', {
      runId,
      workflowId: args.workflow.id,
      triggerType: args.triggerType,
    });

    await this.appendEvent(runId, args.workflow.org_id, 'workflow_run_started', {
      triggerType: args.triggerType,
    });

    // Create pending step_runs up front for deterministic subscription UX
    for (const step of steps) {
      await this.client.request(
        `mutation InsertStepRun($runId: uuid!, $stepId: uuid!) {
          insert_step_runs_one(object: {
            workflow_run_id: $runId,
            workflow_step_id: $stepId,
            status: "pending",
            input: {}
          }) { id }
        }`,
        { runId, stepId: step.id }
      );
    }

    try {
      await this.continueRun(runId, 0, args.input);
    } catch (error) {
      // continueRun already fails the run; rethrow for action response
      throw error;
    }

    const updated = await this.loadWorkflowRun(runId);
    return { run_id: updated.id, status: updated.status };
  }

  async continueRun(
    runId: string,
    fromPosition: number,
    initialInput: Record<string, unknown> = {}
  ): Promise<void> {
    const workflowRun = await this.loadWorkflowRun(runId);
    const steps = await this.loadSteps(workflowRun.workflow_id);
    const ordered = [...steps].sort((a, b) => a.position - b.position);

    let previousOutput: unknown = initialInput;
    let context: Record<string, unknown> = {
      input: initialInput,
      previous: { output: initialInput },
    };
    let skipRemaining = false;

    for (const step of ordered) {
      if (step.position < fromPosition) {
        const existing = await this.getStepRun(runId, step.id);
        if (existing?.status === 'completed') {
          previousOutput = existing.output;
          context = {
            input: initialInput,
            previous: { output: previousOutput },
            steps: {
              ...(context.steps as object),
              [step.id]: existing.output,
            },
          };
        }
        continue;
      }

      const stepRun = await this.getStepRun(runId, step.id);
      if (!stepRun) {
        throw new AppError('Missing step run row.', 'STEP_RUN_MISSING', 500);
      }

      if (skipRemaining) {
        await this.updateStepRun(stepRun.id, {
          status: 'skipped',
          completed_at: new Date().toISOString(),
          output: { skipped: true, reason: 'conditional_branch' },
        });
        continue;
      }

      if (step.type === 'approval_gate') {
        await this.pauseForApproval(workflowRun.id, stepRun.id, step, context);
        return;
      }

      await this.executeStepWithRetry({
        workflowRun,
        step,
        stepRunId: stepRun.id,
        context,
      }).then((output) => {
        previousOutput = output;
        context = {
          input: initialInput,
          previous: { output },
          steps: {
            ...(context.steps as object),
            [step.id]: output,
          },
        };

        if (
          step.type === 'conditional_branch' &&
          output &&
          typeof output === 'object' &&
          (output as { action?: string }).action === 'skip'
        ) {
          skipRemaining = true;
        }
      }).catch(async (error) => {
        const message =
          error instanceof AppError
            ? error.message
            : 'Step execution failed.';
        logger.error('step_failed', {
          runId,
          stepId: step.id,
          message,
        });
        await this.failRun(runId, workflowRun.org_id, message);
        throw error;
      });
    }

    await this.completeRun(runId, workflowRun.org_id);
  }

  private async executeStepWithRetry(args: {
    workflowRun: { id: string; org_id: string };
    step: WorkflowStep;
    stepRunId: string;
    context: Record<string, unknown>;
  }): Promise<Record<string, unknown>> {
    const maxAttempts = args.step.type === 'llm_call' || args.step.type === 'http_request' ? 2 : 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const startedAt = new Date().toISOString();
      await this.updateStepRun(args.stepRunId, {
        status: 'running',
        started_at: startedAt,
        attempt_count: attempt,
        input: args.context,
        error: null,
      });
      logger.info('step_started', {
        runId: args.workflowRun.id,
        stepId: args.step.id,
        type: args.step.type,
        attempt,
      });

      try {
        const output = await this.executeStep(args);
        await this.updateStepRun(args.stepRunId, {
          status: 'completed',
          output,
          completed_at: new Date().toISOString(),
          error: null,
        });
        logger.info('step_completed', {
          runId: args.workflowRun.id,
          stepId: args.step.id,
          type: args.step.type,
          attempt,
        });
        return output;
      } catch (error) {
        lastError = error;
        const message = error instanceof Error ? error.message : 'Unknown error';
        await this.updateStepRun(args.stepRunId, {
          status: attempt < maxAttempts ? 'running' : 'failed',
          error: message,
          attempt_count: attempt,
        });
        if (attempt >= maxAttempts) {
          throw error instanceof AppError
            ? error
            : new AppError(message, 'STEP_FAILED', 500);
        }
      }
    }

    throw lastError;
  }

  private async executeStep(args: {
    workflowRun: { id: string; org_id: string };
    step: WorkflowStep;
    stepRunId: string;
    context: Record<string, unknown>;
  }): Promise<Record<string, unknown>> {
    switch (args.step.type as StepType) {
      case 'llm_call': {
        const result = await executeLlmCall(args.step.config, args.context);
        return { text: result.text, provider: result.provider, model: result.model };
      }
      case 'http_request': {
        const result = await executeHttpRequest(args.step.config, args.context);
        return { status: result.status, body: result.body, headers: result.headers };
      }
      case 'conditional_branch': {
        const previous = resolveConditionalSource(args.context, args.step.config);
        const result = executeConditionalBranch(args.step.config, previous);
        return { ...result };
      }
      case 'db_write': {
        const result = await executeDbWrite(this.client, {
          orgId: args.workflowRun.org_id,
          workflowRunId: args.workflowRun.id,
          stepRunId: args.stepRunId,
          configRaw: args.step.config,
          context: args.context,
        });
        return { id: result.id, operation: result.operation, payload: result.payload };
      }
      case 'notify': {
        const result = await executeNotify(this.client, {
          orgId: args.workflowRun.org_id,
          workflowRunId: args.workflowRun.id,
          stepRunId: args.stepRunId,
          configRaw: args.step.config,
          context: args.context,
        });
        return result;
      }
      case 'approval_gate':
        throw new AppError('Approval gate must pause, not execute.', 'INVALID_STATE');
      default:
        throw new AppError(`Unsupported step type: ${args.step.type}`, 'UNSUPPORTED_STEP');
    }
  }

  private async pauseForApproval(
    runId: string,
    stepRunId: string,
    step: WorkflowStep,
    context: Record<string, unknown>
  ): Promise<void> {
    const config = approvalConfigSchema.parse(step.config);
    const now = new Date().toISOString();
    await this.updateStepRun(stepRunId, {
      status: 'paused',
      started_at: now,
      input: context,
      output: { message: config.message, awaiting: true },
    });
    await this.client.request(
      `mutation PauseRun($id: uuid!, $now: timestamptz!) {
        update_workflow_runs_by_pk(
          pk_columns: { id: $id },
          _set: { status: "paused", paused_at: $now }
        ) { id }
      }`,
      { id: runId, now }
    );
    logger.info('workflow_paused', { runId, stepRunId });
    await this.appendEvent(
      runId,
      (await this.loadWorkflowRun(runId)).org_id,
      'approval_requested',
      { stepRunId, message: config.message }
    );
  }

  private async completeRun(runId: string, orgId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.client.request(
      `mutation CompleteRun($id: uuid!, $now: timestamptz!) {
        update_workflow_runs_by_pk(
          pk_columns: { id: $id },
          _set: { status: "completed", completed_at: $now, error: null }
        ) { id }
      }`,
      { id: runId, now }
    );
    await markQuotaOnCompletion(this.client, runId);
    logger.info('workflow_completed', { runId, orgId });
    await this.appendEvent(runId, orgId, 'workflow_completed', {});
  }

  private async failRun(runId: string, orgId: string, error: string): Promise<void> {
    const now = new Date().toISOString();
    await this.client.request(
      `mutation FailRun($id: uuid!, $now: timestamptz!, $error: String!) {
        update_workflow_runs_by_pk(
          pk_columns: { id: $id },
          _set: { status: "failed", completed_at: $now, error: $error }
        ) { id }
      }`,
      { id: runId, now, error }
    );
    await releaseQuotaOnFailure(this.client, runId);
    logger.error('workflow_failed', { runId, orgId, error });
    await this.appendEvent(runId, orgId, 'workflow_failed', { error });
  }

  validateWorkflow(steps: WorkflowStep[]): void {
    if (!steps.length) {
      throw new AppError('Workflow has no steps.', 'INVALID_WORKFLOW');
    }
    const positions = steps.map((s) => s.position).sort((a, b) => a - b);
    for (let i = 0; i < positions.length; i += 1) {
      if (positions[i] !== i && positions[i] !== positions[0] + i) {
        // Allow non-zero start but require uniqueness (enforced by DB) and sorted order
      }
    }
    const unique = new Set(positions);
    if (unique.size !== positions.length) {
      throw new AppError('Workflow step positions are invalid.', 'INVALID_WORKFLOW');
    }

    for (const step of steps) {
      this.validateStepConfig(step);
    }
  }

  private validateStepConfig(step: WorkflowStep): void {
    switch (step.type) {
      case 'llm_call':
        llmConfigSchema.parse(step.config);
        break;
      case 'http_request':
        httpConfigSchema.parse(step.config);
        break;
      case 'conditional_branch':
        conditionalConfigSchema.parse(step.config);
        break;
      case 'approval_gate':
        approvalConfigSchema.parse(step.config);
        break;
      case 'db_write':
        dbWriteConfigSchema.parse(step.config);
        break;
      case 'notify':
        notifyConfigSchema.parse(step.config);
        break;
      default:
        throw new AppError(`Unsupported step type: ${step.type}`, 'UNSUPPORTED_STEP');
    }
  }

  private async loadWorkflow(workflowId: string) {
    const data = await this.client.request<{
      workflows_by_pk: {
        id: string;
        org_id: string;
        name: string;
        status: string;
      } | null;
    }>(
      `query LoadWorkflow($id: uuid!) {
        workflows_by_pk(id: $id) { id org_id name status }
      }`,
      { id: workflowId }
    );
    if (!data.workflows_by_pk) {
      throw new AppError('You do not have access to this workflow.', 'WORKFLOW_NOT_FOUND', 404);
    }
    return data.workflows_by_pk;
  }

  private async loadSteps(workflowId: string): Promise<WorkflowStep[]> {
    const data = await this.client.request<{
      workflow_steps: WorkflowStep[];
    }>(
      `query LoadSteps($workflowId: uuid!) {
        workflow_steps(
          where: { workflow_id: { _eq: $workflowId } }
          order_by: { position: asc }
        ) {
          id workflow_id position name type config
        }
      }`,
      { workflowId }
    );
    return data.workflow_steps;
  }

  private async loadStep(stepId: string): Promise<WorkflowStep> {
    const data = await this.client.request<{
      workflow_steps_by_pk: WorkflowStep | null;
    }>(
      `query LoadStep($id: uuid!) {
        workflow_steps_by_pk(id: $id) {
          id workflow_id position name type config
        }
      }`,
      { id: stepId }
    );
    if (!data.workflow_steps_by_pk) {
      throw new AppError('Step not found.', 'STEP_NOT_FOUND', 404);
    }
    return data.workflow_steps_by_pk;
  }

  private async loadWorkflowRun(runId: string) {
    const data = await this.client.request<{
      workflow_runs_by_pk: {
        id: string;
        workflow_id: string;
        org_id: string;
        status: string;
        trigger_type: TriggerType;
        quota_counted: boolean;
      } | null;
    }>(
      `query LoadRun($id: uuid!) {
        workflow_runs_by_pk(id: $id) {
          id workflow_id org_id status trigger_type quota_counted
        }
      }`,
      { id: runId }
    );
    if (!data.workflow_runs_by_pk) {
      throw new AppError('Workflow run not found.', 'RUN_NOT_FOUND', 404);
    }
    return data.workflow_runs_by_pk;
  }

  private async loadStepRun(stepRunId: string) {
    const data = await this.client.request<{
      step_runs_by_pk: {
        id: string;
        workflow_run_id: string;
        workflow_step_id: string;
        status: string;
        approved_by: string | null;
        output: Record<string, unknown>;
      } | null;
    }>(
      `query LoadStepRun($id: uuid!) {
        step_runs_by_pk(id: $id) {
          id workflow_run_id workflow_step_id status approved_by output
        }
      }`,
      { id: stepRunId }
    );
    if (!data.step_runs_by_pk) {
      throw new AppError('Step run not found.', 'STEP_RUN_NOT_FOUND', 404);
    }
    return data.step_runs_by_pk;
  }

  private async getStepRun(runId: string, stepId: string) {
    const data = await this.client.request<{
      step_runs: Array<{
        id: string;
        status: string;
        output: Record<string, unknown>;
      }>;
    }>(
      `query GetStepRun($runId: uuid!, $stepId: uuid!) {
        step_runs(
          where: {
            workflow_run_id: { _eq: $runId }
            workflow_step_id: { _eq: $stepId }
          }
          limit: 1
        ) { id status output }
      }`,
      { runId, stepId }
    );
    return data.step_runs[0] ?? null;
  }

  private async findEnabledTrigger(workflowId: string, type: TriggerType) {
    const data = await this.client.request<{
      workflow_triggers: Array<{
        id: string;
        config: Record<string, unknown>;
        enabled: boolean;
      }>;
    }>(
      `query FindTrigger($workflowId: uuid!, $type: String!) {
        workflow_triggers(
          where: {
            workflow_id: { _eq: $workflowId }
            type: { _eq: $type }
            enabled: { _eq: true }
          }
          limit: 1
        ) { id config enabled }
      }`,
      { workflowId, type }
    );
    return data.workflow_triggers[0] ?? null;
  }

  private async updateStepRun(
    id: string,
    fields: Record<string, unknown>
  ): Promise<void> {
    await this.client.request(
      `mutation UpdateStepRun($id: uuid!, $set: step_runs_set_input!) {
        update_step_runs_by_pk(pk_columns: { id: $id }, _set: $set) { id }
      }`,
      { id, set: fields }
    );
  }

  private async appendEvent(
    runId: string,
    orgId: string,
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    await this.client.request(
      `mutation AppendEvent($runId: uuid!, $orgId: uuid!, $eventType: String!, $payload: jsonb!) {
        insert_workflow_run_events_one(object: {
          workflow_run_id: $runId,
          org_id: $orgId,
          event_type: $eventType,
          payload: $payload
        }) { id }
      }`,
      { runId, orgId, eventType, payload }
    );
  }
}

export function createExecutorFromEnv(): WorkflowExecutor {
  const endpoint =
    process.env.HASURA_GRAPHQL_ENDPOINT ||
    process.env.NHOST_GRAPHQL_URL ||
    'http://localhost:1337/v1/graphql';
  const adminSecret =
    process.env.HASURA_GRAPHQL_ADMIN_SECRET ||
    process.env.NHOST_ADMIN_SECRET ||
    '';

  if (!adminSecret) {
    throw new AppError('Missing Hasura admin secret.', 'CONFIG_ERROR', 500);
  }

  return new WorkflowExecutor(
    new HasuraAdminClient({ endpoint, adminSecret })
  );
}

export function roleLabel(role: Role): string {
  return role;
}

/**
 * Conditional branches should evaluate LLM output even if an HTTP step
 * ran in between. Prefer explicit config.source, then last llm-like output
 * in context.steps, then immediate previous output.
 */
function resolveConditionalSource(
  context: Record<string, unknown>,
  config: Record<string, unknown>
): unknown {
  const source = config.source;
  if (typeof source === 'string' && source.length > 0) {
    if (source === 'previous') {
      return (context.previous as { output?: unknown } | undefined)?.output;
    }
    if (source === 'input') return context.input;
    if (source.startsWith('steps.')) {
      const stepKey = source.slice('steps.'.length);
      const steps = context.steps as Record<string, unknown> | undefined;
      return steps?.[stepKey];
    }
  }

  const steps = context.steps as Record<string, unknown> | undefined;
  if (steps) {
    const values = Object.values(steps);
    for (let i = values.length - 1; i >= 0; i -= 1) {
      const value = values[i];
      if (
        value &&
        typeof value === 'object' &&
        typeof (value as { text?: unknown }).text === 'string'
      ) {
        return value;
      }
    }
  }

  return (context.previous as { output?: unknown } | undefined)?.output;
}
