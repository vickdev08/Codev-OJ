import { Sandbox } from '@vercel/sandbox';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { db, getPool } from '@/db';
import { settings } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { HttpError } from './auth';
export const REGION = 'sin1';
const LEASE_MS = 40 * 60 * 1000,
  VM_MS = 45 * 60 * 1000;
const credentials = () =>
  process.env.VERCEL_TOKEN && process.env.VERCEL_PROJECT_ID && process.env.VERCEL_TEAM_ID
    ? {
        token: process.env.VERCEL_TOKEN,
        projectId: process.env.VERCEL_PROJECT_ID,
        teamId: process.env.VERCEL_TEAM_ID,
      }
    : {};
export async function readSettings() {
  const [s] = await db().select().from(settings).where(eq(settings.id, 'main'));
  if (!s) throw new Error('Run npm run db:seed first.');
  return { ...s, snapshotId: process.env.VOJ_SANDBOX_SNAPSHOT_ID || s.snapshotId };
}
export async function withSandboxLock<T>(fn: () => Promise<T>) {
  const token = randomUUID();
  const { rowCount } = await getPool().query(
    "UPDATE settings SET busy_token=$1,busy_until=now()+interval '310 seconds' WHERE id='main' AND (busy_until IS NULL OR busy_until < now())",
    [token],
  );
  if (!rowCount)
    throw new HttpError(409, 'Judge is busy. Wait for the current submission or operation.');
  try {
    return await fn();
  } finally {
    await getPool().query(
      "UPDATE settings SET busy_token=NULL,busy_until=NULL WHERE id='main' AND busy_token=$1",
      [token],
    );
  }
}
async function checked(s: Sandbox, cmd: string, args: string[], sudo = false, timeoutMs = 15000) {
  const r = await s.runCommand({ cmd, args, sudo, timeoutMs });
  if (r.exitCode !== 0) throw new Error(cmd + ' failed: ' + (await r.stderr()).slice(0, 2000));
  return r;
}
export async function stopWarm() {
  const s = await readSettings();
  if (s.sandboxId) {
    const vm = await Sandbox.get({ name: s.sandboxId, ...credentials() });
    if (vm.status === 'running') await vm.stop();
  }
  await db()
    .update(settings)
    .set({ sandboxId: null, expiresAt: null })
    .where(eq(settings.id, 'main'));
}
export async function discardWarm() {
  try {
    await stopWarm();
  } catch (e) {
    console.error('Sandbox stop failed:', e);
    await db()
      .update(settings)
      .set({ sandboxId: null, expiresAt: null })
      .where(eq(settings.id, 'main'));
  }
}
export async function warmSandbox() {
  const s = await readSettings();
  if (!s.snapshotId) throw new HttpError(409, 'Build the judge snapshot in Settings first.');
  if (s.sandboxId && s.expiresAt && +s.expiresAt > Date.now() + 4 * 60 * 1000) {
    try {
      const vm = await Sandbox.get({ name: s.sandboxId, ...credentials() });
      if (vm.status === 'running') {
        await checked(vm, '/usr/bin/test', ['-x', '/usr/local/bin/voj_runner']);
        return vm;
      }
    } catch (e) {
      console.warn('Warm sandbox unavailable', e);
    }
  }
  await discardWarm();
  const vm = await Sandbox.create({
    name: 'voj-' + randomUUID(),
    source: { type: 'snapshot', snapshotId: s.snapshotId },
    region: REGION,
    timeout: VM_MS,
    resources: { vcpus: 1 },
    persistent: false,
    networkPolicy: 'deny-all',
    ...credentials(),
  });
  try {
    await checked(vm, '/usr/bin/test', ['-x', '/usr/local/bin/voj_runner']);
    await db()
      .update(settings)
      .set({
        sandboxId: vm.name,
        expiresAt: new Date(
          Math.min(Date.now() + LEASE_MS, +(vm.expiresAt ?? new Date(Date.now() + VM_MS))),
        ),
      })
      .where(eq(settings.id, 'main'));
    return vm;
  } catch (e) {
    await vm.stop().catch(console.error);
    throw e;
  }
}
export async function buildSnapshot(log: (s: string) => void = console.log) {
  log('Creating Singapore build sandbox');
  const vm = await Sandbox.create({
    name: 'voj-builder-' + randomUUID(),
    image: 'vercel/sandbox/node:al-22',
    architecture: 'amd64',
    region: REGION,
    resources: { vcpus: 1 },
    persistent: false,
    timeout: 300000,
    ...credentials(),
  });
  let captured = false;
  try {
    const os = await checked(vm, '/usr/bin/cat', ['/etc/os-release']);
    const release = await os.stdout();
    if (!/VERSION_ID="?2023"?/.test(release))
      throw new Error('Expected Amazon Linux 2023 compatibility image.');
    log(release.split('\n').find((s) => s.startsWith('PRETTY_NAME')) || 'Amazon Linux 2023');
    log('Installing gcc, g++, and Python 3');
    await checked(vm, 'dnf', ['install', '-y', 'gcc', 'gcc-c++', 'python3'], true, 180000);
    const source = await readFile(join(process.cwd(), 'sandbox/voj_runner.c'));
    await vm.writeFiles([{ path: '/tmp/voj_runner.c', content: source }]);
    log('Compiling the execution supervisor');
    await checked(
      vm,
      'gcc',
      [
        '-std=c11',
        '-O2',
        '-Wall',
        '-Wextra',
        '-Werror',
        '/tmp/voj_runner.c',
        '-o',
        '/usr/local/bin/voj_runner',
      ],
      true,
      20000,
    );
    await checked(vm, 'mkdir', ['-p', '/tmp/voj'], false);
    await checked(vm, 'chmod', ['0755', '/tmp/voj']);
    await checked(vm, 'rm', ['-f', '/tmp/voj_runner.c']);
    log('Verifying toolchain and runner inside the build VM');
    await checked(vm, 'mkdir', ['-p', '/tmp/voj-smoke/run']);
    await vm.writeFiles([
      {
        path: '/tmp/voj-smoke/source.c',
        content: Buffer.from('#include <stdio.h>\nint main(void){puts("ok");return 0;}'),
        mode: 0o644,
      },
      { path: '/tmp/voj-smoke/in', content: Buffer.alloc(0), mode: 0o644 },
    ]);
    await checked(vm, 'gcc', ['/tmp/voj-smoke/source.c', '-o', '/tmp/voj-smoke/solution']);
    await checked(vm, 'chmod', ['0755', '/tmp/voj-smoke']);
    await checked(vm, 'chown', ['65534:65534', '/tmp/voj-smoke/run'], true);
    await checked(vm, 'chmod', ['0700', '/tmp/voj-smoke/run'], true);
    const smoke = await checked(
      vm,
      '/usr/local/bin/voj_runner',
      [
        '1000',
        '64',
        '16',
        '64',
        '/tmp/voj-smoke/run',
        '/tmp/voj-smoke/in',
        '/tmp/voj-smoke/out',
        '/tmp/voj-smoke/err',
        '',
        '/tmp/voj-smoke/solution',
      ],
      true,
    );
    if (
      JSON.parse(await smoke.stdout()).verdict_hint !== 'OK' ||
      (await vm.readFileToBuffer({ path: '/tmp/voj-smoke/out' }))?.toString() !== 'ok\n'
    )
      throw new Error('Judge supervisor smoke test failed.');
    await checked(vm, 'g++', ['--version']);
    await checked(vm, 'python3', ['--version']);
    await checked(vm, 'rm', ['-rf', '/tmp/voj-smoke'], true);
    await vm.updateNetworkPolicy('deny-all');
    log('Saving reusable snapshot');
    const snap = await vm.snapshot({ expiration: 0 });
    captured = true;
    await discardWarm();
    await db().update(settings).set({ snapshotId: snap.snapshotId }).where(eq(settings.id, 'main'));
    log('Snapshot saved: ' + snap.snapshotId);
    return snap.snapshotId;
  } finally {
    if (!captured) await vm.stop().catch(console.error);
  }
}
