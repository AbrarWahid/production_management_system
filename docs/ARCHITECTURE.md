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
| config/ | Application configuration |
| tests/ | Automated tests, where implemented |

Domain records include inquiries, quotations, purchase orders, job sheets, outbound purchase orders, delivery orders, invoices, receipts and users. Consult migrations and Eloquent relationships for exact constraints and cardinalities.

Role middleware separates divisions; many head roles are read-only. Record-level ownership checks, shared print routes and upload access must be independently verified. This overview is not a security audit.
