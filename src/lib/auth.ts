import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export interface UmpireSession {
  umpireId: string;
  umpireName: string;
}

export const ADMIN_COOKIE = 'sb_admin';
export const UMPIRE_COOKIE = 'sb_umpire';

function getSecret(): string {
  return process.env.AUTH_SECRET ?? 'smashboard-simple-dev-secret-change-me';
}

export function verifyAdminPassword(password: string): boolean {
  const expected = process.env.ADMIN_PASSWORD ?? 'admin 123';
  return password === expected;
}

function signPayload(data: Record<string, unknown>): string {
  const payload = Buffer.from(
    JSON.stringify({ ...data, iat: Date.now() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyPayload<T>(token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function signAdminToken(): string {
  return signPayload({ role: 'admin' });
}

export function signUmpireToken(session: UmpireSession): string {
  return signPayload({
    role: 'umpire',
    umpireId: session.umpireId,
    umpireName: session.umpireName,
  });
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const parsed = verifyPayload<{ role?: string }>(store.get(ADMIN_COOKIE)?.value);
  return parsed?.role === 'admin';
}

export async function getUmpireSession(): Promise<UmpireSession | null> {
  const store = await cookies();
  const parsed = verifyPayload<{
    role?: string;
    umpireId?: string;
    umpireName?: string;
  }>(store.get(UMPIRE_COOKIE)?.value);

  if (parsed?.role === 'umpire' && parsed.umpireId && parsed.umpireName) {
    return {
      umpireId: parsed.umpireId,
      umpireName: parsed.umpireName,
    };
  }
  return null;
}

export async function canScoreMatch(): Promise<boolean> {
  const [admin, umpire] = await Promise.all([
    isAdminAuthenticated(),
    getUmpireSession(),
  ]);
  return admin || umpire !== null;
}
