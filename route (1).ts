import { NextRequest } from 'next/server';
import { requireAdmin, sameOrigin, errorResponse, HttpError, rateLimit } from '@/lib/auth';
import { withSandboxLock, buildSnapshot, warmSandbox, stopWarm } from '@/lib/sandbox';
import { streamWork } from '@/lib/stream';
export const maxDuration = 300;
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    await requireAdmin();
    await rateLimit('admin:sandbox', 10, 60);
    const { action } = await req.json();
    if (!['build', 'warm', 'stop'].includes(action))
      throw new HttpError(400, 'Invalid sandbox action');
    return streamWork(async (emit) => {
      await withSandboxLock(async () => {
        if (action === 'build') await buildSnapshot((message) => emit({ type: 'log', message }));
        else if (action === 'warm') {
          emit({ type: 'log', message: 'Starting warm sandbox' });
          await warmSandbox();
        } else {
          emit({ type: 'log', message: 'Stopping warm sandbox' });
          await stopWarm();
        }
        emit({ type: 'done', message: 'Operation completed' });
      });
    });
  } catch (e) {
    return errorResponse(e);
  }
}
