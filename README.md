# dbt Code Intelligence

Static code intelligence for [dbt](https://www.getdbt.com/) projects in VS Code, driven entirely by dbt's `manifest.json`. No warehouse connection, no catalog, no Python required.

## Features

- **Completions** for `ref()`, `source()`, and macros (with argument snippets)
- **Go-to-definition** on `ref()` / `source()` → jumps to the model `.sql` / source `.yml`
- **Hover** on `ref()` / `source()` → description + column list
- **Diagnostics** for broken `ref()` / `source()` targets
- **Document symbols** (Outline) for CTEs and Jinja blocks
- **Model Info panel** — a **dbt** tab in the bottom Panel area (next to Terminal/Output); auto-loads and follows the active editor, showing config, tests, parents/children, and columns with clickable navigation

## Setup

The extension activates in any workspace containing a `dbt_project.yml`. It reads `target/manifest.json`, so run `dbt compile` (or any dbt command that writes the manifest) to populate intelligence.

| Setting            | Default                | Description                                                |
| ------------------ | ---------------------- | ---------------------------------------------------------- |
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

Press **F5** to launch an Extension Development Host. It opens the bundled sample project (`examples/jaffle`, which ships a pre-compiled `target/manifest.json`) so you can try every feature immediately: open `models/marts/customers.sql` and type `{{ ref(`, hover a `source()`, open the **dbt** tab in the bottom panel, etc. The server logs project/manifest status to the **dbt Code Intelligence** output channel (View → Output).

Architecture: a thin client (`client/`) hosts the webview and active-editor wiring; an LSP server (`server/`) owns the manifest index and all intelligence, making it portable to other editors.
