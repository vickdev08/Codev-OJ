import { NextRequest } from 'next/server';
import { db } from '@/db';
import { settings } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAdmin, sameOrigin, errorResponse } from '@/lib/auth';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    await requireAdmin();
    const p = z
      .object({ ownerName: z.string().trim().min(1).max(64), publicRead: z.boolean() })
      .parse(await req.json());
    await db().update(settings).set(p).where(eq(settings.id, 'main'));
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
