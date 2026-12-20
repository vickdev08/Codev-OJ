import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { db, getPool } from './index';
import { contests, problems, testCases, settings } from './schema';
import { starter, STARTER_ID } from './starter';
import { put } from '@vercel/blob';
async function main() {
  const now = new Date();
  // Apply the checked-in initial SQL idempotently. Subsequent schema changes use db:push.
  await getPool().query(await readFile('drizzle/init.sql', 'utf8'));
  await db().insert(settings).values({ id: 'main' }).onConflictDoNothing();
  await db()
    .insert(contests)
    .values({
      id: STARTER_ID,
      name: 'D4457-LB09-PRACTICE-JKT',
      startsAt: now,
      endsAt: new Date(+now + 43 * 86400000),
    })
    .onConflictDoNothing();
  for (const p of starter) {
    const { tests, ...meta } = p;
    let pdfPath: string | null = null;
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const path = 'voj/statements/starter-' + p.code + '.pdf';
      // Existing seed problems are not overwritten; repeat upload uses stable seed object.
      const b = await put(path, await readFile('public/starter-' + p.code + '.pdf'), {
        access: 'private',
        allowOverwrite: true,
        contentType: 'application/pdf',
      });
      pdfPath = b.pathname;
    }
    await db().transaction(async (tx) => {
      const inserted = await tx
        .insert(problems)
        .values({ ...meta, contestId: STARTER_ID, pdfPath })
        .onConflictDoNothing()
        .returning({ id: problems.id });
      if (inserted.length)
        await tx
          .insert(testCases)
          .values(
            tests.map(([label, input, expected], position) => ({
              id: randomUUID(),
              problemId: p.id,
              label,
              input,
              expected,
              position,
              sample: position === 0,
            })),
          );
    });
  }
  console.log('Starter contest ready.');
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => getPool().end());
