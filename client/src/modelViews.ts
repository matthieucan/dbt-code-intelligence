import * as vscode from 'vscode';
import type { BaseLanguageClient } from 'vscode-languageclient';
import type { ManifestStatus } from '../../server/src/manifest';

interface ModelInfo {
  name: string;
  package_name: string;
  description: string;
  config: Record<string, unknown>;
  tests: { name: string; column?: string }[];
  parents: { name: string; type: string; uri: string }[];
  children: { name: string; type: string; uri: string }[];
  columns: { name: string; description: string; tests: string[] }[];
}

interface Node {
  label: string;
  description?: string;
  uri?: string;
  expanded?: boolean;
  children?: Node[];
}

/** A single foldable sidebar section, rendering a slice of the active model's info. */
class SectionProvider implements vscode.TreeDataProvider<Node> {
  private info: ModelInfo | null = null;
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  constructor(private readonly build: (info: ModelInfo) => Node[]) {}

  setInfo(info: ModelInfo | null): void {
    this.info = info;
    this.emitter.fire();
  }

  getChildren(node?: Node): Node[] {
    if (node) return node.children ?? [];
    return this.info ? this.build(this.info) : [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    const item = new vscode.TreeItem(
      node.label,
      node.children?.length
        ? node.expanded
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );
    item.description = node.description;
    if (node.uri)
      item.command = {
        command: 'vscode.open',
        title: 'Open',
        arguments: [vscode.Uri.parse(node.uri)],
      };
    return item;
  }
}

/** Project manifest health and commands, independent of the active editor. */
class ProjectActionsProvider
  implements vscode.TreeDataProvider<vscode.TreeItem>, vscode.Disposable
{
  private status: ManifestStatus | null | undefined;
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  constructor(private readonly browserOnly: boolean) {}

  setStatus(status: ManifestStatus | null): void {
    this.status = status;
    this.refresh();
  }

  refresh(): void {
    this.emitter.fire();
  }

  dispose(): void {
    this.emitter.dispose();
  }
  getTreeItem(item: vscode.TreeItem): vscode.TreeItem {
    return item;
  }

  getChildren(parent?: vscode.TreeItem): vscode.TreeItem[] {
    if (parent) return this.status ? this.recoveryActions(this.status) : [];
    const actions =
      vscode.workspace
        .getConfiguration('dbt')
        .get<{ label: string; command: string }[]>('projectActions') ?? [];
    return [
      this.statusItem(),
      ...(this.browserOnly && this.status === null
        ? [this.action('Reload manifest', 'dbt.retryManifest')]
        : []),
      ...actions.map((a) => {
        const item = new vscode.TreeItem(a.label);
        item.iconPath = new vscode.ThemeIcon('play');
        item.command = { command: 'dbt.runAction', title: a.label, arguments: [a.command] };
        return item;
      }),
    ];
  }

  private statusItem(): vscode.TreeItem {
    const status = this.status;
    if (!status) {
      return new vscode.TreeItem(
        status === null ? 'No dbt project found' : 'Checking dbt manifest…',
      );
    }

    const labels = {
      loaded: 'Manifest loaded',
      missing: 'Manifest missing',
      invalid: 'Manifest invalid',
      unreadable: 'Manifest unreadable',
    };
    const loaded = status.state === 'loaded';
    const item = new vscode.TreeItem(
      labels[status.state],
      loaded ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.Expanded,
    );
    item.id = 'dbt.manifestStatus';
    item.iconPath = new vscode.ThemeIcon(loaded ? 'check' : 'warning');
    const time =
      status.lastLoadedAt !== undefined
        ? new Date(status.lastLoadedAt).toLocaleTimeString(undefined, {
            hour: 'numeric',
            minute: '2-digit',
          })
        : undefined;
    const root = vscode.Uri.joinPath(this.manifestUri(status.projectRoot), '.');
    const rootParts = root.path.replace(/\/$/, '').split('/');
    const manifestParts = this.manifestUri(status.path).path.split('/');
    let shared = 0;
    while (
      shared < rootParts.length &&
      shared < manifestParts.length &&
      rootParts[shared] === manifestParts[shared]
    ) {
      shared++;
    }
    const relativePath =
      '../'.repeat(rootParts.length - shared) + manifestParts.slice(shared).join('/');
    const detail = loaded
      ? `${relativePath} · loaded at ${time}`
      : time
        ? `Using last good manifest from ${time}`
        : 'Code intelligence unavailable';
    item.description = detail;
    item.tooltip = [
      labels[status.state],
      `Project: ${status.projectRoot}`,
      status.path,
      detail,
      status.detail,
    ]
      .filter(Boolean)
      .join('\n');
    return item;
  }

  private manifestUri(value: string): vscode.Uri {
    return this.browserOnly ? vscode.Uri.parse(value) : vscode.Uri.file(value);
  }

  private action(label: string, command: string, ...args: unknown[]): vscode.TreeItem {
    const item = new vscode.TreeItem(label);
    item.command = { command, title: label, arguments: args };
    return item;
  }

  private recoveryActions(status: ManifestStatus): vscode.TreeItem[] {
    if (status.state === 'loaded') {
      const refresh = this.action('Refresh manifest', 'dbt.parseManifest', status.projectRoot);
      return this.browserOnly
        ? [
            refresh,
            this.action('Reload manifest', 'dbt.retryManifest'),
            this.action('Open manifest', 'vscode.open', this.manifestUri(status.path)),
          ]
        : [refresh];
    }

    const retry = this.action('Retry load', 'dbt.retryManifest');
    if (status.state === 'missing') {
      return [this.action('Generate manifest', 'dbt.parseManifest', status.projectRoot), retry];
    }
    const details = this.action('Show details', 'dbt.showManifestDetails');
    return status.state === 'invalid'
      ? [this.action('Open manifest', 'vscode.open', this.manifestUri(status.path)), retry, details]
      : [retry, details];
  }
}

/** Renders the configured dbt actions as clickable buttons for the active model. */
class ActionsProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private model: string | null = null;
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  setInfo(info: ModelInfo | null): void {
    this.model = info?.name ?? null;
    this.refresh();
  }

