# Contributing

The project is maintained by [AbrarWahid](https://github.com/AbrarWahid). This guide describes how future contributors can propose improvements; it does not list existing contributors.

## Development process

1. Read the [installation guide](docs/INSTALLATION.md), [architecture](docs/ARCHITECTURE.md) and [code of conduct](CODE_OF_CONDUCT.md).
2. Discuss substantial changes in an issue first; report security problems privately.
3. Fork when public or request access while private. Create a focused branch from main.
4. Make changes, use synthetic data, and add regression tests where behavior changes.
5. Run relevant checks:

```bash
php artisan test
./vendor/bin/pint --test
npm run build
```

6. Open a pull request explaining motivation, changes, verification and limitations.

Follow existing conventions. Verify authorization, valid status transitions and monetary calculations. Never commit secrets, real customer data or generated dependencies. Submit only material you have rights to contribute. External code contributions should not be accepted until an explicit project license and contribution terms are established.
