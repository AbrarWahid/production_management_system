# Phase 11 — Production Readiness Final Report (Release Candidate)

| | |
|---|---|
| Repository | `production_management_system`, branch `redesign/foundation` |
| Release-candidate code commit | `a3c836f` (code, config, tests). This report and its evidence are committed on top of it |
| Base of this phase | `947c221` (13B.2 closed) |
| Date | 2026-12-14 |
| Production decision | **NO-GO** (see §12): local quality is release-candidate grade, but production prerequisites are unverified |

## 1. Executive summary

The application code is in release-candidate shape:
- every runnable suite passes on `a3c836f`, including Laravel, smoke, quality/axe, mutation, visual, print at 0 px, the 12J migration rehearsal, the read-only preflight validator and the PostgreSQL concurrency harnesses;
- no visual baseline changed in this phase;
- no schema change was introduced.

Phase 11 resolved the safe, decision-free items:
- DatePicker month and timezone defects;
- KPI → filtered lists where an exact filter exists;
- a Carbon CVE;
- a Pint advisory;
- missing rate limits on two unauthenticated write endpoints.

Items that need a business decision, external assets, backend scope approval or new visual baselines are not forced. They are listed as blockers with owners (§3).

Production remains **NO-GO** because:
- every production-side prerequisite (environment, backup and restore, monitoring, maintenance window, rollback authority, operator preflight on real data) is **BELUM DIVERIFIKASI**;
- three P1 decisions are open.

## 2. Completed changes

### Since Phase 9 handoff (`914890a`)

| Commit | Change |
|---|---|
| `e7e6f29` | 13A UI/UX audit |
| `21753d3`, `41a9bf2` | 13B: visible KPI destinations, Indonesian status labels, shadcn/ui removed |
| `67ea2cf` | 13B.1: native PMS components in `Components/system` (base-ui kept for accessible primitives) |
| `e063142`, `e72d832`, `44466d5`, `947c221` | 13B.2: 44 px controls, Select labels, Indonesian DatePicker, approved baselines |
| `70ac9ff` | **P11-1** DatePicker opens on the selected month; `toDate()` parses `yyyy-MM-dd` as a local calendar day, fixing the one-day shift west of UTC in DatePicker, `formatDate` and `DateText` |
| `e8f2e18` | **P11-2** KPIs "Quotation Aktif" and "Menunggu Vendor" open their list pre-filtered (`?status=`); the list reads its initial filter from the URL |
| `50906fd` | **P11-3** `nesbot/carbon` 3.15.1 → 3.15.2 (CVE-2026-140253); `laravel/pint` 1.29.3 → 1.32.3 (dev; file-write advisory) |
| `a3c836f` | **P11-4** `throttle:10,1` on `POST /public-inquiry` and `POST /register` |

### Notes on the Phase 11 changes

- **P11-1:** print templates keep their own date parsing because they are locked (see §3).
- **P11-2:** the other 13 KPIs still open the unfiltered list, because no existing filter equals their criterion. Examples: "Total Pengajuan" means *this month*, "Job Sheet Aktif" means *pending + in_progress*, and "Verifikasi Pembayaran" excludes DP verification.
- **P11-4:** login and password reset were already throttled. The two new limits have no business-rule impact.

New tests:
- `components.spec.js`: selected-month and America/New_York timezone cases;
- `dashboard.spec.js`: 2 KPI→filter tests, which assert that the row count equals the KPI value;
- `UnauthenticatedWriteThrottleTest` (2 cases).

## 3. Remaining issues and blockers

