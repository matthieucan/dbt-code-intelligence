import * as path from 'path';
import * as vscode from 'vscode';
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
  TransportKind,
} from 'vscode-languageclient/node';
import { ModelInfoController } from './modelViews';
import type { ManifestStatus } from '../../server/src/manifest';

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
    // Match by path, not languageId: other extensions remap .sql to jinja-sql,
    // snowflake-sql, etc. (mirrors the extension-based gate in modelViews.ts).
    documentSelector: [
      { scheme: 'file', pattern: '**/*.sql' },
      { scheme: 'file', pattern: '**/*.{yml,yaml}' },
    ],
    synchronize: { configurationSection: 'dbt' },
    initializationOptions: {
      manifestPath: vscode.workspace.getConfiguration('dbt').get<string>('manifestPath'),
    },
  };

  client = new LanguageClient('dbt', 'dbt Code Intelligence', serverOptions, clientOptions);
  const controller = new ModelInfoController(client);
  controller.register(context);

  context.subscriptions.push(
    vscode.commands.registerCommand('dbt.showModelInfo', () =>
      vscode.commands.executeCommand(`${ModelInfoController.focusViewId}.focus`),
    ),
    vscode.commands.registerCommand('dbt.runAction', (command: string) => {
      const terminal =
        vscode.window.terminals.find((t) => t.name === 'dbt') ??
        vscode.window.createTerminal('dbt');
      terminal.show();
      terminal.sendText(command);
    }),
    vscode.commands.registerCommand('dbt.retryManifest', () =>
      client.sendRequest('dbt/reloadManifest'),
    ),
    vscode.commands.registerCommand('dbt.showManifestDetails', () => client.outputChannel.show()),
    vscode.commands.registerCommand('dbt.parseManifest', (projectRoot: string) => {
      if (!vscode.workspace.isTrusted) {
        return vscode.window.showWarningMessage(
          'Trust this workspace before running dbt commands.',
        );
      }
      const terminal = vscode.window.createTerminal({ name: 'dbt parse', cwd: projectRoot });
      terminal.show();
      terminal.sendText('dbt parse');
    }),
    vscode.window.onDidChangeActiveTextEditor(() => controller.refresh()),
  );

  client.start().then(async () => {
    context.subscriptions.push(
      client.onNotification('dbt/manifestReloaded', (status: ManifestStatus) => {
        controller.setManifestStatus(status);
        controller.refresh();
      }),
    );
    controller.setManifestStatus(
      await client.sendRequest<ManifestStatus | null>('dbt/manifestStatus'),
    );
    controller.refresh();
  });
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}
