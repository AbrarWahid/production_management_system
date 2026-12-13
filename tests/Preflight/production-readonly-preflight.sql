-- Phase 9 · Checkpoint 12B — PRODUCTION PRE-FLIGHT (READ-ONLY). Run ONLY by the authorised operator, manually,
-- after change approval. It never connects by itself and contains no credentials.
--
--   PGOPTIONS='-c default_transaction_read_only=on' \
--   psql -X -v ON_ERROR_STOP=1 -h <host> -p <port> -U <read_only_role> -d <database> \
--        -f tests/Preflight/production-readonly-preflight.sql > preflight-$(date +%Y%m%dT%H%M%S).txt
--
-- Safety: everything runs in one READ ONLY transaction that is rolled back; only SELECT/SHOW/SET LOCAL and read-only
-- catalog/system functions are used (version, current_setting, pg_get_constraintdef, pg_get_indexdef,
-- pg_database_size, pg_total_relation_size, pg_size_pretty, format_type, pg_is_in_recovery, now). No DDL/DML, no
-- temp tables, no row data or query text from other sessions is printed (counts and ids only).
-- Expected repository state (12N): 33 migrations ending with 2026_12_12_000000_add_unique_one_to_one_foreign_keys (12J).
-- Section 12 gives the 12J verdict: READY (pre-migration: constraints absent, data clean), ALREADY APPLIED
-- (post-migration: exact constraints present) or BLOCKED (duplicates, NULL/orphan parents, drift, unknown migrations,
-- or a migration table that disagrees with the catalog). Counts alone (32/33) are never proof: names, batches and
-- the catalog are checked.

\set ON_ERROR_STOP on
\pset pager off
\pset footer off
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '120s';  -- each query; the operator may adjust after approval
SET LOCAL lock_timeout = '2s';         -- never queue behind DDL/writers (catalog reads take ACCESS SHARE only)

\echo '== 1. Target, server and session'
SELECT current_database() AS database, current_user AS role, current_schema() AS schema, version() AS server_version,
       current_setting('server_version_num') AS version_num, pg_is_in_recovery() AS in_recovery,
       current_setting('transaction_read_only') AS read_only, now() AS checked_at;
SELECT name, setting, unit FROM pg_settings
 WHERE name IN ('lock_timeout', 'statement_timeout', 'idle_in_transaction_session_timeout', 'default_transaction_isolation',
                'max_connections', 'server_encoding', 'TimeZone', 'data_checksums', 'deadlock_timeout', 'log_lock_waits')
 ORDER BY name;
SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;
SELECT state, count(*) AS sessions, count(*) FILTER (WHERE xact_start < now() - interval '5 minutes') AS xact_older_than_5min
  FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() GROUP BY state ORDER BY state;

\echo '== 2. Migration history (repository expects 33 incl. 12J; the 5 Phase 9 schema migrations are listed explicitly)'
WITH expected(migration) AS (VALUES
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
 ('2026_12_11_000000_restrict_upstream_foreign_keys_on_delete'), ('2026_12_12_000000_add_unique_one_to_one_foreign_keys'))
SELECT coalesce(e.migration, m.migration) AS migration,
       CASE WHEN m.migration IS NULL THEN 'PENDING' WHEN e.migration IS NULL THEN 'NOT IN REPOSITORY' ELSE 'ran (batch ' || m.batch || ')' END AS state
  FROM expected e FULL JOIN migrations m ON m.migration = e.migration
 ORDER BY 1;
SELECT count(*) AS recorded_migrations, max(batch) AS last_batch FROM migrations;

-- Sections 7, 8 and 11 read columns added by application migrations up to 2026_11_18; on an older schema they are
-- skipped (the operator must then stop: the release needs its own plan for the pending application migrations).
SELECT count(*) = 5 AS full_schema FROM information_schema.columns WHERE table_schema = 'public' AND (table_name, column_name) IN
 (('invoices', 'dp_proof_path'), ('invoices', 'grand_total'), ('inquiries', 'feasibility_status'), ('quotations', 'rejection_reason'), ('receipts', 'amount')) \gset
\echo 'full_schema (columns for sections 7, 8, 11 present):' :full_schema

