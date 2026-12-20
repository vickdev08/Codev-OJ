import { db } from '@/db';
import { contests, problems, testCases, submissions } from '@/db/schema';
import { requireAdmin, errorResponse } from '@/lib/auth';
export async function GET() {
  try {
    await requireAdmin();
    return Response.json(
      {
        version: 1,
        exportedAt: new Date(),
        contests: await db().select().from(contests),
        problems: await db().select().from(problems),
        testCases: await db().select().from(testCases),
        submissions: await db().select().from(submissions),
      },
      {
        headers: {
          'Content-Disposition': 'attachment; filename="voj-backup.json"',
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
