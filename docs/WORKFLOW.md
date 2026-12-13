# Business workflow

The following operations are based on the current routes and selected controllers.

| Stage | Role | Operation |
| --- | --- | --- |
| Inquiry | Customer | Submit manufacturing requirements |
| Feasibility | DPB staff | Review feasibility and execution path |
| Quotation | DPB staff / customer | Prepare quotation and submit approval decision |
| Purchase order / job sheet | DPB staff | Register a job sheet from a purchase order |
| In-house | PPC staff | Update production progress |
| Outhouse | Logistics staff | Manage outbound vendor purchase orders |
| Delivery | Logistics staff | Create and update delivery orders |
| Billing | Finance staff | Issue invoices for applicable job sheets |
| Settlement | Customer / finance staff | Submit and verify payments, issue receipts |
| Vendor payment | Finance staff | Record vendor settlement |

The invoice controller lists job sheets with delivery orders. Down-payment verification sets invoice status to dp_paid; receipt creation sets it to paid. Do not assume down payment always precedes delivery or production. Verify exact transitions in controllers.

Dashboards show division-specific operational statistics. Test authorization, duplicate document prevention, status transitions, financial calculations and transaction rollback using synthetic records.
