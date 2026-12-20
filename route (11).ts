import { NextRequest } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { requireAdmin, sameOrigin, errorResponse, HttpError, rateLimit } from '@/lib/auth';
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        sameOrigin(req);
        await requireAdmin();
        await rateLimit('upload:owner', 400, 60);
        if (
          !/^voj\/(statements|tests|attachments)\/[a-zA-Z0-9_.-]+$/.test(pathname) ||
          pathname.includes('..')
        )
          throw new HttpError(400, 'Invalid upload path');
        const pdf = pathname.startsWith('voj/statements/');
        return {
          allowedContentTypes: pdf ? ['application/pdf'] : undefined,
          maximumSizeInBytes: pdf
            ? 40 * 1024 * 1024
            : pathname.startsWith('voj/tests/')
              ? 16 * 1024 * 1024
              : 100 * 1024 * 1024,
          addRandomSuffix: true,
          allowOverwrite: false,
          validUntil: Date.now() + 10 * 60 * 1000,
        };
      },
    });
    return Response.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
