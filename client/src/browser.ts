/// <reference lib="webworker" />
import * as vscode from 'vscode';
import { LanguageClient } from 'vscode-languageclient/browser';
import { parse as parseYaml } from 'yaml';
import { MANIFEST_DEBOUNCE_MS } from '../../server/src/manifest';
import type { ManifestStatus, ManifestUpdate } from '../../server/src/manifest';
import { ModelInfoController } from './modelViews';

const PROJECT_FILE = 'dbt_project.yml';
const decoder = new TextDecoder();
const workerScope: WorkerGlobalScope = self;

interface BrowserSession {
  client: LanguageClient;
  worker: Worker;
  workerUrl?: string;
  manifest?: ManifestLoader;
}

let session: BrowserSession | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const serverUri = vscode.Uri.joinPath(context.extensionUri, 'dist', 'server-web.js');
  let workerUrl: string | undefined;
  if (serverUri.scheme !== 'http' && serverUri.scheme !== 'https') {
    const bytes = await vscode.workspace.fs.readFile(serverUri);
    const script =
      bytes.buffer instanceof ArrayBuffer
        ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        : new Uint8Array(bytes);
    // Keep this URL alive for hosts that bootstrap nested workers by importing it asynchronously.
    workerUrl = URL.createObjectURL(new Blob([script], { type: 'application/javascript' }));
  }
  let worker: Worker | undefined;
  let running: BrowserSession | undefined;
  try {
    worker = new Worker(workerUrl ?? serverUri.toString(), { name: 'dbt-language-server' });
    const client = new LanguageClient(
      'dbt',
      'dbt Code Intelligence',
      { documentSelector: [{ pattern: '**/*.sql' }, { pattern: '**/*.{yml,yaml}' }] },
      worker,
    );
    running = session = { client, worker, workerUrl };
    const controller = new ModelInfoController(client, true);
    controller.register(context);
    const warnShellUnavailable = () =>
      vscode.window.showWarningMessage(
        'dbt shell commands cannot run in the browser-only extension host. Use desktop VS Code or a server-backed workspace to run them.',
      );
    context.subscriptions.push(
      client.onNotification('dbt/manifestReloaded', (status?: ManifestStatus | null) => {
        controller.setManifestStatus(status ?? null);
        void controller.refresh();
      }),
      vscode.commands.registerCommand('dbt.showModelInfo', () =>
        vscode.commands.executeCommand(`${ModelInfoController.focusViewId}.focus`),
      ),
      vscode.commands.registerCommand('dbt.runAction', warnShellUnavailable),
      vscode.commands.registerCommand('dbt.parseManifest', warnShellUnavailable),
      vscode.commands.registerCommand('dbt.showManifestDetails', () => client.outputChannel.show()),
      vscode.window.onDidChangeActiveTextEditor(() => controller.refresh()),
    );
    await client.start();
    if (session !== running) return;
    const manifest = new ManifestLoader(client);
    running.manifest = manifest;
    context.subscriptions.push(
      manifest,
      vscode.commands.registerCommand('dbt.retryManifest', () => manifest.reload()),
    );
    await manifest.reload();
  } catch (error) {
    if (running) {
      if (session === running) await deactivate();
    } else {
      worker?.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    }
    throw error;
  }
}

export async function deactivate(): Promise<void> {
  const running = session;
  session = undefined;
  if (!running) return;
  running.manifest?.dispose();
  try {
    if (running.client.needsStop()) await running.client.stop();
  } finally {
    running.worker.terminate();
    if (running.workerUrl) URL.revokeObjectURL(running.workerUrl);
  }
}

