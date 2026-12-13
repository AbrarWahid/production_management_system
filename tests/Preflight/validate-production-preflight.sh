#!/usr/bin/env bash
# Phase 9 · Checkpoint 12B — validates production-readonly-preflight.sql / production-readonly-verify.sql on a
# THROWAWAY PostgreSQL cluster (never development or production). It creates two scratch databases in that cluster,
# a "clean" one at the repository state (11 FKs RESTRICT) and a "dirty" one at the pre-Phase-9 state with
# deliberately inconsistent data, runs both scripts under default_transaction_read_only=on, checks the expected
# results, proves the scripts did not change either database, and drops the two scratch databases it created.
#
# Usage: tests/Preflight/validate-production-preflight.sh <socket_dir> <port> <schema.sql> <migrations-data.sql> <out_dir>
#   schema.sql          : schema-only dump of the isolated test database (legacy FKs ON DELETE CASCADE)
#   migrations-data.sql : data-only dump of its `migrations` table (32 rows)
set -euo pipefail

SOCK=${1:?socket dir}; PORT=${2:?port}; SCHEMA=${3:?schema.sql}; MIGR=${4:?migrations data}; OUT=${5:?output dir}
HERE=$(cd "$(dirname "$0")" && pwd)
case "$SOCK" in /var/run/postgresql|/tmp|/run/postgresql) echo "Refusing the shared server socket $SOCK: use a throwaway cluster." >&2; exit 2;; esac
mkdir -p "$OUT"
psqlc() { psql -X -q -v ON_ERROR_STOP=1 -h "$SOCK" -p "$PORT" "$@"; }
for db in pms_preflight_clean pms_preflight_dirty; do
  if [ -n "$(psqlc -d postgres -Atc "select 1 from pg_database where datname = '$db'")" ]; then echo "$db already exists; refusing." >&2; exit 2; fi
done
cleanup() { for db in pms_preflight_clean pms_preflight_dirty; do psqlc -d postgres -c "DROP DATABASE IF EXISTS $db" >/dev/null 2>&1 || true; done; }
trap cleanup EXIT

# 1. Static safety scan: no write/DDL/admin keyword outside comments.
FORBIDDEN='\b(INSERT|UPDATE|DELETE|MERGE|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|COPY|VACUUM|ANALYZE|CLUSTER|REINDEX|COMMENT|LOCK|CALL|DO|REFRESH|SECURITY|NOTIFY|LISTEN)\b|pg_terminate_backend|pg_cancel_backend|pg_read_file|pg_ls_dir|lo_import|lo_export|dblink|set_config|nextval|setval|pg_advisory'
for f in production-readonly-preflight.sql production-readonly-verify.sql feasibility-integrity-readonly.sql; do
  # Comments, \echo lines and string literals ('... ON DELETE RESTRICT ...' labels) are not executable SQL.
  if sed -E -e 's/--.*$//' -e "s/'[^']*'//g" "$HERE/$f" | grep -v '^\\echo' | grep -niE "$FORBIDDEN" > "$OUT/static-$f.txt"; then echo "FORBIDDEN keyword in $f:"; cat "$OUT/static-$f.txt"; exit 1; fi
  grep -niE 'password|secret|PGPASSWORD' "$HERE/$f" && { echo "credential-like text in $f"; exit 1; } || true
done
echo "static scan: OK (no DDL/DML/admin keyword or credential)" | tee "$OUT/static-scan.txt"

# 2. Clean database: repository state (11 FKs RESTRICT) + one consistent document chain.
psqlc -d postgres -c 'CREATE DATABASE pms_preflight_clean' >/dev/null
sed 's/ON DELETE CASCADE/ON DELETE RESTRICT/g' "$SCHEMA" | psqlc -d pms_preflight_clean >/dev/null
psqlc -d pms_preflight_clean -f "$MIGR" >/dev/null
psqlc -d pms_preflight_clean >/dev/null <<'SQL'
-- The source test database may predate some Phase 9 migrations; record all four, as a migrated database would.
INSERT INTO migrations (migration, batch) SELECT v.m, (SELECT coalesce(max(batch), 0) + 1 FROM migrations) FROM (VALUES
  ('2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts'), ('2026_12_09_000000_restrict_vendor_foreign_keys_on_delete'),
  ('2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete'), ('2026_12_11_000000_restrict_upstream_foreign_keys_on_delete')) v(m)
 WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = v.m);
