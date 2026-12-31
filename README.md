# dbt-code-intelligence

Static code intelligence for [dbt](https://www.getdbt.com/) projects in VS Code, driven entirely by dbt's `manifest.json`. No warehouse connection, no catalog, no Python required.

[**Install from Open VSX →**](https://open-vsx.org/extension/matthieucan/dbt-code-intelligence)

[**Try it in your browser →**](https://matthieucan.github.io/dbt-code-intelligence/)

[![Jaffle Shop in VS Code: hover over ref('stg_orders') to see model docs and columns while browsing order lineage in the dbt sidebar. Click to open the playground.](media/playground.png)](https://matthieucan.github.io/dbt-code-intelligence/)

## Features

- **Completions** for `ref()`, `source()`, and macros (with argument snippets)
- **Go-to-definition** on `ref()` / `source()` → jumps to the model `.sql` / source `.yml`
- **Hover** on `ref()` / `source()` → description + column list
- **Diagnostics** for literal `ref()` / `source()` targets missing from the manifest
- **Document symbols** (Outline) for CTEs and Jinja blocks
- **dbt sidebar** — an activity-bar view that follows the active editor, with sections for the model, its config, lineage (parents/children, clickable), tests, and columns
- **Actions** — configurable sidebar buttons to run shell commands against the active model (`dbt.modelActions`) or the whole project (`dbt.projectActions`)

## Setup

The extension activates in any workspace containing a `dbt_project.yml`. The sidebar's **Project** view shows whether `target/manifest.json` is loaded, missing, invalid, or unreadable.

Use **Generate manifest** or **Refresh manifest** to run `dbt parse` in the project directory (requires dbt on your terminal's PATH). **Retry load** rereads the file without running dbt. If you use a custom path, make sure dbt writes its manifest there.

If a reload fails, the extension keeps the last good manifest for navigation and completions, but pauses broken-reference diagnostics until it loads a valid manifest again. Hover over the status for the full path and error details.

| Setting              | Default                                     | Description                                                                          |
| -------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `dbt.manifestPath`   | `target/manifest.json`                      | Path to `manifest.json`, relative to the dbt project root.                           |
| `dbt.projectActions` | dbt debug / compile / run / test            | Shell buttons in the Project panel; they run regardless of the active model.         |
| `dbt.modelActions`   | Run model / Run tests / Preview built model | Shell buttons in the Model actions panel; `{model}` is replaced with the model name. |

Project root detection: `DBT_PROJECT_PATH` (env var or `.env` file) → first workspace folder with a `dbt_project.yml`.

## Other plugins

Use [Better Jinja](https://marketplace.visualstudio.com/items?itemName=samuelcolvin.jinjahtml)
for lightweight SQL and Jinja syntax highlighting. Add this to your dbt workspace’s
`.vscode/settings.json`:

```json
{
  "files.associations": {
    "*.sql": "jinja-sql"
  }
}
```

`dbt-code-intelligence` matches `.sql` files by path, so completions and navigation
still work in the `jinja-sql` language mode.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for local setup, building, running, and the release process.
