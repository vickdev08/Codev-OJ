import test from 'node:test';
import assert from 'node:assert/strict';
import { compareOutput } from '../src/lib/compare';
import { checkRestrictions, wrappedError } from '../src/lib/restrictions';
import { problemInput, judgeInput } from '../src/lib/model';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { readFileSync } from 'node:fs';
import { contests, problems, testCases, settings, submissions } from '../src/db/schema';
import * as schema from '../src/db/schema';
import { starter, STARTER_ID } from '../src/db/starter';
import { randomUUID } from 'node:crypto';
test('standard, strict and float checkers', () => {
  assert(compareOutput('YES\nNO\n', 'YES  \r\nNO', 'standard'));
  assert(!compareOutput('YES\nNO', 'YES NO', 'standard'));
  assert(!compareOutput('1\n', '1', 'strict'));
  assert(compareOutput('1.0000001 2.0', '1 2', 'float'));
  assert(!compareOutput('1.0001', '1', 'float'));
  assert(!compareOutput('1', 'NaN', 'float'));
  assert(compareOutput('abc 2.1', 'abc 2.1000001', 'float'));
});
test('restrictions ignore comments, literals and recognize headers and linker diagnostics', () => {
  const h = ['stdio.h', 'stdbool.h'],
    f = ['qsort', 'bsearch'];
  assert.equal(
    checkRestrictions('#include <stdio.h>\n// qsort\nint main(){puts("bsearch");}', h, f, 'c'),
    null,
  );
  assert.equal(
    checkRestrictions('#include "stdio.h"\n/* bsearch */ int main(){}', h, f, 'cpp'),
    null,
  );
  assert.equal(checkRestrictions('const char *x=R"tag(qsort)tag";', h, f, 'cpp'), null);
  assert.match(checkRestrictions('#include <stdlib.h>', h, f, 'c') || '', /stdlib/);
  assert.match(checkRestrictions('%:include <stdlib.h>', h, f, 'c') || '', /stdlib/);
  assert.match(checkRestrictions('int main(){qsort(0,0,0,0);}', h, f, 'c') || '', /qsort/);
  assert.match(checkRestrictions('#include MACRO', h, f, 'c') || '', /Header/);
  assert.equal(
    wrappedError("ld: undefined reference to '__wrap_qsort'", f),
    'Forbidden function: qsort',
  );
});
test('schema validation rejects dangerous paths and malformed source requests', () => {
  const data = {
    code: 'A',
    title: 'Test',
    topic: 'File I/O',
    difficulty: 'Easy',
    timeMs: 1000,
    memoryMb: 64,
    stackMb: 16,
    outputKb: 1024,
    ioMode: 'file',
    inputName: 'testdata.in',
    outputName: '',
    comparison: 'standard',
    epsilon: 1e-6,
    statement: '',
    pdfPath: null,
    attachments: [],
    headers: [],
    forbidden: [],
    referenceCode: '',
    referenceLanguage: 'c',
  };
  assert(problemInput.safeParse(data).success);
  assert(!problemInput.safeParse({ ...data, inputName: '../secret' }).success);
  assert(!problemInput.safeParse({ ...data, forbidden: ['a; rm -rf /'] }).success);
  assert(!judgeInput.safeParse({ problemId: '../bad', source: 'code', language: 'c' }).success);
});
test('initial SQL runs twice, Drizzle schema matches it, and starter data inserts', async () => {
  const pg = new PGlite();
  try {
    const sql = readFileSync('drizzle/init.sql', 'utf8');
    await pg.exec(sql);
    await pg.exec(sql);
    const orm = drizzle(pg, { schema, casing: 'snake_case' });
    const now = new Date();
    await orm.insert(settings).values({ id: 'main' });
    await orm
      .insert(contests)
      .values({
        id: STARTER_ID,
        name: 'starter',
        startsAt: now,
        endsAt: new Date(+now + 86400000),
      });
    for (const p of starter) {
      const { tests, ...data } = p;
      await orm.insert(problems).values({ ...data, contestId: STARTER_ID });
      await orm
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
    }
    const problemRows = await orm.select().from(problems),
      testRows = await orm.select().from(testCases);
    assert.equal(problemRows.length, 2);
    assert.equal(testRows.length, 8);
    await orm
      .insert(submissions)
      .values({
        id: randomUUID(),
        contestId: STARTER_ID,
        problemId: problemRows[0].id,
        language: 'c',
        source: 'test',
        origin: 'editor',
      });
    assert.equal((await orm.select().from(submissions))[0].verdict, 'QUEUED');
    const lock = await pg.query(
      "UPDATE settings SET busy_token='x',busy_until=now()+interval '310 seconds' WHERE id='main' AND (busy_until IS NULL OR busy_until < now()) RETURNING id",
    );
    assert.equal(lock.rows.length, 1);
    const locked = await pg.query(
      "UPDATE settings SET busy_token='y' WHERE id='main' AND (busy_until IS NULL OR busy_until < now()) RETURNING id",
    );
    assert.equal(locked.rows.length, 0);
  } finally {
    await pg.close();
  }
});
