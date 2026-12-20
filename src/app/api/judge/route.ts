import { NextRequest } from 'next/server';
import { judgeInput } from '@/lib/model';
import { judge } from '@/lib/judge';
import { requireAdmin, sameOrigin, errorResponse, rateLimit } from '@/lib/auth';
import { streamWork } from '@/lib/stream';
export const maxDuration = 300;
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    await requireAdmin();
    await rateLimit('judge:owner', 12, 60);
    const body = judgeInput.parse(await req.json());
    return streamWork((emit) => judge(body, emit));
  } catch (e) {
    return errorResponse(e);
  }
}
