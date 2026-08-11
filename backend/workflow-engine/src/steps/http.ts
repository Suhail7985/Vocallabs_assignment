import { AppError } from '../types';
import { httpConfigSchema } from '../validation/schemas';
import { renderTemplate, withRetry } from '../utils';
import { logger } from '../logger';

const MAX_RESPONSE_BYTES = 512_000;

export interface HttpExecutionResult {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

export async function executeHttpRequest(
  configRaw: Record<string, unknown>,
  context: Record<string, unknown>
): Promise<HttpExecutionResult> {
  const parsed = httpConfigSchema.safeParse(configRaw);
  if (!parsed.success) {
    throw new AppError('Invalid HTTP step configuration.', 'INVALID_HTTP_CONFIG');
  }

  const config = parsed.data;
  const url = renderTemplate(config.url, context);
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(config.headers)) {
    headers[k] = renderTemplate(v, context);
  }

  let body: string | undefined;
  if (config.method === 'POST' && config.body !== undefined) {
    const rendered =
      typeof config.body === 'string'
        ? renderTemplate(config.body, context)
        : JSON.parse(renderTemplate(JSON.stringify(config.body), context));
    body = typeof rendered === 'string' ? rendered : JSON.stringify(rendered);
    if (!headers['content-type'] && !headers['Content-Type']) {
      headers['content-type'] = 'application/json';
    }
  }

  const timeoutMs = Number(process.env.HTTP_TIMEOUT_MS || 15000);

  const { result, attempts } = await withRetry(
    async () => doFetch(config.method, url, headers, body, timeoutMs),
    { retries: 1, delayMs: 500 }
  );

  logger.info('http_request_completed', {
    method: config.method,
    status: result.status,
    attempts,
  });

  return result;
}

async function doFetch(
  method: 'GET' | 'POST',
  url: string,
  headers: Record<string, string>,
  body: string | undefined,
  timeoutMs: number
): Promise<HttpExecutionResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: method === 'POST' ? body : undefined,
      signal: controller.signal,
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > MAX_RESPONSE_BYTES) {
      throw new AppError('HTTP response too large.', 'HTTP_RESPONSE_TOO_LARGE', 502);
    }

    const text = buffer.toString('utf8');
    let parsedBody: unknown = text;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        parsedBody = JSON.parse(text);
      } catch {
        parsedBody = text;
      }
    }

    if (response.status >= 500) {
      throw new AppError(
        `External API request failed with status ${response.status}.`,
        'HTTP_UPSTREAM_ERROR',
        502
      );
    }

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    return {
      status: response.status,
      headers: responseHeaders,
      body: parsedBody,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if ((error as Error).name === 'AbortError') {
      throw new AppError('External API request timed out.', 'HTTP_TIMEOUT', 504);
    }
    throw new AppError('External API request failed.', 'HTTP_ERROR', 502);
  } finally {
    clearTimeout(timer);
  }
}
