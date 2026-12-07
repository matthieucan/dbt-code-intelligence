import {
  createConnection,
  InitializeParams,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { fileURLToPath } from 'url';
import { findProjectRoot, Index, ManifestStatus, ManifestWatcher } from './manifest';
import { provideCompletions } from './completions';
import { closerNeedingSpace } from './parse';
import { provideDefinition } from './definition';
import { provideHover } from './hover';
import { computeDiagnostics } from './diagnostics';
import { computeSymbols } from './symbols';
import { getModelInfo } from './modelInfo';

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

let index: Index | undefined;
let watcher: ManifestWatcher | undefined;
let manifestStatus: ManifestStatus | null = null;

connection.onInitialize((params: InitializeParams) => {
  const folders = (params.workspaceFolders ?? []).map((f) => fileURLToPath(f.uri));
  if (folders.length === 0 && params.rootUri) folders.push(fileURLToPath(params.rootUri));
  const manifestPath = params.initializationOptions?.manifestPath ?? 'target/manifest.json';

  const projectRoot = findProjectRoot(folders);
  if (projectRoot) {
    connection.console.info(`dbt: project root ${projectRoot}, manifest ${manifestPath}`);
    watcher = new ManifestWatcher(projectRoot, manifestPath, (status, idx) => {
      manifestStatus = status;
      index = idx;
      onManifestReload(status);
    });
  } else {
    connection.console.warn(
      `dbt: no dbt_project.yml found in workspace folders [${
        folders.join(', ') || 'none'
      }]; intelligence disabled.`,
    );
  }

  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      completionProvider: { triggerCharacters: ['(', "'", '"', '{'] },
      definitionProvider: true,
      hoverProvider: true,
      documentSymbolProvider: true,
    },
  };
});

connection.onInitialized(() => watcher?.start());

connection.onShutdown(() => watcher?.dispose());
connection.onRequest('dbt/manifestStatus', () => manifestStatus);
connection.onRequest('dbt/reloadManifest', () => watcher?.reload());

function onManifestReload(status: ManifestStatus): void {
  connection.console.info(
    `dbt: manifest ${status.state}: ${status.path}${status.detail ? ` — ${status.detail}` : ''}`,
  );
  for (const doc of documents.all()) refreshDiagnostics(doc);
  connection.sendNotification('dbt/manifestReloaded', status);
}

function refreshDiagnostics(doc: TextDocument): void {
  const diagnostics =
    index && manifestStatus?.state === 'loaded' ? computeDiagnostics(index, doc) : [];
  connection.sendDiagnostics({ uri: doc.uri, diagnostics });
}

documents.onDidOpen((e) => refreshDiagnostics(e.document));
documents.onDidSave((e) => refreshDiagnostics(e.document));
documents.onDidClose((e) => connection.sendDiagnostics({ uri: e.document.uri, diagnostics: [] }));

connection.onCompletion((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc || !index) return [];
  const text = doc.getText();
  const offset = doc.offsetAt(params.position);
  const items = provideCompletions(index, text, offset);
  // Bracket auto-close glues the closing `}}`/`%}` to the call (`{{ ref('x')}}`);
  // when we complete inside such an expression, also restore the missing space.
  const closer = items.length ? closerNeedingSpace(text, offset) : undefined;
  if (closer !== undefined) {
    const pos = doc.positionAt(closer);
    const spaceEdit = { range: { start: pos, end: pos }, newText: ' ' };
    for (const it of items) it.additionalTextEdits = [spaceEdit];
  }
  return items;
});

connection.onDefinition((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc || !index) return null;
  return provideDefinition(index, doc.getText(), doc.offsetAt(params.position));
});

connection.onHover((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc || !index) return null;
  return provideHover(index, doc.getText(), doc.offsetAt(params.position));
});

connection.onDocumentSymbol((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc) return [];
  return computeSymbols(doc);
});

connection.onRequest('dbt/modelInfo', (params: { uri: string }) => {
  if (!index) return null;
  return getModelInfo(index, params.uri);
});

documents.listen(connection);
connection.listen();
