# Phase 11 — Final Security Release Gate

| | |
|---|---|
| Base | `a79c2c3` |
| Final code commit | **`b569244`** (the only code change in this gate: manifest entries outside the upload directories are ignored) |
| Documentation commit | the commit containing this file (also updates `phase-11-security-infrastructure-hardening.md` §5/§11/§13/§15/§17) |
| Date / time | 2026-12-14, 13:40–14:40 WIB |
| Decision | **Production NO-GO.** One P1 dependency patch is not installable yet under policy, and every server-side item is NOT VERIFIED |

## 1. Final quality regression

The full Playwright `quality` project was rerun on the final code, after `3dc1d06`: **464 / 464 passed** (7.6 min). The Select test fix from `3dc1d06` held in the full run. No component-only run is used as evidence here.

## 2. Laravel security patch (B-3a)

- **Release dates (Packagist):**
  - `laravel/framework` v13.46.0 was released **2026-12-08 15:33 UTC**, so it is 6 days old at gate time. It meets the 7-day policy from **2026-12-15 15:33 UTC (22:33 WIB)**.
  - v13.45.0 (2026-12-01) is old enough, but it cannot be installed: Composer's `block-insecure` refuses every 13.x below 13.46.0 because of the open advisories (PKSA list in the solver output).
  - Bypassing that by setting `block-insecure=false` or using audit-ignore was **not** done.
- **Transitive changes:** a 2026-12-14 dry run of 13.46.0 with guzzle held at ^7.17.4 and symfony http-kernel/console held at ~8.1 pulled:
  - symfony 8.1→8.2 minors and 8.1 patches, released 2026-12-05 … 12-10;
  - `league/commonmark` 2.10.12 (12-10);
  - `laravel/prompts` 0.3.29 (12-07);
  - `guzzlehttp/uri-template` v2.0.1 (major).
  
  Several of these are also under 7 days old. At the eligible date, rerun the dry run and accept only packages that are ≥ 7 days old. Pin `uri-template` to 1.x if Composer allows; otherwise review the v2 change.
- **Result:** no update applied. The lockfile is unchanged since `ffa722d` (verified by diff).
- **`composer audit`:** 10 advisories, all in `laravel/framework`, all fixed in 13.46.0. `npm audit`: 0.

### Risk decision until the upgrade

| Advisory group (13.44.1) | Exposure in PMS | Mitigation until upgrade |
|---|---|---|
| Operator injection in `whereRelation`/`wherePivot`/`whereNot` (2-arg) | Not used (code search) | — |
| `distinct` rule: bypass with invalid UTF-8 or empty keys, DoS | Rule not used | — |
| Memory exhaustion in wildcard-array validation messages | Wildcard rules exist on authenticated forms only; public RFQ and register are rate-limited (10/min) | Rate limits; web-server body limit 12 MB |
| X-Forwarded-Prefix / TrustProxies URL and reset-link injection, Vite tag injection | Only possible with a trusted proxy; `TRUSTED_PROXIES` unset = none trusted | Keep `TRUSTED_PROXIES` empty, or restricted to the real proxy, until 13.46.0; never `*` (`pms:check-production` fails on `*`) |
| IP spoofing (13.19–13.44) | Affects client IP for rate limiting and logs | Same as above |
| Open-redirect bypass in `enforceSameOrigin()` | Not called by application code | — |

This decision is recorded for the approver. It does **not** replace the upgrade, which stays a go-live prerequisite.

## 3. Private storage verification

Code review on `b569244` plus tests:

| Concern | Finding | Evidence |
|---|---|---|
| Authorization on `/files/...` | `auth` middleware. A customer must own the record; staff roles are fixed per document (PO document: **customer owner + staff DPB only**; ketua DPB stays denied); the decision is taken before the file lookup | `SecureFileAccessTest` (10), `RoleAccessMatrix` (3 routes × 9 roles) |
| IDOR | Record id from the route plus a per-record owner check; cross-customer access returns 403 for every kind; a record without a file returns 404 and never another record's file | same |
| Traversal / arbitrary read | No path is accepted from the request; stored paths are allow-listed per directory without `..`; Flysystem also confines to the disk root | `test_stored_path_outside_its_directory…` |
| Legacy fallback | `secure` first, then `public`, same authorization | `test_download_parameter…` (legacy file delivered) |
| Manifest and checksum integrity | Execute verifies SHA-256 after copy and deletes a non-matching copy. Purge requires a match on both sides. Rollback deletes a private copy only when it still matches. **New in this gate:** entries outside the upload directories are ignored (an edited manifest cannot reach other files). Manifest names are allow-listed | `PrivatizeUploadedFilesCommandTest` (7) |
| Rollback safety | Rollback after purge restores public copies first; files uploaded after the deploy are never in a manifest | same |
| Public `/storage/...` | Laravel never serves the `secure` disk (no URL, `serve=false`, outside `public/`). Legacy files stay reachable through the web-server symlink **until the deny rule is active** | mutation E2E (`/storage/<new upload>` = 403/404); `pms:check-production` |

**Cutover order** (documentation corrected in this gate, hardening report §5):
1. backup;
2. deploy together with the deny rule;
3. verify closure and private access;
4. dry run, then business review;
5. execute and verify;
6. optional purge;
7. remove the symlink.

The deny rule is active before any data step and on every rollback path, so no step re-opens anonymous access. An application rollback keeps the rule; documents are then temporarily unavailable rather than exposed.

