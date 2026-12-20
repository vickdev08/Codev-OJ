'use client';
import { useState, useEffect, useCallback } from 'react';
import {
  Terminal,
  LayoutDashboard,
  ListOrdered,
  Trophy,
  History,
  Settings,
  Sun,
  Moon,
  ChevronDown,
  Plus,
  LogOut,
  User,
  LockKeyhole,
  ArrowRight,
  RefreshCw,
  FileCode,
  Loader2,
  BookOpen,
} from 'lucide-react';
import {
  api,
  stream,
  type Data,
  type ProblemView,
  type SubmissionView,
  type SubmissionDetail,
  type Language,
  type JudgeSummary,
  type ContestView,
} from './types';
import { Countdown, Empty, ErrorLine, Loading, Modal, VerdictBadge, useNow } from './common';
import { ContestForm } from './contest-form';
import { Overview, ProblemsList, Scoreboard, SubmissionList } from './dashboard';
import { Workspace } from './workspace';
import { ProblemManager } from './problem-manager';
import { SettingsPage } from './settings';
import { VerdictPanel } from './verdict';
const navItems = [
  { label: 'Overview', path: '/overview', icon: LayoutDashboard },
  { label: 'Problems', path: '/problems', icon: ListOrdered },
  { label: 'Scoreboard', path: '/scoreboard', icon: Trophy },
  { label: 'Submissions', path: '/submissions', icon: History },
  { label: 'Settings', path: '/settings', icon: Settings },
];
function Login({ onLogin, error: initialError }: { onLogin: () => void; error?: string }) {
  const [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(initialError || '');
  return (
    <div className="login-shell">
      <section className="login-card panel">
        <div className="brand-icon large">
          <Terminal size={32} />
        </div>
        <div>
          <h1>Welcome to VOJ</h1>
          <p className="muted">Sign in to your personal programming contest workspace.</p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await api('/api/login', { password });
              onLogin();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            <span>Owner password</span>
            <input
              autoComplete="current-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </label>
          <ErrorLine error={error} />
          <button className="primary full" disabled={busy}>
            {busy ? <Loader2 className="spin" size={17} /> : <LockKeyhole size={17} />} Sign in{' '}
            <ArrowRight size={16} />
          </button>
        </form>
        <div className="login-footer">Private workspace · Singapore compute</div>
      </section>
    </div>
  );
}
export function App({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath === '/' ? '/problems' : initialPath),
    [data, setData] = useState<Data | null>(null),
    [contestId, setContestId] = useState(''),
    [dark, setDark] = useState(false),
    [themeReady, setThemeReady] = useState(false),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [contestForm, setContestForm] = useState<false | true | ContestView>(false),
    [loginOpen, setLoginOpen] = useState(false),
    [detail, setDetail] = useState<SubmissionDetail | null>(null),
    [detailLoading, setDetailLoading] = useState(false),
    [loaded, setLoaded] = useState<{ source: string; language: Language } | undefined>(),
    [rejudgeState, setRejudgeState] = useState(''),
    [rejudgeBusy, setRejudgeBusy] = useState(false);
  const navigate = useCallback((p: string) => {
    setPath(p);
    window.history.pushState({}, '', p);
    window.scrollTo({ top: 0 });
  }, []);
  const refresh = useCallback(
    async (id?: string) => {
      setError('');
      try {
        const d = await api<Data>(
          '/api/data' + (id || contestId ? '?contest=' + encodeURIComponent(id || contestId) : ''),
        );
        setData(d);
        if (d.currentId) setContestId(d.currentId);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [contestId],
  );
  useEffect(() => {
    const init = setTimeout(() => {
      void refresh();
    }, 0);
    const pop = () =>
      setPath(window.location.pathname === '/' ? '/problems' : window.location.pathname);
    window.addEventListener('popstate', pop);
    return () => {
      clearTimeout(init);
      window.removeEventListener('popstate', pop);
    };
  }, [refresh]);
  useEffect(() => {
    const timer = setTimeout(() => {
      const mode = localStorage.getItem('voj:theme');
      setDark(
        mode === 'dark' || (!mode && window.matchMedia('(prefers-color-scheme: dark)').matches),
      );
      setThemeReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (themeReady) {
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      localStorage.setItem('voj:theme', dark ? 'dark' : 'light');
    }
  }, [dark, themeReady]);
  useEffect(() => {
    const timer = setInterval(() => {
      void refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);
  const selected = data?.contests.find((c) => c.id === contestId) || data?.contests[0];
  const active = path.split('/')[1] || 'problems',
    pid = path.split('/')[2],
    currentProblem = data?.problems.find((p) => p.id === pid);
  const onOpen = (p: ProblemView) => {
    setLoaded(undefined);
    navigate('/problems/' + p.id);
  };
  const onManage = (p: ProblemView) => navigate('/manage/' + p.id);
  const onAdd = () => navigate('/manage/new');
  const onDetail = async (id: string) => {
    setDetailLoading(true);
    setError('');
    try {
      setDetail(await api<SubmissionDetail>('/api/submissions?id=' + id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDetailLoading(false);
    }
  };
  const rejudge = async (ids: string[]) => {
    setRejudgeBusy(true);
    try {
      for (let i = 0; i < ids.length; i++) {
        const row = data?.submissions.find((s) => s.id === ids[i]);
        if (!row) continue;
        setRejudgeState('Rejudging ' + (i + 1) + '/' + ids.length);
        await stream(
          '/api/judge',
          {
            problemId: row.problemId,
            source: 'rejudge',
            language: row.language,
            mode: 'rejudge',
            submissionId: row.id,
          },
          (e) => {
            if (e.type === 'state') setRejudgeState(i + 1 + '/' + ids.length + ' · ' + e.message);
          },
        );
        if (i > 0 && i % 10 === 0) await new Promise((r) => setTimeout(r, 60000));
      }
      await refresh();
    } finally {
      setRejudgeBusy(false);
      setRejudgeState('');
    }
  };
  const reset = async () => {
    if (
      selected &&
      confirm('Delete all submissions in this contest? Problems and test cases will remain.')
    ) {
      try {
        await api('/api/contest', { action: 'reset', id: selected.id });
        await refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    }
  };
  const now = useNow();
  const warm = Boolean(
    data?.settings?.sandboxId &&
    data.settings.expiresAt &&
    +new Date(data.settings.expiresAt) > now,
  );
  const owner = data?.admin;
  const canView = owner || data?.publicRead;
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="top-left">
          <button className="brand" onClick={() => navigate('/overview')} aria-label="VOJ overview">
            <span className="brand-icon">
              <Terminal size={21} />
            </span>
            <span>
              VOJ<small>VIRTUAL ONLINE JUDGE</small>
            </span>
          </button>
          <nav className="nav-tabs" aria-label="Main navigation">
            {navItems
              .filter((n) => owner || !['/submissions', '/settings'].includes(n.path))
              .map((n) => (
                <button
                  key={n.path}
                  className={
                    active === n.path.slice(1) || (active === 'manage' && n.path === '/problems')
                      ? 'active'
                      : ''
                  }
                  onClick={() => navigate(n.path)}
                >
                  <n.icon size={16} />
                  <span>{n.label}</span>
                </button>
              ))}
          </nav>
        </div>
        <div className="top-right">
          {owner && (
            <button className="snapshot-pill" onClick={() => navigate('/settings')}>
              <span className={'status-dot ' + (warm ? 'warm' : '')} />
              {warm ? 'Warm' : data?.settings?.snapshotId ? 'Sleeping' : 'Not built'}
            </button>
          )}
          <button
            className="icon-btn theme-btn"
            onClick={() => setDark(!dark)}
            aria-label={dark ? 'Light mode' : 'Dark mode'}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </header>
      {canView && selected && (
        <div className="contest-strip">
          <div className="contest-selector">
            <span className="mini-label">CONTEST</span>
            <div className="select-wrap">
              <select
                value={selected.id}
                onChange={(e) => {
                  if (e.target.value === 'new') {
                    setContestForm(true);
                    return;
                  }
                  setContestId(e.target.value);
                  void refresh(e.target.value);
                  navigate('/problems');
                }}
              >
                {data!.contests.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                {owner && <option value="new">+ New contest</option>}
              </select>
              <ChevronDown size={15} />
            </div>
          </div>
          <div className="strip-right">
            <div className="time-left">
              <span className="mini-label">TIME LEFT</span>
              <strong>
                <Countdown end={selected.endsAt} />
              </strong>
            </div>
            {owner ? (
              <>
                <button className="owner-chip" onClick={() => navigate('/settings')}>
                  <span className="avatar">{data?.settings?.ownerName.slice(0, 1) || 'V'}</span>
                  <span>
                    <small>Logged in as</small>
                    <strong>{data?.settings?.ownerName || 'OWNER'}</strong>
                  </span>
                </button>
                <button
                  className="icon-btn"
                  aria-label="Sign out"
                  onClick={async () => {
                    await api('/api/logout', {});
                    setDetail(null);
                    void refresh();
                    navigate('/problems');
                  }}
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : (
              <button className="secondary" onClick={() => setLoginOpen(true)}>
                <User size={16} /> Sign in
              </button>
            )}
          </div>
        </div>
      )}
      <main className={'main ' + (active === 'problems' && pid ? 'workspace-main' : '')}>
        {loading ? (
          <Loading />
        ) : !data ? (
          <>
            <Empty
              title="Database connection required"
              description="Link a PostgreSQL database, set the environment variables and run the seed command."
              action={
                <button className="secondary" onClick={() => void refresh()}>
                  <RefreshCw size={16} /> Retry connection
                </button>
              }
            />
            <ErrorLine error={error} />
          </>
        ) : !canView ? (
          <Login onLogin={() => void refresh()} />
        ) : (
          <>
            {error && <ErrorLine error={error} />}
            {!selected && active !== 'settings' ? (
              <Empty
                title="No contests yet"
                description="Create a contest and add your first practice problems."
                action={
                  owner && (
                    <button className="primary" onClick={() => setContestForm(true)}>
                      <Plus size={17} /> New contest
                    </button>
                  )
                }
              />
            ) : null}
            {selected && active === 'overview' && (
              <Overview
                data={data}
                contest={selected}
                onNew={() => setContestForm(true)}
                onEdit={() => setContestForm(selected)}
                onAdd={onAdd}
                onReset={() => void reset()}
                onOpen={onOpen}
                onSubmissions={() => navigate('/submissions')}
              />
            )}
            {selected && active === 'problems' && !pid && (
              <ProblemsList
                data={data}
                contest={selected}
                onOpen={onOpen}
                onManage={onManage}
                onAdd={onAdd}
                onRefresh={() => void refresh()}
              />
            )}
            {selected &&
              active === 'problems' &&
              pid &&
              (currentProblem ? (
                <Workspace
                  key={pid + String(loaded?.source || '').slice(0, 40)}
                  problem={currentProblem}
                  admin={owner || false}
                  dark={dark}
                  onBack={() => navigate('/problems')}
                  onManage={() => onManage(currentProblem)}
                  onComplete={() => void refresh()}
                  loaded={loaded}
                />
              ) : (
                <Empty
                  title="Problem not found"
                  action={
                    <button className="secondary" onClick={() => navigate('/problems')}>
                      Back to problems
                    </button>
                  }
                />
              ))}
            {owner && selected && active === 'manage' && (
              <ProblemManager
                key={pid || 'new'}
                problem={currentProblem}
                contestId={selected.id}
                usedCodes={data.problems.map((p) => p.code)}
                onBack={() => {
                  navigate('/problems');
                  void refresh();
                }}
                onSave={() => {
                  navigate('/problems');
                  void refresh();
                }}
              />
            )}
            {selected && active === 'scoreboard' && (
              <Scoreboard data={data} contest={selected} onSubmission={(id) => void onDetail(id)} />
            )}
            {owner && active === 'submissions' && (
              <SubmissionList
                data={data}
                onDetail={(s: SubmissionView) => void onDetail(s.id)}
                onRejudge={rejudge}
              />
            )}
            {owner && active === 'settings' && data.settings && (
              <SettingsPage settings={data.settings} onRefresh={() => void refresh()} />
            )}
            {!owner && ['manage', 'settings', 'submissions'].includes(active) && (
              <Empty
                title="Owner access required"
                action={
                  <button className="primary" onClick={() => setLoginOpen(true)}>
                    Sign in
                  </button>
                }
              />
            )}
            {!['overview', 'problems', 'scoreboard', 'submissions', 'settings', 'manage'].includes(
              active,
            ) && (
              <Empty
                title="Page not found"
                action={
                  <button className="secondary" onClick={() => navigate('/problems')}>
                    Back to problems
                  </button>
                }
              />
            )}
          </>
        )}
      </main>
      <footer>
        <span>VOJ · Virtual Online Judge</span>
        <span>
          Singapore <span className="muted">/</span> Personal practice
        </span>
      </footer>
      {contestForm && (
        <ContestForm
          contest={typeof contestForm === 'object' ? contestForm : undefined}
          onClose={() => setContestForm(false)}
          onSave={(id) => {
            setContestForm(false);
            setContestId(id);
            void refresh(id);
            navigate('/overview');
          }}
        />
      )}
      {loginOpen && (
        <Modal title="Owner sign in" onClose={() => setLoginOpen(false)}>
          <Login
            onLogin={() => {
              setLoginOpen(false);
              void refresh();
            }}
          />
        </Modal>
      )}
      {(detail || detailLoading) && (
        <Modal wide title="Submission details" onClose={() => setDetail(null)}>
          {detailLoading ? (
            <Loading />
          ) : (
            detail && (
              <div className="form-body">
                <div className="row-between">
                  <div className="section-title">
                    <VerdictBadge verdict={detail.verdict} />
                    <strong>{data?.problems.find((p) => p.id === detail.problemId)?.title}</strong>
                  </div>
                  <div className="actions">
                    <button
                      disabled={rejudgeBusy}
                      className="secondary"
                      onClick={async () => {
                        try {
                          await rejudge([detail.id]);
                          await onDetail(detail.id);
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      <RefreshCw size={16} /> Rejudge
                    </button>
                    <button
                      className="primary"
                      onClick={() => {
                        setLoaded({ source: detail.source, language: detail.language });
                        navigate('/problems/' + detail.problemId);
                        setDetail(null);
                      }}
                    >
                      <FileCode size={16} /> Load into editor
                    </button>
                  </div>
                </div>
                <details open className="source-detail">
                  <summary>
                    <BookOpen size={16} /> Source code
                  </summary>
                  <pre>{detail.source}</pre>
                </details>
                <VerdictPanel summary={{ ...detail, id: detail.id } as JudgeSummary} />
              </div>
            )
          )}
        </Modal>
      )}
      {rejudgeBusy && (
        <div className="toast">
          <Loader2 size={17} className="spin" />
          {rejudgeState || 'Rejudging submissions…'}
        </div>
      )}
    </div>
  );
}
