-- Phase 9 · Checkpoint 12B — POST-MIGRATION VERIFICATION (READ-ONLY). Run ONLY by the authorised operator, manually,
-- right after 5B/7C/8E/9B/12J were applied (and again after any recovery). No credentials; never connects by itself.
-- 12N: this is a POST-migration check; on a database where 12J is intentionally not applied yet, V02/V12 FAIL by design
-- (use the pre-flight section 12 verdict there).
--
--   PGOPTIONS='-c default_transaction_read_only=on' \
--   psql -X -v ON_ERROR_STOP=1 -h <host> -p <port> -U <read_only_role> -d <database> \
--        -f tests/Preflight/production-readonly-verify.sql > verify-$(date +%Y%m%dT%H%M%S).txt
--
-- Output: one row per expectation with PASS / FAIL / WARN, then a summary row. Any FAIL = stop and follow the
-- recovery section of docs/redesign/production-unified-migration-runbook.md. Read-only transaction, rolled back;
-- SELECT and read-only catalog functions only.

\set ON_ERROR_STOP on
\pset pager off
\pset footer off
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '120s';
SET LOCAL lock_timeout = '2s';

WITH expected_migration(migration) AS (VALUES
 ('0001_01_01_000000_create_users_table'), ('0001_01_01_000001_create_cache_table'), ('0001_01_01_000002_create_jobs_table'),
 ('2026_07_17_031044_add_role_to_users_table'), ('2026_07_21_031253_create_vendors_table'), ('2026_07_21_031254_create_inquiries_table'),
 ('2026_07_21_031255_create_vendor_quotations_table'), ('2026_07_21_031256_create_quotations_table'), ('2026_07_21_031257_create_purchase_orders_table'),
 ('2026_07_21_031258_create_job_sheets_table'), ('2026_07_21_031259_create_outbound_pos_table'), ('2026_07_21_031260_create_delivery_orders_table'),
 ('2026_07_21_031300_create_invoices_table'), ('2026_07_21_031301_create_payments_table'), ('2026_07_24_023956_add_payment_fields_to_outbound_pos_table'),
 ('2026_08_20_133102_update_inquiries_table_for_rfq_fields'), ('2026_08_20_133337_add_phone_and_institution_to_users_table'),
 ('2026_08_20_154204_add_feasibility_fields_to_inquiries_table'), ('2026_08_21_154228_add_dynamic_fields_to_inquiries_table'),
 ('2026_08_23_055849_add_details_to_job_sheets_table'), ('2026_08_23_070219_restructure_quotations_table'), ('2026_08_23_150030_add_details_to_delivery_orders_table'),
 ('2026_08_24_023317_add_address_to_users_table'), ('2026_08_24_023318_add_details_to_invoices_table'), ('2026_08_24_083006_create_receipts_table'),
 ('2026_08_25_053627_add_payment_info_to_invoices_table'), ('2026_11_11_140000_add_rejection_reason_to_quotations_table'),
 ('2026_11_18_201500_add_dp_proof_path_to_invoices_table'), ('2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts'),
 ('2026_12_09_000000_restrict_vendor_foreign_keys_on_delete'), ('2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete'),
 ('2026_12_11_000000_restrict_upstream_foreign_keys_on_delete'), ('2026_12_12_000000_add_unique_one_to_one_foreign_keys')),
expected_one_to_one(con, tbl, col) AS (VALUES
 ('quotations_inquiry_id_unique', 'quotations', 'inquiry_id'), ('purchase_orders_quotation_id_unique', 'purchase_orders', 'quotation_id'),
 ('job_sheets_po_id_unique', 'job_sheets', 'po_id'), ('delivery_orders_job_sheet_id_unique', 'delivery_orders', 'job_sheet_id'),
 ('outbound_pos_job_sheet_id_unique', 'outbound_pos', 'job_sheet_id')),
