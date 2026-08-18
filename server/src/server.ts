import {
  createConnection,
  InitializeParams,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { fileURLToPath } from 'url';
import { findProjectRoot, Index, ManifestWatcher } from './manifest';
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
let manifestWasPresent = true;

connection.onInitialize((params: InitializeParams) => {
  const folders = (params.workspaceFolders ?? []).map((f) => fileURLToPath(f.uri));
  if (folders.length === 0 && params.rootUri) folders.push(fileURLToPath(params.rootUri));
  const manifestPath = params.initializationOptions?.manifestPath ?? 'target/manifest.json';

  const projectRoot = findProjectRoot(folders);
  if (projectRoot) {
    connection.console.info(`dbt: project root ${projectRoot}, manifest ${manifestPath}`);
    watcher = new ManifestWatcher(projectRoot, manifestPath, (idx) => {
      index = idx;
      onManifestReload();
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

function onManifestReload(): void {
  // Missing-manifest workspace warning (once per absence transition).
  const present = watcher?.hasManifest() ?? false;
  if (!present && manifestWasPresent) {
    connection.window.showWarningMessage(
      'dbt: manifest.json not found. Run `dbt compile` to enable code intelligence.',
    );
  }
  manifestWasPresent = present;
  connection.console.info(
    `dbt: manifest ${present ? 'loaded' : 'absent'} — ${index?.allModels().length ?? 0} models, ${
      index?.allSources().length ?? 0
    } sources, ${index?.allMacros().length ?? 0} macros.`,
  );
  // Re-run diagnostics for all open documents.
  for (const doc of documents.all()) refreshDiagnostics(doc);
  connection.sendNotification('dbt/manifestReloaded');
}

function refreshDiagnostics(doc: TextDocument): void {
  const diagnostics = index ? computeDiagnostics(index, doc) : [];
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
