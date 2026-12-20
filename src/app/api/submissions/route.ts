import { NextRequest } from 'next/server';
import { db } from '@/db';
import { submissions } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { requireAdmin, HttpError, errorResponse } from '@/lib/auth';
export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Missing submission id.');
    const [s] = await db().select().from(submissions).where(eq(submissions.id, id));
    if (!s) throw new HttpError(404, 'Submission not found.');
    return Response.json(s, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return errorResponse(e);
  }
}
