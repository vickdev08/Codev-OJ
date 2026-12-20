import { get } from '@vercel/blob';
export async function readBlob(path: string, limit = 16 * 1024 * 1024) {
  if (!/^voj\/[\w./-]+$/.test(path) || path.includes('..'))
    throw new Error('Invalid Blob pathname');
  const b = await get(path, { access: 'private' });
  if (!b || b.statusCode !== 200) throw new Error('File not found: ' + path);
  if (b.blob.size > limit) throw new Error('Test file exceeds the 16 MiB judge limit.');
  const reader = b.stream.getReader();
  let size = 0;
  const chunks: Buffer[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error('File exceeds limit.');
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks);
}
