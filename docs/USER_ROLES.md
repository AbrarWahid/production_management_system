# User roles

Nine roles are declared in app/Models/User.php.

| Role | Division-specific access |
| --- | --- |
| customer | Inquiry, quotation, purchase order and invoice workflows |
| staff_dpb | Feasibility, quotations and job sheets |
| ketua_dpb | View inquiry, quotation and job sheet records |
| staff_ppc | View and update production job sheets |
| ketua_ppc | View job sheets and associated print routes |
| staff_logistik | Manage outbound purchase orders and delivery orders |
| ketua_logistik | View outbound purchase orders and delivery orders |
| staff_finance | Manage invoices, verification, receipts and vendor payments |
| ketua_finance | View invoices, receipts and vendor payment records |

Individual controller and policy checks may impose additional restrictions. Division heads are read-only for the listed division-specific operations. Test shared authenticated routes and record-level access separately. Never publish seeded credentials.