  refresh(): void {
    this.emitter.fire();
  }

  getTreeItem(item: vscode.TreeItem): vscode.TreeItem {
    return item;
  }

  getChildren(): vscode.TreeItem[] {
    if (!this.model) return [];
    const actions =
      vscode.workspace
        .getConfiguration('dbt')
        .get<{ label: string; command: string }[]>('modelActions') ?? [];
    return actions.map((a) => {
      const item = new vscode.TreeItem(a.label);
      item.iconPath = new vscode.ThemeIcon('play');
      item.command = {
        command: 'dbt.runAction',
        title: a.label,
        arguments: [a.command.replaceAll('{model}', this.model!)],
      };
      return item;
    });
  }
}

/** view id -> how to turn model info into that section's tree. */
const SECTIONS: { id: string; build: (info: ModelInfo) => Node[] }[] = [
  {
    id: 'dbt.model',
    build: (i) => [
      { label: i.name, description: i.package_name },
      ...(i.description ? [{ label: i.description }] : []),
    ],
  },
  {
    id: 'dbt.config',
    build: (i) =>
      Object.entries(i.config)
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => ({
          label: k,
          description: typeof v === 'object' ? JSON.stringify(v) : String(v),
        })),
  },
  {
    id: 'dbt.lineage',
    build: (i) => [
      ...(i.parents.length
        ? [
            {
              label: 'Parents',
              expanded: true,
              children: i.parents.map((p) => ({ label: p.name, description: p.type, uri: p.uri })),
            },
          ]
        : []),
      ...(i.children.length
        ? [
            {
              label: 'Children',
              expanded: true,
              children: i.children.map((c) => ({ label: c.name, description: c.type, uri: c.uri })),
            },
          ]
        : []),
    ],
  },
  {
    id: 'dbt.tests',
    build: (i) => i.tests.map((t) => ({ label: t.name, description: t.column })),
  },
  {
    id: 'dbt.columns',
    build: (i) =>
      i.columns.map((c) => ({
        label: c.name,
        description: c.description,
        children: c.tests.map((t) => ({ label: t })),
      })),
  },
];

/** Owns the sidebar sections; fetches model info once and fans it out to each. */
export class ModelInfoController {
  static readonly focusViewId = 'dbt.model';
  private readonly providers: { setInfo(info: ModelInfo | null): void }[] = [];
  private readonly project: ProjectActionsProvider;

  constructor(
    private readonly client: BaseLanguageClient,
    browserOnly = false,
  ) {
    this.project = new ProjectActionsProvider(browserOnly);
  }

  register(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
      this.project,
      vscode.window.registerTreeDataProvider('dbt.projectActions', this.project),
    );
    const actions = new ActionsProvider();
    this.providers.push(actions);
    context.subscriptions.push(
      vscode.window.registerTreeDataProvider('dbt.actions', actions),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('dbt.projectActions')) this.project.refresh();
        if (event.affectsConfiguration('dbt.modelActions')) actions.refresh();
      }),
    );
    for (const s of SECTIONS) {
      const p = new SectionProvider(s.build);
      this.providers.push(p);
      context.subscriptions.push(vscode.window.registerTreeDataProvider(s.id, p));
    }
  }

  setManifestStatus(status: ManifestStatus | null): void {
    this.project.setStatus(status);
  }

  /** Query the server for the active editor's model and push it to every section. */
  async refresh(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    let info: ModelInfo | null = null;
    // Gate on extension, not languageId: dbt SQL surfaces under many language ids
    // (jinja-sql, sql-bigquery, ...) depending on which extension is installed.
    if (editor && /\.(sql|ya?ml)$/i.test(editor.document.uri.path)) {
      try {
        info = await this.client.sendRequest('dbt/modelInfo', {
          uri: editor.document.uri.toString(),
        });
      } catch {
        // Client not running yet; a later manifestReload/editor change refreshes.
      }
    }
    for (const p of this.providers) p.setInfo(info);
  }
}