expected_fk(tbl, con, col, parent) AS (VALUES
 ('outbound_pos', 'outbound_pos_vendor_id_foreign', 'vendor_id', 'vendors'), ('vendor_quotations', 'vendor_quotations_vendor_id_foreign', 'vendor_id', 'vendors'),
 ('receipts', 'receipts_invoice_id_foreign', 'invoice_id', 'invoices'), ('invoices', 'invoices_job_sheet_id_foreign', 'job_sheet_id', 'job_sheets'),
 ('outbound_pos', 'outbound_pos_job_sheet_id_foreign', 'job_sheet_id', 'job_sheets'), ('delivery_orders', 'delivery_orders_job_sheet_id_foreign', 'job_sheet_id', 'job_sheets'),
 ('job_sheets', 'job_sheets_po_id_foreign', 'po_id', 'purchase_orders'), ('purchase_orders', 'purchase_orders_quotation_id_foreign', 'quotation_id', 'quotations'),
 ('quotations', 'quotations_inquiry_id_foreign', 'inquiry_id', 'inquiries'), ('vendor_quotations', 'vendor_quotations_inquiry_id_foreign', 'inquiry_id', 'inquiries'),
 ('inquiries', 'inquiries_customer_id_foreign', 'customer_id', 'users')),
fk_state AS (
 SELECT f.*, c.confdeltype, c.convalidated, pg_get_constraintdef(c.oid) AS def
   FROM expected_fk f LEFT JOIN pg_constraint c ON c.conname = f.con AND c.conrelid = to_regclass('public.' || f.tbl)),
orphans AS (
 SELECT 'outbound_pos.vendor_id' AS ref, count(*) AS n FROM outbound_pos c LEFT JOIN vendors p ON p.id = c.vendor_id WHERE c.vendor_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'vendor_quotations.vendor_id', count(*) FROM vendor_quotations c LEFT JOIN vendors p ON p.id = c.vendor_id WHERE c.vendor_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'receipts.invoice_id', count(*) FROM receipts c LEFT JOIN invoices p ON p.id = c.invoice_id WHERE c.invoice_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'invoices.job_sheet_id', count(*) FROM invoices c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'outbound_pos.job_sheet_id', count(*) FROM outbound_pos c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'delivery_orders.job_sheet_id', count(*) FROM delivery_orders c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'job_sheets.po_id', count(*) FROM job_sheets c LEFT JOIN purchase_orders p ON p.id = c.po_id WHERE c.po_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'purchase_orders.quotation_id', count(*) FROM purchase_orders c LEFT JOIN quotations p ON p.id = c.quotation_id WHERE c.quotation_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'quotations.inquiry_id', count(*) FROM quotations c LEFT JOIN inquiries p ON p.id = c.inquiry_id WHERE c.inquiry_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'vendor_quotations.inquiry_id', count(*) FROM vendor_quotations c LEFT JOIN inquiries p ON p.id = c.inquiry_id WHERE c.inquiry_id IS NOT NULL AND p.id IS NULL
 UNION ALL SELECT 'inquiries.customer_id', count(*) FROM inquiries c LEFT JOIN users p ON p.id = c.customer_id WHERE c.customer_id IS NOT NULL AND p.id IS NULL),
