# Development

```bash
npm install
npm run compile   # type-check
npm run bundle    # esbuild -> dist/
npm test          # vitest
npm run package   # -> .vsix
```

Press **F5** to launch an Extension Development Host. It opens the bundled sample project (`examples/jaffle`, which ships a pre-compiled `target/manifest.json`) so you can try every feature immediately: open `models/marts/customers.sql` and type `{{ ref(`, hover a `source()`, open the **dbt** tab in the bottom panel, etc. The server logs project/manifest status to the **dbt Code Intelligence** output channel (View → Output).

Architecture: a thin client (`client/`) hosts the webview and active-editor wiring; an LSP server (`server/`) owns the manifest index and all intelligence, making it portable to other editors.

If you're working outside VS Code, use this to test:

```bash
npm run bundle
code --new-window --extensionDevelopmentPath="$PWD" examples/jaffle
```

## Releasing

Releases are automated by [`.github/workflows/release.yml`](.github/workflows/release.yml), triggered on pushing a `v*` tag.

1. Bump `version` in `package.json` (this is the source of truth for the packaged `.vsix`).
2. Commit it: `git commit -am "Release v0.2.0"`.
3. Tag and push: `git tag v0.2.0 && git push origin master --tags`.

The workflow then:

- Fails the release if the tag doesn't match `package.json` (keeps the two from drifting).
- Runs `vsce package` to build the `.vsix`.
- Creates a GitHub Release for the tag with auto-generated release notes and the `.vsix` attached.
- Publishes to [Open VSX](https://open-vsx.org) via [`HaaLeo/publish-vscode-extension`](https://github.com/HaaLeo/publish-vscode-extension#readme).

Publishing requires an `OVSX_PAT` repo secret — an [Open VSX access token](https://github.com/eclipse/openvsx/wiki/Publishing-Extensions#3-create-an-access-token).
