import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  real,
} from 'drizzle-orm/pg-core';
export type Language = 'c' | 'cpp' | 'python';
export type Verdict =
  'QUEUED' | 'JUDGING' | 'AC' | 'WA' | 'TLE' | 'MLE' | 'OLE' | 'RE' | 'CE' | 'RL' | 'IE';
export type TestResult = {
  id: string;
  label: string;
  sample: boolean;
  group: string;
  points: number;
  verdict: Verdict;
  cpuMs: number;
  wallMs: number;
  peakKb: number;
  input?: string;
  expected?: string;
  actual?: string;
  message?: string;
};
export const contests = pgTable('contests', {
  id: text().primaryKey(),
  name: text().notNull(),
  startsAt: timestamp({ withTimezone: true }).notNull(),
  endsAt: timestamp({ withTimezone: true }).notNull(),
  penalty: integer().notNull().default(20),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
export const problems = pgTable(
  'problems',
  {
    id: text().primaryKey(),
    contestId: text()
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    code: text().notNull(),
    title: text().notNull(),
    topic: text().notNull(),
    difficulty: text().notNull(),
    timeMs: integer().notNull().default(1000),
    memoryMb: integer().notNull().default(64),
    stackMb: integer().notNull().default(16),
    outputKb: integer().notNull().default(1024),
    ioMode: text().notNull().default('standard'),
    inputName: text().notNull().default('testdata.in'),
    outputName: text().notNull().default(''),
    comparison: text().notNull().default('standard'),
    epsilon: real().notNull().default(0.000001),
    statement: text().notNull().default(''),
    pdfPath: text(),
    attachments: jsonb().$type<{ name: string; path: string }[]>().notNull().default([]),
    headers: jsonb().$type<string[]>().notNull().default([]),
    forbidden: jsonb().$type<string[]>().notNull().default([]),
    referenceCode: text().notNull().default(''),
    referenceLanguage: text().$type<Language>().notNull().default('c'),
  },
  (t) => [uniqueIndex('problem_code').on(t.contestId, t.code)],
);
export const testCases = pgTable(
  'test_cases',
  {
    id: text().primaryKey(),
    problemId: text()
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    label: text().notNull(),
    position: integer().notNull(),
    sample: boolean().notNull().default(false),
    group: text().notNull().default(''),
    points: integer().notNull().default(0),
    input: text().notNull().default(''),
    expected: text().notNull().default(''),
    inputPath: text(),
    outputPath: text(),
  },
  (t) => [index('tests_problem').on(t.problemId, t.position)],
);
export const submissions = pgTable(
  'submissions',
  {
    id: text().primaryKey(),
    contestId: text()
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    problemId: text()
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    language: text().$type<Language>().notNull(),
    source: text().notNull(),
    origin: text().notNull(),
    verdict: text().$type<Verdict>().notNull().default('QUEUED'),
    diagnostics: text().notNull().default(''),
    results: jsonb().$type<TestResult[]>().notNull().default([]),
    runtimeMs: integer().notNull().default(0),
    peakKb: integer().notNull().default(0),
    passed: integer().notNull().default(0),
    total: integer().notNull().default(0),
    score: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('submissions_contest').on(t.contestId, t.createdAt)],
);
export const settings = pgTable('settings', {
  id: text().primaryKey(),
  snapshotId: text(),
  sandboxId: text(),
  expiresAt: timestamp({ withTimezone: true }),
  busyToken: text(),
  busyUntil: timestamp({ withTimezone: true }),
  ownerName: text().notNull().default('VICKY TANADI'),
  publicRead: boolean().notNull().default(false),
});
export const rateLimits = pgTable('rate_limits', {
  key: text().primaryKey(),
  count: integer().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});
export type Problem = typeof problems.$inferSelect;
export type Contest = typeof contests.$inferSelect;
export type TestCase = typeof testCases.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
