# VOJ — Virtual Online Judge

A personal, single-owner programming practice judge. Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL (Drizzle), private Vercel Blob and Vercel Sandbox. No Dockerfile, external judge daemon, VM to administer, or runtime compiler installation per submission.

The contest shell is inspired by the structural organization of traditional contest judges, with an original teal/mint design, local Inter and JetBrains Mono fonts, responsive navigation, and light/dark themes.

## Quick deployment: GitHub → Vercel

1. Extract this repository and create a **private personal GitHub repository**. Do not commit credentials. From the repository root:

   ```bash
   git init
   git add .
   git commit -m "Initial Virtual Online Judge"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```

2. In [Vercel](https://vercel.com/dashboard), select **Add New → Project**, import the repository, choose the **Next.js** preset. Node.js **22 or 24** is recommended. Leave the build command at `npm run build`. The checked-in `vercel.json` pins Functions to Singapore (`sin1`). Enable Fluid compute; the long-running routes declare `maxDuration = 300`.

3. Under the project's **Storage** tab, connect a PostgreSQL database from Vercel Marketplace (e.g. Neon). Select the Singapore region if your provider has it. Set **DATABASE_URL** to the supplied TLS-enabled connection string. Vercel Marketplace PostgreSQL is a managed integration rather than a Vercel-operated PostgreSQL engine; no additional judge service is needed.

4. Create a **private** Vercel Blob store from Storage and connect it to your project so **BLOB_READ_WRITE_TOKEN** is available. Choose private, not public, because hidden test data must not be exposed. Connect it to the environment you will use.

5. In **Settings → Environment Variables**, set:

   | Environment variable                            | Required | Purpose                                                                    |
   | ----------------------------------------------- | -------- | -------------------------------------------------------------------------- |
   | DATABASE_URL                                    | Yes      | TLS-enabled PostgreSQL connection                                          |
   | BLOB_READ_WRITE_TOKEN                           | Yes      | Private Blob uploads, reads, starter PDFs                                  |
   | VOJ_ADMIN_PASSWORD                              | Yes      | Strong unique single-owner login password                                  |
   | SESSION_SECRET                                  | Yes      | Random secret, minimum 32 characters                                       |
   | VOJ_PUBLIC_READ                                 | No       | `true` forces public read-only viewing; otherwise Settings controls access |
   | VOJ_SANDBOX_SNAPSHOT_ID                         | No       | Explicit snapshot override; remove it to use the ID from Settings          |
   | VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID | No       | Local PAT fallback only; use project OIDC normally                         |

   Generate a secure random session secret with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Do not use the example placeholders as the real password or secret. Enable Vercel OIDC (project Settings) and Sandbox access. On Vercel leave the PAT variables unset.

6. Deploy or redeploy. Initialize the schema and starter contest **once** from your local copy linked to the project. Use PowerShell, Bash or a terminal in the repository:

   ```bash
   npm ci
   npx vercel link
   npx vercel env pull .env --environment=production
   npm run db:seed
   ```

   The seed command runs the initial SQL idempotently and inserts the starter contest only if missing. It uploads two generated statement PDFs when Blob is configured. For later schema changes use `npm run db:push` (review the proposed schema changes first). Never commit the generated .env file. Your terminal must have access to the connection string; some managed providers require a permitted IP or pooled connection.

7. Open the deployed site, sign in, click **Settings → Build judge snapshot**. The build uses the explicit Amazon Linux 2023 compatibility image `vercel/sandbox/node:al-22` in Singapore, runs DNF once, builds the C supervisor, smoke-tests the toolchain and supervisor and saves the snapshot ID in PostgreSQL. Expect the first build to take longer than a submission. After this, select **Warm up sandbox** if desired, or let your first submission create the warm VM.

8. Open **Problems → A → Manage → Verify reference solution** to run its sample and hidden tests. Repeat for B. Open **Solve** and submit your own code. Use **Stop sandbox now** in Settings when finished.

### Local development

Copy .env.example to .env (or pull Vercel environment variables), and fill in the values. Application storage and execution still use the configured Vercel resources; there is no fake local judge.

```bash
npm ci
npm run db:seed
npm run dev
```

Visit http://localhost:3000. OIDC from the linked Vercel project is the preferred authentication path. If unavailable locally, use the three PAT fallback values together. A token must have access to the project/team. The optional CLI snapshot builder shares the same implementation as the Settings button:

```bash
npm run snapshot:build
```

The CLI runs from the repo root after DB setup. A snapshot override takes priority over the database snapshot; remove it after rebuilding if you want the newly built snapshot to be used.

## Repository and commands

- `npm run dev` — local Next.js server.
- `npm run build` — production compile, typecheck and routes.
- `npm run start` — serve production build.
- `npm run typecheck` — TypeScript.
- `npm run lint` — ESLint + Next/React rules.
- `npm test` — comparison, restriction, validation, embedded PostgreSQL schema, native Linux C supervisor and starter-solution tests. Runner tests require Linux with gcc and seccomp support; skipped on non-Linux.
- `npm run db:push` — Drizzle schema push.
- `npm run db:seed` — initial SQL + idempotent starter data.
- `npm run snapshot:build` — build/rebuild snapshot via SDK.
- `npm run pdf:generate` — regenerate the two starter statement PDFs.

See TREE.txt for the complete source tree.

## Updating an existing deployment to v2

This is a UI-only upgrade with PDF text extraction. Keep the existing Vercel project, environment variables, PostgreSQL database, Blob store and judge snapshot. Apply the updated source and lockfile in the repository root; the regular `npm run build` automatically copies the version-matched PDF.js worker and assets into `public/pdfjs/`. No schema migration, seed, new environment variables or snapshot rebuild is required.

- The earliest currently accepted submission for each problem is marked **1st**. With one owner, every solved problem is necessarily first-to-solve. Rejudging and resetting progress recompute the result from current submissions.
- New statement PDFs are parsed locally in your browser; their original bytes remain in Blob. If a Markdown statement already exists, the extracted text is a separate draft until **Use extracted text** is selected. Review and save the statement.
- For an existing PDF with no saved Markdown, the workspace extracts the text on demand. To save it permanently, open **Manage → Extract text from PDF → Save problem**. Existing authored Markdown always takes priority.
- PDF extraction is best-effort for text-based PDFs. Scanned PDFs, diagrams, complex formulas, and unusual multi-column layout may not transfer accurately; manually edit the statement or use **Open PDF** to see the original. No OCR or external AI service is used. Parsing is capped at 200 pages, 40 MiB and 100,000 statement characters.

## Workflow

- **Overview:** contest countdown, progress, stats, creation, reset and edit.
- **Problems:** filter/search, statement access, reorder letters, manage and solve.
- **Workspace:** native Markdown/text statements, original PDF download and open-in-new-tab controls, problem constraints, CodeMirror C/C++/Python editor, local drafts per problem/language, drag-and-drop source upload, custom input, sample runs and scored submissions. Ctrl+' runs samples; Ctrl+Enter submits. Custom runs do not affect the scoreboard.
- **Manage:** metadata, limits, private PDF and attachment uploads, manual or paired test cases, ZIP unpacking in browser, sample/hidden visibility, group/point weights, C/C++ allowed headers and forbidden functions, attached reference solution verification. Save a new problem before verification. Test ZIP entries are paired by filename (e.g. 01.in and 01.out); the archive is unpacked locally and pairs are uploaded directly to Blob rather than relayed through a Function.
- **Scoreboard:** single-owner ICPC standings, dark-green first-to-solve cells with a 1st indicator, first accepted submission, configurable penalty per preceding non-infrastructure failed attempt, clickable submission detail cells.
- **Submissions:** contest selector in the header, problem/language/verdict/origin filters, source and per-case diagnostics, rejudge, load into editor.
- **Settings:** status, snapshot, warm/stop controls, owner name, public viewing, metadata/history JSON export. Binary Blob data must be backed up separately.

## Architecture and resource protection

- Runtime SDK versions are pinned in package.json and package-lock.json. Implementation was checked against the installed `@vercel/sandbox 5.4.1` and `@vercel/blob 3.0.0` declarations. Sandbox v5 uses **name** for retrieval, rather than the old session-ID API. The database `sandbox_id` is this name.
- All Functions and Sandbox operations use Singapore. The snapshot is created in Singapore, and restore uses the identical region with no failover. Database and Blob residency depend on their linked providers/store settings.
- One ephemeral, network-denied VM with one vCPU and 2 GB RAM is leased for up to 40 minutes, with an actual 45-minute session cap. It is rotated early if too little time remains to finish a request. The durable DB lock serializes judge and sandbox lifecycle operations across Function instances. Busy operations return a clear error instead of creating competing VMs. Leases expire automatically after a crashed Function.
- Each compilation uses a unique directory. Each test uses a fresh subdirectory, executes without root as uid/gid 65534, and cannot start processes or sockets. The supervisor sets resource limits, clears environment, reports wait4 resource metrics, and uses seccomp; Landlock restricts filesystem access when supported by the kernel. Expected test outputs and application credentials are never written into the VM.
- Run outputs are captured outside the unprivileged per-test directory; configured output files are checked as regular files with no symlink traversal. The judge removes test directories and cleans the submission folder in a finally block; on infrastructure or cleanup failure it discards the warm lease.
- C/C++ restriction checks ignore comments and strings, validate include headers, and wrap forbidden symbols at link time. A linker failure involving `__wrap_<function>` maps to a human-readable RL. These are educational restrictions, not a complete defense against arbitrary compiler/preprocessor obfuscation.
- C/C++ compile once with GCC/G++, warnings preserved even on AC. Python runs `py_compile` once. Compilation is limited to ten seconds and 64 KiB diagnostics. CPU is measured using process CPU clock and wait4 user+system time with RLIMIT_CPU as backstop, a 3× wall watchdog, address-space/stack/file limits and peak RSS. The final verdict checks infrastructure failure, then TLE, MLE, OLE, RE, WA, AC. A nonzero exit or crash may be RE rather than MLE when the language handles an allocation failure without an identifiable allocation diagnostic; see limitations.
- Strict comparison uses actual bytes (including final newline and CRLF); standard normalizes CRLF and trailing spaces/final newlines; floating comparison checks numeric token absolute/relative epsilon and literal nonnumeric tokens. Hidden data masking defaults on in the UI; only the authenticated owner receives hidden details.
- NDJSON streams state and per-test results, plus periodic heartbeats. Persisted judge submissions retain partial per-test results. Request body stays under the Function cap by uploading larger files directly using a protected client-token route. Test previews in the DB are truncated to 8 KiB; full test files remain in Blob or the manual case. Bulk extraction limits compressed/expanded sizes and test count.

### Boundaries and operational notes

This is intentionally a **single-owner practice judge**, not an audited hostile multi-tenant judge. The VM is the primary isolation boundary; Linux resource/policy controls are defense in depth. Do not open submission APIs to arbitrary public users. Public read-only mode never permits judging, mutation, hidden data or source history.

- Hobby Functions are capped at 300 seconds. The judge checks a time budget before each case; exceptionally large suites can return IE (or be interrupted by a platform timeout). A later submission marks stale in-progress history as judge error. Split such practice problems into reasonable suites or move to a durable workflow on a larger plan. SDK calls can still hit provider timeouts.
- A successfully denied allocation can manifest as an ordinary program error, SIGSEGV, or even a program-chosen exit; RLIMIT_AS controls virtual address space rather than exact live RSS. The runner reports MLE for measured RSS at cap or recognizable allocation errors. Python's interpreter and mapped libraries count toward its configured limit; adjust memory per problem. Exact universally correct memory-limit attribution is impossible using only RLIMIT_AS and wait4.
- Warm sandbox status is derived from the stored lease; it may briefly be stale if stopped externally. A failed/expired session is recreated on the next judge request. Rebuild/stop is blocked while a judge holds the lease. The settings UI includes current Hobby usage reminders (45 minute session, 5,000 creations/month; Vercel can change quotas and pricing). Stop idle sandboxes manually. Old snapshots remain in the Vercel dashboard until removed; delete unused snapshots only after confirming the current ID.
- Test files: up to 16 MiB each, 100 cases/problem, 128 MiB expanded ZIP, 40 MiB PDF, 100 MiB attachment, 200 KB source. Output caps are configurable up to 4 MiB. The owner is responsible for removing unused Blob files from the storage dashboard. The backup is metadata + submission history + Blob references, not a binary archive.
- The project does not enforce contest opening/closing times for practice submissions; the timer indicates schedule and penalty calculation. This allows practicing after the deadline.
- Live Vercel deployment, OIDC permissions, Blob uploads, actual Singapore VM creation and snapshot restoration require your account and connected services. Local tests cannot establish real quota, region latency or snapshot billing.

## Official documentation

- Vercel Sandbox SDK: https://vercel.com/docs/vercel-sandbox/sdk-reference
- Managed AL2023 compatibility image migration: https://vercel.com/kb/guide/sandbox-sdk-to-vercel-sandbox-sdk
- Functions regions: https://vercel.com/docs/functions/configuring-functions/region
- Functions limits: https://vercel.com/docs/functions/limitations
- Private Blob: https://vercel.com/docs/vercel-blob/private-storage
- Pricing: https://vercel.com/pricing
