import { AppError, type Role } from './types';

export interface HasuraRequestContext {
  userId: string;
  role?: string;
}

export function extractUserIdFromHeaders(
  headers: Record<string, string | string[] | undefined>
): string {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === 'string') {
      normalized[key.toLowerCase()] = value;
    } else if (Array.isArray(value) && value[0]) {
      normalized[key.toLowerCase()] = value[0];
    }
  }

  const userId =
    normalized['x-hasura-user-id'] ||
    extractFromSession(normalized['x-hasura-session']) ||
    extractFromAuthorizationClaims(normalized);

  if (!userId) {
    throw new AppError('Authentication required.', 'UNAUTHENTICATED', 401);
  }
  return userId;
}

function extractFromSession(session?: string): string | undefined {
  if (!session) return undefined;
  try {
    const parsed = JSON.parse(session) as { 'x-hasura-user-id'?: string };
    return parsed['x-hasura-user-id'];
  } catch {
    return undefined;
  }
}

function extractFromAuthorizationClaims(
  headers: Record<string, string>
): string | undefined {
  // Hasura Actions typically forward x-hasura-user-id already.
  // Fallback: decode JWT payload without verification only for claim reading
  // when admin secret path already authenticated the request via Hasura.
  const auth = headers['authorization'];
  if (!auth?.startsWith('Bearer ')) return undefined;
  const token = auth.slice('Bearer '.length);
  const parts = token.split('.');
  if (parts.length < 2) return undefined;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as {
      sub?: string;
      'https://hasura.io/jwt/claims'?: { 'x-hasura-user-id'?: string };
    };
    return (
      payload['https://hasura.io/jwt/claims']?.['x-hasura-user-id'] ||
      payload.sub
    );
  } catch {
    return undefined;
  }
}

export function assertRoleAllowed(role: Role, allowed: Role[]): void {
  if (!allowed.includes(role)) {
    throw new AppError(
      'You do not have permission to perform this action.',
      'FORBIDDEN',
      403
    );
  }
}
