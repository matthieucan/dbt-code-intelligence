# Development

```bash
npm install
npm run compile   # type-check
npm run bundle    # esbuild -> dist/
npm test          # vitest
npm run package   # -> .vsix
```

Press **F5** to launch an Extension Development Host. It opens the bundled Jaffle Shop project (`examples/jaffle`), which ships a `target/manifest.json` so you can try the static features without dbt. Open `models/marts/fct_orders.sql` and explore the order-to-revenue lineage. The server logs project/manifest status to the **dbt Code Intelligence** output channel (View → Output).

Architecture: the VS Code client (`client/`) owns the dbt sidebar and active-editor wiring; the LSP server (`server/`) owns the manifest index and language features. Desktop and browser use the same language features over Node IPC and a Web Worker respectively.

If you're working outside VS Code, use this to test:

```bash
npm run bundle
code --new-window --extensionDevelopmentPath="$PWD" examples/jaffle
```

## Browser playground

Build and serve the playground (Node.js 22.12 or later):

```bash
npm ci
npm ci --prefix demo
npm run demo:build
npm run demo:serve
```

Open `http://127.0.0.1:4173`. The demo starts on `models/marts/fct_orders.sql` with the dbt sidebar open. Trigger suggestions inside `ref()`, hover over `stg_orders`, or follow a downstream model like `daily_revenue` in **Lineage**. Open a staging model to try source navigation.

## Run the Jaffle example

With [uv](https://docs.astral.sh/uv/) installed, run:

```bash
cd examples/jaffle
uv run --locked dbt build
uv run --locked dbt show --inline "select * from {{ ref('daily_revenue') }}" --limit 20
```

The local profile uses DuckDB and five CSV seeds; no warehouse account or
credentials are needed. Build artifacts go to `target/runtime/` without replacing
the bundled manifest. To use the generated manifest in the extension, set
`dbt.manifestPath` to `target/runtime/manifest.json` in the example workspace.

See [the examples README](examples/README.md#jaffle-shop) to regenerate the
bundled manifest after editing Jaffle Shop. Building the demo site doesn't
require dbt.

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