\echo '== 3. Foreign keys touched by 7C / 8E / 9B (on_delete: c = CASCADE, r = RESTRICT)'
WITH fk(tbl, con) AS (VALUES
 ('outbound_pos', 'outbound_pos_vendor_id_foreign'), ('vendor_quotations', 'vendor_quotations_vendor_id_foreign'),
 ('receipts', 'receipts_invoice_id_foreign'), ('invoices', 'invoices_job_sheet_id_foreign'), ('outbound_pos', 'outbound_pos_job_sheet_id_foreign'),
 ('delivery_orders', 'delivery_orders_job_sheet_id_foreign'), ('job_sheets', 'job_sheets_po_id_foreign'),
 ('purchase_orders', 'purchase_orders_quotation_id_foreign'), ('quotations', 'quotations_inquiry_id_foreign'),
 ('vendor_quotations', 'vendor_quotations_inquiry_id_foreign'), ('inquiries', 'inquiries_customer_id_foreign'))
SELECT fk.tbl, fk.con, c.confdeltype AS on_delete, c.convalidated AS validated, pg_get_constraintdef(c.oid) AS definition
  FROM fk LEFT JOIN pg_constraint c ON c.conname = fk.con AND c.conrelid = to_regclass('public.' || fk.tbl)
 ORDER BY fk.tbl, fk.con;
SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint
 WHERE connamespace = 'public'::regnamespace AND contype = 'f' ORDER BY 1, 2;

\echo '== 4. Unique constraints (5B adds invoices_job_sheet_id_unique and receipts_invoice_id_unique)'
SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint
 WHERE connamespace = 'public'::regnamespace AND contype = 'u' ORDER BY 1, 2;

