import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pdfPagesToMarkdown, type PdfTextRun } from '../src/lib/pdf-layout';
import { firstAcceptedByProblem } from '../src/lib/scoreboard';

const run = (
  str: string,
  x: number,
  y: number,
  width = str.length * 5,
  height = 10,
): PdfTextRun => ({ str, transform: [height, 0, 0, height, x, y], width, height });

test('first solve is earliest current AC for each problem, with deterministic ties', () => {
  const a = { id: 'a', problemId: 'A', verdict: 'WA', createdAt: '2026-12-20T12:00:00Z' };
  const b = { ...a, id: 'b', verdict: 'AC', createdAt: '2026-12-20T12:01:00Z' };
  const c = { ...b, id: 'c' };
  const d = { ...a, id: 'd', problemId: 'B', verdict: 'AC' };
  const e = { ...a, id: 'e', problemId: 'C', verdict: 'JUDGING' };
  assert.equal(firstAcceptedByProblem([d, c, e, a, b]).get('A')?.id, 'b');
  assert.equal(firstAcceptedByProblem([d, c, e, a, b]).get('B')?.id, 'd');
  assert.equal(firstAcceptedByProblem([d, c, e, a, b]).has('C'), false);
  assert.equal(firstAcceptedByProblem([{ ...b, verdict: 'WA' }, c]).get('A')?.id, 'c');
  assert.equal(firstAcceptedByProblem([]).size, 0);
});

test('PDF layout restores reading order and keeps samples in fenced blocks', () => {
  const markdown = pdfPagesToMarkdown([
    [
      run('Output', 40, 700),
      run('Print the sum.', 40, 685),
      run('Input', 40, 750),
      run('1 <= N <= 10', 40, 735),
      run('Sample Input', 40, 650),
      run('Sample Output', 290, 650),
      run('2 3', 40, 635),
      run('5', 290, 635),
      run('4 7', 40, 620),
      run('11', 290, 620),
      run('Explanation', 40, 580),
      run('Two sums.', 40, 565),
    ],
  ]);
  assert.match(markdown, /## Input[\s\S]*## Output/);
  assert.ok(markdown.includes('1 \\<= N \\<= 10'));
  assert.ok(markdown.includes('## Sample Input\n\n```text\n2 3\n4 7\n```'));
  assert.ok(markdown.includes('## Sample Output\n\n```text\n5\n11\n```'));
  assert.ok(markdown.includes('## Explanation'));
  assert.equal(pdfPagesToMarkdown([[]]), '');
});

test('PDF.js extracts both real starter PDFs into native statements', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  for (const filename of ['starter-A.pdf', 'starter-B.pdf']) {
    const bytes = new Uint8Array(await readFile('public/' + filename));
    const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
    try {
      const doc = await task.promise;
      const pages: PdfTextRun[][] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const text = await page.getTextContent();
        pages.push(
          text.items.filter(
            (item): item is (typeof text.items)[number] & PdfTextRun => 'str' in item,
          ),
        );
      }
      const md = pdfPagesToMarkdown(pages);
      assert.match(md, /## Input/);
      assert.match(md, /## Output/);
      assert.match(md, /## Sample input(?: file)?\n\n```text/);
      assert.match(md, /## Sample output\n\n```text/);
      assert.ok(md.includes('Time limit'));
      assert.doesNotMatch(md, /```text[^\x60]*Time limit/);
    } finally {
      await task.destroy();
    }
  }
});
