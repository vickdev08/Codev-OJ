import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { starter } from '../src/db/starter';
const linux = process.platform === 'linux';
test('native supervisor: starter references, TLE, OLE, RE and MLE', { skip: !linux }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'voj-test-'));
  try {
    const runner = join(dir, 'runner');
    const c = spawnSync(
      'gcc',
      ['-std=c11', '-O2', '-Wall', '-Wextra', '-Werror', 'sandbox/voj_runner.c', '-o', runner],
      { encoding: 'utf8' },
    );
    assert.equal(c.status, 0, c.stderr);
    const run = (
      source: string,
      input: string,
      fileInput = false,
      cpu = 1000,
      output = 64,
      mem = 64,
    ) => {
      const fd = mkdtempSync(join(dir, 'case-')),
        cwd = join(fd, 'run');
      mkdirSync(cwd);
      const src = join(fd, 'solution.c'),
        bin = join(fd, 'solution');
      writeFileSync(src, source);
      const compiled = spawnSync('gcc', ['-std=c11', '-O2', src, '-o', bin], { encoding: 'utf8' });
      assert.equal(compiled.status, 0, compiled.stderr);
      const stdin = join(fd, 'stdin'),
        stdout = join(fd, 'stdout'),
        stderr = join(fd, 'stderr');
      writeFileSync(stdin, fileInput ? '' : input);
      if (fileInput) writeFileSync(join(cwd, 'testdata.in'), input);
      const result = spawnSync(
        runner,
        [String(cpu), String(mem), '16', String(output), cwd, stdin, stdout, stderr, '', bin],
        { encoding: 'utf8', timeout: 10000 },
      );
      assert.equal(result.status, 0, result.stderr);
      return { summary: JSON.parse(result.stdout), output: readFileSync(stdout, 'utf8') };
    };
    for (const p of starter)
      for (const [label, input, expected] of p.tests) {
        const result = run(p.referenceCode, input, p.ioMode === 'file');
        assert.equal(result.summary.verdict_hint, 'OK', label);
        assert.equal(result.output, expected, label);
      }
    assert.equal(
      run('int main(void){volatile int x=0;for(;;)x++;}', '', false, 100).summary.verdict_hint,
      'TLE',
    );
    assert.equal(
      run('#include <unistd.h>\nint main(void){sleep(5);}', '', false, 100).summary.verdict_hint,
      'TLE',
    );
    assert.equal(
      run(
        '#include <stdio.h>\nint main(void){for(;;)puts("0123456789012345678901234567890123456789");}',
        '',
        false,
        1000,
        1,
      ).summary.verdict_hint,
      'OLE',
    );
    assert.equal(run('int main(void){return 3;}', '').summary.verdict_hint, 'RE');
    assert.equal(
      run(
        '#include <stdio.h>\n#include <stdlib.h>\nint main(void){void *p=malloc(128*1024*1024);if(!p){fputs("Cannot allocate memory",stderr);return 1;}return ((volatile char*)p)[0];}',
        '',
        false,
        1000,
        64,
        32,
      ).summary.verdict_hint,
      'MLE',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
