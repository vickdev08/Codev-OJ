import { NextRequest } from 'next/server';
import { logout, sameOrigin, errorResponse } from '@/lib/auth';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    await logout();
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
