#!/usr/bin/env bash
# Phase 9 · Checkpoint 12O — procedural DRY-RUN of the production operator handoff on a THROWAWAY PostgreSQL cluster
# (never development or production; not a rehearsal with representative data). It follows
# docs/redesign/production-operator-handoff.md step by step on a scratch database `pms_dryrun` built at the
# pre-Phase-9 state: read-only preflight (must not change anything) → verdict gate → explicit approval gate →
# 5B, 7C, 8E, 9B, 12J one by one with the real Laravel migrator → post-migration verification → 12J rollback by
# batch + path after reviewing --pretend → verification → reapply. A second scratch database with a one-to-one
# duplicate proves that a BLOCKED pre-flight stops the procedure before any migration.
#
# Usage: tests/Preflight/operator-dry-run.sh <socket_dir> <port> <schema.sql> <migrations-data.sql> <out_dir>
set -uo pipefail
SOCK=${1:?socket dir}; PORT=${2:?port}; SCHEMA=${3:?schema.sql}; MIGR=${4:?migrations data}; OUT=${5:?output dir}
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
case "$SOCK" in /var/run/postgresql|/tmp|/run/postgresql) echo "Refusing the shared server socket $SOCK: use a throwaway cluster." >&2; exit 2;; esac
mkdir -p "$OUT"
psqlc() { psql -X -q -v ON_ERROR_STOP=1 -h "$SOCK" -p "$PORT" "$@"; }
if [ -n "$(psqlc -d postgres -Atc "select 1 from pg_database where datname like 'pms_dryrun%'")" ]; then echo "pms_dryrun* exists; refusing." >&2; exit 2; fi
cleanup() { for db in pms_dryrun pms_dryrun_blocked; do psqlc -d postgres -c "DROP DATABASE IF EXISTS $db" >/dev/null 2>&1 || true; done; }
trap cleanup EXIT
status=0
step() { if [ "$2" = ok ]; then echo "  ok   $1"; else echo "  FAIL $1"; status=1; fi; }
PHASE9=(2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts 2026_12_09_000000_restrict_vendor_foreign_keys_on_delete
        2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete 2026_12_11_000000_restrict_upstream_foreign_keys_on_delete
        2026_12_12_000000_add_unique_one_to_one_foreign_keys)

# Scratch database at the pre-Phase-9 state (legacy CASCADE FKs, no 5B/12J uniques, Phase 9 rows not recorded) + one chain.
psqlc -d postgres -c 'CREATE DATABASE pms_dryrun' >/dev/null
psqlc -d pms_dryrun -f "$SCHEMA" >/dev/null; psqlc -d pms_dryrun -f "$MIGR" >/dev/null
psqlc -d pms_dryrun >/dev/null <<'SQL'
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_job_sheet_id_unique;
ALTER TABLE receipts DROP CONSTRAINT IF EXISTS receipts_invoice_id_unique;
DELETE FROM migrations WHERE migration >= '2026_12_07';
INSERT INTO users (name, email, password, role, created_at, updated_at) VALUES ('Uji', 'uji@example.test', 'x', 'customer', now(), now());
INSERT INTO vendors (name, created_at, updated_at) VALUES ('Vendor', now(), now());
INSERT INTO inquiries (customer_id, document_number, request_type, description, details, feasibility_status, created_at, updated_at) VALUES (1, 'RFQ26.0001', 'Produksi Rekayasa', 'x', '[]', 'feasible_outhouse', now(), now());
INSERT INTO quotations (inquiry_id, quotation_number, products, total_amount, status, created_at, updated_at) VALUES (1, 'Q26.0001', '[]', 1000, 'approved', now(), now());
INSERT INTO purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) VALUES (1, 'PO/1', '2026-12-13', now(), now());
INSERT INTO job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) VALUES (1, 'PO26.0.0001', 'outhouse', 'completed', '2026-12-13', now(), now());
INSERT INTO outbound_pos (job_sheet_id, vendor_id, po_number, status, amount, created_at, updated_at) VALUES (1, 1, 'VPO/1', 'completed', 1, now(), now());
INSERT INTO delivery_orders (job_sheet_id, do_number, delivery_date, status, created_at, updated_at) VALUES (1, 'DO26.0001', '2026-12-13', 'delivered', now(), now());
INSERT INTO invoices (job_sheet_id, invoice_number, amount, status, grand_total, created_at, updated_at) VALUES (1, 'Inv-26.12.0001', 1110, 'paid', 1110, now(), now());
INSERT INTO receipts (invoice_id, received_from, amount_text, payment_for, amount, created_at, updated_at) VALUES (1, 'Uji', 'Seribu', 'x', 1110, now(), now());
SQL
psqlc -d postgres -c 'CREATE DATABASE pms_dryrun_blocked TEMPLATE pms_dryrun' >/dev/null
psqlc -d pms_dryrun_blocked -c "INSERT INTO job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) VALUES (1, 'PO26.0.0002', 'outhouse', 'pending', '2026-12-13', now(), now())" >/dev/null

