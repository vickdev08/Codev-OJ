'use client';
import { useState, useRef } from 'react';
import { upload } from '@vercel/blob/client';
import { unzipSync } from 'fflate';
import ReactMarkdown from 'react-markdown';
import { extractPdfStatement, readPdfStatement } from '@/lib/pdf-text';
import {
  ArrowLeft,
  Upload,
  Plus,
  Trash2,
  ChevronDown,
  Save,
  FileText,
  TestTube,
  ShieldCheck,
  Play,
  Paperclip,
} from 'lucide-react';
import {
  api,
  assetUrl,
  difficulties,
  languageNames,
  stream,
  type ProblemView,
  type Language,
  type TestCase,
  type JudgeSummary,
} from './types';
import { ErrorLine, FormField, Badge } from './common';
import { VerdictPanel } from './verdict';
const base = {
  code: 'A',
  title: '',
  topic: '',
  difficulty: 'Easy-Medium',
  timeMs: 1000,
  memoryMb: 64,
  stackMb: 16,
  outputKb: 1024,
  ioMode: 'standard',
  inputName: 'testdata.in',
  outputName: '',
  comparison: 'standard',
  epsilon: 1e-6,
  statement: '',
  pdfPath: null as string | null,
  attachments: [] as { name: string; path: string }[],
  headers: ['stdio.h', 'stdbool.h'],
  forbidden: [] as string[],
  referenceCode: '',
  referenceLanguage: 'c' as Language,
};
type TestDraft = Pick<
  TestCase,
  'label' | 'sample' | 'group' | 'points' | 'input' | 'expected' | 'inputPath' | 'outputPath'
