type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogFields {
  [key: string]: unknown;
}

function emit(level: LogLevel, event: string, fields: LogFields = {}): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...sanitize(fields),
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

function sanitize(fields: LogFields): LogFields {
  const blocked = ['api_key', 'authorization', 'password', 'secret', 'token', 'LLM_API_KEY'];
  const out: LogFields = {};
  for (const [k, v] of Object.entries(fields)) {
    if (blocked.some((b) => k.toLowerCase().includes(b.toLowerCase()))) {
      out[k] = '[redacted]';
    } else {
      out[k] = v;
    }
  }
  return out;
}

export const logger = {
  info: (event: string, fields?: LogFields) => emit('info', event, fields),
  warn: (event: string, fields?: LogFields) => emit('warn', event, fields),
  error: (event: string, fields?: LogFields) => emit('error', event, fields),
  debug: (event: string, fields?: LogFields) => emit('debug', event, fields),
};
