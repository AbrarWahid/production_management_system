-- Phase 9 · Checkpoint 12J — READ-ONLY post-migration verifier for 2026_12_12_000000 (PostgreSQL).
-- Run in a read-only session: PGOPTIONS='-c default_transaction_read_only=on' psql -X -d <db> -f this file
-- Expected after the migration: every row PASS. On a database where 12J is intentionally NOT applied yet (e.g. the
-- shared development database), C1 reports FAIL "not migrated" by design; data checks still apply
-- (tests/Preflight/one-to-one-integrity-readonly.sql). Nothing is created, changed or repaired.
WITH expected(conname, tbl, col) AS (VALUES
  ('quotations_inquiry_id_unique', 'quotations', 'inquiry_id'),
  ('purchase_orders_quotation_id_unique', 'purchase_orders', 'quotation_id'),
  ('job_sheets_po_id_unique', 'job_sheets', 'po_id'),
  ('delivery_orders_job_sheet_id_unique', 'delivery_orders', 'job_sheet_id'),
  ('outbound_pos_job_sheet_id_unique', 'outbound_pos', 'job_sheet_id')),
found AS (
  SELECT e.conname, e.tbl, e.col, c.oid IS NOT NULL AS present,
         COALESCE((SELECT array_agg(a.attname::text ORDER BY a.attname) FROM unnest(c.conkey) k JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k), '{}') AS cols
    FROM expected e LEFT JOIN pg_constraint c ON c.conname = e.conname AND c.contype = 'u' AND c.conrelid = ('public.' || e.tbl)::regclass)
SELECT 'C1 five one-to-one UNIQUE constraints present on the exact column' AS check_name,
       CASE WHEN bool_and(present AND cols = ARRAY[col]) THEN 'PASS' ELSE 'FAIL (not migrated or drift)' END AS result,
       string_agg(conname || '=' || CASE WHEN present THEN array_to_string(cols, ',') ELSE 'missing' END, '; ') AS detail
  FROM found
UNION ALL
SELECT 'C2 11 foreign keys ON DELETE RESTRICT, validated',
       CASE WHEN COUNT(*) = 11 AND bool_and(confdeltype = 'r' AND convalidated) THEN 'PASS' ELSE 'FAIL' END, COUNT(*)::text
  FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace
UNION ALL
SELECT 'C3 5B uniques (invoices.job_sheet_id, receipts.invoice_id) present',
       CASE WHEN COUNT(*) = 2 THEN 'PASS' ELSE 'FAIL' END, string_agg(conname, ', ')
  FROM pg_constraint WHERE contype = 'u' AND conname IN ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique');
