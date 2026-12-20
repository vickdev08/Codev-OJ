import 'dotenv/config';
import { buildSnapshot, withSandboxLock } from '../src/lib/sandbox';
import { getPool } from '../src/db';
withSandboxLock(() => buildSnapshot())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => getPool().end());