INSERT INTO users (name, email, password, role, created_at, updated_at) VALUES ('Uji', 'uji@example.test', 'x', 'customer', now(), now());
INSERT INTO vendors (name, created_at, updated_at) VALUES ('Vendor', now(), now());
INSERT INTO inquiries (customer_id, document_number, request_type, description, details, feasibility_status, created_at, updated_at) VALUES (1, 'RFQ26.0001', 'Produksi Rekayasa', 'x', '[]', 'feasible_outhouse', now(), now());
INSERT INTO vendor_quotations (inquiry_id, vendor_id, amount, status, created_at, updated_at) VALUES (1, 1, 1, 'pending', now(), now());
INSERT INTO quotations (inquiry_id, quotation_number, products, total_amount, status, created_at, updated_at) VALUES (1, 'Q26.0001', '[]', 1000, 'approved', now(), now());
INSERT INTO purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) VALUES (1, 'PO/1', '2026-12-13', now(), now());
INSERT INTO job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) VALUES (1, 'PO26.0.0001', 'outhouse', 'completed', '2026-12-13', now(), now());
INSERT INTO outbound_pos (job_sheet_id, vendor_id, po_number, status, amount, created_at, updated_at) VALUES (1, 1, 'VPO/1', 'completed', 1, now(), now());
INSERT INTO delivery_orders (job_sheet_id, do_number, delivery_date, status, created_at, updated_at) VALUES (1, 'DO26.0001', '2026-12-13', 'delivered', now(), now());
INSERT INTO invoices (job_sheet_id, invoice_number, amount, status, grand_total, created_at, updated_at) VALUES (1, 'Inv-26.12.0001', 1110, 'paid', 1110, now(), now());
INSERT INTO receipts (invoice_id, received_from, amount_text, payment_for, amount, created_at, updated_at) VALUES (1, 'Uji', 'Seribu', 'x', 1110, now(), now());
SQL

# 3. Dirty database: pre-Phase-9 state (CASCADE FKs, no 5B uniques, 4 migrations pending) + inconsistencies.
psqlc -d postgres -c 'CREATE DATABASE pms_preflight_dirty' >/dev/null
psqlc -d pms_preflight_dirty -f "$SCHEMA" >/dev/null
psqlc -d pms_preflight_dirty -f "$MIGR" >/dev/null
psqlc -d pms_preflight_dirty >/dev/null <<'SQL'
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_job_sheet_id_unique;
ALTER TABLE receipts DROP CONSTRAINT IF EXISTS receipts_invoice_id_unique;
DELETE FROM migrations WHERE migration >= '2026_12_07';
INSERT INTO users (name, email, password, role, created_at, updated_at) VALUES ('Uji', 'uji@example.test', 'x', 'customer', now(), now());
INSERT INTO inquiries (customer_id, document_number, request_type, description, details, feasibility_status, created_at, updated_at) VALUES (1, 'RFQ26.0001', 'Produksi Rekayasa', 'x', '[]', 'rejected', now(), now());
INSERT INTO quotations (inquiry_id, quotation_number, products, total_amount, status, created_at, updated_at) VALUES (1, 'Q26.0001', '[]', 1000, 'approved', now(), now());
INSERT INTO purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) VALUES (1, 'PO/1', '2026-12-13', now(), now());
INSERT INTO job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) VALUES (1, 'PO26.0.0001', 'rejected', 'pending', '2026-12-13', now(), now());
INSERT INTO invoices (job_sheet_id, invoice_number, amount, status, grand_total, created_at, updated_at) VALUES (1, 'Inv-26.12.0001', 1, 'unpaid', 1, now(), now()), (1, 'Inv-26.12.0002', 1, 'unpaid', 1, now(), now());
ALTER TABLE delivery_orders DROP CONSTRAINT delivery_orders_job_sheet_id_foreign;
INSERT INTO delivery_orders (job_sheet_id, do_number, delivery_date, status, created_at, updated_at) VALUES (999, 'DO26.0099', '2026-12-13', 'delivered', now(), now());
SQL

