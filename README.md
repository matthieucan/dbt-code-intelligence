# dbt Code Intelligence

Static code intelligence for [dbt](https://www.getdbt.com/) projects in VS Code, driven entirely by dbt's `manifest.json`. No warehouse connection, no catalog, no Python required.

## Features

- **Completions** for `ref()`, `source()`, and macros (with argument snippets)
- **Go-to-definition** on `ref()` / `source()` → jumps to the model `.sql` / source `.yml`
- **Hover** on `ref()` / `source()` → description + column list
- **Diagnostics** for broken `ref()` / `source()` targets
- **Document symbols** (Outline) for CTEs and Jinja blocks
- **Model Info panel** — run `dbt: Show Model Info Panel`; shows config, tests, parents/children, and columns for the active model, with clickable navigation

## Setup

The extension activates in any workspace containing a `dbt_project.yml`. It reads `target/manifest.json`, so run `dbt compile` (or any dbt command that writes the manifest) to populate intelligence.

| Setting | Default | Description |
|---|---|---|
| `dbt.manifestPath` | `target/manifest.json` | Path to `manifest.json`, relative to the dbt project root. |

Project root detection: `DBT_PROJECT_PATH` (env var or `.env` file) → first workspace folder with a `dbt_project.yml`.

## Development

```bash
npm install
npm run compile   # type-check
npm run bundle    # esbuild -> dist/
npm test          # vitest
npm run package   # -> .vsix
```

Architecture: a thin client (`client/`) hosts the webview and active-editor wiring; an LSP server (`server/`) owns the manifest index and all intelligence, making it portable to other editors.