| ID | Sev. | Issue | Why not done | Needs | Owner |
|---|---|---|---|---|---|
| B-1 | **P1** | Uploaded files (inquiry drawings, payment proofs, quotation documents) live on the `public` disk and are served at `/storage/...` without authentication. Names are random 40-character hashes, so guessing is impractical, but a leaked URL gives permanent, unauthenticated access to financial documents. | Moving them to a private disk with authorized download routes changes the file lifecycle and URLs (hard constraint) | Business/security decision; then a separate checkpoint (private disk, signed or authorized routes, migration of existing paths) | Product owner + security |
| B-2 | **P1** | No server-side pagination: every index page sends the full table (about 15 pages). | Needs backend query changes and new visual baselines (pagination controls). Production volume is unknown. | Approval of backend scope + baselines; production row counts (handoff §10) | Product owner + operator |
| B-3 | **P1** | `laravel/framework` 13.46.0 (fixes 10 medium advisories, among them X-Forwarded-Prefix URL injection, open-redirect bypass, `distinct` DoS) and `guzzle` ≥ 7.17.4 (2 low) are not applied. | Releases are under 7 days old (framework released 2026-12-08) and pull symfony 8.2 minors. A code scan found no use of `whereRelation`/`wherePivot`/`whereNot`/`distinct`/TrustProxies, so exposure is low; the proxy-related items depend on production proxy configuration. | Upgrade on or after 2026-12-15, then rerun the full matrix | Maintainer |
| B-4 | P2 | "Perlu tindakan" dashboard panel | New read-only backend aggregation plus a new dashboard layout, so 9+ baselines change | Design approval + baseline approval | Product owner |
| B-5 | P2 | KPI filters for the remaining 13 KPIs | Each needs a new list filter (or a backend query parameter) whose semantics match the KPI, and visible filter options change baselines | Decide KPI ↔ filter definitions | Product owner |
| B-6 | P2 | Premium landing page (13D) | Needs official Polman manufacturing photos and verifiable capability figures; fabricated claims are not allowed | Approved assets and figures | Polman marketing |
| B-7 | P2 | Mobile Kanban tabs, sticky editor actions (13E) | Visual change on PPC and editor baselines | Design + baseline approval | Product owner |
| B-8 | P3 | Print templates parse dates with `new Date('yyyy-MM-dd')` (one-day shift possible west of UTC; users are in WIB) | Print files are locked at 0 px | Explicit approval to touch print code | Product owner |
| B-9 | P3 | Screen-reader and real-device (tablet/touch) manual review never performed | Requires people and devices | Manual accessibility session | QA |

Not open (resolved in Phase 9 and 10, verified again here): numbering races, one-to-one integrity (12J), Vendor PO lifecycle, inquiry edit file integrity, FK RESTRICT. Their evidence is in §7.

## 4. Security findings

| Area | Result |
|---|---|
| Authentication / session | Breeze login with rate limiter (5 attempts); password reset and verification are throttled. Cookie is `http_only` and `same_site=lax`; `secure` comes from `SESSION_SECURE_COOKIE`, which **must be `true` in production** (BELUM DIVERIFIKASI). |
| Authorization / role scoping | Route-level role middleware is covered by `RoleAccessMatrixTest`. Customer controllers scope by `customer_id` and `abort(403)` on foreign records (inquiries, quotations, invoices); covered by `DataProtectionTest` and `InvoiceSecurityTest`. |
| IDOR | Customer-facing record access is checked per record (above). Staff roles see all records by design. |
| CSRF | Laravel default middleware; Inertia sends `X-XSRF-TOKEN`. No exemptions found. |
| Input / upload validation | Uploads are restricted by `mimes` and a 10 MB maximum (inquiry, RFQ, quotation document, payment proof). Stored under random names by `store()`. |
| File access | **B-1** (public disk). |
| Rate limiting | Login, reset and verify were already limited. **Fixed:** public RFQ and register (P11-4). |
| Sensitive data exposure | User model hides `password` and `remember_token`; no secrets in the repository; `.env` is git-ignored. There is no `.env.example`: production values must come from the operator checklist. |
| Error handling | Laravel handler. `APP_DEBUG` **must be `false`** in production (BELUM DIVERIFIKASI). |
| Dependencies | `npm audit` 0 vulnerabilities. Composer: Carbon CVE fixed; framework and guzzle advisories remain (**B-3**). |
| Logging / secrets | Logging is the default stack; no credential logging found. Log shipping and retention are BELUM DIVERIFIKASI. |
| Concurrency / transactions | 7 PostgreSQL harnesses PASS (§7); bounded document-number retry and row locks from Phase 9 are unchanged. |