fingerprint() { psqlc -d "$1" -Atc "select md5(string_agg(t, '|' order by t)) from (
  select conrelid::regclass || ':' || conname || ':' || pg_get_constraintdef(oid) t from pg_constraint where connamespace = 'public'::regnamespace
  union all select 'm:' || migration || ':' || batch from migrations
  union all select relname || ':' || n_tup_ins || ':' || n_tup_upd || ':' || n_tup_del from pg_stat_user_tables) x"; }
preflight() { (cd "$HERE" && PGOPTIONS='-c default_transaction_read_only=on' psql -X -v ON_ERROR_STOP=1 -h "$SOCK" -p "$PORT" -d "$1" -f production-readonly-preflight.sql) > "$OUT/$2.txt" 2>&1; }
verify() { (cd "$HERE" && PGOPTIONS='-c default_transaction_read_only=on' psql -X -v ON_ERROR_STOP=1 -h "$SOCK" -p "$PORT" -d "$1" -f production-readonly-verify.sql) > "$OUT/$2.txt" 2>&1; }
verdict() { grep -E '^ *VERDICT' "$OUT/$1.txt" | sed -E 's/^[^|]*\|[^|]*\|[^|]*\| *//; s/ *\|.*$//'; }
artisan() { (cd "$ROOT" && env APP_ENV=testing APP_KEY="base64:$(head -c32 /dev/urandom | base64)" DB_CONNECTION=pgsql DB_HOST="$SOCK" DB_PORT="$PORT" DB_DATABASE="$1" DB_USERNAME="$(id -un)" DB_URL= \
  PGOPTIONS='-c lock_timeout=5s' php artisan "${@:2}"); }
# The operator gate as written in the handoff: migrate only after verdict READY* and an explicit approval reference.
gate() { local v; v=$(verdict "$2"); case "$v" in READY*) ;; *) echo "STOP: pre-flight verdict '$v'"; return 4;; esac
  [ -n "${DRYRUN_APPROVAL:-}" ] || { echo "STOP: no approval reference"; return 3; }; }

echo "== 1. Read-only pre-flight (pre-Phase-9 scratch state)"
b=$(fingerprint pms_dryrun); preflight pms_dryrun 1-preflight; sleep 1; a=$(fingerprint pms_dryrun)
[ "$b" = "$a" ] && step 'pre-flight changed nothing (catalog, migrations, counters)' ok || step 'pre-flight changed nothing' fail
v=$(verdict 1-preflight); echo "       verdict: $v"; [[ "$v" == READY\ AFTER* ]] && step 'verdict READY AFTER 7C/8E/9B (FK migrations pending, data clean)' ok || step 'verdict READY AFTER' fail

echo "== 2. Gates stop the procedure"
preflight pms_dryrun_blocked 2-preflight-blocked; mb=$(psqlc -d pms_dryrun_blocked -Atc 'select count(*) from migrations')
out=$(DRYRUN_APPROVAL=TEST gate pms_dryrun_blocked 2-preflight-blocked); rc=$?; echo "       $out"
[ $rc -eq 4 ] && [ "$(psqlc -d pms_dryrun_blocked -Atc 'select count(*) from migrations')" = "$mb" ] && step 'BLOCKED pre-flight (duplicate job sheet per PO) stops before any migration' ok || step 'BLOCKED stops' fail
out=$(DRYRUN_APPROVAL= gate pms_dryrun 1-preflight); rc=$?; echo "       $out"
[ $rc -eq 3 ] && step 'missing approval reference stops before any migration' ok || step 'approval gate' fail

