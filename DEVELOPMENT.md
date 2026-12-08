# Development

```bash
npm install
npm run compile   # type-check
npm run bundle    # esbuild -> dist/
npm test          # vitest
npm run package   # -> .vsix
```

To try the extension in VS Code, install [uv](https://docs.astral.sh/uv/) and
run `npm run demo:manifest` from the repository root before pressing **F5**.
The Extension Development Host opens `examples/jaffle`. Open
`models/marts/fct_orders.sql` and explore the order-to-revenue lineage. The
server logs project/manifest status to **dbt Code Intelligence** (View → Output).

Architecture: the VS Code client (`client/`) owns the dbt sidebar and active-editor wiring; the LSP server (`server/`) owns the manifest index and language features. Desktop and browser use the same language features over Node IPC and a Web Worker respectively.

The manifest index also maps model and source URIs to sidebar entries, so switching editors does not scan the manifest.

If you're working outside VS Code, use this to test:

```bash
npm run demo:manifest
npm run bundle
code --new-window --extensionDevelopmentPath="$PWD" examples/jaffle
```

## Browser playground

Build and serve the playground (Node.js 22.12 or later and
[uv](https://docs.astral.sh/uv/)):

```bash
npm install
npm --prefix demo install
npm run demo:build
npm run demo:serve
```

`npm run demo:build` uses uv to install the locked dbt environment and runs
`dbt parse` before bundling the site. No separate dbt install or warehouse is
needed. Visitors to the published playground don't need uv or dbt.

Open `http://127.0.0.1:4173`. The demo starts on `models/marts/fct_orders.sql` with the dbt sidebar open. Trigger suggestions inside `ref()`, hover over `stg_orders`, or follow a downstream model like `daily_revenue` in **Lineage**. Open a staging model to try source navigation.

## Run the Jaffle example

With [uv](https://docs.astral.sh/uv/) installed, run:

```bash
cd examples/jaffle
uv run --locked dbt build
uv run --locked dbt show --inline "select * from {{ ref('daily_revenue') }}" --limit 20
```

The local profile uses DuckDB and five CSV seeds; no warehouse account or
credentials are needed. Build artifacts go to `target/runtime/`, separate from
the demo manifest in `target/`. To use the build's manifest in the extension,
set `dbt.manifestPath` to `target/runtime/manifest.json` in the example workspace.

To try **Preview built model** from the sidebar, launch a fresh VS Code window
from the repository root with the example's `dbt` on its `PATH`:

```bash
uv run --project examples/jaffle --locked code --transient --new-window --extensionDevelopmentPath="$PWD" examples/jaffle
```

## Generated dbt projects

See [the examples README](examples/README.md) for compatibility tests and local
performance QA with generated dbt projects.

## Releasing

Releases are automated by [`.github/workflows/release.yml`](.github/workflows/release.yml), triggered on pushing a `v*` tag.

Create a release branch from `master`; do not commit directly to `master`.

1. Run `npm version 0.2.0 --no-git-tag-version` (substitute the target version). This updates `package.json` and `package-lock.json` without committing or tagging. `package.json` is the source of truth for the packaged `.vsix`.
2. Review and commit `package.json` and `package-lock.json` on the release branch. Push the branch and open a PR targeting `master`.
3. After the PR merges, tag the merged release commit on `master` and push only the tag: `git tag v0.2.0 <merged-release-commit-sha> && git push origin v0.2.0`.

The workflow then:

- Fails the release if the tag doesn't match `package.json` (keeps the two from drifting).
- Runs `vsce package` to build the `.vsix`.
- Creates a GitHub Release for the tag with auto-generated release notes and the `.vsix` attached.
- Publishes to [Open VSX](https://open-vsx.org) via [`HaaLeo/publish-vscode-extension`](https://github.com/HaaLeo/publish-vscode-extension#readme).

Publishing requires an `OVSX_PAT` repo secret — an [Open VSX access token](https://github.com/eclipse/openvsx/wiki/Publishing-Extensions#3-create-an-access-token).
