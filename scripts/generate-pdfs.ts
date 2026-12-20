import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';
import { starter } from '../src/db/starter';
async function run() {
  for (const p of starter) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const mono = await doc.embedFont(StandardFonts.Courier);
    page.drawRectangle({ x: 0, y: 750, width: 595, height: 92, color: rgb(0.06, 0.46, 0.43) });
    page.drawText('VIRTUAL ONLINE JUDGE  /  PRACTICE CONTEST', {
      x: 40,
      y: 810,
      size: 10,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(p.code + '  ' + p.title, {
      x: 40,
      y: 778,
      size: 25,
      font: bold,
      color: rgb(1, 1, 1),
    });
    let y = 718;
    const clean = (s: string) => s.replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/\*\*/g, '');
    let code = false;
    for (const raw of p.statement.split('\n').slice(2)) {
      if (raw.startsWith('```')) {
        code = !code;
        continue;
      }
      const heading = raw.startsWith('### ');
      const text = clean(raw.replace(/^### /, ''));
      const f = heading ? bold : code ? mono : font;
      const size = heading ? 14 : 11;
      let line = '';
      for (const word of text.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (f.widthOfTextAtSize(next, size) > 515) {
          page.drawText(line, { x: 40, y, size, font: f });
          y -= 17;
          line = word;
        } else line = next;
      }
      page.drawText(line, { x: 40, y, size, font: f });
      y -= heading ? 24 : 17;
    }
    page.drawText(
      'Time limit: 1 s  |  Memory limit: 64 MB  |  ' +
        (p.ioMode === 'file' ? 'File I/O' : 'Standard I/O'),
      { x: 40, y: 40, size: 10, font, color: rgb(0.25, 0.35, 0.35) },
    );
    await writeFile('public/starter-' + p.code + '.pdf', await doc.save());
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});