echo "== 3. Migrations one by one (approval reference present)"
DRYRUN_APPROVAL=DRYRUN-12O gate pms_dryrun 1-preflight || step 'gate passes' fail
for m in "${PHASE9[@]}"; do
  artisan pms_dryrun migrate --force --path="database/migrations/$m.php" > "$OUT/3-migrate-$m.txt" 2>&1 && step "migrate $m" ok || { step "migrate $m" fail; tail -3 "$OUT/3-migrate-$m.txt"; }
done

echo "== 4. Post-migration verification"
verify pms_dryrun 4-verify; grep -qE 'SUMMARY.*\| PASS' "$OUT/4-verify.txt" && step 'production-readonly-verify.sql SUMMARY PASS' ok || step 'verify SUMMARY PASS' fail
(cd "$HERE" && PGOPTIONS='-c default_transaction_read_only=on' psql -XAt -F'|' -h "$SOCK" -p "$PORT" -d pms_dryrun -f one-to-one-constraints-verify.sql) > "$OUT/4-one-to-one.txt" 2>&1
[ "$(cut -d'|' -f2 "$OUT/4-one-to-one.txt" | sort -u)" = "PASS" ] && step 'one-to-one-constraints-verify.sql C1-C3 PASS' ok || step 'C1-C3' fail
preflight pms_dryrun 4-preflight; [[ "$(verdict 4-preflight)" == ALREADY\ APPLIED* ]] && step 'pre-flight verdict ALREADY APPLIED' ok || step 'ALREADY APPLIED' fail

echo "== 5. 12J rollback by batch + path, after reviewing --pretend"
B=$(psqlc -d pms_dryrun -Atc "select batch from migrations where migration = '2026_12_12_000000_add_unique_one_to_one_foreign_keys'"); echo "       12J batch: $B"
artisan pms_dryrun migrate:rollback --pretend --force --batch="$B" --path=database/migrations/2026_12_12_000000_add_unique_one_to_one_foreign_keys.php > "$OUT/5-pretend.txt" 2>&1
drops=$(grep -oE 'drop constraint "[a-z_]+"' "$OUT/5-pretend.txt" | sort | tr '\n' ' '); other=$(grep -iE 'alter table|drop ' "$OUT/5-pretend.txt" | grep -vcE 'drop constraint "(quotations_inquiry_id|purchase_orders_quotation_id|job_sheets_po_id|delivery_orders_job_sheet_id|outbound_pos_job_sheet_id)_unique"')
echo "       pretend: $drops"
[ "$(grep -cE 'drop constraint "' "$OUT/5-pretend.txt")" = 5 ] && [ "$other" = 0 ] && step '--pretend shows exactly the five 12J drop constraint statements' ok || step 'pretend review' fail
artisan pms_dryrun migrate:rollback --force --batch="$B" --path=database/migrations/2026_12_12_000000_add_unique_one_to_one_foreign_keys.php > "$OUT/5-rollback.txt" 2>&1 && step 'rollback 12J (batch + path)' ok || step 'rollback 12J' fail
verify pms_dryrun 5-verify; grep -qE 'V12-.*FAIL' "$OUT/5-verify.txt" && grep -qE 'V06-job_sheets_po_id_foreign.*PASS' "$OUT/5-verify.txt" && step 'after rollback: 12J constraints gone, FK RESTRICT intact (V12 FAIL / V06 PASS)' ok || step 'after rollback' fail
preflight pms_dryrun 5-preflight; [[ "$(verdict 5-preflight)" == "READY (pre-migration)"* ]] && step 'pre-flight verdict READY (pre-migration) again' ok || step 'READY again' fail
[ "$(psqlc -d pms_dryrun -Atc 'select (select count(*) from users)::text||(select count(*) from job_sheets)::text||(select count(*) from receipts)::text')" = 111 ] && step 'data intact' ok || step 'data intact' fail

echo "== 6. Reapply 12J"
artisan pms_dryrun migrate --force --path=database/migrations/2026_12_12_000000_add_unique_one_to_one_foreign_keys.php > "$OUT/6-migrate.txt" 2>&1 && step 'reapply 12J' ok || step 'reapply' fail
verify pms_dryrun 6-verify; grep -qE 'SUMMARY.*\| PASS' "$OUT/6-verify.txt" && step 'verify SUMMARY PASS after reapply' ok || step 'verify after reapply' fail
echo "== dry-run $( [ $status -eq 0 ] && echo PASSED || echo FAILED )"
exit $status
