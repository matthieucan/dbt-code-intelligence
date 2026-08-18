# dbt Code Intelligence

Static code intelligence for [dbt](https://www.getdbt.com/) projects in VS Code, driven entirely by dbt's `manifest.json`. No warehouse connection, no catalog, no Python required.

## Features

- **Completions** for `ref()`, `source()`, and macros (with argument snippets)
- **Go-to-definition** on `ref()` / `source()` → jumps to the model `.sql` / source `.yml`
- **Hover** on `ref()` / `source()` → description + column list
- **Diagnostics** for broken `ref()` / `source()` targets
- **Document symbols** (Outline) for CTEs and Jinja blocks
- **dbt sidebar** — an activity-bar view that follows the active editor, with sections for the model, its config, lineage (parents/children, clickable), tests, and columns
- **Actions** — configurable buttons in the sidebar to run shell commands against the active model (e.g. `dbt run`/`dbt test`), see `dbt.actions`

## Setup

The extension activates in any workspace containing a `dbt_project.yml`. It reads `target/manifest.json`, so run `dbt compile` (or any dbt command that writes the manifest) to populate intelligence.

| Setting            | Default                | Description                                                              |
| ------------------ | ---------------------- | ----------------------------------------------------------------------- |
| `dbt.manifestPath` | `target/manifest.json` | Path to `manifest.json`, relative to the dbt project root.              |
| `dbt.actions`      | Run model / Run tests  | Buttons in the Actions view; `{model}` is replaced with the model name. |

Project root detection: `DBT_PROJECT_PATH` (env var or `.env` file) → first workspace folder with a `dbt_project.yml`.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for local setup, building, running, and the release process.
