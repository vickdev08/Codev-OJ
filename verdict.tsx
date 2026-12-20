'use client';
import { useState } from 'react';
import { CheckCircle2, ChevronDown, Clock, Cpu, Eye, EyeOff, Terminal } from 'lucide-react';
import { Badge, VerdictBadge } from './common';
import type { JudgeSummary, TestResult } from './types';
import { verdictNames } from './types';
function Diff({ r, mask }: { r: TestResult; mask: boolean }) {
  const hidden = !r.sample && mask;
  const show = (v?: string) => (hidden ? 'Hidden test data' : (v ?? '—'));
  return (
    <div className="test-detail">
      <div className="test-input">
        <span className="mini-label">INPUT</span>
        <pre>{show(r.input)}</pre>
      </div>
      <div className="diff">
        <div>
          <span className="mini-label">EXPECTED</span>
          <pre className={r.verdict === 'WA' ? 'expected' : ''}>{show(r.expected)}</pre>
        </div>
        <div>
          <span className="mini-label">ACTUAL</span>
          <pre className={r.verdict === 'WA' ? 'actual' : ''}>{show(r.actual)}</pre>
        </div>
      </div>
      {r.message && !hidden && <pre className="diagnostic">{r.message}</pre>}
    </div>
  );
}
export function VerdictPanel({
  summary,
  results = [],
  state,
  diagnostics,
  busy,
}: {
  summary?: JudgeSummary | null;
  results?: TestResult[];
  state?: string;
  diagnostics?: string;
  busy?: boolean;
}) {
  const [mask, setMask] = useState(true);
  const list = summary?.results ?? results;
  const groups = [...new Set(list.map((r) => r.group).filter(Boolean))];
  return (
    <section className="panel verdict-panel">
      <div className="panel-head">
        <div className="section-title">
          <Terminal size={18} />
          <h3>Judge output</h3>
        </div>
        <button className="ghost small" onClick={() => setMask(!mask)}>
          {mask ? <EyeOff size={15} /> : <Eye size={15} />}{' '}
          {mask ? 'Hidden tests masked' : 'Show hidden tests'}
        </button>
      </div>
      {summary ? (
        <>
          <div className={'verdict-summary ' + (summary.verdict === 'AC' ? 'accepted' : '')}>
            <div>
              <VerdictBadge verdict={summary.verdict} />
              <h3>{verdictNames[summary.verdict] || summary.verdict}</h3>
              <span className="muted">
                {summary.passed} / {summary.total} tests passed
              </span>
            </div>
            <div className="metrics">
              <span>
                <Clock size={15} />
                {summary.runtimeMs} ms
              </span>
              <span>
                <Cpu size={15} />
                {(summary.peakKb / 1024).toFixed(2)} MB
              </span>
            </div>
          </div>
          <div className="progress">
            <div
              style={{ width: (summary.total ? (summary.passed / summary.total) * 100 : 0) + '%' }}
            />
          </div>
        </>
      ) : state ? (
        <div className="state-line">
          <span className={busy ? 'pulse' : ''} />
          <strong>{state}</strong>
        </div>
      ) : (
        <div className="verdict-empty">
          <Terminal size={25} />
          <p>Run samples or submit a solution to see the results.</p>
        </div>
      )}
      {(summary?.diagnostics || diagnostics) && (
        <details className="diagnostics">
          <summary>
            Compiler diagnostics <ChevronDown size={14} />
          </summary>
          <pre>{summary?.diagnostics || diagnostics}</pre>
        </details>
      )}
      {groups.length > 0 && (
        <div className="group-row">
          {groups.map((g) => {
            const rs = list.filter((r) => r.group === g);
            return (
              <Badge key={g} tone={rs.every((r) => r.verdict === 'AC') ? 'success' : 'warning'}>
                {g} · {rs.filter((r) => r.verdict === 'AC').length}/{rs.length} ·{' '}
                {rs.every((r) => r.verdict === 'AC') ? rs.reduce((n, r) => n + r.points, 0) : 0} pts
              </Badge>
            );
          })}
        </div>
      )}
      {list.map((r, i) => (
        <details className="test-result" key={r.id}>
          <summary>
            <div className="test-name">
              {r.verdict === 'AC' ? (
                <CheckCircle2 size={16} className="good" />
              ) : (
                <ChevronDown size={16} />
              )}{' '}
              Test {i + 1} <span className="muted">{r.sample ? r.label : 'Hidden'}</span>
            </div>
            <div className="test-stats">
              <span>{r.cpuMs} ms</span>
              <span>{(r.peakKb / 1024).toFixed(1)} MB</span>
              <VerdictBadge verdict={r.verdict} />
            </div>
          </summary>
          <Diff r={r} mask={mask} />
        </details>
      ))}
    </section>
  );
}