class ManifestLoader implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[];
  private projectWatchers: vscode.FileSystemWatcher[] = [];
  private manifestWatchers: vscode.FileSystemWatcher[] = [];
  private watchedManifest?: string;
  private debounce?: number;
  private revision = 0;
  private disposed = false;

  constructor(private readonly client: LanguageClient) {
    this.watchProjectFiles();
    this.subscriptions = [
      vscode.workspace.onDidChangeWorkspaceFolders(() => {
        this.watchProjectFiles();
        this.scheduleReload();
      }),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('dbt.manifestPath')) this.scheduleReload();
      }),
    ];
  }

  async reload(): Promise<void> {
    if (this.disposed) return;
    workerScope.clearTimeout(this.debounce);
    const revision = ++this.revision;
    const root = await this.findProjectRoot();
    if (revision !== this.revision) return;
    if (!root) {
      this.watchManifest();
      await this.client.sendRequest('dbt/setManifest', null);
      return;
    }

    const configuredPath = vscode.workspace
      .getConfiguration('dbt', root)
      .get<string>('manifestPath');
    const path = vscode.Uri.joinPath(root, configuredPath ?? 'target/manifest.json');
    this.watchManifest(path, root);
    const payload = await this.readManifest(root, path);
    if (revision === this.revision) await this.client.sendRequest('dbt/setManifest', payload);
  }

  private async findProjectRoot(): Promise<vscode.Uri | undefined> {
    for (const { uri } of vscode.workspace.workspaceFolders ?? []) {
      try {
        const stat = await vscode.workspace.fs.stat(vscode.Uri.joinPath(uri, PROJECT_FILE));
        if (stat.type & vscode.FileType.File) return uri;
      } catch {
        // Missing or inaccessible from this filesystem provider; try the next workspace folder.
      }
    }
  }

  private async readManifest(root: vscode.Uri, path: vscode.Uri): Promise<ManifestUpdate> {
    const location = { projectRoot: root.toString(), path: path.toString() };
    let raw: string;
    try {
      raw = decoder.decode(await vscode.workspace.fs.readFile(path));
    } catch (error) {
      return {
        ...location,
        state:
          error instanceof vscode.FileSystemError && error.code === 'FileNotFound'
            ? 'missing'
            : 'unreadable',
        detail: error instanceof Error ? error.message : String(error),
      };
    }
    let projectName = '';
    try {
      const config = parseYaml(
        decoder.decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root, PROJECT_FILE))),
      ) as { name?: unknown } | null;
      if (typeof config?.name === 'string') projectName = config.name;
    } catch {
      // Match desktop behavior: an unreadable project name does not prevent manifest loading.
    }
    return { ...location, projectName, raw };
  }

  private scheduleReload(): void {
    if (this.disposed) return;
    workerScope.clearTimeout(this.debounce);
    this.debounce = workerScope.setTimeout(() => {
      void this.reload().catch((error: unknown) => {
        if (!this.disposed) this.client.error('Unable to reload the dbt manifest.', error, false);
      });
    }, MANIFEST_DEBOUNCE_MS);
  }

  private watchProjectFiles(): void {
    for (const watcher of this.projectWatchers) watcher.dispose();
    this.projectWatchers = (vscode.workspace.workspaceFolders ?? []).map(({ uri }) =>
      this.watchPath(vscode.Uri.joinPath(uri, PROJECT_FILE)),
    );
  }

  private watchManifest(path?: vscode.Uri, root?: vscode.Uri): void {
    if (path?.toString() === this.watchedManifest) return;
    this.watchedManifest = path?.toString();
    for (const watcher of this.manifestWatchers) watcher.dispose();
    this.manifestWatchers = [];
    if (!path || !root) return;
    this.manifestWatchers.push(this.watchPath(path));
    // Folder create/delete events may not include an event for the artifact itself.
    const rootPrefix = root.path.replace(/\/$/, '') + '/';
    for (
      let parent = vscode.Uri.joinPath(path, '..');
      parent.path.startsWith(rootPrefix) && parent.path.length > rootPrefix.length;
      parent = vscode.Uri.joinPath(parent, '..')
    ) {
      this.manifestWatchers.push(this.watchPath(parent, true));
    }
  }

  private watchPath(uri: vscode.Uri, ignoreChanges = false): vscode.FileSystemWatcher {
    const parent = vscode.Uri.joinPath(uri, '..');
    const name = uri.path.slice(uri.path.lastIndexOf('/') + 1);
    const hasGlobCharacters = /[[\]?*{}]/.test(name);
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(parent, hasGlobCharacters ? '*' : name),
      false,
      ignoreChanges,
    );
    const changed = (event: vscode.Uri) => {
      if (
        event.scheme === uri.scheme &&
        event.authority === uri.authority &&
        (!hasGlobCharacters || event.path === uri.path)
      ) {
        this.scheduleReload();
      }
    };
    watcher.onDidCreate(changed);
    watcher.onDidChange(changed);
    watcher.onDidDelete(changed);
    return watcher;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.revision++;
    workerScope.clearTimeout(this.debounce);
    for (const watcher of this.projectWatchers) watcher.dispose();
    for (const watcher of this.manifestWatchers) watcher.dispose();
    for (const subscription of this.subscriptions) subscription.dispose();
  }
}
