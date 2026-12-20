import { NextRequest } from 'next/server';
import { db } from '@/db';
import { contests, submissions, problems } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { contestInput } from '@/lib/model';
import { requireAdmin, sameOrigin, errorResponse, HttpError } from '@/lib/auth';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    await requireAdmin();
    const body = await req.json();
    if (body.action === 'reset') {
      if (typeof body.id !== 'string') throw new HttpError(400, 'Missing contest.');
      await db().delete(submissions).where(eq(submissions.contestId, body.id));
      return Response.json({ ok: true });
    }
    if (body.action === 'reorder') {
      const { id, problemId, direction } = body;
      if (!['up', 'down'].includes(direction)) throw new HttpError(400, 'Invalid direction');
      await db().transaction(async (tx) => {
        const ps = (await tx.select().from(problems).where(eq(problems.contestId, id))).sort(
          (a, b) => a.code.localeCompare(b.code),
        );
        const i = ps.findIndex((p) => p.id === problemId);
        const j = i + (direction === 'up' ? -1 : 1);
        if (i < 0 || j < 0 || j >= ps.length) return;
        await tx
          .update(problems)
          .set({ code: '_swap_' + randomUUID() })
          .where(and(eq(problems.id, ps[i].id), eq(problems.contestId, id)));
        await tx.update(problems).set({ code: ps[i].code }).where(eq(problems.id, ps[j].id));
        await tx.update(problems).set({ code: ps[j].code }).where(eq(problems.id, ps[i].id));
      });
      return Response.json({ ok: true });
    }
    const c = contestInput.parse(body);
    const values = { ...c, startsAt: new Date(c.startsAt), endsAt: new Date(c.endsAt) };
    if (body.id) {
      await db().update(contests).set(values).where(eq(contests.id, body.id));
      return Response.json({ id: body.id });
    }
    const id = randomUUID();
    await db()
      .insert(contests)
      .values({ ...values, id });
    return Response.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
