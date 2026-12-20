import type {
  Contest,
  Problem,
  Submission,
  TestCase,
  TestResult,
  Verdict,
  Language,
} from '@/db/schema';
export type { TestCase, TestResult, Verdict, Language };
export type ContestView = Omit<Contest, 'startsAt' | 'endsAt' | 'createdAt'> & {
  startsAt: string;
  endsAt: string;
  createdAt: string;
};
export type ProblemView = Problem & { tests: TestCase[] };
export type SubmissionView = Omit<
  Submission,
  'createdAt' | 'source' | 'results' | 'diagnostics'
> & { createdAt: string };
export type SubmissionDetail = SubmissionView &
  Pick<Submission, 'source' | 'results' | 'diagnostics'>;
export type SettingsView = {
  ownerName: string;
  publicRead: boolean;
  snapshotId: string | null;
  sandboxId: string | null;
  expiresAt: string | null;
  busy: boolean;
};
export type Data = {
  admin: boolean;
  publicRead: boolean;
  contests: ContestView[];
  currentId?: string;
  problems: ProblemView[];
  submissions: SubmissionView[];
  settings: SettingsView | null;
};
export type JudgeSummary = {
  id: string | null;
  verdict: Verdict;
  results: TestResult[];
  diagnostics: string;
  runtimeMs: number;
  peakKb: number;
  passed: number;
  total: number;
  score: number;
};
export type JudgeEvent = {
  type: 'state' | 'diagnostics' | 'test' | 'final' | 'error' | 'heartbeat' | 'done' | 'log';
  message?: string;
  diagnostics?: string;
  result?: TestResult;
  index?: number;
  total?: number;
} & Partial<JudgeSummary>;
export const languageNames: Record<Language, string> = {
  c: 'C11',
  cpp: 'C++17',
  python: 'Python 3',
};
export const verdictNames: Record<string, string> = {
  AC: 'Accepted',
  WA: 'Wrong answer',
  TLE: 'Time limit exceeded',
  MLE: 'Memory limit exceeded',
  OLE: 'Output limit exceeded',
  RE: 'Runtime error',
  CE: 'Compilation error',
  RL: 'Restriction violation',
  IE: 'Judge error',
  JUDGING: 'Judging',
  QUEUED: 'Queued',
};
export const difficulties = ['Easy', 'Easy-Medium', 'Medium', 'Medium-Hard', 'Hard'] as const;
export function assetUrl(path: string, download = false) {
  return '/api/asset?path=' + encodeURIComponent(path) + (download ? '&download=1' : '');
}
export async function api<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
  method = 'POST',
): Promise<T> {
  const res = await fetch(
    path,
    body === undefined && method === 'POST'
      ? { cache: 'no-store' }
      : {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        },
  );
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Request failed');
  return result;
}
export async function stream(path: string, body: unknown, onEvent: (event: JudgeEvent) => void) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const json = await response.json();
    throw new Error(json.error || 'Request failed');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Streaming is unavailable.');
  const decoder = new TextDecoder();
  let text = '',
    finished = false;
  const handle = (line: string) => {
    if (!line.trim()) return;
    const e = JSON.parse(line) as JudgeEvent;
    if (e.type === 'error') throw new Error(e.message || 'Operation failed');
    if (e.type === 'done' || e.type === 'final') finished = true;
    onEvent(e);
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      const lines = text.split('\n');
      text = lines.pop() || '';
      for (const l of lines) handle(l);
    }
    text += decoder.decode();
    if (text.trim()) handle(text);
    if (!finished)
      throw new Error(
        'The judge stream disconnected before completion. Check Submissions before retrying.',
      );
  } finally {
    reader.releaseLock();
  }
}
export function progress(subs: SubmissionView[], p: string) {
  const s = subs.filter((x) => x.problemId === p);
  return s.some((x) => x.verdict === 'AC') ? 'Solved' : s.length ? 'Attempted' : 'Unsolved';
}
export function formatTime(date: string) {
  return new Date(date).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}
