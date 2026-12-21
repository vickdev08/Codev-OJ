// PDF text is positioned rather than stored as paragraphs. Reconstruct horizontal
// lines and recognizable programming-contest sections without inventing content.
export type PdfTextRun = {
  str: string;
  transform: number[];
  width: number;
  height: number;
};
type Run = { text: string; x: number; y: number; width: number; size: number };
type Line = { y: number; size: number; runs: Run[]; text: string };

function joinRuns(runs: Run[]) {
  let text = '';
  let end = 0;
  for (const r of runs) {
    if (text && !/\s$/.test(text) && !/^\s/.test(r.text) && r.x - end > r.size * 0.13) text += ' ';
    text += r.text;
    end = Math.max(end, r.x + r.width);
  }
  return text.trimEnd();
}

function linesFromPage(items: PdfTextRun[]): Line[] {
  const runs = items
    .filter((r) => r.str.trim())
    .map((r) => ({
      text: r.str,
      x: r.transform[4],
      y: r.transform[5],
      size: Math.max(1, r.height || Math.hypot(r.transform[2], r.transform[3])),
      width: r.width,
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const run of runs) {
    const last = lines.at(-1);
    if (last && Math.abs(last.y - run.y) <= Math.max(2, Math.min(last.size, run.size) * 0.3)) {
      last.runs.push(run);
      last.size = Math.max(last.size, run.size);
    } else {
      lines.push({ y: run.y, size: run.size, runs: [run], text: '' });
    }
  }
  for (const line of lines) {
    line.runs.sort((a, b) => a.x - b.x);
    line.text = joinRuns(line.runs).trim();
  }
  return lines;
}

const section =
  /^(?:problem(?: statement| description)?|description|input(?: format| file| \([^)]*\))?|output(?: format| file| \([^)]*\))?|constraints?|(?:sample|example|test case)\s*(?:input|output)?(?:\s+file)?(?:\s*#?\d+)?|(?:input|output)\s*(?:sample|example)(?:\s*#?\d+)?|explanations?|notes?|remarks?|scoring|subtasks?)\s*:?$/i;
const sample =
  /^(?:(?:sample|example)\s*(input|output)|(?:input|output)\s*(?:sample|example))(?:\s+file)?(?:\s*#?\d+)?\s*:?$/i;
const sampleIn = /^(?:sample\s*input|input\s*sample)(?:\s+file)?(?:\s*#?\d+)?\s*:?$/i;
const sampleOut = /^(?:sample\s*output|output\s*sample)(?:\s+file)?(?:\s*#?\d+)?\s*:?$/i;

function literal(value: string) {
  return value
    .replace(/[\\`*_{}\[\]<>~#|]/g, '\\$&')
    .replace(/^([-+])\s/, '\\$1 ')
    .replace(/^(\d+)([.)])\s/, '$1\\$2 ');
}
function fenced(lines: string[]) {
  const value = lines.join('\n').trimEnd();
  if (!value) return '';
  const longest = Math.max(2, ...Array.from(value.matchAll(/`+/g), (m) => m[0].length));
  const fence = '`'.repeat(longest + 1);
  return fence + 'text\n' + value + '\n' + fence;
}

export function pdfPagesToMarkdown(pages: PdfTextRun[][]) {
  const blocks: string[] = [];
  let prose: string[] = [];
  let code: string[] | null = null;
  const flush = () => {
    if (prose.length) blocks.push(prose.map(literal).join(' '));
    prose = [];
    if (code !== null) {
      const block = fenced(code);
      if (block) blocks.push(block);
      code = null;
    }
  };
  for (const page of pages) {
    const lines = linesFromPage(page);
    const sizes = lines.map((l) => l.size).sort((a, b) => a - b);
    const bodySize = sizes[Math.floor(sizes.length / 2)] || 10;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.text) continue;
      // Sample inputs and outputs are often placed in side-by-side columns.
      // Recognize the paired labels and preserve the two columns independently.
      const left = line.runs.find((r) => sampleIn.test(r.text.trim()));
      const right = line.runs.find((r) => sampleOut.test(r.text.trim()));
      if (left && right && right.x > left.x + left.width) {
        flush();
        const a: string[] = [],
          b: string[] = [];
        const split = right.x - Math.min(4, right.size * 0.4);
        while (i + 1 < lines.length) {
          const next = lines[i + 1];
          const gap = lines[i].y - next.y;
          if (section.test(next.text) || gap > Math.max(35, bodySize * 3.2)) break;
          const l = joinRuns(next.runs.filter((r) => r.x < split)).trim();
          const r = joinRuns(next.runs.filter((r) => r.x >= split)).trim();
          if (l) a.push(l);
          if (r) b.push(r);
          i++;
        }
        blocks.push(
          '## ' + literal(left.text.trim()),
          fenced(a),
          '## ' + literal(right.text.trim()),
          fenced(b),
        );
        continue;
      }
      if (section.test(line.text)) {
        flush();
        blocks.push('## ' + literal(line.text.replace(/:$/, '')));
        if (sample.test(line.text)) code = [];
        continue;
      }
      const previous = lines[i - 1];
      if (code !== null && previous && previous.y - line.y > Math.max(32, bodySize * 3)) flush();
      if (code !== null) {
        code.push(line.text);
        continue;
      }
      if (previous && previous.y - line.y > Math.max(18, bodySize * 1.7)) flush();
      if (line.size >= bodySize * 1.35 && line.text.length < 140) {
        flush();
        blocks.push('## ' + literal(line.text));
      } else if (/^(?:[•●]\s*|[-–]\s+|\d+[.)]\s+)/.test(line.text)) {
        flush();
        blocks.push(literal(line.text));
      } else {
        prose.push(line.text);
      }
    }
    // Keep sample blocks open across pages only when the next page is a continuation.
    if (code === null) flush();
  }
  flush();
  return blocks.filter(Boolean).join('\n\n').trim();
}
