# Phase 11 — Security Hardening & Production Infrastructure Readiness

| | |
|---|---|
| Base | release candidate code `a3c836f`, report `988c674` |
| Code commits | `e1bde42`, `cfe843e`, `ffa722d`, `e748f28`, `3dc1d06` (§16) |
| Date | 2026-12-14 |
| Decision | **Production NO-GO** (§17). B-1 is fixed in code and its cutover is prepared; B-3 is half done (guzzle applied, laravel/framework waits for the 7-day policy); infrastructure is prepared but not verified on a target server |

## 1. Executive summary

- **B-1 (public uploads) — fixed in code.**
  - New uploads go to a private `secure` disk (no URL, outside `public/`).
  - Every uploaded document is delivered by an authorized route, chosen by record and kind (never by path).
  - Access mirrors the pages that already link the file.
  - Legacy files keep working through the same route: it falls back to the public disk.
  - Cutover is a separate, reversible operator step:
    1. `pms:files:privatize` dry run;
    2. copy with SHA-256 check;
    3. web-server deny rule;
    4. optional purge;
    5. manifest rollback.
  - There is no schema change and no change to database values.
- **B-3 (dependencies) — partially done.**
  - Applied: `guzzlehttp/guzzle` 7.17.4 and `psr7` 2.13.7. Both guzzle advisories are cleared.
  - Deferred: `laravel/framework` 13.46.0 (10 medium advisories). It was released 2026-12-08, so it is 6 days old today and becomes eligible on **2026-12-15**. Exposure assessment is in §7.
- **Infrastructure — prepared, not verified.**
  - `docs/redesign/deploy/env.production.example` (production template, no secrets; `.env.example` is the local development template).
  - Configurable trusted proxies.
  - `pms:check-production` (read-only server check).
  - nginx and Apache examples.
  - Runbooks for backup/restore, cutover and rollback, plus a monitoring checklist.
  - Everything on the target server is **NOT VERIFIED**: no server access was available or requested.
- **Regression:** all suites green on the final code.
  - Laravel 557/557, smoke 57/57, quality 463 + 1 (fixed, then 60/60 under load), mutation 26/26, visual 64/64, print at 0 px.
  - Preflight validator 38/0; 12J dry-run 19/0.
  - No baseline changed; migration 12J remains pending in development.

## 2. Upload inventory

| Document | Column (relative path) | Directory | Uploaded by (route) | Previously opened by |
|---|---|---|---|---|
| Inquiry attachment (work drawing) | `inquiries.attachment_path` | `inquiries/` | customer (`inquiries.store/update`); guest RFQ (`public-inquiry.store`) | `/storage/<path>` in customer Inquiry edit and DPB Inquiry detail |
| Customer PO document | `purchase_orders.document_path` | `po-documents/` | customer when approving a quotation (`quotations.status`) | `/storage/<path>` in customer PO list and DPB Job Sheet editor |
| DP proof | `invoices.dp_proof_path` | `payment_proofs/` | customer (`customer.invoices.pay`) | `/storage/<path>` in customer Invoices and Finance Receipts index/create |
| Settlement proof | `invoices.payment_proof_path` | `payment_proofs/` | same | same |

How each item was established:
- **Storage format:** every column stores a relative path (`<dir>/<random40>.<ext>`). None stores a disk name or a full URL.
- **Print templates:** they reference no uploaded file; confirmed by grep.
- **Other upload paths:** there is no `storePublicly`, `Storage::url` or `asset('storage/...')`. The `public/storage` symlink points to `storage/app/public`, which holds **only** these three directories (development checked). There are therefore no legitimate public assets behind `/storage`.

Inventory on development, from the read-only `pms:files:privatize` dry run:
- 0 database references;
- 122 unreferenced files on the public disk, which are test leftovers from before Phase 9 storage isolation.

The production inventory is **NOT VERIFIED**: the operator runs the same dry run there.

Pre-existing behaviour, unchanged: Finance "reject payment" sets `dp_proof_path`/`payment_proof_path` to null without deleting the file. Those files become unreferenced and appear in the dry run's `unreferenced_public_files`. They are not deleted by any tool (see the 12K reconciliation design).

