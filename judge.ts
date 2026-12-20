import type { Sandbox } from '@vercel/sandbox';
import { randomUUID } from 'node:crypto';
import { db } from '@/db';
import {
  submissions,
  problems,
  testCases,
  type Language,
  type TestResult,
  type Verdict,
  type Problem,
  type TestCase,
} from '@/db/schema';
import { eq, asc, and, lt } from 'drizzle-orm';
import { readBlob } from './blob';
import { checkRestrictions, wrappedError } from './restrictions';
import { compareOutput } from './compare';
import { warmSandbox, discardWarm, withSandboxLock } from './sandbox';
import { HttpError } from './auth';
import type { z } from 'zod';
import type { judgeInput } from './model';
type Request = z.infer<typeof judgeInput>;
type Emit = (e: Record<string, unknown>) => void;
const PRIORITY: Verdict[] = ['IE', 'TLE', 'MLE', 'OLE', 'RE', 'WA', 'AC'];
const snippet = (b: Buffer) =>
  b.subarray(0, 8192).toString('utf8') + (b.length > 8192 ? '\n[preview truncated]' : '');
async function file(t: TestCase, kind: 'input' | 'expected') {
  return kind === 'input'
    ? t.inputPath
      ? readBlob(t.inputPath)
      : Buffer.from(t.input)
    : t.outputPath
      ? readBlob(t.outputPath)
      : Buffer.from(t.expected);
}
async function checked(vm: Sandbox, cmd: string, args: string[], sudo = false) {
  const r = await vm.runCommand({ cmd, args, sudo, timeoutMs: 10000 });
  if (r.exitCode !== 0)
    throw new Error('Judge setup failed: ' + cmd + ' ' + (await r.stderr()).slice(0, 500));
  return r;
}
function compileArgs(lang: Language, p: Problem, dir: string) {
  if (lang === 'python') return ['/usr/bin/python3', '-m', 'py_compile', dir + '/solution.py'];
  const wrap = p.forbidden.map((fn) => '-Wl,--wrap=' + fn);
  return lang === 'c'
    ? [
        '/usr/bin/gcc',
        '-std=c11',
        '-O2',
        '-Wall',
        '-Wextra',
        '-Wshadow',
        ...wrap,
        dir + '/solution.c',
        '-o',
        dir + '/solution',
        '-lm',
      ]
    : [
        '/usr/bin/g++',
        '-std=c++17',
        '-O2',
        '-Wall',
        '-Wextra',
        ...wrap,
        dir + '/solution.cpp',
        '-o',
        dir + '/solution',
      ];
}
export async function judge(request: Request, emit: Emit) {
  emit({ type: 'state', message: 'QUEUED' });
  await withSandboxLock(async () => {
    const started = Date.now();
    let req = request;
    await db()
      .update(submissions)
      .set({
        verdict: 'IE',
        diagnostics:
          'Previous judge invocation expired before finalizing. Rejudge this submission.',
      })
      .where(
        and(
          eq(submissions.verdict, 'JUDGING'),
          lt(submissions.createdAt, new Date(Date.now() - 310000)),
        ),
      );
    let existingId: string | undefined;
    if (req.mode === 'rejudge') {
      if (!req.submissionId) throw new HttpError(400, 'Missing submission to rejudge');
      const [old] = await db()
        .select()
        .from(submissions)
        .where(eq(submissions.id, req.submissionId));
      if (!old) throw new HttpError(404, 'Submission not found.');
      existingId = old.id;
      req = {
        ...req,
        problemId: old.problemId,
        language: old.language,
        source: old.source,
        origin: old.origin === 'file' ? 'file' : 'editor',
      };
    }
    const [problem] = await db().select().from(problems).where(eq(problems.id, req.problemId));
    if (!problem) throw new HttpError(404, 'Problem not found.');
    const tests = await db()
      .select()
      .from(testCases)
      .where(eq(testCases.problemId, problem.id))
      .orderBy(asc(testCases.position));
    const cases =
      req.mode === 'custom'
        ? [
            {
              id: randomUUID(),
              problemId: problem.id,
              label: 'Custom input',
              position: 0,
              sample: true,
              group: '',
              points: 0,
              input: req.customInput || '',
              expected: '',
              inputPath: null,
              outputPath: null,
            },
          ]
        : req.mode === 'samples'
          ? tests.filter((t) => t.sample)
          : tests;
    if (!cases.length) throw new HttpError(400, 'No test cases for this run.');
    if (req.mode === 'reference') {
      if (!problem.referenceCode.trim())
        throw new HttpError(400, 'Save a reference solution first.');
      req = { ...req, source: problem.referenceCode, language: problem.referenceLanguage };
    }
    const id = existingId || randomUUID(),
      persist = req.mode === 'submit' || req.mode === 'rejudge',
      folder = '/tmp/voj/' + id;
    let vm: Sandbox | undefined,
      dirty = false,
      infrastructureFailed = false;
    const results: TestResult[] = [];
    let diagnostics = '';
    const finish = async (verdict: Verdict) => {
      const grouped = new Map<string, TestResult[]>();
      for (const r of results) {
        const key = r.group || r.id;
        grouped.set(key, [...(grouped.get(key) || []), r]);
      }
      const score = [...grouped.values()].reduce(
        (sum, group) =>
          sum +
          (group.every((r) => r.verdict === 'AC') ? group.reduce((n, r) => n + r.points, 0) : 0),
        0,
      );
      const summary = {
        verdict,
        diagnostics,
        results,
        runtimeMs: Math.max(0, ...results.map((r) => r.cpuMs)),
        peakKb: Math.max(0, ...results.map((r) => r.peakKb)),
        passed: results.filter((r) => r.verdict === 'AC').length,
        total: cases.length,
        score,
      };
      if (persist) await db().update(submissions).set(summary).where(eq(submissions.id, id));
      emit({ type: 'final', id: persist ? id : null, ...summary });
    };
    if (persist) {
      const values = {
        verdict: 'JUDGING' as const,
        diagnostics: '',
        results: [],
        runtimeMs: 0,
        peakKb: 0,
        passed: 0,
        total: cases.length,
        score: 0,
      };
      if (existingId) await db().update(submissions).set(values).where(eq(submissions.id, id));
      else
        await db()
          .insert(submissions)
          .values({
            id,
            contestId: problem.contestId,
            problemId: problem.id,
            language: req.language,
            source: req.source,
            origin: req.origin,
            ...values,
          });
    }
    try {
      const violation = checkRestrictions(
        req.source,
        problem.headers,
        problem.forbidden,
        req.language,
      );
      if (violation) {
        diagnostics = violation;
        await finish('RL');
        return;
      }
      emit({ type: 'state', message: 'BOOTING SANDBOX' });
      vm = await warmSandbox();
      await checked(vm, 'mkdir', ['-p', folder]);
      await checked(vm, 'chmod', ['0755', folder]);
      dirty = true;
      const ext = req.language === 'c' ? 'c' : req.language === 'cpp' ? 'cpp' : 'py';
      await vm.writeFiles([
        { path: folder + '/solution.' + ext, content: Buffer.from(req.source), mode: 0o644 },
      ]);
      emit({ type: 'state', message: 'COMPILING' });
      const compiler = await vm.runCommand({
        cmd: '/bin/bash',
        args: [
          '-c',
          'ulimit -v 1048576; ulimit -f 32768; timeout -k 1s 10s "$@" 2>&1 | { head -c 65536; cat >/dev/null; } > compile.log; exit ${PIPESTATUS[0]}',
          'voj-compile',
          ...compileArgs(req.language, problem, folder),
        ],
        cwd: folder,
        timeoutMs: 15000,
      });
      diagnostics =
        (await vm.readFileToBuffer({ path: folder + '/compile.log' }))?.toString('utf8') || '';
      emit({ type: 'diagnostics', diagnostics });
      if (compiler.exitCode !== 0) {
        const banned = wrappedError(diagnostics, problem.forbidden);
        if (banned) {
          diagnostics = banned;
          await finish('RL');
        } else {
          if (compiler.exitCode === 124 || compiler.exitCode === 137)
            diagnostics += '\nCompilation exceeded the 10-second limit.';
          await finish('CE');
        }
        return;
      }
      for (let i = 0; i < cases.length; i++) {
        if (Date.now() - started > 235000)
          throw new Error(
            'Judge request exceeded the function time budget. Reduce test count or limits and retry.',
          );
        const t = cases[i],
          prefix = folder + '/t' + i,
          run = prefix + '/run';
        emit({ type: 'state', message: 'TEST ' + (i + 1) + '/' + cases.length });
        const input = await file(t, 'input'),
          expected = await file(t, 'expected');
        await checked(vm, 'mkdir', ['-p', run]);
        await vm.writeFiles([
          {
            path: prefix + '/stdin',
            content: problem.ioMode === 'file' ? Buffer.alloc(0) : input,
            mode: 0o644,
          },
          ...(problem.ioMode === 'file'
            ? [{ path: run + '/' + problem.inputName, content: input, mode: 0o644 }]
            : []),
        ]);
        await checked(vm, 'chown', ['-R', '65534:65534', run], true);
        await checked(vm, 'chmod', ['0700', run], true);
        // Outer capture directory stays owned by the trusted SDK user.
        const command =
          req.language === 'python'
            ? ['/usr/bin/python3', '-I', folder + '/solution.py']
            : [folder + '/solution'];
        const r = await vm.runCommand({
          cmd: '/usr/local/bin/voj_runner',
          args: [
            String(problem.timeMs),
            String(problem.memoryMb),
            String(problem.stackMb),
            String(problem.outputKb),
            run,
            prefix + '/stdin',
            prefix + '/stdout',
            prefix + '/stderr',
            problem.ioMode === 'file' ? problem.outputName : '',
            ...command,
          ],
          sudo: true,
          timeoutMs: problem.timeMs * 3 + 7000,
        });
        if (r.exitCode !== 0)
          throw new Error('Execution supervisor failed: ' + (await r.stderr()).slice(0, 400));
        const s = JSON.parse((await r.stdout()).trim()) as {
          exit_code: number;
          signal: number;
          cpu_ms: number;
          wall_ms: number;
          peak_kb: number;
          verdict_hint: string;
        };
        const actual = (await vm.readFileToBuffer({ path: prefix + '/stdout' })) || Buffer.alloc(0);
        const stderr = (await vm.readFileToBuffer({ path: prefix + '/stderr' })) || Buffer.alloc(0);
        const verdict: Verdict =
          s.verdict_hint === 'OK'
            ? req.mode === 'custom' ||
              (problem.comparison === 'strict'
                ? actual.equals(expected)
                : compareOutput(
                    expected.toString('utf8'),
                    actual.toString('utf8'),
                    problem.comparison,
                    problem.epsilon,
                  ))
              ? 'AC'
              : 'WA'
            : PRIORITY.includes(s.verdict_hint as Verdict)
              ? (s.verdict_hint as Verdict)
              : 'IE';
        const result: TestResult = {
          id: t.id,
          label: t.label,
          sample: t.sample,
          group: t.group,
          points: t.points,
          verdict,
          cpuMs: s.cpu_ms,
          wallMs: s.wall_ms,
          peakKb: s.peak_kb,
          input: snippet(input),
          expected: req.mode === 'custom' ? undefined : snippet(expected),
          actual: snippet(actual),
          message: stderr.length ? snippet(stderr) : s.signal ? 'Signal ' + s.signal : undefined,
        };
        results.push(result);
        if (persist)
          await db()
            .update(submissions)
            .set({
              results,
              diagnostics,
              passed: results.filter((r) => r.verdict === 'AC').length,
              runtimeMs: Math.max(...results.map((r) => r.cpuMs)),
              peakKb: Math.max(...results.map((r) => r.peakKb)),
            })
            .where(eq(submissions.id, id));
        emit({ type: 'test', index: i + 1, total: cases.length, result });
        await checked(vm, 'rm', ['-rf', '--', prefix], true);
      }
      await finish(PRIORITY.find((v) => results.some((r) => r.verdict === v)) || 'AC');
    } catch (e) {
      console.error(e);
      diagnostics +=
        '\n' +
        (e instanceof HttpError
          ? e.message
          : 'Judge infrastructure error: ' + (e instanceof Error ? e.message : 'Unknown error'));
      infrastructureFailed = true;
      await finish('IE');
    } finally {
      if (vm && dirty) {
        try {
          await checked(vm, 'rm', ['-rf', '--', folder], true);
        } catch (e) {
          console.error('Failed to clean run directory', e);
          infrastructureFailed = true;
        }
      }
      if (vm && infrastructureFailed) await discardWarm();
    }
  });
}