\echo '== 5. Duplicates (must be 0 before the matching unique exists: 5B for invoices/receipts, 12J for the five one-to-one relations)'
SELECT 'invoices.job_sheet_id (5B)' AS relation, count(*) AS duplicated_values, min(v) AS example_min, max(v) AS example_max FROM (SELECT job_sheet_id v FROM invoices GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'receipts.invoice_id (5B)', count(*), min(v), max(v) FROM (SELECT invoice_id v FROM receipts GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'quotations.inquiry_id (12J)', count(*), min(v), max(v) FROM (SELECT inquiry_id v FROM quotations GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'purchase_orders.quotation_id (12J)', count(*), min(v), max(v) FROM (SELECT quotation_id v FROM purchase_orders GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'job_sheets.po_id (12J)', count(*), min(v), max(v) FROM (SELECT po_id v FROM job_sheets GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'delivery_orders.job_sheet_id (12J)', count(*), min(v), max(v) FROM (SELECT job_sheet_id v FROM delivery_orders GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'outbound_pos.job_sheet_id (12J)', count(*), min(v), max(v) FROM (SELECT job_sheet_id v FROM outbound_pos GROUP BY 1 HAVING count(*) > 1) d;
SELECT 'inquiries.document_number' AS number_column, count(*) AS duplicated_values FROM (SELECT document_number FROM inquiries WHERE document_number IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'quotations.quotation_number', count(*) FROM (SELECT quotation_number FROM quotations GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'purchase_orders.po_number', count(*) FROM (SELECT po_number FROM purchase_orders GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'job_sheets.job_sheet_number', count(*) FROM (SELECT job_sheet_number FROM job_sheets GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'outbound_pos.po_number', count(*) FROM (SELECT po_number FROM outbound_pos GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'delivery_orders.do_number', count(*) FROM (SELECT do_number FROM delivery_orders GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'invoices.invoice_number', count(*) FROM (SELECT invoice_number FROM invoices GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'users.email (case-insensitive, informational)', count(*) FROM (SELECT lower(email) FROM users GROUP BY 1 HAVING count(*) > 1) d;

\echo '== 6. Orphan references (must be 0; a FK can only be (re)validated when its child rows have a parent)'
SELECT 'outbound_pos.vendor_id -> vendors' AS reference, count(*) AS orphans, min(c.id) AS example_min_id FROM outbound_pos c LEFT JOIN vendors p ON p.id = c.vendor_id WHERE c.vendor_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'vendor_quotations.vendor_id -> vendors', count(*), min(c.id) FROM vendor_quotations c LEFT JOIN vendors p ON p.id = c.vendor_id WHERE c.vendor_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'receipts.invoice_id -> invoices', count(*), min(c.id) FROM receipts c LEFT JOIN invoices p ON p.id = c.invoice_id WHERE c.invoice_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'invoices.job_sheet_id -> job_sheets', count(*), min(c.id) FROM invoices c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'outbound_pos.job_sheet_id -> job_sheets', count(*), min(c.id) FROM outbound_pos c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'delivery_orders.job_sheet_id -> job_sheets', count(*), min(c.id) FROM delivery_orders c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'job_sheets.po_id -> purchase_orders', count(*), min(c.id) FROM job_sheets c LEFT JOIN purchase_orders p ON p.id = c.po_id WHERE c.po_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'purchase_orders.quotation_id -> quotations', count(*), min(c.id) FROM purchase_orders c LEFT JOIN quotations p ON p.id = c.quotation_id WHERE c.quotation_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'quotations.inquiry_id -> inquiries', count(*), min(c.id) FROM quotations c LEFT JOIN inquiries p ON p.id = c.inquiry_id WHERE c.inquiry_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'vendor_quotations.inquiry_id -> inquiries', count(*), min(c.id) FROM vendor_quotations c LEFT JOIN inquiries p ON p.id = c.inquiry_id WHERE c.inquiry_id IS NOT NULL AND p.id IS NULL
UNION ALL SELECT 'inquiries.customer_id -> users', count(*), min(c.id) FROM inquiries c LEFT JOIN users p ON p.id = c.customer_id WHERE c.customer_id IS NOT NULL AND p.id IS NULL;

\if :full_schema
\echo '== 7. Historical feasibility / downstream integrity (11G, portable checks)'
\ir feasibility-integrity-readonly.sql

\echo '== 8. Money columns: type and values beyond numeric(15,2)'
SELECT table_name, column_name, data_type, numeric_precision, numeric_scale FROM information_schema.columns
 WHERE table_schema = 'public' AND data_type = 'numeric' ORDER BY table_name, column_name;
SELECT 'invoices.grand_total' AS money_column, count(*) FILTER (WHERE abs(grand_total) > 9999999999999.99) AS over_capacity, max(grand_total) AS max_value FROM invoices
UNION ALL SELECT 'quotations.total_amount', count(*) FILTER (WHERE abs(total_amount) > 9999999999999.99), max(total_amount) FROM quotations
UNION ALL SELECT 'outbound_pos.amount', count(*) FILTER (WHERE abs(amount) > 9999999999999.99), max(amount) FROM outbound_pos
UNION ALL SELECT 'receipts.amount', count(*) FILTER (WHERE abs(amount) > 9999999999999.99), max(amount) FROM receipts;
\else
\echo '== 7/8. SKIPPED: schema older than 2026_11_18 (see section 2)'
\endif

\echo '== 9. Indexes on the affected tables (FK columns without an index make RESTRICT checks scan the child table)'
SELECT tablename, indexname, indexdef FROM pg_indexes
 WHERE schemaname = 'public' AND tablename IN ('users', 'vendors', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets',
                                               'outbound_pos', 'delivery_orders', 'invoices', 'receipts')
 ORDER BY tablename, indexname;

\echo '== 10. Row counts and sizes (exact counts)'
SELECT 'users' AS tbl, count(*) AS row_count, pg_size_pretty(pg_total_relation_size('users')) AS total_size FROM users
UNION ALL SELECT 'vendors', count(*), pg_size_pretty(pg_total_relation_size('vendors')) FROM vendors
UNION ALL SELECT 'inquiries', count(*), pg_size_pretty(pg_total_relation_size('inquiries')) FROM inquiries
UNION ALL SELECT 'vendor_quotations', count(*), pg_size_pretty(pg_total_relation_size('vendor_quotations')) FROM vendor_quotations
UNION ALL SELECT 'quotations', count(*), pg_size_pretty(pg_total_relation_size('quotations')) FROM quotations
UNION ALL SELECT 'purchase_orders', count(*), pg_size_pretty(pg_total_relation_size('purchase_orders')) FROM purchase_orders
UNION ALL SELECT 'job_sheets', count(*), pg_size_pretty(pg_total_relation_size('job_sheets')) FROM job_sheets
UNION ALL SELECT 'outbound_pos', count(*), pg_size_pretty(pg_total_relation_size('outbound_pos')) FROM outbound_pos
UNION ALL SELECT 'delivery_orders', count(*), pg_size_pretty(pg_total_relation_size('delivery_orders')) FROM delivery_orders
UNION ALL SELECT 'invoices', count(*), pg_size_pretty(pg_total_relation_size('invoices')) FROM invoices
UNION ALL SELECT 'receipts', count(*), pg_size_pretty(pg_total_relation_size('receipts')) FROM receipts
UNION ALL SELECT 'payments', count(*), pg_size_pretty(pg_total_relation_size('payments')) FROM payments;

\if :full_schema
\echo '== 11. Stored file references (for reconciliation with the storage disk; no file is touched)'
SELECT 'inquiries.attachment_path' AS reference, count(*) FILTER (WHERE attachment_path IS NOT NULL) AS referenced FROM inquiries
UNION ALL SELECT 'purchase_orders.document_path', count(*) FILTER (WHERE document_path IS NOT NULL) FROM purchase_orders
UNION ALL SELECT 'invoices.payment_proof_path', count(*) FILTER (WHERE payment_proof_path IS NOT NULL) FROM invoices
UNION ALL SELECT 'invoices.dp_proof_path', count(*) FILTER (WHERE dp_proof_path IS NOT NULL) FROM invoices;
\else
\echo '== 11. SKIPPED: schema older than 2026_11_18'
\endif

\echo '== 12. Migration 12J (five one-to-one UNIQUE constraints): per-relation state and overall verdict'
WITH rel(con, tbl, col, parent, ord) AS (VALUES
 ('quotations_inquiry_id_unique', 'quotations', 'inquiry_id', 'inquiries', 1),
 ('purchase_orders_quotation_id_unique', 'purchase_orders', 'quotation_id', 'quotations', 2),
 ('job_sheets_po_id_unique', 'job_sheets', 'po_id', 'purchase_orders', 3),
 ('delivery_orders_job_sheet_id_unique', 'delivery_orders', 'job_sheet_id', 'job_sheets', 4),
 ('outbound_pos_job_sheet_id_unique', 'outbound_pos', 'job_sheet_id', 'job_sheets', 5)),
data AS (
 SELECT 1 AS ord, (SELECT count(*) FROM (SELECT inquiry_id FROM quotations GROUP BY 1 HAVING count(*) > 1) d) AS dup,
        (SELECT count(*) FROM quotations WHERE inquiry_id IS NULL) AS nulls,
        (SELECT count(*) FROM quotations c LEFT JOIN inquiries p ON p.id = c.inquiry_id WHERE c.inquiry_id IS NOT NULL AND p.id IS NULL) AS orphans
 UNION ALL SELECT 2, (SELECT count(*) FROM (SELECT quotation_id FROM purchase_orders GROUP BY 1 HAVING count(*) > 1) d),
        (SELECT count(*) FROM purchase_orders WHERE quotation_id IS NULL),
        (SELECT count(*) FROM purchase_orders c LEFT JOIN quotations p ON p.id = c.quotation_id WHERE c.quotation_id IS NOT NULL AND p.id IS NULL)
 UNION ALL SELECT 3, (SELECT count(*) FROM (SELECT po_id FROM job_sheets GROUP BY 1 HAVING count(*) > 1) d),
        (SELECT count(*) FROM job_sheets WHERE po_id IS NULL),
        (SELECT count(*) FROM job_sheets c LEFT JOIN purchase_orders p ON p.id = c.po_id WHERE c.po_id IS NOT NULL AND p.id IS NULL)
 UNION ALL SELECT 4, (SELECT count(*) FROM (SELECT job_sheet_id FROM delivery_orders GROUP BY 1 HAVING count(*) > 1) d),
        (SELECT count(*) FROM delivery_orders WHERE job_sheet_id IS NULL),
        (SELECT count(*) FROM delivery_orders c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL)
 UNION ALL SELECT 5, (SELECT count(*) FROM (SELECT job_sheet_id FROM outbound_pos GROUP BY 1 HAVING count(*) > 1) d),
        (SELECT count(*) FROM outbound_pos WHERE job_sheet_id IS NULL),
        (SELECT count(*) FROM outbound_pos c LEFT JOIN job_sheets p ON p.id = c.job_sheet_id WHERE c.job_sheet_id IS NOT NULL AND p.id IS NULL)),
state AS (
 SELECT r.*, d.dup, d.nulls, d.orphans,
        (SELECT a.attnotnull FROM pg_attribute a WHERE a.attrelid = to_regclass('public.' || r.tbl) AND a.attname = r.col AND NOT a.attisdropped) AS not_null,
        (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c WHERE c.conname = r.con AND c.connamespace = 'public'::regnamespace LIMIT 1) AS con_def,
        (SELECT c.conrelid = to_regclass('public.' || r.tbl) AND c.contype = 'u' FROM pg_constraint c WHERE c.conname = r.con AND c.connamespace = 'public'::regnamespace LIMIT 1) AS con_on_table,
        EXISTS (SELECT 1 FROM pg_class i WHERE i.relname = r.con AND i.relnamespace = 'public'::regnamespace) AS name_taken,
        EXISTS (SELECT 1 FROM pg_constraint f WHERE f.conrelid = to_regclass('public.' || r.tbl) AND f.contype = 'f' AND f.confdeltype = 'r' AND f.convalidated
                AND f.confrelid = to_regclass('public.' || r.parent) AND pg_get_constraintdef(f.oid) LIKE 'FOREIGN KEY (' || r.col || ')%') AS fk_restrict
   FROM rel r JOIN data d USING (ord)),
classified AS (
 SELECT *, CASE WHEN con_def IS NULL AND NOT name_taken THEN 'ABSENT'
                WHEN con_def = 'UNIQUE (' || col || ')' AND con_on_table THEN 'PRESENT (exact)'
                ELSE 'DRIFT' END AS constraint_state
   FROM state),
inventory AS (
 SELECT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_12_12_000000_add_unique_one_to_one_foreign_keys') AS j_recorded,
        (SELECT count(*) FROM migrations WHERE migration > '2026_12_12_000000_add_unique_one_to_one_foreign_keys') AS later_migrations)
SELECT ord::text AS n, tbl || '.' || col AS relation, con AS constraint_name, constraint_state, dup AS duplicated_values, nulls AS null_rows,
       orphans, not_null, fk_restrict FROM classified
UNION ALL
SELECT 'VERDICT', '12J', NULL, CASE
         WHEN (SELECT later_migrations FROM inventory) > 0 THEN 'BLOCKED: migrations newer than 12J recorded (unknown to this package)'
         WHEN bool_or(constraint_state = 'DRIFT') THEN 'BLOCKED: schema drift (name taken or different definition)'
         WHEN sum(dup) = 0 AND sum(nulls) = 0 AND sum(orphans) = 0 AND bool_and(not_null) AND bool_or(NOT fk_restrict)
              AND bool_and(constraint_state = 'ABSENT') AND NOT (SELECT j_recorded FROM inventory)
              AND NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete')
              THEN 'READY AFTER 7C/8E/9B (data clean; FK RESTRICT migrations still pending)'
         WHEN sum(dup) > 0 OR sum(nulls) > 0 OR sum(orphans) > 0 OR bool_or(NOT not_null) OR bool_or(NOT fk_restrict) THEN 'BLOCKED: data or FK prerequisites not met'
         WHEN bool_and(constraint_state = 'ABSENT') AND NOT (SELECT j_recorded FROM inventory) THEN 'READY (pre-migration)'
         WHEN bool_and(constraint_state = 'PRESENT (exact)') AND (SELECT j_recorded FROM inventory) THEN 'ALREADY APPLIED (post-migration)'
         ELSE 'BLOCKED: migration table and catalog disagree (partial or manual change)' END,
       sum(dup), sum(nulls), sum(orphans), NULL, NULL
  FROM classified;

ROLLBACK;
\echo '== Pre-flight finished (transaction rolled back; nothing was changed).'