## 3. File access matrix

The rules are derived from the existing route and page rules; no new rule was invented. A role not listed gets 403. A guest is redirected to the login page.

| Route | Customer | Staff DPB | Ketua DPB | Staff/Ketua Finance | PPC, Logistik |
|---|---|---|---|---|---|
| `GET /files/inquiries/{inquiry}/attachment` | owner only | yes | yes | 403 | 403 |
| `GET /files/purchase-orders/{purchase_order}/document` | owner only | yes | 403 | 403 | 403 |
| `GET /files/invoices/{invoice}/{dp-proof\|payment-proof}` | owner only | 403 | 403 | yes | 403 |

Sources:
- **Inquiry:** owner via `inquiries.edit`; DPB staff and ketua via `dpb.inquiries.show`.
- **PO document:** owner via `purchase-orders.index`; staff DPB via `dpb.job-sheets.create/edit`. Ketua DPB has no page that links the PO document, so access is denied. **Confirm with the product owner** if ketua DPB should be allowed; that would be a new rule.
- **Invoice proofs:** owner via `customer.invoices.index`; staff and ketua Finance via `finance.receipts.index`.

## 4. Private storage design

- **Disk** (`config/filesystems.php`): `secure`, local driver, root `storage/app/secure` (overridable by `FILESYSTEM_SECURE_ROOT`), no `url`, `serve=false`.
- **Store** (`App\Support\SecureFiles::store`): only into the three known directories, with the same random names as before. Upload validation (`mimes`, 10 MB) is unchanged.
- **Resolve** (`locate`): the path must match `^(inquiries|po-documents|payment_proofs)/[A-Za-z0-9][A-Za-z0-9._-]*$`, belong to the expected directory and contain no `..`. The `secure` disk is tried first, then the legacy `public` disk.
- **Delete:** removes the path from both disks. The timing is unchanged; the Phase 9 rules still apply (the old file is deleted only after commit, and a new file is removed on rollback).
- **Delivery** (`SecureFileController`):
  - authorization happens before lookup, so a refused user cannot probe whether a file exists;
  - only allow-listed extensions are served, with a fixed MIME type;
  - PDF, PNG and JPG are shown inline (preview), and `?download=1` forces download;
  - office and archive files are always sent as attachments;
  - responses carry `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`, and the file name is sanitised;
  - a denial logs `secure_file.denied` with user, role, record type and record id only (no path, no content).
- **Frontend:** the 10 `/storage/${path}` links in 7 files now call `route('files.…', …)`. Labels, layout and visual baselines are unchanged.
- **Test isolation:** E2E gets its own `run-<port>-secure` root under the existing fail-closed guard. Harness workers point both disks at their scratch directory. `phpunit.xml` points an unfaked secure disk at `storage/framework/testing/secure-unfaked`.

## 5. Existing files: cutover strategy

The tool is `php artisan pms:files:privatize` (`cfe843e`). It never changes database values and never overwrites files. Manifests contain only paths and SHA-256 hashes, stored on the `local` disk (`storage/app/private/file-migrations/`).

