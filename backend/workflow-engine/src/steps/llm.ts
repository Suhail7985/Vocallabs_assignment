import { AppError } from '../types';
import { llmConfigSchema, type LlmConfig } from '../validation/schemas';
import { renderTemplate, withRetry } from '../utils';
import { logger } from '../logger';

export interface LlmExecutionResult {
  text: string;
  provider: string;
  model: string;
  raw?: unknown;
}

export async function executeLlmCall(
  configRaw: Record<string, unknown>,
  context: Record<string, unknown>
): Promise<LlmExecutionResult> {
  const parsed = llmConfigSchema.safeParse(configRaw);
  if (!parsed.success) {
    throw new AppError('Invalid LLM step configuration.', 'INVALID_LLM_CONFIG');
  }

  const config = parsed.data;
  const prompt = renderTemplate(config.prompt, context);
  const systemPrompt = renderTemplate(config.system_prompt, context);
  const provider = (process.env.LLM_PROVIDER as LlmConfig['provider']) || config.provider;
  const model = process.env.LLM_MODEL || config.model;
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS || 30000);

  const { result, attempts } = await withRetry(
    async () => callProvider(provider, model, systemPrompt, prompt, config.temperature, timeoutMs),
    { retries: 1, delayMs: 750 }
  );

  logger.info('llm_call_completed', { provider, model, attempts });
  return { ...result, provider, model };
}

async function callProvider(
  provider: LlmConfig['provider'],
  model: string,
  systemPrompt: string,
  prompt: string,
  temperature: number,
  timeoutMs: number
): Promise<LlmExecutionResult> {
  if (provider === 'stub' || !process.env.LLM_API_KEY) {
    await new Promise((r) => setTimeout(r, 400));
    const text = `APPROVED — stub classification for: ${prompt.slice(0, 120)}`;
    return { text, provider: 'stub', model: 'stub-model' };
  }

  if (provider === 'groq') {
    return callOpenAiCompatible({
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: process.env.LLM_API_KEY!,
      model,
      systemPrompt,
      prompt,
      temperature,
      timeoutMs,
      provider: 'groq',
    });
  }

  if (provider === 'openrouter') {
    return callOpenAiCompatible({
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: process.env.LLM_API_KEY!,
      model,
      systemPrompt,
      prompt,
      temperature,
      timeoutMs,
      provider: 'openrouter',
    });
  }

  if (provider === 'gemini') {
    return callGemini({
      apiKey: process.env.LLM_API_KEY!,
      model,
      systemPrompt,
      prompt,
      temperature,
      timeoutMs,
    });
  }

  throw new AppError(`Unsupported LLM provider: ${provider}`, 'UNSUPPORTED_LLM');
}

async function callOpenAiCompatible(args: {
  url: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  prompt: string;
  temperature: number;
  timeoutMs: number;
  provider: string;
}): Promise<LlmExecutionResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), args.timeoutMs);
  try {
    const response = await fetch(args.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${args.apiKey}`,
      },
      body: JSON.stringify({
        model: args.model,
        temperature: args.temperature,
        messages: [
          { role: 'system', content: args.systemPrompt },
          { role: 'user', content: args.prompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      throw new AppError(
        `LLM request failed (${response.status}).`,
        response.status === 429 ? 'LLM_RATE_LIMIT' : 'LLM_ERROR',
        502
      );
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new AppError('LLM returned an empty response.', 'LLM_MALFORMED', 502);
    }
    return { text, provider: args.provider, model: args.model, raw: json };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if ((error as Error).name === 'AbortError') {
      throw new AppError('LLM request timed out.', 'LLM_TIMEOUT', 504);
    }
    throw new AppError('LLM request failed after retry.', 'LLM_ERROR', 502);
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(args: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  prompt: string;
  temperature: number;
  timeoutMs: number;
}): Promise<LlmExecutionResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), args.timeoutMs);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.model)}:generateContent?key=${encodeURIComponent(args.apiKey)}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: args.systemPrompt }] },
        contents: [{ parts: [{ text: args.prompt }] }],
        generationConfig: { temperature: args.temperature },
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new AppError(`LLM request failed (${response.status}).`, 'LLM_ERROR', 502);
    }
    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!text) {
      throw new AppError('LLM returned an empty response.', 'LLM_MALFORMED', 502);
    }
    return { text, provider: 'gemini', model: args.model, raw: json };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if ((error as Error).name === 'AbortError') {
      throw new AppError('LLM request timed out.', 'LLM_TIMEOUT', 504);
    }
    throw new AppError('LLM request failed after retry.', 'LLM_ERROR', 502);
  } finally {
    clearTimeout(timer);
  }
}