>;
const newTest = (label = 'Sample 1', sample = true): TestDraft => ({
  label,
  sample,
  group: '',
  points: 0,
  input: '',
  expected: '',
  inputPath: null,
  outputPath: null,
});
async function direct(file: Blob, name: string, kind: 'statements' | 'tests' | 'attachments') {
  const safe = name.replace(/[^a-zA-Z0-9_.-]/g, '_').replace(/\.\./g, '_');
  const r = await upload('voj/' + kind + '/' + crypto.randomUUID() + '-' + safe, file, {
    access: 'private',
    handleUploadUrl: '/api/upload',
    multipart: file.size > 5 * 1024 * 1024,
    contentType:
      kind === 'statements' ? 'application/pdf' : file.type || 'application/octet-stream',
  });
  return r.pathname;
}
export function ProblemManager({
  problem,
  contestId,
  usedCodes,
  onBack,
  onSave,
}: {
  problem?: ProblemView;
  contestId: string;
  usedCodes: string[];
  onBack: () => void;
  onSave: (id: string) => void;
}) {
  const [p, setP] = useState({
    ...base,
    ...(problem || {
      code: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((c) => !usedCodes.includes(c)) || 'A',
    }),
  });
  const [tests, setTests] = useState<TestDraft[]>(
    problem?.tests.length
      ? problem.tests.map((t) => ({
          label: t.label,
          sample: t.sample,
          group: t.group,
          points: t.points,
          input: t.input,
          expected: t.expected,
          inputPath: t.inputPath,
          outputPath: t.outputPath,
        }))
      : [newTest()],
  );
  const [headers, setHeaders] = useState(p.headers.join(', ')),
    [forbidden, setForbidden] = useState(p.forbidden.join(', ')),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [summary, setSummary] = useState<JudgeSummary | null>(null),
    [extractedDraft, setExtractedDraft] = useState<string | null>(null),
    [judgeState, setJudgeState] = useState('');
  const bulkRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) =>
    setP((old) => ({ ...old, [k]: v }));
  const patch = (i: number, patch: Partial<TestDraft>) =>
    setTests((old) => old.map((t, j) => (i === j ? { ...t, ...patch } : t)));
  const perform = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const applyExtraction = async (getText: () => Promise<string>, uploaded: boolean) => {
    setExtractedDraft(null);
    try {
      setMessage('Extracting text from PDF…');
      const text = await getText();
      if (p.statement.trim()) {
        setExtractedDraft(text);
        setMessage('PDF text extracted. Review the draft before replacing the current statement.');
      } else {
        set('statement', text);
        setMessage('PDF text extracted. Review or edit the Markdown statement before saving.');
      }
    } catch (e) {
      setMessage(
        (uploaded ? 'Statement PDF uploaded. ' : '') +
          (e instanceof Error ? e.message : 'Text extraction failed.') +
          ' You can enter the Markdown statement manually.',
      );
    }
  };
  const bulk = async (files: FileList | File[]) =>
    perform(async () => {
      const entries = new Map<string, Uint8Array<ArrayBuffer>>();
      let size = 0;
      for (const f of Array.from(files)) {
        if (f.size > 100 * 1024 * 1024) throw new Error('ZIP exceeds 100 MB.');
        if (f.name.toLowerCase().endsWith('.zip')) {
          let expanded = 0;
          const zip = unzipSync(new Uint8Array(await f.arrayBuffer()), {
            filter: (entry) => {
              if (!/\.(in|out)$/i.test(entry.name)) return false;
              expanded += entry.originalSize;
              if (entry.originalSize > 16 * 1024 * 1024 || expanded > 128 * 1024 * 1024)
                throw new Error('ZIP expands beyond the permitted test size.');
              return true;
            },
          });
          for (const [name, bytes] of Object.entries(zip)) {
            const n = name.split('/').pop()!;
            if (entries.has(n)) throw new Error('Duplicate test filename: ' + n);
            entries.set(n, new Uint8Array(bytes));
          }
        } else if (/\.(in|out)$/i.test(f.name)) {
          if (f.size > 16 * 1024 * 1024) throw new Error('Test file exceeds 16 MiB.');
          if (entries.has(f.name)) throw new Error('Duplicate: ' + f.name);
          entries.set(f.name, new Uint8Array(await f.arrayBuffer()));
        }
      }
      const names = [...entries.keys()]
        .filter((n) => /\.in$/i.test(n))
        .map((n) => n.slice(0, -3))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (
        !names.length ||
        entries.size !== names.length * 2 ||
        names.some((n) => !entries.has(n + '.out') || !entries.has(n + '.in'))
      )
        throw new Error(
          'Every .in file must have an identically named .out partner (lowercase extensions).',
        );
      if (names.length + tests.length > 100) throw new Error('Maximum 100 cases per problem.');
      const newCases: TestDraft[] = [];
      for (const name of names) {
        const input = entries.get(name + '.in')!,
          output = entries.get(name + '.out')!;
        size += input.length + output.length;
        if (size > 128 * 1024 * 1024) throw new Error('Bulk input exceeds 128 MiB.');
        setMessage('Uploading ' + name + '…');
        const [inputPath, outputPath] = await Promise.all([
          direct(new Blob([input]), name + '.in', 'tests'),
          direct(new Blob([output]), name + '.out', 'tests'),
        ]);
        newCases.push({ ...newTest(name, /sample/i.test(name)), inputPath, outputPath });
      }
      setTests((old) => [
        ...old.filter((t) => t.input || t.expected || t.inputPath || t.outputPath),
        ...newCases,
      ]);
      setMessage(newCases.length + ' test pair(s) uploaded.');
    });
  const save = async (): Promise<string> => {
    const packed: TestDraft[] = [];
    for (const t of tests) {
      const copy = { ...t };
      if (!copy.inputPath && new Blob([copy.input]).size > 4096) {
        copy.inputPath = await direct(
          new Blob([copy.input], { type: 'text/plain' }),
          copy.label + '.in',
          'tests',
        );
        copy.input = '';
      }
      if (!copy.outputPath && new Blob([copy.expected]).size > 4096) {
        copy.outputPath = await direct(
          new Blob([copy.expected], { type: 'text/plain' }),
          copy.label + '.out',
          'tests',
        );
        copy.expected = '';
      }
      packed.push(copy);
    }
    const r = await api<{ id: string }>('/api/problem', {
      id: problem?.id,
      contestId,
      problem: {
        ...p,
        headers: headers
          .split(',')
          .map((s) => s.trim().replace(/^<|>$/g, ''))
          .filter(Boolean),
        forbidden: forbidden
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      },
      tests: packed,
    });
    return r.id;
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <button className="ghost" onClick={onBack}>
            <ArrowLeft size={17} /> Contest problems
          </button>
          <h1>{problem ? 'Manage ' + problem.code + ' · ' + problem.title : 'Add problem'}</h1>
          <p>Configure the statement, judge limits, test data and reference solution.</p>
        </div>
        <button
          className="primary"
          disabled={busy}
          onClick={() => void perform(async () => onSave(await save()))}
        >
          <Save size={16} />
          {busy ? 'Working…' : 'Save problem'}
        </button>
      </div>
      <ErrorLine error={error} />
      {message && <div className="notice">{message}</div>}
      <div className="manager-grid">
        <section className="panel form-body">
          <div className="section-title">
            <FileText size={18} />
            <h2>Problem metadata</h2>
          </div>
          <div className="form-grid">
            <FormField label="Problem code">
              <select value={p.code} onChange={(e) => set('code', e.target.value)}>
                {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => (
                  <option key={c} disabled={usedCodes.includes(c) && c !== problem?.code}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Difficulty">
              <select value={p.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
                {difficulties.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="Title">
            <input value={p.title} onChange={(e) => set('title', e.target.value)} required />
          </FormField>
          <FormField label="Topic">
            <input
              value={p.topic}
              onChange={(e) => set('topic', e.target.value)}
              placeholder="Sorting & Searching"
            />
          </FormField>
          <div className="form-grid">
            <FormField label="Time limit (ms)">
              <input
                type="number"
                min="100"
                max="5000"
                value={p.timeMs}
                onChange={(e) => set('timeMs', +e.target.value)}
              />
            </FormField>
            <FormField label="Memory limit (MB)">
              <input
                type="number"
                min="16"
                max="512"
                value={p.memoryMb}
                onChange={(e) => set('memoryMb', +e.target.value)}
              />
            </FormField>
            <FormField label="Stack limit (MB)">
              <input
                type="number"
                value={p.stackMb}
                onChange={(e) => set('stackMb', +e.target.value)}
              />
            </FormField>
            <FormField label="Output limit (KB)">
              <input
                type="number"
                value={p.outputKb}
                onChange={(e) => set('outputKb', +e.target.value)}
              />
            </FormField>
          </div>
          <div className="form-grid">
            <FormField label="I/O mode">
              <select value={p.ioMode} onChange={(e) => set('ioMode', e.target.value)}>
                <option value="standard">Standard I/O</option>
                <option value="file">File I/O</option>
              </select>
            </FormField>
            <FormField label="Comparison">
              <select value={p.comparison} onChange={(e) => set('comparison', e.target.value)}>
                <option value="standard">Standard</option>
                <option value="strict">Strict byte-for-byte</option>
                <option value="float">Floating point</option>
              </select>
            </FormField>
          </div>
          {p.ioMode === 'file' && (
            <div className="form-grid">
              <FormField label="Input file">
                <input value={p.inputName} onChange={(e) => set('inputName', e.target.value)} />
              </FormField>
              <FormField label="Output file (empty = stdout)">
                <input value={p.outputName} onChange={(e) => set('outputName', e.target.value)} />
              </FormField>
            </div>
          )}
          {p.comparison === 'float' && (
            <FormField label="Epsilon">
              <select value={p.epsilon} onChange={(e) => set('epsilon', +e.target.value)}>
                <option value={1e-6}>1e-6</option>
                <option value={1e-9}>1e-9</option>
              </select>
            </FormField>
          )}
          <FormField
            label="Markdown statement"
            hint="Rendered as text in the problem workspace. Review extracted formatting before saving."
          >
            <textarea
              rows={8}
              value={p.statement}
              disabled={busy}
              onChange={(e) => set('statement', e.target.value)}
              placeholder="## Problem statement"
            />
          </FormField>
          {p.statement.trim() && (
            <details>
              <summary className="muted">Preview rendered statement</summary>
              <article className="markdown statement-preview">
                <ReactMarkdown>{p.statement}</ReactMarkdown>
              </article>
            </details>
          )}
          {extractedDraft !== null && (
            <div className="pdf-extract-draft">
              <strong>Extracted text draft</strong>
              <textarea
                className="mono"
                rows={10}
                value={extractedDraft}
                disabled={busy}
                onChange={(e) => setExtractedDraft(e.target.value)}
              />
              <div className="actions">
                <button
                  className="secondary"
                  disabled={busy || !extractedDraft.trim()}
                  onClick={() => {
                    set('statement', extractedDraft);
                    setExtractedDraft(null);
                    setMessage('Statement replaced in the editor. Save problem to persist it.');
                  }}
                >
                  Use extracted text
                </button>
                <button className="ghost" disabled={busy} onClick={() => setExtractedDraft(null)}>
                  Discard draft
                </button>
              </div>
            </div>
          )}
          <FormField label="Statement PDF">
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  void perform(async () => {
                    set('pdfPath', await direct(f, f.name, 'statements'));
                    await applyExtraction(
                      async () => extractPdfStatement(await f.arrayBuffer()),
                      true,
                    );
                  });
              }}
            />
          </FormField>
          {p.pdfPath && (
            <div className="actions">
              <a href={assetUrl(p.pdfPath)} target="_blank" rel="noreferrer" className="secondary">
                <FileText size={15} /> View current PDF
              </a>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void perform(() =>
                    applyExtraction(() => readPdfStatement(assetUrl(p.pdfPath!)), false),
                  )
                }
              >
                Extract text from PDF
              </button>
              <button
                className="ghost"
                disabled={busy}
                onClick={() => {
                  set('pdfPath', null);
                  setExtractedDraft(null);
                }}
              >
                Remove
              </button>
            </div>
          )}
          <FormField label="Attachments">
            <input
              type="file"
              multiple
              disabled={busy}
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                void perform(async () => {
                  const a = [];
                  for (const f of files)
                    a.push({ name: f.name, path: await direct(f, f.name, 'attachments') });
                  set('attachments', [...p.attachments, ...a]);
                });
              }}
            />
          </FormField>
          {p.attachments.map((a) => (
            <div className="file-item" key={a.path}>
              <Paperclip size={14} />
              {a.name}
              <button
                className="icon-btn"
                onClick={() =>
                  set(
                    'attachments',
                    p.attachments.filter((x) => x.path !== a.path),
                  )
                }
                aria-label="Remove attachment"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </section>
        <div className="manager-right">
          <section className="panel form-body">
            <div className="section-title">
              <ShieldCheck size={18} />
              <h2>Restrictions</h2>
            </div>
            <FormField
              label="Allowed headers"
              hint="Comma-separated. Empty means unrestricted. Applies to C/C++."
            >
              <input value={headers} onChange={(e) => setHeaders(e.target.value)} />
            </FormField>
            <FormField
              label="Forbidden function names"
              hint="Comma-separated identifiers. Static scan and GCC linker wrapping."
            >
              <input
                value={forbidden}
                onChange={(e) => setForbidden(e.target.value)}
                placeholder="qsort, bsearch"
              />
            </FormField>
          </section>
          <section className="panel form-body">
            <div className="section-title">
              <TestTube size={18} />
              <h2>Test cases</h2>
              <Badge>{tests.length}</Badge>
            </div>
            <div
              className="dropzone large"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) void bulk(e.dataTransfer.files);
              }}
            >
              <Upload size={25} />
              <strong>Drop ZIP or paired .in / .out files</strong>
              <span className="muted">
                Files are paired and uploaded directly to private Blob storage.
              </span>
              <input
                hidden
                type="file"
                ref={bulkRef}
                multiple
                accept=".zip,.in,.out"
                onChange={(e) => {
                  if (e.target.files) void bulk(e.target.files);
                }}
              />
              <button
                className="secondary"
                disabled={busy}
                onClick={() => bulkRef.current?.click()}
              >
                Choose files
              </button>
            </div>
            {tests.map((t, i) => (
              <details key={i} className="test-edit">
                <summary>
                  <span>
                    <ChevronDown size={15} /> {i + 1}. {t.label}
                  </span>
                  <Badge tone={t.sample ? 'info' : 'neutral'}>
                    {t.sample ? 'Sample' : 'Hidden'}
                  </Badge>
                </summary>
                <div className="test-edit-body">
                  <div className="form-grid">
                    <FormField label="Label">
                      <input
                        value={t.label}
                        onChange={(e) => patch(i, { label: e.target.value })}
                      />
                    </FormField>
                    <FormField label="Visibility">
                      <select
                        value={t.sample ? 'sample' : 'hidden'}
                        onChange={(e) => patch(i, { sample: e.target.value === 'sample' })}
                      >
                        <option value="sample">Sample</option>
                        <option value="hidden">Hidden</option>
                      </select>
                    </FormField>
                    <FormField label="Subtask group">
                      <input
                        value={t.group}
                        onChange={(e) => patch(i, { group: e.target.value })}
                      />
                    </FormField>
                    <FormField label="Points">
                      <input
                        type="number"
                        value={t.points}
                        onChange={(e) => patch(i, { points: +e.target.value })}
                      />
                    </FormField>
                  </div>
                  {(['input', 'expected'] as const).map((k) => {
                    const pathKey = k === 'input' ? 'inputPath' : 'outputPath';
                    return (
                      <FormField key={k} label={k === 'input' ? 'Input' : 'Expected output'}>
                        {t[pathKey] ? (
                          <div className="actions">
                            <a className="secondary" href={assetUrl(t[pathKey]!, true)}>
                              Download stored file
                            </a>
                            <button className="ghost" onClick={() => patch(i, { [pathKey]: null })}>
                              Replace with text
                            </button>
                          </div>
                        ) : (
                          <textarea
                            className="mono"
                            rows={4}
                            value={t[k]}
                            onChange={(e) => patch(i, { [k]: e.target.value })}
                          />
                        )}
                      </FormField>
                    );
                  })}
                  <button
                    className="danger-btn"
                    onClick={() => setTests((old) => old.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={15} /> Remove case
                  </button>
                </div>
              </details>
            ))}
            <button
              className="secondary"
              disabled={busy || tests.length >= 100}
              onClick={() =>
                setTests((old) => [...old, newTest('Test ' + (old.length + 1), false)])
              }
            >
              <Plus size={16} /> Add manual test
            </button>
          </section>
          <section className="panel form-body">
            <div className="section-title">
              <ShieldCheck size={18} />
              <h2>Reference solution</h2>
            </div>
            <FormField label="Language">
              <select
                value={p.referenceLanguage}
                onChange={(e) => set('referenceLanguage', e.target.value as Language)}
              >
                {Object.entries(languageNames).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </FormField>
            <textarea
              className="mono"
              rows={8}
              value={p.referenceCode}
              onChange={(e) => set('referenceCode', e.target.value)}
              placeholder="Paste a known-correct solution"
            />
            <input
              type="file"
              accept=".c,.cpp,.py"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  set('referenceCode', await f.text());
                  set(
                    'referenceLanguage',
                    f.name.endsWith('.py') ? 'python' : f.name.endsWith('.cpp') ? 'cpp' : 'c',
                  );
                }
              }}
            />
            <button
              className="secondary"
              disabled={busy || !problem || !p.referenceCode.trim()}
              onClick={() =>
                void perform(async () => {
                  const id = await save();
                  setJudgeState('QUEUED');
                  setSummary(null);
                  await stream(
                    '/api/judge',
                    {
                      problemId: id,
                      source: p.referenceCode,
                      language: p.referenceLanguage,
                      mode: 'reference',
                      origin: 'editor',
                    },
                    (e) => {
                      if (e.type === 'state') setJudgeState(e.message || '');
                      if (e.type === 'final') setSummary(e as JudgeSummary);
                    },
                  );
                })
              }
            >
              <Play size={16} /> Verify reference solution
            </button>
            {!problem && (
              <span className="muted">
                Save the problem before verifying the reference solution.
              </span>
            )}
          </section>
          {(summary || judgeState) && (
            <VerdictPanel summary={summary} state={judgeState} busy={busy} />
          )}
        </div>
      </div>
      {problem && (
        <button
          className="danger-btn"
          disabled={busy}
          onClick={() => {
            if (confirm('Delete this problem and all its submissions?'))
              void perform(async () => {
                await api('/api/problem?id=' + problem.id, undefined, 'DELETE');
                onBack();
              });
          }}
        >
          <Trash2 size={16} /> Delete problem
        </button>
      )}
    </>
  );
}
