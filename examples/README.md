# dbt examples

## Jaffle Shop

The browser playground opens `jaffle/models/marts/fct_orders.sql`. Follow its
parents through staged orders, line items, products, and payments. Its children
lead to daily revenue, product performance, and customer lifetime value. The
project includes CSV seeds, source definitions, macros, tests, and two exposures.

Install [uv](https://docs.astral.sh/uv/) and run this from the repository root
before opening the desktop example or after editing its models:

```bash
npm run demo:manifest
```

The command runs `dbt parse` in the locked dbt environment and writes
`jaffle/target/manifest.json`, which Git ignores. The browser build generates
and bundles it automatically with `npm run demo:build`.

## Generated dbt projects

The fixture generator uses the same locked dbt Core and DuckDB versions as Jaffle
Shop. It installs a local fixture package and runs `dbt parse`; it doesn't build
tables or need a warehouse. Each run prints a fresh project directory under
`examples/generated/` (gitignored). Delete those directories when you're done.

Install [uv](https://docs.astral.sh/uv/) and run the commands below from the
repository root.

### Compatibility tests

Run the compatibility tests against a real dbt manifest, as CI does:

```bash
project="$(node examples/generate-dbt-fixture.mjs compat)"
DBT_FIXTURE_DIR="$project" npm test
```

The fixture includes versioned models, a package, a source, and a column test.
Open `models/overview.sql` to inspect their lineage. Plain `npm test` still works
without dbt or Python.

### Manual performance QA

Use `1000`, `5000`, or `10000` instead of `compat`:

```bash
project="$(node examples/generate-dbt-fixture.mjs 5000)"
npm run bundle
code --new-window --extensionDevelopmentPath="$PWD" "$project"
```

Open `models/wide_report.sql` to try completion and hover near the end of a
large model. Switch between it and `models/generated/model_04999.sql` to check
sidebar refresh, then use **Reload manifest** to exercise index rebuilding.
Use the same preset when comparing runs; CI doesn't enforce timing thresholds.