checks(id, expectation, status, detail) AS (
 SELECT 'V01', 'session is read-only', CASE WHEN current_setting('transaction_read_only') = 'on' THEN 'PASS' ELSE 'FAIL' END, current_database() || ' as ' || current_user
 UNION ALL
 SELECT 'V02', 'all 33 repository migrations recorded (incl. 12J)', CASE WHEN count(*) FILTER (WHERE m.migration IS NULL) = 0 THEN 'PASS' ELSE 'FAIL' END,
        'pending: ' || coalesce(string_agg(e.migration, ', ') FILTER (WHERE m.migration IS NULL), 'none')
   FROM expected_migration e LEFT JOIN migrations m ON m.migration = e.migration
 UNION ALL
 SELECT 'V03', 'no migration unknown to the repository (unknown = STOP)', CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END, coalesce(string_agg(m.migration, ', '), 'none')
   FROM migrations m WHERE m.migration NOT IN (SELECT migration FROM expected_migration)
 UNION ALL
 SELECT 'V04', '5B unique invoices_job_sheet_id_unique present', CASE WHEN count(*) = 1 THEN 'PASS' ELSE 'FAIL' END, coalesce(max(pg_get_constraintdef(oid)), 'missing')
   FROM pg_constraint WHERE conname = 'invoices_job_sheet_id_unique' AND conrelid = to_regclass('public.invoices') AND contype = 'u'
 UNION ALL
 SELECT 'V05', '5B unique receipts_invoice_id_unique present', CASE WHEN count(*) = 1 THEN 'PASS' ELSE 'FAIL' END, coalesce(max(pg_get_constraintdef(oid)), 'missing')
   FROM pg_constraint WHERE conname = 'receipts_invoice_id_unique' AND conrelid = to_regclass('public.receipts') AND contype = 'u'
 UNION ALL
 SELECT 'V06-' || f.con, f.tbl || '.' || f.col || ' -> ' || f.parent || ' ON DELETE RESTRICT, validated',
        CASE WHEN f.confdeltype = 'r' AND f.convalidated AND f.def LIKE '%REFERENCES ' || f.parent || '(id)%' THEN 'PASS' ELSE 'FAIL' END, coalesce(f.def, 'missing')
   FROM fk_state f
 UNION ALL
 SELECT 'V07', 'no ON DELETE CASCADE foreign key left in schema public', CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END,
        coalesce(string_agg(conrelid::regclass || '.' || conname, ', '), 'none')
   FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype = 'f' AND confdeltype = 'c'
 UNION ALL
 SELECT 'V08', 'no orphan reference on the 11 foreign keys', CASE WHEN sum(n) = 0 THEN 'PASS' ELSE 'FAIL' END,
        coalesce(string_agg(ref || '=' || n, ', ') FILTER (WHERE n > 0), 'none') FROM orphans
 UNION ALL
 SELECT 'V09', 'no duplicate invoices.job_sheet_id / receipts.invoice_id', CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END, count(*)::text || ' duplicated values'
   FROM (SELECT job_sheet_id FROM invoices GROUP BY 1 HAVING count(*) > 1 UNION ALL SELECT invoice_id FROM receipts GROUP BY 1 HAVING count(*) > 1) d
 UNION ALL
 SELECT 'V10', 'no job sheet with execution_type outside inhouse/outhouse (historical, 11G Q4)', CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'WARN' END,
        count(*)::text || ' rows' || coalesce(' (ids ' || min(id) || '..' || max(id) || ')', '')
   FROM job_sheets WHERE execution_type NOT IN ('inhouse', 'outhouse')
 UNION ALL
 SELECT 'V11', 'no duplicate parent on the five one-to-one relations (12J)', CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END, count(*)::text || ' duplicated values'
   FROM (SELECT inquiry_id FROM quotations GROUP BY 1 HAVING count(*) > 1 UNION ALL SELECT quotation_id FROM purchase_orders GROUP BY 1 HAVING count(*) > 1
         UNION ALL SELECT po_id FROM job_sheets GROUP BY 1 HAVING count(*) > 1
         UNION ALL SELECT job_sheet_id FROM delivery_orders GROUP BY 1 HAVING count(*) > 1 UNION ALL SELECT job_sheet_id FROM outbound_pos GROUP BY 1 HAVING count(*) > 1) d
 UNION ALL
 SELECT 'V12-' || o.con, o.tbl || ' UNIQUE (' || o.col || ') present with the exact definition (12J)',
        CASE WHEN c.oid IS NOT NULL AND c.contype = 'u' AND pg_get_constraintdef(c.oid) = 'UNIQUE (' || o.col || ')' THEN 'PASS' ELSE 'FAIL' END,
        coalesce(pg_get_constraintdef(c.oid), 'missing')
   FROM expected_one_to_one o LEFT JOIN pg_constraint c ON c.conname = o.con AND c.conrelid = to_regclass('public.' || o.tbl)
 UNION ALL
 SELECT 'V13', 'the five one-to-one FK columns are NOT NULL', CASE WHEN count(*) FILTER (WHERE a.attnotnull) = 5 THEN 'PASS' ELSE 'FAIL' END,
        coalesce(string_agg(o.tbl || '.' || o.col, ', ') FILTER (WHERE a.attnotnull IS DISTINCT FROM true), 'none nullable')
   FROM expected_one_to_one o LEFT JOIN pg_attribute a ON a.attrelid = to_regclass('public.' || o.tbl) AND a.attname = o.col AND NOT a.attisdropped)
SELECT id, expectation, status, detail FROM (
  SELECT id, expectation, status, detail FROM checks
  UNION ALL
  SELECT 'SUMMARY', count(*) || ' checks', CASE WHEN count(*) FILTER (WHERE status = 'FAIL') = 0 THEN 'PASS' ELSE 'FAIL' END,
         count(*) FILTER (WHERE status = 'FAIL') || ' FAIL, ' || count(*) FILTER (WHERE status = 'WARN') || ' WARN' FROM checks) r
ORDER BY id = 'SUMMARY', id;

ROLLBACK;