| Step | Command / action | Effect | Reversal |
|---|---|---|---|
| 1 | Backup DB + `storage/app/public` with checksums (§11) | Recovery point before anything changes | — |
| 2 | Deploy the new code **and in the same change window** activate the web-server deny rule for `/storage/(inquiries\|po-documents\|payment_proofs)/` (§10) | New uploads → `secure`; legacy files served **only** through `/files/...` (authorized fallback to the public disk); anonymous `/storage/...` closed from the first minute | Redeploy previous commit *and keep the deny rule* (the old code then cannot show files; acceptable for a rollback window) |
| 3 | Verify: `curl -I https://<domain>/storage/inquiries/<known-file>` = 403/404; owner/staff open the same document via the app (`/files/...` = 200); a foreign customer gets 403; `pms:check-production` 0 FAIL | Proves closure *and* private access before moving data | — |
| 4 | `pms:files:privatize` (dry run) | Read-only report: `to_copy`, `already_private`, `both_identical`, `conflict`, `missing`, `invalid`, `duplicate_references`, `unreferenced_public_files` | — |
| 5 | Business owner explains every `conflict`, `missing` and `invalid` (reported, never "fixed") | — | — |
| 6 | `pms:files:privatize --execute` | Copies each `to_copy` file to `secure`, verifies SHA-256; public copies stay; writes `…-execute.json` (back it up with the files) | `--rollback=<manifest>` (deletes only those verified private copies; public copies remain behind the deny rule) |
| 7 | Re-run step 3 on a sample of copied files, plus `pms:files:privatize` (expect `to_copy: 0`) | — | — |
| 8 (optional, after retention and a new backup) | `pms:files:privatize --purge-public=<execute manifest> --confirm` | Deletes only public copies that verify on both sides; others kept and listed; `…-purge.json` | `--rollback=<execute manifest>` restores the public copies from the verified private copies first (still behind the deny rule) |
| 9 (after 8) | Remove the `public/storage` symlink when `storage/app/public` is empty; `pms:check-production --after-cutover` PASS. **Keep the deny rule** permanently as defence in depth | No `/storage` exposure even if the rule were lost | `php artisan storage:link` |

**Invariant:** the deny rule is in place before, during and after every step, including every rollback path. No step re-opens anonymous access. Only the application, after authorization, reads legacy files.

Edge cases:
- **Missing files** are listed (`missing`) and left alone; the app answers 404 for them.
- **Duplicate references** (one path used by two records) are copied once and counted.
- **Files uploaded after the deploy** are already private and are never in a manifest, so rollback leaves them untouched (tested).
- Laravel's built-in signed `local` route also answers `/storage/{path}` and refuses unsigned requests with 403. It does not serve the `secure` disk.

## 6. File security tests

`tests/Feature/SecureFileAccessTest.php` (10 tests, 74 assertions):
- guest is redirected to login;
- owner, DPB and Finance get 200 with the exact MIME type, `inline`, `nosniff`, `no-store` and correct content;
- `?download=1` forces attachment; a `.docx` is always sent as attachment; a legacy public file is still delivered;
- unentitled roles get 403 on every kind; another customer gets 403 on every kind;
- cross-record requests and invalid ids or kinds get 404;
- traversal and foreign-directory stored paths get 404;
- a missing file gets 404, and an unserved type (`.html`) gets 404;
- new uploads land on `secure` and not on `public`, and delete covers both disks; an unknown directory is refused;
- the `/storage` URL never returns a private file.

`tests/Feature/PrivatizeUploadedFilesCommandTest.php` (6 tests):
- the dry run reports every category and writes nothing;
- execute copies with verified checksums, keeps public copies and database values, and a re-run does not overwrite;
- a conflict is reported, not overwritten;
- rollback removes only the manifest's copies;
- purge requires `--confirm`, deletes only verified copies, and rollback after purge restores them;
- a bad manifest name is refused.

Also:
- `RouteAccessMatrix`: the 3 new routes are added; every role outside the matrix gets 403.
- `mutation.spec.js`: a real upload is served to its owner by `/files/...` (200, `application/pdf`, `nosniff`), and `/storage/<path>` returns 403/404.
- Existing lifecycle tests (9 files) now share one fake for both disks, so their no-orphan and old-file-removed assertions cover the new disk. Disk separation is asserted in `SecureFileAccessTest`.

## 7. Dependency versions and advisories

| Package | Before | After | Advisories | Status |
|---|---|---|---|---|
| `guzzlehttp/guzzle` | 7.17.0 | **7.17.4** (released 2026-12-07) | header-line misparse; proxy credentials to tunnelled origin (both low) | cleared |
| `guzzlehttp/psr7` | 2.13.6 | **2.13.7** (2026-12-06; required by guzzle 7.17.4) | — | — |
| `laravel/framework` | 13.44.1 | 13.44.1 | 10 medium (fixed in 13.46.0) | **deferred** until 2026-12-15 (7-day policy) |
| `nesbot/carbon`, `laravel/pint` | — | (already 3.15.2 / 1.32.3 in `50906fd`) | — | — |