## 5. Database and migration readiness

- **Migration history:** 33 migrations in the repository. Development has 32 applied; `2026_12_12_000000_add_unique_one_to_one_foreign_keys` (12J) is **Pending by design**. Confirmed before and after every isolated run in this phase; development data untouched.
- **Database changes in this release:** none in Phase 10/11. The release carries the Phase 9 set: 5B (invoice/receipt uniques), 7C/8E/9B (11 FKs → RESTRICT) and 12J (five one-to-one uniques). Order and procedure: `production-operator-handoff.md` §3–§15.
- **Preflight validator:** `tests/Preflight/validate-production-preflight.sh` on a throwaway PostgreSQL 18.7 cluster gave **38 ok / 0 fail**, exit 0. All 12 scenario databases were proven unchanged and then dropped. Evidence: `evidence/phase-11/preflight-validator.txt`.
- **Migration rehearsal:** `tests/Preflight/operator-dry-run.sh` (read-only preflight, BLOCKED and approval gates, 5B → 12J one by one with the real migrator, verify, 12J rollback by batch+path, reapply) gave **19 ok, "dry-run PASSED"**. Evidence: `evidence/phase-11/operator-dry-run.txt`. Throwaway cluster stopped and deleted.
- **Schema drift, FK, unique and orphan checks:** covered by the validator scenarios (drift, missing constraint, duplicate per relation, unknown migration) on synthetic data. **On production data: BELUM DIVERIFIKASI** (operator preflight §6–§7).
- **Lock behaviour and rollback:** 12N/12O evidence (`lock_timeout` → `55P03` with full rollback) still applies. The production `lock_timeout` and `statement_timeout` values still need approval.
- **Indexes and query performance:** no index changes. Index pages load full tables (B-2). Query timing on production volume is BELUM DIVERIFIKASI.

## 6. Production infrastructure readiness

No production or staging access was available or requested. **Every row below is BELUM DIVERIFIKASI.** Procedures exist in `production-operator-handoff.md` and `production-go-no-go-checklist.md`.

| Area | Requirement for GO | Status |
|---|---|---|
| Environment | `APP_ENV=production`, `APP_DEBUG=false`, unique `APP_KEY`, `SESSION_SECURE_COOKIE=true`, correct `APP_URL` | BELUM DIVERIFIKASI |
| HTTPS / proxy | TLS termination; trusted proxy configuration reviewed (relevant to B-3) | BELUM DIVERIFIKASI |
| Database | PostgreSQL version check, connectivity, roles (handoff §5) | BELUM DIVERIFIKASI |
| Queue / scheduler | Not used by the application (no jobs, no schedule) | N/A, confirmed in code |
| Storage | `storage:link`, writable `storage/`, backup of `storage/app/public` (B-1) | BELUM DIVERIFIKASI |
| Logging / monitoring | Handoff §12 | BELUM DIVERIFIKASI |
| Backup / restore | Dump + checksum, restore rehearsal on a copy (§8–§9) | BELUM DIVERIFIKASI |
| Maintenance window / rollback authority / incident owner | Handoff §11, §14, §16 | BELUM DIVERIFIKASI |
| Deployment pipeline | None in the repository; manual runbook only | BELUM DIVERIFIKASI |

## 7. Test matrix (on `a3c836f`, run sequentially)

