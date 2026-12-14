-- Phase 9 · Checkpoint 11G — READ-ONLY feasibility / downstream integrity counts (portable PostgreSQL + SQLite).
-- Run only inside a read-only transaction / connection, e.g.
--   PGOPTIONS='-c default_transaction_read_only=on' psql -X -d <db> -f tests/Preflight/feasibility-integrity-readonly.sql
-- Each row: check name | count | up to 5 example ids. No data is changed; nothing is repaired.
SELECT 'Q1 inquiry rejected with quotation' AS check_name, COUNT(*) AS n, MIN(i.id) AS example_min_id, MAX(i.id) AS example_max_id
  FROM inquiries i JOIN quotations q ON q.inquiry_id = i.id WHERE i.feasibility_status = 'rejected'
UNION ALL
SELECT 'Q2 inquiry rejected with customer PO', COUNT(*), MIN(i.id), MAX(i.id)
  FROM inquiries i JOIN quotations q ON q.inquiry_id = i.id JOIN purchase_orders p ON p.quotation_id = q.id WHERE i.feasibility_status = 'rejected'
UNION ALL
SELECT 'Q3 inquiry not feasible (pending/rejected/other) with quotation', COUNT(*), MIN(i.id), MAX(i.id)
  FROM inquiries i JOIN quotations q ON q.inquiry_id = i.id WHERE i.feasibility_status NOT IN ('feasible_inhouse', 'feasible_outhouse')
UNION ALL
SELECT 'Q4 job sheet execution_type outside inhouse/outhouse (in no PPC/Logistik queue)', COUNT(*), MIN(j.id), MAX(j.id)
  FROM job_sheets j WHERE j.execution_type NOT IN ('inhouse', 'outhouse')
UNION ALL
SELECT 'Q5 job sheet execution_type differs from current inquiry feasibility', COUNT(*), MIN(j.id), MAX(j.id)
  FROM job_sheets j JOIN purchase_orders p ON p.id = j.po_id JOIN quotations q ON q.id = p.quotation_id JOIN inquiries i ON i.id = q.inquiry_id
 WHERE 'feasible_' || j.execution_type <> i.feasibility_status
UNION ALL
SELECT 'Q6 customer PO without job sheet whose inquiry is not feasible (cannot get a valid job sheet)', COUNT(*), MIN(p.id), MAX(p.id)
  FROM purchase_orders p JOIN quotations q ON q.id = p.quotation_id JOIN inquiries i ON i.id = q.inquiry_id
 WHERE i.feasibility_status NOT IN ('feasible_inhouse', 'feasible_outhouse') AND NOT EXISTS (SELECT 1 FROM job_sheets j WHERE j.po_id = p.id)
UNION ALL
SELECT 'Q7 vendor quotation on an inquiry that is not feasible_outhouse (allowed history, 10E)', COUNT(*), MIN(v.inquiry_id), MAX(v.inquiry_id)
  FROM vendor_quotations v JOIN inquiries i ON i.id = v.inquiry_id WHERE i.feasibility_status <> 'feasible_outhouse'
UNION ALL
SELECT 'Q8 vendor PO on a job sheet that is not outhouse', COUNT(*), MIN(o.id), MAX(o.id)
  FROM outbound_pos o JOIN job_sheets j ON j.id = o.job_sheet_id WHERE j.execution_type <> 'outhouse'
UNION ALL
SELECT 'Q9 job sheet in progress/completed for a rejected inquiry', COUNT(*), MIN(j.id), MAX(j.id)
  FROM job_sheets j JOIN purchase_orders p ON p.id = j.po_id JOIN quotations q ON q.id = p.quotation_id JOIN inquiries i ON i.id = q.inquiry_id
 WHERE i.feasibility_status = 'rejected' AND j.status IN ('in_progress', 'completed')
UNION ALL
SELECT 'Q10 feasibility value outside the known set', COUNT(*), MIN(i.id), MAX(i.id)
  FROM inquiries i WHERE i.feasibility_status NOT IN ('pending', 'feasible_inhouse', 'feasible_outhouse', 'rejected');