No development or production file was moved or deleted. The only command run on development was the read-only dry run (in the previous step).

## 4. Production operator handoff checklist

Detailed procedures are in `phase-11-security-infrastructure-hardening.md` (§5 cutover, §9 env, §10 web server, §11 backup/restore, §12 monitoring) and `production-operator-handoff.md` (Phase 9: preflight, 12J, maintenance window, rollback, incident, approval).

| # | Area | Status | Evidence / artefact | Operator action → sign-off |
|---|---|---|---|---|
| 1 | Application code and security behaviour | **VERIFIED** (local) | §5 test matrix | — |
| 2 | Migration preflight + 12J apply/rollback/reapply | **VERIFIED** (throwaway cluster, synthetic data) | validator 38/0, dry-run 19/0 (`evidence/phase-11/gate-*.txt`) | Repeat on production data (row 12) |
| 3 | Production environment and secrets | PREPARED | `docs/redesign/deploy/env.production.example`, `pms:check-production` | Fill env; key from vault; `pms:check-production` = 0 FAIL → ☐ |
| 4 | HTTPS | PREPARED | nginx/Apache examples | Certificate, redirect, HSTS after confirmation → ☐ |
| 5 | Trusted proxies | PREPARED | `TRUSTED_PROXIES`, tests | Empty, or the exact proxy address; never `*` → ☐ |
| 6 | Secure session cookies | PREPARED | `SESSION_SECURE_COOKIE=true` in the template; check command | ☐ |
| 7 | Web server (document root, dotfiles, body limit, headers, **deny upload directories**) | PREPARED | `docs/redesign/deploy/*.example` | Adapt to the real server; `curl` legacy `/storage/inquiries/...` = 403/404 → ☐ |
| 8 | Private storage | PREPARED | `secure` disk, cutover runbook, `pms:files:privatize` | Persistent, backed-up `storage/app/secure`; cutover steps 1–3 at deploy → ☐ |
| 9 | Laravel ≥ 13.46.0 | **NOT VERIFIED** (blocked by policy until 2026-12-15 22:33 WIB) | §2 | Maintainer upgrades and reruns the full matrix → ☐ |
| 10 | Backup with checksums (DB + files + manifests) | NOT VERIFIED | §11 runbook | ☐ |
| 11 | Restore rehearsal (disposable/staging) | NOT VERIFIED | §11 runbook | ☐ |
| 12 | Preflight on production data (VERDICT `READY…`), 12J rehearsal on the restored copy | NOT VERIFIED | handoff §6–§9 | ☐ |
| 13 | Monitoring (5xx, `/up`, lockouts, `secure_file.denied`, storage, DB, exceptions, resources) | NOT VERIFIED | hardening §12 | ☐ |
| 14 | Maintenance window | NOT VERIFIED | handoff §11 | ☐ |
| 15 | Rollback owner / authority | NOT VERIFIED | handoff §14 | ☐ |
| 16 | Incident response owner and contacts | NOT VERIFIED | handoff §16 | ☐ |
| 17 | Deployment approval (handoff §17 checklist all "Ya") | NOT VERIFIED | — | ☐ |

Local test results do not verify any server-side row.

## 5. Final release evidence (code `b569244`, run sequentially)

| Suite | Result |
|---|---|
| `npm run build` | PASS |
| `php artisan test` (incl. security: file access, cutover, proxy, env check, throttle, role matrix, data protection) | **558 / 558**, 4522 assertions |
| Playwright smoke | **57 / 57** |
| Playwright quality (full project) | **464 / 464** |
| Playwright mutation | **26 / 26** |
| Playwright visual desktop + mobile | **64 passed**, 38 skipped, 0 failed; no baseline changed |
| Playwright print | **5 / 5 at 0 px** |
| `composer audit` / `npm audit` | 10 (framework; §2 risk decision) / 0 |
| Preflight validator (throwaway PostgreSQL 18.7) | **38 / 0** |
| Operator dry-run: 5B → 12J, rollback by batch+path, reapply | **19 / 0**, "dry-run PASSED" |

**Rehearsal note:** a first attempt was invalid. I started the dry-run while the validator was still running on the same throwaway cluster, then stopped the cluster, which interrupted the validator. Both were rerun sequentially on a fresh cluster with the results above. The evidence files are from the clean rerun. No shared database was involved.

Development state is unchanged: 12J is **Pending**, no data or files were changed, and the throwaway clusters were removed.

## 6. Remaining blockers

| ID | Sev. | Blocker | Unblocks when |
|---|---|---|---|
| B-3a | **P1** | `laravel/framework` 13.46.0 not installed (7-day policy; 13.45 blocked by Composer audit) | ≥ 2026-12-15 22:33 WIB: targeted update with only ≥ 7-day-old packages, then full matrix |
| B-1a | **P1 until go-live** | Legacy uploads reachable at `/storage/...` on any server still running the old setup | Deny rule active together with the deploy (checklist row 7/8) |
| B-2 | P1 (business) | No server-side pagination | Product-owner decision (unchanged) |
| OPS | P1 | Checklist rows 3–17 not signed | Operator and approver |

## 7. Commits (local, not pushed)

- **Code:** `e1bde42`, `cfe843e`, `ffa722d`, `e748f28`, `3dc1d06`, **`b569244`** (final code).
- **Documentation:** `a79c2c3` and the commit containing this report.

**Production remains NO-GO** until rows 3–17 are signed and deployment is explicitly approved. Nothing was pushed or deployed, and production was not accessed.
