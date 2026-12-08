import {
  Connection,
  ServerCapabilities,
  TextDocuments,
  TextDocumentSyncKind,
} from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { provideCompletions } from './completions';
import { provideDefinition } from './definition';
import { computeDiagnostics } from './diagnostics';
import { provideHover } from './hover';
import { Index, ManifestStatus } from './manifest';
import { getModelInfo } from './modelInfo';
import { closerNeedingSpace } from './parse';
import { computeSymbols } from './symbols';

export const capabilities: ServerCapabilities = {
  textDocumentSync: TextDocumentSyncKind.Incremental,
  completionProvider: { triggerCharacters: ['(', "'", '"', '{'] },
  definitionProvider: true,
  hoverProvider: true,
  documentSymbolProvider: true,
};

/** Attach the same features to the desktop IPC connection and the browser worker. */
export function registerLanguageFeatures(connection: Connection) {
  const documents = new TextDocuments(TextDocument);
  let index: Index | undefined;
  let manifestStatus: ManifestStatus | null = null;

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
  connection.onRequest('dbt/manifestStatus', () => manifestStatus);
  documents.listen(connection);

  return (status: ManifestStatus | null, nextIndex: Index | undefined): void => {
    manifestStatus = status;
    index = nextIndex;
    if (status) {
      connection.console.info(
        `dbt: manifest ${status.state}: ${status.path}${status.detail ? ` — ${status.detail}` : ''}`,
      );
    }
    for (const doc of documents.all()) refreshDiagnostics(doc);
    connection.sendNotification('dbt/manifestReloaded', status);
  };
}