The guzzle update is a targeted patch-level change: no other package moved and there is no major upgrade. `composer validate` passes, and no `--ignore-platform-reqs` was used. Release dates come from Packagist metadata; advisories come from `composer audit`.

**Framework exposure, while deferred:**
- The code uses no `whereRelation`, `wherePivot`, `whereNot` or `distinct` rule.
- The X-Forwarded-Prefix, password-reset-host and Vite-tag items need a trusted proxy. With `TRUSTED_PROXIES` unset, none is trusted.
- **Recommendation:** upgrade to ≥ 13.46.0 on or after 2026-12-15 *before go-live*, then rerun §14. A trial on 2026-12-14 showed it also pulls symfony 8.2 minors released 2026-12-05 to 12-10; those must clear the same policy.

## 8. Security audit results

| Area | Result |
|---|---|
| Uploaded file access | **Fixed** (B-1, §4–§6); public exposure remains until cutover step 5 |
| IDOR on files | Record ownership is checked per request; cross-customer access gets 403 (tested) |
| Path traversal / arbitrary read | The path never comes from the request; stored paths are allow-listed per directory (tested) |
| MIME / XSS via upload | Upload `mimes` validation is unchanged; delivery uses a fixed type map, `nosniff`, and refuses unknown types such as `.html` |
| Rate limiting | Unchanged from RC: login, reset and verify, plus public RFQ and register at 10/min |
| Trusted proxies | Configurable, default trust none; `*` is flagged by `pms:check-production` (tested) |
| CSRF | Laravel default; the new routes are GET reads |
| CORS | No CORS configuration and no API used cross-origin (same-origin Inertia) |
| Session | Database driver, `http_only`, `lax`; `secure` must be true (env template + check) |
| Dependencies | `npm audit` 0; Composer 10 (framework, deferred) |
| Secrets | None in the repository; `docs/redesign/deploy/env.production.example` and `.env.example` have placeholders only |

## 9. Environment template (`docs/redesign/deploy/env.production.example`)

Production-oriented defaults with placeholders `<...>`. Values marked **[WAJIB]** must be set by the operator:
- `APP_ENV=production`, `APP_KEY` (generated on the server), `APP_DEBUG=false`, `APP_URL=https://…`;
- `DB_*` (application role, password from a vault);
- `SESSION_SECURE_COOKIE=true`;
- `MAIL_*`, which is required for password reset and verification (`log` sends nothing).

Also documented:
- `TRUSTED_PROXIES`;
- `LOG_STACK=daily` and `LOG_LEVEL=warning`;
- `QUEUE_CONNECTION=sync` (no jobs or scheduler are used);
- optional `FILESYSTEM_PUBLIC_ROOT` / `FILESYSTEM_SECURE_ROOT`.

Parsed with Dotenv to confirm the inline comments do not leak into values.

**`php artisan pms:check-production [--after-cutover]`** (`e748f28`) is a read-only check with 15 items. It writes nothing except a probe file on the secure disk, which it deletes at once, and it never prints secrets. On development it correctly reports 6 FAIL and 2 WARN (evidence `evidence/phase-11/check-production-development.txt`).

## 10. Web server requirements (server type unknown → both PREPARED)

