import { NextRequest } from 'next/server';
import { get } from '@vercel/blob';
import { db } from '@/db';
import { problems, testCases } from '@/db/schema';
import { eq, or } from 'drizzle-orm';
import { requireRead, isAdmin, HttpError, errorResponse } from '@/lib/auth';
export async function GET(req: NextRequest) {
  try {
    await requireRead();
    const path = req.nextUrl.searchParams.get('path') || '';
    if (!/^voj\/[\w./-]+$/.test(path) || path.includes('..'))
      throw new HttpError(400, 'Invalid file.');
    if (!(await isAdmin())) {
      const ps = await db()
        .select({ pdfPath: problems.pdfPath, attachments: problems.attachments })
        .from(problems);
      const allowed = ps.some(
        (p) => p.pdfPath === path || p.attachments.some((a) => a.path === path),
      );
      const samples = await db()
        .select()
        .from(testCases)
        .where(or(eq(testCases.inputPath, path), eq(testCases.outputPath, path)));
      if (!allowed && !samples.some((t) => t.sample))
        throw new HttpError(403, 'Private test data.');
    }
    const result = await get(path, { access: 'private' });
    if (!result || result.statusCode !== 200) throw new HttpError(404, 'File not found.');
    const isPdf =
      path.startsWith('voj/statements/') && result.blob.contentType === 'application/pdf';
    return new Response(result.stream, {
      headers: {
        'Content-Type': isPdf ? 'application/pdf' : 'application/octet-stream',
        'Content-Disposition':
          (isPdf && !req.nextUrl.searchParams.has('download') ? 'inline' : 'attachment') +
          '; filename="' +
          path
            .split('/')
            .pop()!
            .replace(/[^\w.-]/g, '_') +
          '"',
        'Content-Length': String(result.blob.size),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
