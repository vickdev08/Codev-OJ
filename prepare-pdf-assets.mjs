import { cp, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const root = dirname(require.resolve('pdfjs-dist/package.json'));
const dest = join(process.cwd(), 'public', 'pdfjs');
await mkdir(dest, { recursive: true });
await Promise.all([
  cp(join(root, 'build/pdf.worker.min.mjs'), join(dest, 'pdf.worker.min.mjs')),
  ...['cmaps', 'standard_fonts', 'wasm'].map((name) =>
    cp(join(root, name), join(dest, name), { recursive: true }),
  ),
  cp(join(root, 'LICENSE'), join(dest, 'LICENSE')),
]);