`docs/redesign/deploy/nginx-pms.conf.example` and `apache-pms.conf.example` cover:
- HTTP→HTTPS redirect, with HSTS to be enabled after HTTPS is confirmed;
- document root = `public/` only; dotfiles denied;
- **deny `/storage/(inquiries|po-documents|payment_proofs)/`** (cutover step 5);
- body limit of 12 MB (the app validates 10 MB); PHP `upload_max_filesize=10M`, `post_max_size=12M`;
- `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and server tokens off;
- `display_errors=Off` and `APP_DEBUG=false`, so errors show the generic Laravel page.

Behind a TLS-terminating proxy, also set `TRUSTED_PROXIES` to the proxy address.

## 11. Backup / restore runbook

Never rehearse against the live production database. Use a disposable or approved staging copy.

1. **Database:** `pg_dump -Fc -d <db> -f pms-<date>.dump`, then `sha256sum pms-<date>.dump > pms-<date>.dump.sha256`, and store both off-host. Handoff §8.
2. **Files:** `tar -C storage/app -czf files-<date>.tgz public secure` plus `sha256sum`. Include `storage/app/private/file-migrations` (cutover manifests).
3. **Integrity:** verify both checksums at the destination. `pg_restore --list` must succeed.
4. **Restore rehearsal** on a disposable or staging host:
   1. `createdb`, `pg_restore`, then run `production-readonly-verify.sql`;
   2. untar the files and compare `sha256sum -c`;
   3. run `pms:files:privatize` (dry run) and check that the counts match production;
   4. open sample files through `/files/...`.
5. **File cutover:** §5 steps 1–9 (deny rule first).
6. **Application rollback:** redeploy the previous commit but keep the deny rule. Files uploaded after the deploy live on `secure`, and the previous code links to `/storage/...`, which stays closed. Customers and staff then cannot open documents until roll-forward; this is preferred over re-exposing files.
7. **Data rollback:** restore the dump only by decision of the rollback authority (handoff §14). Migration 12J has its own tested rollback (handoff §14; dry-run §14 below).

## 12. Monitoring checklist

| Signal | Source | Threshold / action |
|---|---|---|
| HTTP 5xx | web-server access log | any spike → incident (handoff §16) |
| Health | `GET /up` (Laravel health route) | non-200 → page operator |
| Failed logins / lockouts | Laravel `Lockout` event (fired by `LoginRequest`); 429 on `/login` | burst → review; **logging listener not added (recommendation)** |
| Unauthorized file access | log `secure_file.denied` (user, role, record type/id) | repeated per user → review |
| Failed uploads | 422 on upload routes; exceptions in log | rising → check disk space and permissions |
| Storage errors | `pms:check-production` "Secure disk is writable"; disk-space monitoring of `storage/` | < 15 % free → act |
| Database errors / migration errors | `storage/logs`, PostgreSQL log, migration output (handoff §12) | any → STOP criteria (handoff §13) |
| Exceptions | `storage/logs/laravel-*.log` (`LOG_LEVEL=warning`) | new error class → triage |
| Resources | host CPU / RAM / disk, PostgreSQL connections | per operator standard |

Never log file contents, passwords, tokens or full request bodies. The new log event carries ids only.

## 13. Production verification matrix

**VERIFIED** (direct test evidence, local / disposable):
- private file delivery and authorization;
- the cutover tool (dry run, execute, purge, rollback);
- trusted-proxy behaviour;
- `pms:check-production` logic;
- guzzle advisories cleared;
- read-only preflight (38/0) and the 12J migration + rollback rehearsal (19/0) on a throwaway PostgreSQL 18.7 cluster;
- full application regression (§14).

**PREPARED** (artefact exists, not run on the target):
- `docs/redesign/deploy/env.production.example`;
- nginx and Apache examples;
- cutover steps 1–8;
- the backup/restore runbook;
- the monitoring checklist;
- the framework upgrade plan.

**NOT VERIFIED** (needs operator access or decision). Each row is signed by the operator once done.

| # | Item | Owner | Done (date / signature) |
|---|---|---|---|
| 1 | Server env set per `docs/redesign/deploy/env.production.example`; `pms:check-production` = 0 FAIL | Operator | |
| 2 | HTTPS + redirect + HSTS; certificate valid | Operator | |
| 3 | `TRUSTED_PROXIES` matches the real proxy (or none) | Operator | |
| 4 | Web-server deny rule active at deploy (before any migration step); `curl` on a legacy `/storage/inquiries/...` = 403/404 | Operator | |
| 5 | Production `pms:files:privatize` dry run reviewed; conflict/missing/invalid explained | Operator + business owner | |
| 6 | DB + files backup with checksums off-host | Operator | |
| 7 | Restore rehearsal on a disposable/staging copy, verify PASS | Operator | |
| 8 | Preflight on production data: VERDICT `READY…`; 12J rehearsal on the restored copy | Operator DB | |
| 9 | `laravel/framework` ≥ 13.46.0 applied and regression green | Maintainer | |
| 10 | Monitoring signals of §12 active; incident owner named | Incident owner | |
| 11 | Maintenance window, rollback authority, deployment approval (handoff §11, §14, §17) | Approver | |
| 12 | Ketua DPB access to PO documents confirmed (stays denied unless approved) | Product owner | |

## 14. Test results (final code `3dc1d06`, run sequentially)

| Suite | Result |
|---|---|
| `npm run build` | PASS |
| `php artisan test` | **557 / 557**, 4517 assertions (incl. 10 file-access, 6 cutover, 3 proxy, 4 env-check, 2 throttle) |
| Playwright smoke | **57 / 57** |
| Playwright quality (axe, keyboard, responsive, components) | 463 / 464 on the full run. 1 test-timing failure: the Select key was sent before focus entered the list (evidence: option highlighted, focus not moved). Fixed in `3dc1d06` by waiting for focus; **60 / 60** repeats at 8 workers |
| Playwright mutation | **26 / 26** (incl. real upload → `/files` 200, `/storage` 403/404) |
| Playwright visual desktop + mobile | **64 passed**, 38 skipped, 0 failed; no baseline changed |
| Playwright print | **5 / 5 at 0 px** |
| `composer audit` / `npm audit` | 10 (framework, deferred) / 0 |
| Preflight validator (throwaway cluster) | **38 / 0** (`evidence/phase-11/hardening-preflight-validator.txt`) |
| 12J dry-run incl. rollback/reapply | **19 / 0** (`evidence/phase-11/hardening-operator-dry-run.txt`); throwaway cluster removed |

Development migration status: 12J still **Pending**. No development data or files were changed. Test artefacts that an early test run wrote into a new `storage/app/secure` were removed, and that directory has been prevented for tests since then.

## 15. Remaining blockers

| ID | Sev. | Blocker | Needs |
|---|---|---|---|
| B-3a | **P1** | `laravel/framework` 13.46.0 not applied (7-day policy) | Upgrade on or after 2026-12-15; check symfony minors against the same policy; rerun §14 |
| B-1a | **P1 until done** | Legacy files stay anonymously reachable at `/storage/...` until the deny rule (cutover step 2) is active on the server | Operator activates it together with the deploy |
| B-1b | P2 | Ketua DPB has no access to PO documents (derived rule) | Product-owner confirmation |
| B-2 | P1 (from RC) | No server-side pagination | Unchanged; product-owner decision |
| INF | P1 | All of §13 NOT VERIFIED | Operator access and sign-off |
| MON | P3 | No log listener for `Lockout` / failed logins | Optional small change |

## 16. Commits (local, not pushed)

| Commit | Content |
|---|---|
| `e1bde42` | Private `secure` disk, `SecureFiles`, `SecureFileController`, 3 routes, frontend links, test isolation, `SecureFileAccessTest`, matrix |
| `cfe843e` | `pms:files:privatize` + tests |
| `ffa722d` | guzzle 7.17.4 / psr7 2.13.7 |
| `e748f28` | `.env.example`, `TrustConfiguredProxies`, `pms:check-production` + tests |
| `3dc1d06` | E2E Select test waits for focus |
| (this commit) | Report, deploy examples, evidence |

## 17. GO / NO-GO

**Production NO-GO.** The repository-side security work that can be done safely is done. B-1 is closed in code, with a tested, reversible cutover. Production still requires:
1. `laravel/framework` ≥ 13.46.0 (from 2026-12-15), regression green;
2. cutover steps 1–3 at go-live (deny rule together with the deploy), so `/storage/...` never serves uploads;
3. every NOT VERIFIED row of §13 signed;
4. explicit deployment approval (handoff §17).

No production access, no push, no deploy.
