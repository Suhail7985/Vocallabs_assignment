import { z } from 'zod';

export const llmConfigSchema = z.object({
  provider: z.enum(['groq', 'gemini', 'openrouter', 'stub']).default('groq'),
  model: z.string().min(1).default('llama-3.3-70b-versatile'),
  system_prompt: z.string().default('You are a helpful assistant.'),
  prompt: z.string().min(1),
  temperature: z.number().min(0).max(2).default(0.2),
});

export const httpConfigSchema = z.object({
  method: z.enum(['GET', 'POST']).default('GET'),
  url: z.string().url(),
  headers: z.record(z.string()).default({}),
  body: z.unknown().optional(),
});

export const conditionalConfigSchema = z.object({
  operator: z.enum([
    'equals',
    'not_equals',
    'contains',
    'not_contains',
    'greater_than',
    'less_than',
    'exists',
  ]),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  /** next = continue; skip = skip remaining steps until end */
  on_true: z.enum(['next', 'skip']).default('next'),
  on_false: z.enum(['next', 'skip']).default('skip'),
});

export const approvalConfigSchema = z.object({
  message: z.string().default('Approval required to continue.'),
});

export const dbWriteConfigSchema = z.object({
  operation: z.enum(['insert_execution_result', 'upsert_analysis_result']),
  data: z.record(z.unknown()).default({}),
});

export const notifyConfigSchema = z.object({
  channel: z.enum(['slack', 'log']).default('slack'),
  message: z.string().min(1),
});

export const webhookTriggerConfigSchema = z.object({
  secret: z.string().min(8),
  path_token: z.string().min(4).optional(),
});

export type LlmConfig = z.infer<typeof llmConfigSchema>;
export type HttpConfig = z.infer<typeof httpConfigSchema>;
export type ConditionalConfig = z.infer<typeof conditionalConfigSchema>;
export type ApprovalConfig = z.infer<typeof approvalConfigSchema>;
export type DbWriteConfig = z.infer<typeof dbWriteConfigSchema>;
export type NotifyConfig = z.infer<typeof notifyConfigSchema>;
