import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getPool } from '@/db';
import { db } from '@/db';
import { settings } from '@/db/schema';
import { eq } from 'drizzle-orm';
const NAME = 'voj_session';
export const secureEqual = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
function secret() {
  const s = process.env.SESSION_SECRET;

  if (!s || s.length < 32) {
    console.error('[VOJ AUTH] SESSION_SECRET missing or invalid.');
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }

  return s;
}
const sign = (payload: string) =>
  createHmac('sha256', secret()).update(payload).digest('base64url');
export async function isAdmin() {
  try {
    const token = (await cookies()).get(NAME)?.value;
    if (!token) return false;
    const [exp, sig] = token.split('.');
    return Boolean(exp && sig && Number(exp) > Date.now() && secureEqual(sig, sign(exp)));
  } catch {
    return false;
  }
}
export async function login(password: string) {
  const expected = process.env.VOJ_ADMIN_PASSWORD;

  if (!expected) {
    console.error('[VOJ AUTH] Owner password is not configured.');
    return false;
  }

  if (!secureEqual(password, expected)) {
    console.warn('[VOJ AUTH] Password mismatch.');
    return false;
  }

  console.info('[VOJ AUTH] Password comparison successful.');

  const exp = String(Date.now() + 7 * 86400000);

  (await cookies()).set(NAME, exp + '.' + sign(exp), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 604800,
  });

  console.info('[VOJ AUTH] Session cookie issued.');

  return true;
}
export async function logout() {
  (await cookies()).delete(NAME);
}
export async function publicRead() {
  if (process.env.VOJ_PUBLIC_READ === 'true') return true;
  const [s] = await db().select().from(settings).where(eq(settings.id, 'main'));
  return s?.publicRead ?? false;
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function requireAdmin() {
  if (!(await isAdmin())) throw new HttpError(401, 'Sign in as owner to continue.');
}
export async function requireRead() {
  if (!(await isAdmin()) && !(await publicRead()))
    throw new HttpError(401, 'Sign in to view this contest.');
}
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (
    origin &&
    new URL(origin).host !== req.headers.get('host') &&
    new URL(origin).host !== req.headers.get('x-forwarded-host')
  )
    throw new HttpError(403, 'Cross-origin request rejected.');
}
export async function rateLimit(key: string, max: number, seconds: number) {
  const { rows } = await getPool().query(
    "INSERT INTO rate_limits(key,count,expires_at) VALUES ($1,1,now()+($2::int * interval '1 second')) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.expires_at < now() THEN 1 ELSE rate_limits.count+1 END, expires_at=CASE WHEN rate_limits.expires_at < now() THEN EXCLUDED.expires_at ELSE rate_limits.expires_at END RETURNING count",
    [key, seconds],
  );
  if (rows[0].count > max) throw new HttpError(429, 'Too many requests. Please wait and retry.');
}
export function errorResponse(e: unknown) {
  const status =
    e instanceof HttpError ? e.status : e instanceof Error && e.name === 'ZodError' ? 400 : 500;
  if (status === 500) console.error(e);
  return Response.json(
    {
      error:
        status === 500
          ? 'Server operation failed. Check deployment logs and configuration.'
          : (e as Error).message,
    },
    { status },
  );
}
