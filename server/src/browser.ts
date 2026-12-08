/// <reference lib="webworker" />
import {
  BrowserMessageReader,
  BrowserMessageWriter,
  createConnection,
} from 'vscode-languageserver/browser';
import { capabilities, registerLanguageFeatures } from './languageServer';
import { Index, ManifestStatus, ManifestUpdate, parseManifest } from './manifest';

const worker = self as DedicatedWorkerGlobalScope;
const connection = createConnection(
  new BrowserMessageReader(worker),
  new BrowserMessageWriter(worker),
);
const publishManifest = registerLanguageFeatures(connection);
let index: Index | undefined;
let status: ManifestStatus | null = null;

connection.onInitialize(() => ({ capabilities }));
connection.onRequest('dbt/setManifest', (update?: ManifestUpdate | null) => {
  if (!update) {
    status = null;
    index = undefined;
    publishManifest(status, index);
    return;
  }

  const { projectRoot, path } = update;
  if (status?.projectRoot !== projectRoot) {
    status = null;
    index = undefined;
  }
  const previous = { projectRoot, path, lastLoadedAt: status?.lastLoadedAt };
  if ('raw' in update) {
    try {
      index = Index.build(parseManifest(update.raw), projectRoot, update.projectName);
      status = { projectRoot, path, state: 'loaded', lastLoadedAt: Date.now() };
    } catch (error) {
      status = { ...previous, state: 'invalid', detail: (error as Error).message };
    }
  } else {
    status = { ...previous, state: update.state, detail: update.detail };
  }
  publishManifest(status, index);
});
connection.listen();
