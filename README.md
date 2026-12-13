# Production Management System

A web-based Production Planning and Control (PPC) application for coordinating customer orders, production activities, logistics, and financial workflows in manufacturing environments.

## Overview

Originally developed as an academic project, the system brings together the operational stages of a manufacturing service workflow in one role-based application. It provides a foundation for learning, evaluating, and adapting production management workflows for manufacturing workshops and educational institutions.

The project is under development. Production readiness, external adoption, and independent security testing have not yet been established.

## Features

| Module | Capabilities |
| --- | --- |
| Customer | Submit inquiries, review quotations, track purchase orders, and submit invoice payments. |
| DPB | Review inquiry feasibility, prepare quotations, and register job sheets. |
| PPC | Monitor and update in-house production job sheet status. |
| Logistics | Manage outbound vendor purchase orders and delivery orders. |
| Finance | Issue invoices, verify down payments and settlement, issue receipts, and record vendor payments. |
| Dashboard | View operational summaries according to the authenticated user's role. |

The application distinguishes staff roles from division head roles. See [User roles](docs/USER_ROLES.md) for details.

## Workflow

```mermaid
flowchart TD
    A[Customer inquiry] --> B[DPB feasibility review]
    B --> C[Quotation and customer approval]
    C --> D[Purchase order]
    D --> E[Job sheet]
    E --> F{Execution type}
    F -->|In-house| G[PPC production]
    F -->|Outhouse| H[Logistics vendor order]
    G --> I[Delivery order]
    H --> I
    I --> J[Invoice]
    J --> K[Payment verification and receipt]
```

The diagram is a simplified overview, not a specification of every status transition. See [Business workflow](docs/WORKFLOW.md).

## Technology stack

- Backend: PHP, Laravel 13, Inertia Laravel 2, Eloquent ORM
- Frontend: React 18, Inertia.js 2, Tailwind CSS 4, Vite 8
- Database: Laravel database connections; SQLite is the configured default, with other drivers available in configuration. Compatibility across drivers has not been verified.
- Testing: PHPUnit 12 and Laravel's testing tools

## Getting started

See [Installation](docs/INSTALLATION.md) for requirements, configuration, database initialization, and local development commands. Use only synthetic data in local demonstrations.

## Documentation

- [Installation](docs/INSTALLATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Business workflow](docs/WORKFLOW.md)
- [User roles](docs/USER_ROLES.md)
- [Roadmap](docs/ROADMAP.md)
- [Screenshots](docs/screenshots/README.md)

## Contributing

Bug reports, documentation improvements, reproducible test cases, and feature proposals are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before submitting a contribution. Report security concerns privately as described in [SECURITY.md](SECURITY.md).

## Project status and releases

This project is in development. See [CHANGELOG.md](CHANGELOG.md) and the [roadmap](docs/ROADMAP.md). No production support or release cadence is promised.

## License

See the repository's LICENSE file once an explicit project license has been approved by the relevant copyright holders. Until then, do not assume permission to redistribute the application merely because the source is visible. Third-party dependencies remain subject to their respective licenses.
