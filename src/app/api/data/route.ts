import { NextRequest } from 'next/server';
import { db } from '@/db';
import { contests, problems, submissions, settings, testCases } from '@/db/schema';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { isAdmin, publicRead, errorResponse } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  try {
    const admin = await isAdmin(),
      pub = await publicRead();
    if (!admin && !pub)
      return Response.json({
        admin: false,
        publicRead: false,
        contests: [],
        problems: [],
        submissions: [],
        settings: null,
      });
    const all = await db().select().from(contests).orderBy(desc(contests.createdAt));
    const current = all.find((c) => c.id === req.nextUrl.searchParams.get('contest')) || all[0];
    const ps = current
      ? await db()
          .select()
          .from(problems)
          .where(eq(problems.contestId, current.id))
          .orderBy(asc(problems.code))
      : [];
    const subs = current
      ? await db()
          .select({
            id: submissions.id,
            problemId: submissions.problemId,
            contestId: submissions.contestId,
            language: submissions.language,
            origin: submissions.origin,
            verdict: submissions.verdict,
            runtimeMs: submissions.runtimeMs,
            peakKb: submissions.peakKb,
            passed: submissions.passed,
            total: submissions.total,
            score: submissions.score,
            createdAt: submissions.createdAt,
          })
          .from(submissions)
          .where(eq(submissions.contestId, current.id))
          .orderBy(desc(submissions.createdAt))
      : [];
    const [s] = await db().select().from(settings).where(eq(settings.id, 'main'));
    const tests = ps.length
      ? await db()
          .select()
          .from(testCases)
          .where(
            inArray(
              testCases.problemId,
              ps.map((p) => p.id),
            ),
          )
          .orderBy(asc(testCases.position))
      : [];
    return Response.json(
      {
        admin,
        publicRead: pub,
        contests: all,
        currentId: current?.id,
        problems: ps.map((p) => ({
          ...p,
          referenceCode: admin ? p.referenceCode : '',
          tests: admin
            ? tests.filter((t) => t.problemId === p.id)
            : tests.filter((t) => t.problemId === p.id && t.sample),
        })),
        submissions: subs,
        settings: s
          ? {
              ownerName: s.ownerName,
              publicRead: pub,
              snapshotId: admin ? process.env.VOJ_SANDBOX_SNAPSHOT_ID || s.snapshotId : null,
              sandboxId: admin ? s.sandboxId : null,
              expiresAt: admin ? s.expiresAt : null,
              busy: admin && Boolean(s.busyUntil && s.busyUntil > new Date()),
            }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
