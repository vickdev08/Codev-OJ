# Validation report

Validated in the build workspace on 2026-12-19.

| Check | Result |
|---|---|
| Exact SDK TypeScript declarations inspected | Sandbox 5.4.1 and Blob 3.0.0 |
| npm run lint | PASS; no errors or warnings |
| npm run typecheck | PASS |
| npm run build | PASS; optimized Next.js 16.5.3 production build, no compile/type errors |
| npm test | PASS; 5 test suites/checks, 0 failures |
| C supervisor compilation | PASS with GCC -std=c11 -O2 -Wall -Wextra -Werror |
| Starter reference code | PASS; 8/8 native test cases (4 for A, 4 for B) |
| Native execution limit checks | PASS; CPU time, sleeping wall timeout, output, runtime and identifiable memory failure |
| PostgreSQL schema | PASS; initial SQL applied twice to embedded PostgreSQL, Drizzle insert/select and lock assertions |
| Blob and Sandbox API types | PASS; pinned SDKs and build traces include runner C source |

Live Vercel Sandbox creation/restoration, deployment, private Blob upload/read,
real hosted PostgreSQL connections and browser end-to-end judging have not been
verified because a deployed project and credentials were not provided. Run the
post-deployment checks in README.md. The supervisor was tested locally without
the remote VM's root-to-nobody user transition; the snapshot build includes a
real VM smoke test that checks this before saving a reusable snapshot.

## v2 targeted update — 2026-12-20

| Check | Result |
|---|---|
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS: 8 tests, including both starter PDFs, two-column samples and first-solve ordering |
| `npm run build` | PASS: production Next.js build and generated PDF.js worker assets |
| Local Chromium using mocked API responses | PASS: dark-green 1st cell, native text rendering, original PDF actions, PDF extraction draft, manual statement preservation, retrieval-error fallback, mobile display; no page errors |

PDF.js 5.6.205 is pinned; the worker and standard assets come from the same installed version. The original judge, auth, database schema, asset/upload routes, and Sandbox SDK files were retained unchanged compared with the supplied GitHub archive. The browser checks used the real PDF bytes and mocked application API responses, not the live Vercel production project. Actual deployed v2 uploads and extraction still require a smoke test after deploying.
