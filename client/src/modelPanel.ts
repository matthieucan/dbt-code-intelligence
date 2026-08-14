import * as fs from 'fs';
import * as vscode from 'vscode';
import { LanguageClient } from 'vscode-languageclient/node';

/** Webview view shown in the bottom Panel area (beside Terminal/Output). */
export class ModelInfoViewProvider implements vscode.WebviewViewProvider {
  static readonly viewId = 'dbt.modelInfo';
  private view?: vscode.WebviewView;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly client: LanguageClient,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = renderHtml(this.context, view.webview);
    view.webview.onDidReceiveMessage((msg) => {
      if (msg?.command === 'open' && msg.uri)
        vscode.commands.executeCommand('vscode.open', vscode.Uri.parse(msg.uri));
    });
    view.onDidChangeVisibility(() => view.visible && this.refresh());
    this.refresh();
  }

  /** Query the server for the active editor's model and post it to the view. */
  async refresh(): Promise<void> {
    if (!this.view) return;
    const editor = vscode.window.activeTextEditor;
    if (!editor || !['sql', 'yaml'].includes(editor.document.languageId)) {
      this.view.webview.postMessage({ info: null });
      return;
    }
    try {
      const info = await this.client.sendRequest('dbt/modelInfo', {
        uri: editor.document.uri.toString(),
      });
      this.view.webview.postMessage({ info });
    } catch {
      // Client not running yet; a later manifestReload/editor change refreshes.
      this.view.webview.postMessage({ info: null });
    }
  }
}

function renderHtml(context: vscode.ExtensionContext, webview: vscode.Webview): string {
  const htmlPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'panel.html');
  return fs.readFileSync(htmlPath.fsPath, 'utf8').replace(/\$\{cspSource\}/g, webview.cspSource);
}