| Suite | Result |
|---|---|
| `npm run build` | PASS (app JS 410.8 kB / 133.0 kB gzip, CSS 111.6 kB / 19.3 kB gzip) |
| `php artisan test` | **534 / 534**, 4363 assertions |
| Playwright smoke | **57 / 57** |
| Playwright quality (axe WCAG 2.2 AA, keyboard, responsive, reduced motion, components, dashboard) | **464 / 464** (7.7 min) |
| Playwright mutation (fresh `e2e.sqlite`) | **26 / 26** |
| Playwright visual desktop + mobile (tablet is in quality) | **64 passed**, 38 skipped by design, 0 failed |
| Playwright print | **5 / 5 at 0 px** |
| Preflight validator (throwaway cluster) | **38 / 0** |
| Operator migration dry-run incl. 12J rollback/reapply | **19 / 0** |
| PostgreSQL concurrency (isolated `production_management_test`): `run`, inquiry-edit, document-number, manual-number, invoice-payment, vendor-PO lifecycle, one-to-one constraint | **7 / 7 PASS** (21, 7, 13, 7, 8, 9 and 9 checks); 0 leftover workers or sessions. Evidence: `evidence/phase-11/concurrency-harnesses.txt` |
| Authorization / security | `RoleAccessMatrixTest`, `DataProtectionTest`, `InvoiceSecurityTest`, `UnauthenticatedWriteThrottleTest`: included in the 534 |
| `npm audit` / `composer audit` | 0 / 12 advisories (framework 10 medium, guzzle 2 low; B-3) |

The concurrency harnesses were each run once (not the 70-run reliability sweep of 12H). The isolated database was reset with `migrate:fresh` before each harness. That is allowed only for `production_management_test`, and the target was verified before every reset.

## 8. Visual baseline differences

**None.** `git status tests/e2e/__screenshots__` is clean after all runs. The Phase 11 UI changes affect behaviour only (filter initial state, calendar month, date parsing in UTC−x zones); none of them is visible in the frozen-time snapshots.

## 9. Performance results

- Frontend: one app bundle of 410.8 kB (133 kB gzip). No new dependency; `class-variance-authority` was removed in 13B.1.
- Backend: no regression measured. The main risk is unbounded index queries (B-2). A production-volume measurement (the `PERF=1` Playwright audit, plus row counts from preflight §10) is BELUM DIVERIFIKASI.

## 10. Deployment and rollback readiness

- **Deployment runbook, migration plan, backup and restore checklist, rollback plan, monitoring checklist, incident response:** `production-operator-handoff.md` (§3–§17) and `production-unified-migration-runbook.md`, re-validated by the dry-run above. Phase 11 adds no migration, so the plan is unchanged.
- **Application rollback:** redeploy the previous commit. Phase 10/11 changes are frontend, routes (throttle) and a lockfile change, with no data or schema impact. Schema rollback for 12J: handoff §14 (tested again in this dry-run).
- **Release notes:** §2. **Known issues:** §3.

## 11. Release candidate

- **Code:** `a3c836f`. **Report and evidence:** the commit containing this file.
- Reproducible from the commit:
  1. `composer install`, `npm ci`, `npm run build`;
  2. the test matrix above;
  3. the preflight and dry-run scripts on a throwaway cluster. Inputs are a schema-only dump of a database migrated to the 5B state and its migrations data without the 12J row (the procedure used here; see the evidence headers).
- Not pushed and not deployed.

## 12. Production GO/NO-GO

**NO-GO.** The code is ready to be *evaluated* for production, but deployment cannot be approved until:
1. B-1 (public file exposure) has a decision, and B-3 (framework security patch) is applied and regression-tested;
2. B-2 is either accepted as a known risk given the production row counts, or scheduled;
3. the operator completes preflight on production data (VERDICT `READY…`), backup with checksum, restore rehearsal and a migration rehearsal on the restored copy;
4. the environment (§6), monitoring, maintenance window, rollback authority and incident owner are confirmed;
5. the deployment checklist is signed (handoff §17, 24/24 "Ya").

No production system was accessed. Development data and the pending state of migration 12J are unchanged.
