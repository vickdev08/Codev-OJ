import { NextRequest } from 'next/server';
import {
  login,
  rateLimit,
  sameOrigin,
  errorResponse,
  HttpError,
} from '@/lib/auth';

function diagnostic(response: Response) {
  response.headers.set('X-VOJ-Auth-Revision', '2');
  return response;
}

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

    if (typeof password !== 'string' || password.length > 1024) {
      throw new HttpError(400, 'Invalid password submission.');
    }

    if (!process.env.VOJ_ADMIN_PASSWORD) {
      throw new HttpError(503, 'Owner authentication is not configured.');
    }

    if (!(await login(password))) {
      throw new HttpError(401, 'Incorrect owner password.');
    }

    return diagnostic(Response.json({ ok: true }));
  } catch (e) {
    return diagnostic(errorResponse(e));
  }
}
