'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import {
  ArrowLeft,
  BookOpen,
  Download,
  ExternalLink,
  FileCode,
  FileText,
  Play,
  Send,
  Upload,
  Terminal,
  Settings,
  Clock,
  Cpu,
} from 'lucide-react';
import { Badge, ErrorLine, Modal } from './common';
import { VerdictPanel } from './verdict';
import {
  assetUrl,
  languageNames,
  stream,
  type ProblemView,
  type Language,
  type JudgeSummary,
  type TestResult,
} from './types';
const CodeMirror = dynamic(() => import('@uiw/react-codemirror'), { ssr: false });
const templates: Record<Language, string> = {
  c: '#include <stdio.h>\n\nint main(void) {\n    // Your solution\n    return 0;\n}\n',
  cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n',
  python: 'def main():\n    pass\n\nif __name__ == "__main__":\n    main()\n',
};
function getDraft(id: string, lang: Language) {
  try {
    return localStorage.getItem('voj:draft:' + id + ':' + lang) ?? templates[lang];
  } catch {
    return templates[lang];
  }
}
export function Workspace({
  problem,
  admin,
  dark,
  onBack,
  onManage,
  onComplete,
  loaded,
}: {
  problem: ProblemView;
  admin: boolean;
  dark: boolean;
  onBack: () => void;
  onManage: () => void;
  onComplete: () => void;
  loaded?: { source: string; language: Language };
}) {
  const [lang, setLang] = useState<Language>(loaded?.language || 'c'),
    [code, setCode] = useState(
      () => loaded?.source || getDraft(problem.id, loaded?.language || 'c'),
    );
  const [tab, setTab] = useState<'editor' | 'file'>('editor'),
    [filename, setFilename] = useState(''),
    [custom, setCustom] = useState(false),
    [customInput, setCustomInput] = useState(''),
    [busy, setBusy] = useState(false),
    [state, setState] = useState(''),
    [error, setError] = useState(''),
    [results, setResults] = useState<TestResult[]>([]),
    [summary, setSummary] = useState<JudgeSummary | null>(null),
    [diagnostics, setDiagnostics] = useState(''),
    [showMarkdown, setShowMarkdown] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      localStorage.setItem('voj:draft:' + problem.id + ':' + lang, code);
    } catch {}
  }, [problem.id, lang, code]);
  const chooseLang = (l: Language) => {
    setLang(l);
    setCode(getDraft(problem.id, l));
  };
  const loadFile = async (f?: File) => {
    if (!f) return;
    const ext = f.name.split('.').pop()?.toLowerCase();
    const l =
      ext === 'c' ? 'c' : ext === 'cpp' || ext === 'cc' ? 'cpp' : ext === 'py' ? 'python' : null;
    if (!l || f.size > 200000) {
      setError('Choose a C, C++ or Python source file under 200 KB.');
      return;
    }
    setFilename(f.name);
    setLang(l);
    setCode(await f.text());
    setTab('file');
    setError('');
  };
  const run = useCallback(
    async (mode: 'submit' | 'samples' | 'custom') => {
      if (!admin || busy) return;
      setBusy(true);
      setState('QUEUED');
      setError('');
      setResults([]);
      setSummary(null);
      setDiagnostics('');
      try {
        await stream(
          '/api/judge',
          {
            problemId: problem.id,
            language: lang,
            source: code,
            origin: tab === 'file' ? 'file' : 'editor',
            mode,
            customInput: mode === 'custom' ? customInput : undefined,
          },
          (e) => {
            if (e.type === 'state') setState(e.message || '');
            if (e.type === 'diagnostics') setDiagnostics(e.diagnostics || '');
            if (e.type === 'test' && e.result) setResults((prev) => [...prev, e.result!]);
            if (e.type === 'final') setSummary(e as JudgeSummary);
          },
        );
        if (mode === 'submit') onComplete();
      } catch (e) {
        setError((e as Error).message);
        setState('Run interrupted');
      } finally {
        setBusy(false);
      }
    },
    [admin, busy, problem.id, lang, code, tab, customInput, onComplete],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void run('submit');
      } else if ((e.ctrlKey || e.metaKey) && e.key === "'") {
        e.preventDefault();
        void run('samples');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [run]);
  const pdf = problem.pdfPath ? assetUrl(problem.pdfPath) : null;
  return (
    <>
      <div className="workspace-title">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={17} /> Problems
        </button>
        <div className="title-row">
          <div className="letter big">{problem.code}</div>
          <div>
            <h1>{problem.title}</h1>
            <div className="row-wrap">
              <Badge tone="info">{problem.topic}</Badge>
              <Badge>{problem.difficulty}</Badge>
            </div>
          </div>
        </div>
        {admin && (
          <button className="secondary" onClick={onManage}>
            <Settings size={16} /> Manage problem
          </button>
        )}
      </div>
      <div className="workspace-grid">
        <section className="panel statement-pane">
          <div className="panel-head">
            <div className="section-title">
              <BookOpen size={18} />
              <h3>Problem statement</h3>
            </div>
            {pdf && (
              <div className="actions">
                <button className="ghost small" onClick={() => setShowMarkdown(!showMarkdown)}>
                  {showMarkdown ? 'PDF' : 'Markdown'}
                </button>
                <a
                  className="icon-btn"
                  href={assetUrl(problem.pdfPath!, true)}
                  aria-label="Download PDF"
                >
                  <Download size={17} />
                </a>
                <a
                  className="icon-btn"
                  href={pdf}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open PDF"
                >
                  <ExternalLink size={17} />
                </a>
              </div>
            )}
          </div>
          <div className="constraints">
            <Badge>
              <Clock size={13} />
              {problem.timeMs / 1000}s
            </Badge>
            <Badge>
              <Cpu size={13} />
              {problem.memoryMb} MB
            </Badge>
            <Badge>
              {problem.ioMode === 'file'
                ? problem.inputName + ' → ' + (problem.outputName || 'stdout')
                : 'stdin → stdout'}
            </Badge>
            <Badge>{problem.comparison} checker</Badge>
          </div>
          {problem.headers.length > 0 && (
            <div className="rule-line">
              <strong>Allowed headers</strong>
              <span className="mono">{problem.headers.map((h) => '<' + h + '>').join(', ')}</span>
            </div>
          )}
          {problem.forbidden.length > 0 && (
            <div className="rule-line">
              <strong>Forbidden</strong>
              <span className="mono">{problem.forbidden.join(', ')}</span>
            </div>
          )}
          {pdf && !showMarkdown ? (
            <iframe className="pdf" src={pdf + '#toolbar=0'} title={problem.title + ' PDF'} />
          ) : (
            <article className="markdown">
              <ReactMarkdown>
                {problem.statement || 'No Markdown statement has been added.'}
              </ReactMarkdown>
            </article>
          )}
          {problem.attachments.length > 0 && (
            <div className="attachment-row">
              {problem.attachments.map((a) => (
                <a key={a.path} href={assetUrl(a.path, true)} className="secondary">
                  <FileText size={15} />
                  {a.name}
                  <Download size={14} />
                </a>
              ))}
            </div>
          )}
        </section>
        <div className="workspace-right">
          <section className="panel editor-pane">
            <div className="panel-head">
              <div className="section-title">
                <FileCode size={18} />
                <h3>Solution</h3>
              </div>
              <select
                className="language"
                aria-label="Language"
                value={lang}
                onChange={(e) => chooseLang(e.target.value as Language)}
                disabled={busy}
              >
                {Object.entries(languageNames).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="mini-tabs">
              <button className={tab === 'editor' ? 'active' : ''} onClick={() => setTab('editor')}>
                <FileCode size={15} /> Write / Paste Code
              </button>
              <button className={tab === 'file' ? 'active' : ''} onClick={() => setTab('file')}>
                <Upload size={15} /> Upload Source File
              </button>
            </div>
            {tab === 'file' && (
              <div
                className="dropzone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void loadFile(e.dataTransfer.files[0]);
                }}
              >
                <input
                  type="file"
                  accept=".c,.cpp,.cc,.py"
                  ref={fileRef}
                  hidden
                  onChange={(e) => void loadFile(e.target.files?.[0])}
                />
                <button className="secondary" onClick={() => fileRef.current?.click()}>
                  <Upload size={15} />
                  {filename || 'Choose source file'}
                </button>
                <span className="muted">or drop it here · editable preview below</span>
              </div>
            )}
            <CodeMirror
              value={code}
              height="345px"
              theme={dark ? 'dark' : 'light'}
              extensions={[lang === 'python' ? python() : cpp()]}
              editable={admin && !busy}
              onChange={setCode}
              basicSetup={{
                lineNumbers: true,
                highlightActiveLine: true,
                foldGutter: false,
                autocompletion: true,
                indentOnInput: true,
              }}
            />
            <div className="editor-meta">
              <span className="muted">Draft autosaved locally</span>
              <span className="mono muted">{new Blob([code]).size} bytes</span>
            </div>
            <div className="editor-actions">
              <button
                className="secondary"
                disabled={!admin || busy}
                onClick={() => setCustom(true)}
              >
                <Terminal size={16} /> Custom input
              </button>
              <button
                className="secondary"
                disabled={!admin || busy}
                onClick={() => void run('samples')}
              >
                <Play size={16} /> Run samples <kbd>Ctrl+&apos;</kbd>
              </button>
              <button
                className="primary"
                disabled={!admin || busy}
                onClick={() => void run('submit')}
              >
                <Send size={16} />
                {busy ? 'Judging…' : 'Submit to judge'} <kbd>Ctrl+↵</kbd>
              </button>
            </div>
            <ErrorLine error={error} />
            {!admin && <div className="notice">Sign in as owner to run or submit code.</div>}
          </section>
          <VerdictPanel
            summary={summary}
            results={results}
            state={state}
            diagnostics={diagnostics}
            busy={busy}
          />
        </div>
      </div>
      {custom && (
        <Modal title="Run custom input" onClose={() => setCustom(false)}>
          <div className="form-body">
            <p className="muted">
              Provide input for a scratch run. This run is not saved to the scoreboard and has no
              expected output.
            </p>
            <textarea
              className="mono"
              rows={9}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Enter test input…"
            />
            <button
              className="primary"
              onClick={() => {
                setCustom(false);
                void run('custom');
              }}
            >
              <Play size={16} /> Run custom input
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
