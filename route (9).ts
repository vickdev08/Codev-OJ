import { NextRequest } from 'next/server';
import { db } from '@/db';
import { problems, testCases } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { problemInput, testInput } from '@/lib/model';
import { z } from 'zod';
import { requireAdmin, sameOrigin, errorResponse, HttpError } from '@/lib/auth';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    await requireAdmin();
    const body = await req.json();
    const contestId = z.string().uuid().parse(body.contestId),
      id = body.id ? z.string().uuid().parse(body.id) : randomUUID();
    const p = problemInput.parse(body.problem),
      ts = z.array(testInput).max(100).parse(body.tests);
    if (!ts.length) throw new HttpError(400, 'Add at least one test case.');
    await db().transaction(async (tx) => {
      if (body.id) {
        const res = await tx
          .update(problems)
          .set(p)
          .where(and(eq(problems.id, id), eq(problems.contestId, contestId)))
          .returning({ id: problems.id });
        if (!res.length) throw new HttpError(404, 'Problem not found.');
        await tx.delete(testCases).where(eq(testCases.problemId, id));
      } else await tx.insert(problems).values({ ...p, id, contestId });
      await tx
        .insert(testCases)
        .values(ts.map((t, position) => ({ ...t, id: randomUUID(), problemId: id, position })));
    });
    return Response.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function DELETE(req: NextRequest) {
  try {
    sameOrigin(req);
    await requireAdmin();
    const id = z.string().uuid().parse(req.nextUrl.searchParams.get('id'));
    await db().delete(problems).where(eq(problems.id, id));
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
