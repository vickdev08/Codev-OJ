import { NextRequest } from 'next/server';
import { login, rateLimit, sameOrigin, errorResponse, HttpError } from '@/lib/auth';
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
