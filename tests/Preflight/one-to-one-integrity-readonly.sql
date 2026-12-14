-- Phase 9 · Checkpoint 12I — READ-ONLY one-to-one relationship checks (portable PostgreSQL + SQLite).
-- Run only inside a read-only transaction / connection, e.g.
--   PGOPTIONS='-c default_transaction_read_only=on' psql -X -d <db> -f tests/Preflight/one-to-one-integrity-readonly.sql
-- Each row: check | count | example min id | example max id. Counts and ids only; nothing is changed or repaired.
SELECT 'R1 inquiry with >1 quotation' AS check_name, COUNT(*) AS n, MIN(v) AS example_min_id, MAX(v) AS example_max_id
  FROM (SELECT inquiry_id AS v FROM quotations GROUP BY inquiry_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'R2 quotation with >1 customer PO', COUNT(*), MIN(v), MAX(v)
  FROM (SELECT quotation_id AS v FROM purchase_orders GROUP BY quotation_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'R3 purchase order with >1 job sheet', COUNT(*), MIN(v), MAX(v)
  FROM (SELECT po_id AS v FROM job_sheets GROUP BY po_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'R4 job sheet with >1 delivery order', COUNT(*), MIN(v), MAX(v)
  FROM (SELECT job_sheet_id AS v FROM delivery_orders GROUP BY job_sheet_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'R5 job sheet with >1 vendor PO', COUNT(*), MIN(v), MAX(v)
  FROM (SELECT job_sheet_id AS v FROM outbound_pos GROUP BY job_sheet_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'R6 job sheet with >1 invoice (5B unique)', COUNT(*), MIN(v), MAX(v)
  FROM (SELECT job_sheet_id AS v FROM invoices GROUP BY job_sheet_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'R7 invoice with >1 receipt (5B unique)', COUNT(*), MIN(v), MAX(v)
  FROM (SELECT invoice_id AS v FROM receipts GROUP BY invoice_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'N1 child rows with NULL parent key (quotations/purchase_orders/job_sheets/delivery_orders/outbound_pos)',
       (SELECT COUNT(*) FROM quotations WHERE inquiry_id IS NULL) + (SELECT COUNT(*) FROM purchase_orders WHERE quotation_id IS NULL)
     + (SELECT COUNT(*) FROM job_sheets WHERE po_id IS NULL) + (SELECT COUNT(*) FROM delivery_orders WHERE job_sheet_id IS NULL)
     + (SELECT COUNT(*) FROM outbound_pos WHERE job_sheet_id IS NULL), NULL, NULL
UNION ALL
SELECT 'O1 orphan children (parent missing) on the five relations',
       (SELECT COUNT(*) FROM quotations c WHERE NOT EXISTS (SELECT 1 FROM inquiries p WHERE p.id = c.inquiry_id))
     + (SELECT COUNT(*) FROM purchase_orders c WHERE NOT EXISTS (SELECT 1 FROM quotations p WHERE p.id = c.quotation_id))
     + (SELECT COUNT(*) FROM job_sheets c WHERE NOT EXISTS (SELECT 1 FROM purchase_orders p WHERE p.id = c.po_id))
     + (SELECT COUNT(*) FROM delivery_orders c WHERE NOT EXISTS (SELECT 1 FROM job_sheets p WHERE p.id = c.job_sheet_id))
     + (SELECT COUNT(*) FROM outbound_pos c WHERE NOT EXISTS (SELECT 1 FROM job_sheets p WHERE p.id = c.job_sheet_id)), NULL, NULL
UNION ALL
SELECT 'S1 vendor PO on a job sheet that is not outhouse / DO on a job sheet that is not completed',
       (SELECT COUNT(*) FROM outbound_pos o JOIN job_sheets j ON j.id = o.job_sheet_id WHERE j.execution_type <> 'outhouse')
     + (SELECT COUNT(*) FROM delivery_orders d JOIN job_sheets j ON j.id = d.job_sheet_id WHERE j.status <> 'completed'), NULL, NULL;
