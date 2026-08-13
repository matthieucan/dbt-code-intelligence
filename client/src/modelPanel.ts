import * as fs from 'fs';
import * as vscode from 'vscode';
import { LanguageClient } from 'vscode-languageclient/node';

/** Singleton webview showing dbt model info for the active editor. */
export class ModelPanel {
  private static instance: ModelPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly client: LanguageClient,
  ) {
    this.panel = vscode.window.createWebviewPanel('dbtModelInfo', 'dbt Model Info', vscode.ViewColumn.Beside, {
      enableScripts: true,
    });
    this.panel.webview.html = renderHtml(this.context, this.panel.webview);
    this.panel.webview.onDidReceiveMessage(
      (msg) => {
        if (msg?.command === 'open' && msg.uri) vscode.commands.executeCommand('vscode.open', vscode.Uri.parse(msg.uri));
      },
      undefined,
      this.disposables,
    );
    this.panel.onDidDispose(() => this.dispose(), undefined, this.disposables);
  }

  static createOrShow(context: vscode.ExtensionContext, client: LanguageClient): ModelPanel {
    if (ModelPanel.instance) {
      ModelPanel.instance.panel.reveal(vscode.ViewColumn.Beside);
    } else {
      ModelPanel.instance = new ModelPanel(context, client);
    }
    ModelPanel.instance.refresh();
    return ModelPanel.instance;
  }

  static get current(): ModelPanel | undefined {
    return ModelPanel.instance;
  }

  /** Query the server for the active editor's model and post it to the webview. */
  async refresh(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    const langs = ['sql', 'yaml'];
    if (!editor || !langs.includes(editor.document.languageId)) {
      this.panel.webview.postMessage({ info: null });
      return;
    }
    const info = await this.client.sendRequest('dbt/modelInfo', { uri: editor.document.uri.toString() });
    this.panel.webview.postMessage({ info });
  }

  private dispose(): void {
    ModelPanel.instance = undefined;
    this.panel.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}

function renderHtml(context: vscode.ExtensionContext, webview: vscode.Webview): string {
  const htmlPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'panel.html');
  return fs.readFileSync(htmlPath.fsPath, 'utf8').replace(/\$\{cspSource\}/g, webview.cspSource);
}
