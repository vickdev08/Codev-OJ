import { pdfPagesToMarkdown, type PdfTextRun } from './pdf-layout';

const MAX_BYTES = 40 * 1024 * 1024;
const MAX_PAGES = 200;
const MAX_CHARS = 100000;

// Browser-only, lazy loaded. Worker and fonts are served by this deployment,
// not a third-party CDN; PDF bytes never go to an extraction server.
export async function extractPdfStatement(bytes: ArrayBuffer) {
  if (bytes.byteLength > MAX_BYTES) throw new Error('PDF exceeds 40 MiB.');
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  const base = window.location.origin + '/pdfjs/';
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: base + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: base + 'standard_fonts/',
    wasmUrl: base + 'wasm/',
    isEvalSupported: false,
    useSystemFonts: true,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES)
      throw new Error('PDF exceeds 200 pages; use a shorter statement.');
    const pages: PdfTextRun[][] = [];
    let chars = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const runs = content.items.filter(
        (item): item is (typeof content.items)[number] & PdfTextRun => 'str' in item,
      );
      chars += runs.reduce((count, run) => count + run.str.length, 0);
      if (chars > MAX_CHARS) throw new Error('Extracted text exceeds the statement limit.');
      pages.push(runs);
      page.cleanup();
    }
    const markdown = pdfPagesToMarkdown(pages);
    if (!markdown)
      throw new Error(
        'No selectable text found. This PDF may be scanned; enter the statement manually.',
      );
    if (markdown.length > MAX_CHARS) throw new Error('Formatted text exceeds the statement limit.');
    return markdown;
  } finally {
    await task.destroy();
  }
}

export async function readPdfStatement(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { credentials: 'same-origin', signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Unable to retrieve the attached PDF.');
  if (Number(response.headers.get('content-length')) > MAX_BYTES)
    throw new Error('PDF exceeds 40 MiB.');
  return extractPdfStatement(await response.arrayBuffer());
}
