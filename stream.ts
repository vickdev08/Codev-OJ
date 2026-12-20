export function streamWork(work: (emit: (e: Record<string, unknown>) => void) => Promise<void>) {
  const encoder = new TextEncoder();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval>;
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        const emit = (e: Record<string, unknown>) => {
          if (!closed)
            try {
              controller.enqueue(encoder.encode(JSON.stringify(e) + '\n'));
            } catch {
              closed = true;
            }
        };
        heartbeat = setInterval(() => emit({ type: 'heartbeat' }), 12000);
        void work(emit)
          .catch((e) => {
            console.error(e);
            emit({ type: 'error', message: e instanceof Error ? e.message : 'Operation failed' });
          })
          .finally(() => {
            clearInterval(heartbeat);
            if (!closed) {
              closed = true;
              controller.close();
            }
          });
      },
      cancel() {
        closed = true;
        clearInterval(heartbeat);
      },
    }),
    {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    },
  );
}
