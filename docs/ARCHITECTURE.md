# Architecture

The application uses Laravel with Inertia.js and React.

```mermaid
flowchart LR
    U[Browser] --> R[Routes and middleware]
    R --> C[Controllers]
    C --> M[Eloquent models]
    M --> D[(Database)]
    C --> I[Inertia responses]
    I --> V[React pages]
    V --> U
```

| Path | Responsibility |
| --- | --- |
| routes/ | Public, authenticated and role-based routes |
| app/Http/Controllers/ | Business operations and HTTP responses |
| app/Models/ | Domain records and relationships |
| database/migrations/ | Schema evolution |
| database/seeders/ | Development data |
| resources/ | Frontend and assets |
| resources/js/Components/system/ | Internal UI components (design system) |
| config/ | Application configuration |
| tests/ | Automated tests, where implemented |

Domain records include inquiries, quotations, purchase orders, job sheets, outbound purchase orders, delivery orders, invoices, receipts and users. Consult migrations and Eloquent relationships for exact constraints and cardinalities.

Role middleware separates divisions; many head roles are read-only. Uploaded documents (inquiry drawings, customer PO documents, payment proofs) are stored on a private disk and served only by authorized `/files/...` routes (see docs/redesign/phase-11-security-infrastructure-hardening.md). Route access per role is covered by `tests/Feature/RoleAccessMatrixTest.php`; record-level ownership checks and shared print routes should still be independently verified. This overview is not a security audit.
