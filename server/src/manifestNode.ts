/* Node filesystem adapter for the dbt manifest. */
import * as fs from 'fs';
import * as path from 'path';
import { URI } from 'vscode-uri';
import { parse as parseYaml } from 'yaml';
import { Index, MANIFEST_DEBOUNCE_MS, ManifestStatus, parseManifest } from './manifest';

/**
 * Locate the dbt project root. First match wins:
 *   1. DBT_PROJECT_PATH (process env, or a .env file in a workspace folder)
 *   2. first workspace folder containing dbt_project.yml
 */
export function findProjectRoot(workspaceFolders: string[]): string | undefined {
  const isProject = (dir: string) => fs.existsSync(path.join(dir, 'dbt_project.yml'));

  const envCandidates = [
    process.env.DBT_PROJECT_PATH,
    ...workspaceFolders.map(readDotEnvProjectPath),
  ];
  for (const candidate of envCandidates) {
    if (candidate && isProject(candidate)) return candidate;
  }

  return workspaceFolders.find(isProject);
}

function readDotEnvProjectPath(folder: string): string | undefined {
  try {
    const raw = fs.readFileSync(path.join(folder, '.env'), 'utf8');
    const line = raw.split(/\r?\n/).find((l) => l.trimStart().startsWith('DBT_PROJECT_PATH='));
    return line
      ?.slice(line.indexOf('=') + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
  } catch {
    return undefined;
  }
}

/** Read the `name` field from dbt_project.yml. Returns '' if unreadable. */
export function readProjectName(projectRoot: string): string {
  try {
    const raw = fs.readFileSync(path.join(projectRoot, 'dbt_project.yml'), 'utf8');
    return (parseYaml(raw) as { name?: string })?.name ?? '';
  } catch {
    return '';
  }
}

/**
 * Watches manifest.json, rebuilds the index on change, and fires onReload.
 * Handles cold start: if target/ is missing it is created and watched until
 * manifest.json appears.
 */
export class ManifestWatcher {
  private index?: Index;
  private lastLoadedAt?: number;
  private readonly manifestPath: string;
  private readonly manifestName: string;
  private readonly watchDir: string;
  private watcher?: fs.FSWatcher;
  private debounce?: NodeJS.Timeout;

  constructor(
    private readonly projectRoot: string,
    manifestRelPath: string,
    private readonly onReload: (status: ManifestStatus, index: Index | undefined) => void,
  ) {
    this.manifestPath = path.join(projectRoot, manifestRelPath);
    this.manifestName = path.basename(this.manifestPath);
    this.watchDir = path.dirname(this.manifestPath);
  }

  start(): void {
    this.reload();
  }

  private watch(): void {
    if (this.watcher) return;
    try {
      if (!fs.existsSync(this.watchDir)) fs.mkdirSync(this.watchDir, { recursive: true });
      this.watcher = fs.watch(this.watchDir, (_event, filename) => {
        if (!filename || filename === this.manifestName) this.scheduleReload();
      });
      this.watcher.on('error', () => this.closeWatcher());
    } catch {
      // Manual reload is still available when watching is unsupported.
    }
  }

  private scheduleReload(): void {
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.reload(), MANIFEST_DEBOUNCE_MS);
  }

  reload(): void {
    clearTimeout(this.debounce);
    this.watch();
    let raw: string;
    try {
      raw = fs.readFileSync(this.manifestPath, 'utf8');
    } catch (error) {
      const { code, message } = error as NodeJS.ErrnoException;
      this.report(code === 'ENOENT' ? 'missing' : 'unreadable', message);
      return;
    }

    try {
      this.index = Index.build(
        parseManifest(raw),
        URI.file(this.projectRoot).toString(),
        readProjectName(this.projectRoot),
      );
      this.lastLoadedAt = Date.now();
    } catch (error) {
      this.report('invalid', (error as Error).message);
      return;
    }
    this.report('loaded');
  }

  private report(state: ManifestStatus['state'], detail?: string): void {
    this.onReload(
      {
        state,
        projectRoot: this.projectRoot,
        path: this.manifestPath,
        lastLoadedAt: this.lastLoadedAt,
        detail,
      },
      this.index,
    );
  }

  dispose(): void {
    clearTimeout(this.debounce);
    this.closeWatcher();
  }

  private closeWatcher(): void {
    this.watcher?.close();
    this.watcher = undefined;
  }
}
