import { createConnection, InitializeParams, ProposedFeatures } from 'vscode-languageserver/node';
import { fileURLToPath } from 'url';
import { capabilities, registerLanguageFeatures } from './languageServer';
import { findProjectRoot, ManifestWatcher } from './manifestNode';

const connection = createConnection(ProposedFeatures.all);
const publishManifest = registerLanguageFeatures(connection);
let watcher: ManifestWatcher | undefined;

connection.onInitialize((params: InitializeParams) => {
  const folders = (params.workspaceFolders ?? [])
    .map((folder) => folder.uri)
    .filter((uri) => uri.startsWith('file:'))
    .map((uri) => fileURLToPath(uri));
  if (folders.length === 0 && params.rootUri?.startsWith('file:')) {
    folders.push(fileURLToPath(params.rootUri));
  }
  const manifestPath = params.initializationOptions?.manifestPath ?? 'target/manifest.json';

  const projectRoot = findProjectRoot(folders);
  if (projectRoot) {
    connection.console.info(`dbt: project root ${projectRoot}, manifest ${manifestPath}`);
    watcher = new ManifestWatcher(projectRoot, manifestPath, publishManifest);
  } else {
    connection.console.warn(
      `dbt: no dbt_project.yml found in workspace folders [${
        folders.join(', ') || 'none'
      }]; intelligence disabled.`,
    );
  }

  return { capabilities };
});

connection.onInitialized(() => watcher?.start());

connection.onShutdown(() => watcher?.dispose());
connection.onRequest('dbt/reloadManifest', () => watcher?.reload());

connection.listen();
