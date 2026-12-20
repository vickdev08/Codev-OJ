import { NextRequest } from 'next/server';
import {
  login,
  rateLimit,
  sameOrigin,
  errorResponse,
  HttpError,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);

    await rateLimit(
      'login:' +
        (
          req.headers.get('x-vercel-forwarded-for') ||
          req.headers.get('x-real-ip') ||
          'local'
        ).slice(0, 120),
      6,
      60,
    );

    const { password } = await req.json();

    if (
      typeof password !== 'string' ||
      password.length > 1024 ||
      !(await login(password))
    )
      throw new HttpError(401, 'Incorrect owner password.');

    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
