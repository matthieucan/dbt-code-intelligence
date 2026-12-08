# dbt-code-intelligence

Static code intelligence for [dbt](https://www.getdbt.com/) projects in VS Code, driven entirely by dbt's `manifest.json`. No warehouse connection, no catalog, no Python required.

## Features

- **Completions** for `ref()`, `source()`, and macros (with argument snippets)
- **Go-to-definition** on `ref()` / `source()` → jumps to the model `.sql` / source `.yml`
- **Hover** on `ref()` / `source()` → description + column list
- **Diagnostics** for broken `ref()` / `source()` targets
- **Document symbols** (Outline) for CTEs and Jinja blocks
- **dbt sidebar** — an activity-bar view that follows the active editor, with sections for the model, its config, lineage (parents/children, clickable), tests, and columns
- **Actions** — configurable buttons in the sidebar to run shell commands against the active model (e.g. `dbt run`/`dbt test`), see `dbt.actions`

## Try it in a browser

The [browser playground](https://matthieucan.github.io/dbt-code-intelligence/) opens Jaffle Shop in a VS Code web workbench with the extension already running. The workbench and language server run in the browser: no sign-in, extension install, dbt, or warehouse needed. Try `ref()` completion, hover over a source, or follow a parent in the dbt sidebar. Edits are temporary; reloading the page restores the bundled example.

Choose **Try the large project (500+ models)** to try completion, hover, and
lineage on a wider model. The extra workspace downloads only when you open it.

The playground shows the same dbt action buttons as desktop VS Code. Actions that run dbt, regenerate the manifest, or preview a built model show a warning instead of running a shell command. **Reload manifest** still rereads the bundled file without dbt.

## Comparison with other solutions

Multiple dbt extensions already exist. Here's how dbt-code-intelligence compares:

- _[dbt](https://marketplace.visualstudio.com/items?itemName=dbtLabsInc.dbt) (Official
  extension by dbt Labs)_. dbt-code-intelligence works with dbt Core, and is
  open-source.
- _[Power User for
  dbt](https://marketplace.visualstudio.com/items?itemName=innoverio.vscode-dbt-power-user)_. dbt-code-intelligence
  is less featureful, but much more lightweight. It doesn't contain any feature gate-kept
  by proprietary servers and paid 3rd party subscriptions.
- _[vscode-dbt](https://marketplace.visualstudio.com/items?itemName=bastienboutonnet.vscode-dbt)_. dbt-code-intelligence
  provides a different feature set, not revolving around code snippets.
- _[dbt-formatter](https://marketplace.visualstudio.com/items?itemName=henriblancke.vscode-dbt-formatter)_. dbt-code-intelligence
  does not do formatting.
- _[dbt-shortcuts](https://marketplace.visualstudio.com/items?itemName=foldager.dbt-shortcuts)_. dbt-code-intelligence
  can let you run any dbt command associated to the current model, and can be customized.

## Setup

The extension activates in any workspace containing a `dbt_project.yml`. The sidebar's **Project** view shows whether `target/manifest.json` is loaded, missing, invalid, or unreadable.

Use **Generate manifest** or **Refresh manifest** to run `dbt parse` in the project directory (requires dbt on your terminal's PATH). **Retry load** rereads the file without running dbt. If you use a custom path, make sure dbt writes its manifest there.

If a reload fails, the extension keeps the last good manifest for navigation and completions, but pauses broken-reference diagnostics until it loads a valid manifest again. Hover over the status for the full path and error details.

| Setting            | Default                                     | Description                                                                     |
| ------------------ | ------------------------------------------- | ------------------------------------------------------------------------------- |
| `dbt.manifestPath` | `target/manifest.json`                      | Path to `manifest.json`, relative to the dbt project root.                      |
| `dbt.actions`      | Run model / Run tests / Preview built model | Shell buttons in desktop or server-backed VS Code; `{model}` is the model name. |

Project root detection: `DBT_PROJECT_PATH` (env var or `.env` file) → first workspace folder with a `dbt_project.yml`.

## Preview a built model in the terminal

Click **Preview built model** in the Model Actions panel. Run from the dbt project
root or add `--project-dir` to the command. dbt queries the table or view resolved
by `ref()` for the active target; add `--target` to select a different target.
Unlike `dbt show --select`, this reads the existing relation rather than running
the current model SQL. The model must already be built and cannot be ephemeral.
The row limit caps returned rows, not necessarily warehouse scan cost. If you
override `dbt.actions`, the configured list replaces the default buttons.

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
