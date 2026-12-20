'use client';

import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Loading } from './common';
import { readPdfStatement } from '@/lib/pdf-text';

export function ProblemStatement({
  statement,
  pdf,
  admin,
}: {
  statement: string;
  pdf: string | null;
  admin: boolean;
}) {
  const [parsed, setParsed] = useState<{ url: string; text?: string; error?: string } | null>(null);
  useEffect(() => {
    if (statement.trim() || !pdf) return;
    let active = true;
    const controller = new AbortController();
    void readPdfStatement(pdf, controller.signal)
      .then((text) => {
        if (active) setParsed({ url: pdf, text });
      })
      .catch((e: unknown) => {
        if (active)
          setParsed({ url: pdf, error: e instanceof Error ? e.message : 'PDF extraction failed.' });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [pdf, statement]);
  if (statement.trim())
    return (
      <article className="markdown">
        <ReactMarkdown>{statement}</ReactMarkdown>
      </article>
    );
  if (!pdf) return <article className="markdown muted">No statement has been added.</article>;
  if (parsed?.url !== pdf) return <Loading label="Extracting problem statement…" />;
  if (!parsed.text)
    return (
      <article className="markdown">
        <p className="muted">{parsed.error || 'No selectable text found.'}</p>
        <p>
          Use the Open PDF or Download PDF buttons above.
          {admin ? ' You can also enter the statement in Manage problem.' : ''}
        </p>
      </article>
    );
  return (
    <article className="markdown">
      <ReactMarkdown>{parsed.text}</ReactMarkdown>
    </article>
  );
}
