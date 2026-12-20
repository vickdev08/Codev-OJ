'use client';
import { useState } from 'react';
import { firstAcceptedByProblem } from '@/lib/scoreboard';
import {
  ArrowUpRight,
  CheckCircle2,
  Target,
  Send,
  TrendingUp,
  Plus,
  FileText,
  Search,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
  Edit3,
  RotateCcw,
  Trophy,
  Clock,
  ChevronRight,
} from 'lucide-react';
import { Badge, Countdown, Empty, VerdictBadge, ErrorLine, useNow } from './common';
import {
  api,
  formatTime,
  languageNames,
  progress,
  type Data,
  type ContestView,
  type ProblemView,
  type SubmissionView,
} from './types';
export function Overview({
  data,
  contest,
  onNew,
  onAdd,
  onEdit,
  onReset,
  onOpen,
  onSubmissions,
}: {
  data: Data;
  contest: ContestView;
  onNew: () => void;
  onAdd: () => void;
  onEdit: () => void;
  onReset: () => void;
  onOpen: (p: ProblemView) => void;
  onSubmissions: () => void;
}) {
  const now = useNow();
  const solved = data.problems.filter((p) => progress(data.submissions, p.id) === 'Solved').length,
    attempted = data.problems.filter((p) => progress(data.submissions, p.id) !== 'Unsolved').length,
    accepted = data.submissions.filter((s) => s.verdict === 'AC').length,
    rate = data.submissions.length ? Math.round((accepted / data.submissions.length) * 100) : 0;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONTEST OVERVIEW</div>
          <h1>Practice overview</h1>
          <p>Keep track of your progress and pick up where you left off.</p>
        </div>
        {data.admin && (
          <div className="actions">
            <button className="secondary" onClick={onEdit}>
              <Edit3 size={16} /> Edit contest
            </button>
            <button className="primary" onClick={onAdd}>
              <Plus size={17} /> Add problem
            </button>
          </div>
        )}
      </div>
      <section className="contest-banner">
        <div>
          <Badge tone="mint">
            <Clock size={13} />{' '}
            {+new Date(contest.endsAt) > now ? 'Contest active' : 'Contest ended'}
          </Badge>
          <h2>{contest.name}</h2>
          <span>Time remaining</span>
          <div className="banner-time">
            <Countdown end={contest.endsAt} />
          </div>
        </div>
        <div className="banner-progress">
          <div className="row-between">
            <span>Problems solved</span>
            <strong>
              {solved} / {data.problems.length}
            </strong>
          </div>
          <div className="progress">
            <div
              style={{
                width: (data.problems.length ? (solved / data.problems.length) * 100 : 0) + '%',
              }}
            />
          </div>
          <span>{data.problems.length - solved} remaining</span>
        </div>
      </section>
      <div className="stats-grid">
        {[
          { label: 'Solved', value: solved, icon: CheckCircle2, sub: 'Accepted problems' },
          { label: 'Attempted', value: attempted, icon: Target, sub: 'Problems attempted' },
          {
            label: 'Submissions',
            value: data.submissions.length,
            icon: Send,
            sub: 'Total judge submissions',
          },
          {
            label: 'Acceptance rate',
            value: rate + '%',
            icon: TrendingUp,
            sub: 'Accepted submissions',
          },
        ].map((s) => (
          <section key={s.label} className="panel stat">
            <div className="row-between">
              <span>{s.label}</span>
              <s.icon size={19} />
            </div>
            <strong>{s.value}</strong>
            <small>{s.sub}</small>
          </section>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Recent submissions</h2>
            {data.admin && (
              <button className="ghost" onClick={onSubmissions}>
                View all <ArrowUpRight size={15} />
              </button>
            )}
          </div>
          {!data.submissions.length ? (
            <Empty
              title="No submissions yet"
              description="Solve a problem to start building your history."
            />
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Problem</th>
                    <th>Language</th>
                    <th>Verdict</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {data.submissions.slice(0, 6).map((s) => (
                    <tr key={s.id}>
                      <td>{data.problems.find((p) => p.id === s.problemId)?.title || 'Problem'}</td>
                      <td>{languageNames[s.language]}</td>
                      <td>
                        <VerdictBadge verdict={s.verdict} />
                      </td>
                      <td className="muted">{formatTime(s.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>Next problems</h2>
            <Badge>{data.problems.length - solved} left</Badge>
          </div>
          {data.problems
            .filter((p) => progress(data.submissions, p.id) !== 'Solved')
            .slice(0, 5)
            .map((p) => (
              <button key={p.id} className="next-problem" onClick={() => onOpen(p)}>
                <span className="letter">{p.code}</span>
                <span>
                  <strong>{p.title}</strong>
                  <small>{p.topic}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          {data.admin && (
            <div className="quick-actions">
              <button className="secondary" onClick={onNew}>
                <Plus size={16} /> New contest
              </button>
              <button className="secondary" onClick={onReset}>
                <RotateCcw size={16} /> Reset progress
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
export function ProblemsList({
  data,
  contest,
  onOpen,
  onManage,
  onAdd,
  onRefresh,
}: {
  data: Data;
  contest: ContestView;
  onOpen: (p: ProblemView) => void;
  onManage: (p: ProblemView) => void;
  onAdd: () => void;
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState(''),
    [topic, setTopic] = useState('All topics'),
    [difficulty, setDifficulty] = useState('All difficulties'),
    [status, setStatus] = useState('All statuses'),
    [error, setError] = useState('');
  const list = data.problems.filter(
    (p) =>
      (p.title + ' ' + p.code + ' ' + p.topic).toLowerCase().includes(search.toLowerCase()) &&
      (topic === 'All topics' || p.topic === topic) &&
      (difficulty === 'All difficulties' || p.difficulty === difficulty) &&
      (status === 'All statuses' || progress(data.submissions, p.id) === status),
  );
  const reorder = async (p: ProblemView, direction: string) => {
    try {
      await api('/api/contest', { action: 'reorder', id: contest.id, problemId: p.id, direction });
      onRefresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{contest.name}</div>
          <h1>Contest problems</h1>
          <p>Browse the problem set, read statements and submit solutions.</p>
        </div>
        {data.admin && (
          <button className="primary" onClick={onAdd}>
            <Plus size={18} /> Add problem
          </button>
        )}
      </div>
      <div className="panel filter-bar">
        <div className="search">
          <Search size={18} />
          <input
            aria-label="Search problems"
            placeholder="Search problems…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-group">
          <SlidersHorizontal size={16} />
          <select aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option>All topics</option>
            {[...new Set(data.problems.map((p) => p.topic))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="Difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
          >
            <option>All difficulties</option>
            {[...new Set(data.problems.map((p) => p.difficulty))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>All statuses</option>
            <option>Solved</option>
            <option>Attempted</option>
            <option>Unsolved</option>
          </select>
        </div>
      </div>
      <div className="list-heading">
        <strong>
          {list.length} {list.length === 1 ? 'problem' : 'problems'}
        </strong>
        <span>
          {data.problems.filter((p) => progress(data.submissions, p.id) === 'Solved').length} solved
          of {data.problems.length}
        </span>
      </div>
      <ErrorLine error={error} />
      <div className="problem-list">
        {list.map((p) => {
          const state = progress(data.submissions, p.id);
          return (
            <article className="panel problem-row" key={p.id}>
              <div className={'letter ' + (state === 'Solved' ? 'solved' : '')}>{p.code}</div>
              <div className="problem-main">
                <button className="problem-title" onClick={() => onOpen(p)}>
                  {p.title}
                </button>
                <div className="row-wrap">
                  <Badge tone="info">{p.topic}</Badge>
                  <Badge
                    tone={
                      p.difficulty.includes('Hard')
                        ? 'warning'
                        : p.difficulty.includes('Medium')
                          ? 'neutral'
                          : 'success'
                    }
                  >
                    {p.difficulty}
                  </Badge>
                  <span className="tiny muted">
                    {p.timeMs / 1000}s · {p.memoryMb} MB
                  </span>
                </div>
              </div>
              <Badge
                tone={
                  state === 'Solved' ? 'success' : state === 'Attempted' ? 'warning' : 'neutral'
                }
              >
                {state}
              </Badge>
              <div className="problem-actions">
                <button className="secondary" onClick={() => onOpen(p)}>
                  <FileText size={16} /> Problem statement
                </button>
                <button className="primary" onClick={() => onOpen(p)}>
                  Solve <ChevronRight size={15} />
                </button>
                {data.admin && (
                  <>
                    <button className="ghost" onClick={() => onManage(p)}>
                      Manage
                    </button>
                    <div className="reorder">
                      <button
                        aria-label={'Move ' + p.code + ' up'}
                        onClick={() => void reorder(p, 'up')}
                        disabled={data.problems[0]?.id === p.id}
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        aria-label={'Move ' + p.code + ' down'}
                        onClick={() => void reorder(p, 'down')}
                        disabled={data.problems.at(-1)?.id === p.id}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!list.length && (
        <Empty
          title="No matching problems"
          description="Change the search filters or add a new problem."
          action={
            data.admin && (
              <button className="secondary" onClick={onAdd}>
                <Plus size={16} /> Add problem
              </button>
            )
          }
        />
      )}
    </>
  );
}
export function Scoreboard({
  data,
  contest,
  onSubmission,
}: {
  data: Data;
  contest: ContestView;
  onSubmission: (id: string) => void;
}) {
  const firstSolves = firstAcceptedByProblem(data.submissions);
  const cells = data.problems.map((p) => {
    const ss = data.submissions
      .filter((s) => s.problemId === p.id)
      .sort(
        (a, b) =>
          +new Date(a.createdAt) - +new Date(b.createdAt) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
    const first = ss.findIndex((s) => s.verdict === 'AC');
    const failures = (first >= 0 ? ss.slice(0, first) : ss).filter(
      (s) => !['IE', 'QUEUED', 'JUDGING'].includes(s.verdict),
    ).length;
    const count = failures + (first >= 0 ? 1 : 0);
    const minutes =
      first >= 0
        ? Math.max(
            0,
            Math.floor((+new Date(ss[first].createdAt) - +new Date(contest.startsAt)) / 60000),
          )
        : 0;
    return {
      p,
      ss,
      first,
      firstSolve: first >= 0 && ss[first].id === firstSolves.get(p.id)?.id,
      count,
      minutes,
      penalty: first >= 0 ? minutes + failures * contest.penalty : 0,
      score: Math.max(0, ...ss.map((s) => s.score)),
    };
  });
  const solved = cells.filter((c) => c.first >= 0).length,
    penalty = cells.reduce((n, c) => n + c.penalty, 0),
    attempts = cells.reduce((n, c) => n + c.count, 0),
    score = cells.reduce((n, c) => n + c.score, 0);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{contest.name}</div>
          <h1>Scoreboard</h1>
          <p>
            ICPC-style ranking · {contest.penalty} minute penalty per failed submission before
            acceptance
          </p>
        </div>
        <Badge tone="info">
          <Trophy size={15} /> Personal contest
        </Badge>
      </div>
      <div className="stats-grid three">
        <section className="panel stat">
          <span>Solved</span>
          <strong>
            {solved}/{data.problems.length}
          </strong>
        </section>
        <section className="panel stat">
          <span>Total penalty</span>
          <strong>
            {penalty} <small>min</small>
          </strong>
        </section>
        <section className="panel stat">
          <span>Attempts</span>
          <strong>{attempts}</strong>
        </section>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>Contest standings</h2>
          <Badge>{score} subtask points</Badge>
        </div>
        <div className="table-scroll">
          <table className="scoreboard">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Contestant</th>
                <th>Solved</th>
                <th>Penalty</th>
                {cells.map((c) => (
                  <th key={c.p.id} title={c.p.title}>
                    {c.p.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td>
                  <strong>{data.settings?.ownerName || 'Contestant'}</strong>
                </td>
                <td className="mono">{solved}</td>
                <td className="mono">{penalty}</td>
                {cells.map(({ p, ss, first, firstSolve, count, minutes }) => (
                  <td key={p.id}>
                    <button
                      disabled={!data.admin || !ss.length}
                      className={
                        'score-cell ' +
                        (firstSolve
                          ? 'cell-first'
                          : first >= 0
                            ? 'cell-ac'
                            : count
                              ? 'cell-wa'
                              : '')
                      }
                      title={firstSolve ? 'First to solve · ' + count + ' attempt(s)' : undefined}
                      onClick={() => onSubmission((first >= 0 ? ss[first] : ss.at(-1))!.id)}
                    >
                      {first >= 0 ? (
                        <>
                          <strong>{firstSolve ? '1st' : '+' + (count > 1 ? count - 1 : '')}</strong>
                          {firstSolve && <small>{'+' + (count > 1 ? count - 1 : '')}</small>}
                          <small>{minutes} min</small>
                        </>
                      ) : count ? (
                        <>
                          <strong>−{count}</strong>
                          <small>{ss.at(-1)?.verdict}</small>
                        </>
                      ) : (
                        <span>—</span>
                      )}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="score-legend">
          <span className="pill first-solve-legend">First to solve</span>
          <Badge tone="success">Accepted</Badge>
          <Badge tone="danger">Attempted</Badge>
          <Badge>Unattempted</Badge>
        </div>
      </section>
    </>
  );
}
export function SubmissionList({
  data,
  onDetail,
  onRejudge,
}: {
  data: Data;
  onDetail: (s: SubmissionView) => void;
  onRejudge: (ids: string[]) => Promise<void>;
}) {
  const [q, setQ] = useState(''),
    [prob, setProb] = useState('all'),
    [lang, setLang] = useState('all'),
    [verdict, setVerdict] = useState('all'),
    [origin, setOrigin] = useState('all'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const rows = data.submissions.filter(
    (s) =>
      (prob === 'all' || s.problemId === prob) &&
      (lang === 'all' || s.language === lang) &&
      (verdict === 'all' || s.verdict === verdict) &&
      (origin === 'all' || s.origin === origin) &&
      ((data.problems.find((p) => p.id === s.problemId)?.title || '') + ' ' + s.id)
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Submissions</h1>
          <p>Inspect verdicts, source files, compiler output and test results.</p>
        </div>
        <button
          className="secondary"
          disabled={busy || prob === 'all' || !rows.length}
          onClick={async () => {
            if (
              !confirm(
                'Rejudge all submissions for this problem, including those outside other filters?',
              )
            )
              return;
            setBusy(true);
            setError('');
            try {
              await onRejudge(
                data.submissions.filter((s) => s.problemId === prob).map((s) => s.id),
              );
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <RotateCcw size={16} />
          {busy ? 'Rejudging…' : 'Rejudge problem'}
        </button>
      </div>
      <ErrorLine error={error} />
      <div className="panel filter-bar">
        <div className="search">
          <Search size={17} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search submissions…"
          />
        </div>
        <div className="filter-group">
          <select value={prob} onChange={(e) => setProb(e.target.value)}>
            <option value="all">All problems</option>
            {data.problems.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.title}
              </option>
            ))}
          </select>
          <select value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="all">All languages</option>
            {Object.entries(languageNames).map(([l, n]) => (
              <option value={l} key={l}>
                {n}
              </option>
            ))}
          </select>
          <select value={verdict} onChange={(e) => setVerdict(e.target.value)}>
            <option value="all">All verdicts</option>
            {['AC', 'WA', 'CE', 'RL', 'TLE', 'MLE', 'OLE', 'RE', 'IE', 'JUDGING', 'QUEUED'].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
          <select value={origin} onChange={(e) => setOrigin(e.target.value)}>
            <option value="all">All origins</option>
            <option value="editor">Editor</option>
            <option value="file">File</option>
          </select>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <strong>{rows.length} submissions</strong>
        </div>
        {!rows.length ? (
          <Empty
            title="No submissions found"
            description="Submitted solutions appear here with their verdicts."
          />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time (Jakarta)</th>
                  <th>Problem</th>
                  <th>Language</th>
                  <th>Verdict</th>
                  <th>Tests</th>
                  <th>Runtime</th>
                  <th>Memory</th>
                  <th>Origin</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td className="muted">{formatTime(s.createdAt)}</td>
                    <td>
                      <strong>
                        {data.problems.find((p) => p.id === s.problemId)?.title || 'Unknown'}
                      </strong>
                    </td>
                    <td>{languageNames[s.language]}</td>
                    <td>
                      <VerdictBadge verdict={s.verdict} />
                    </td>
                    <td className="mono">
                      {s.passed}/{s.total}
                    </td>
                    <td className="mono">{s.runtimeMs} ms</td>
                    <td className="mono">{(s.peakKb / 1024).toFixed(1)} MB</td>
                    <td>{s.origin}</td>
                    <td>
                      <button className="ghost" onClick={() => onDetail(s)}>
                        Details <ChevronRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