fingerprint() { psqlc -d "$1" -Atc "select md5(string_agg(t, '|' order by t)) from (
  select conrelid::regclass || ':' || conname || ':' || pg_get_constraintdef(oid) t from pg_constraint where connamespace = 'public'::regnamespace
  union all select 'm:' || migration from migrations
  union all select relname || ':' || n_tup_ins || ':' || n_tup_upd || ':' || n_tup_del from pg_stat_user_tables) x"; }

status=0
for db in pms_preflight_clean pms_preflight_dirty; do
  before=$(fingerprint "$db")
  for script in production-readonly-preflight production-readonly-verify; do
    (cd "$HERE" && PGOPTIONS='-c default_transaction_read_only=on' psql -X -v ON_ERROR_STOP=1 -h "$SOCK" -p "$PORT" -d "$db" -f "$script.sql") > "$OUT/$db-$script.txt" 2>&1 \
      || { echo "$script failed on $db"; tail -5 "$OUT/$db-$script.txt"; status=1; }
  done
  sleep 1 # let the statistics collector flush before the second fingerprint (counters only; not concurrency evidence)
  after=$(fingerprint "$db")
  [ "$before" = "$after" ] && echo "$db: catalog, migrations and row counters unchanged" || { echo "$db: CHANGED"; status=1; }
done

expect() { grep -qE "$2" "$OUT/$1" && echo "  ok   $1: $3" || { echo "  FAIL $1: $3"; status=1; }; }
expect pms_preflight_clean-production-readonly-verify.txt 'SUMMARY.*\| PASS' 'clean: verify SUMMARY PASS'
expect pms_preflight_clean-production-readonly-preflight.txt 'Pre-flight finished' 'clean: preflight completed'
expect pms_preflight_dirty-production-readonly-verify.txt 'SUMMARY.*\| FAIL' 'dirty: verify SUMMARY FAIL'
expect pms_preflight_dirty-production-readonly-verify.txt 'V02 .*FAIL' 'dirty: 4 migrations pending'
expect pms_preflight_dirty-production-readonly-verify.txt 'V04 .*FAIL' 'dirty: 5B unique missing'
expect pms_preflight_dirty-production-readonly-verify.txt 'V07 .*FAIL' 'dirty: CASCADE FKs found'
expect pms_preflight_dirty-production-readonly-verify.txt 'V08 .*FAIL.*delivery_orders.job_sheet_id=1' 'dirty: orphan detected'
expect pms_preflight_dirty-production-readonly-verify.txt 'V09 .*FAIL' 'dirty: duplicate invoice per job sheet'
expect pms_preflight_dirty-production-readonly-verify.txt 'V10 .*WARN' 'dirty: invalid execution_type warned'
expect pms_preflight_dirty-production-readonly-preflight.txt 'Q1 inquiry rejected with quotation\s*\|\s*1' 'dirty: feasibility Q1 = 1'
expect pms_preflight_dirty-production-readonly-preflight.txt 'invoices.job_sheet_id \(5B\)\s*\|\s*1' 'dirty: preflight duplicate count'
expect pms_preflight_dirty-production-readonly-preflight.txt 'delivery_orders.job_sheet_id -> job_sheets\s*\|\s*1' 'dirty: preflight orphan count'
expect pms_preflight_dirty-production-readonly-preflight.txt '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete\s*\|\s*PENDING' 'dirty: 9B shown pending'
exit $status
