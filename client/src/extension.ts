import * as path from 'path';
import * as vscode from 'vscode';
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
  TransportKind,
} from 'vscode-languageclient/node';
import { ModelInfoViewProvider } from './modelPanel';

let client: LanguageClient;

export function activate(context: vscode.ExtensionContext) {
  const serverModule = context.asAbsolutePath(path.join('dist', 'server.js'));

  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: {
      module: serverModule,
      transport: TransportKind.ipc,
      options: { execArgv: ['--nolazy', '--inspect=6009'] },
    },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [
      { scheme: 'file', language: 'sql' },
      { scheme: 'file', language: 'yaml' },
    ],
    synchronize: { configurationSection: 'dbt' },
    initializationOptions: {
      manifestPath: vscode.workspace.getConfiguration('dbt').get<string>('manifestPath'),
    },
  };

  client = new LanguageClient('dbt', 'dbt Code Intelligence', serverOptions, clientOptions);
  const provider = new ModelInfoViewProvider(context, client);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ModelInfoViewProvider.viewId, provider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('dbt.showModelInfo', () =>
      vscode.commands.executeCommand('dbt.modelInfo.focus'),
    ),
    vscode.window.onDidChangeActiveTextEditor(() => provider.refresh()),
  );

  client.start().then(() => {
    client.onNotification('dbt/manifestReloaded', () => provider.refresh());
  });
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}
