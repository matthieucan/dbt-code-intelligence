/* eslint-disable @typescript-eslint/no-explicit-any -- this file parses manifest.json, untyped external data */
import { URI, Utils } from 'vscode-uri';

export const MANIFEST_DEBOUNCE_MS = 300;

export interface Column {
  name: string;
  description: string;
  tests: string[];
}

export interface Test {
  name: string;
  column?: string;
}

export interface MacroArg {
  name: string;
  type?: string;
  description?: string;
}

export interface ModelEntry {
  kind: 'model';
  name: string;
  package_name: string;
  path: string;
  /** Relative path of the model's yml property file, if any (from manifest patch_path). */
  patchPath?: string;
  columns: Column[];
  description: string;
  config: Record<string, unknown>;
  tests: Test[];
  depends_on: string[];
}

export interface SourceEntry {
  kind: 'source';
  name: string;
  package_name: string;
  source_name: string;
  path: string;
  columns: Column[];
  description: string;
}

export interface MacroEntry {
  kind: 'macro';
  name: string;
  package_name: string;
  path: string;
  arguments: MacroArg[];
}

export type NodeEntry = ModelEntry | SourceEntry | MacroEntry;

/** In-memory index over a parsed manifest.json. Mirrors manifest's node-key format. */
export class Index {
  readonly nodes = new Map<string, NodeEntry>();
  readonly childrenOf = new Map<string, string[]>();
  private readonly modelsAndSourcesByUri = new Map<string, ModelEntry | SourceEntry>();
  private readonly projectRoot: URI;
  readonly projectName: string;

  private constructor(projectRoot: string, projectName: string) {
    this.projectRoot = URI.parse(projectRoot);
    this.projectName = projectName;
  }

  /** Empty index (manifest missing). */
  static empty(projectRoot: string, projectName: string): Index {
    return new Index(projectRoot, projectName);
  }

  static build(manifest: any, projectRoot: string, projectName: string): Index {
    const idx = new Index(projectRoot, projectName);
    const rawNodes: Record<string, any> = manifest?.nodes ?? {};
    const rawSources: Record<string, any> = manifest?.sources ?? {};
    const rawMacros: Record<string, any> = manifest?.macros ?? {};

    // First pass: collect tests keyed by the node they attach to.
    const testsByTarget = new Map<string, Test[]>();
    for (const node of Object.values(rawNodes)) {
      if (node.resource_type !== 'test') continue;
      const target: string | undefined =
        node.attached_node ??
        (node.depends_on?.nodes ?? []).find(
          (n: string) => n.startsWith('model.') || n.startsWith('source.'),
        );
      if (!target) continue;
      const test: Test = { name: node.test_metadata?.name ?? node.name };
      if (node.column_name) test.column = node.column_name;
      const list = testsByTarget.get(target) ?? [];
      list.push(test);
      testsByTarget.set(target, list);
    }

    for (const [key, node] of Object.entries(rawNodes)) {
      if (node.resource_type !== 'model') continue;
      const tests = testsByTarget.get(key) ?? [];
      idx.nodes.set(key, {
        kind: 'model',
        name: node.name,
        package_name: node.package_name,
        path: node.original_file_path,
        // patch_path is "<package>://<relative yml path>"; keep just the path.
        patchPath: node.patch_path ? String(node.patch_path).split('://').pop() : undefined,
        description: node.description ?? '',
        config: node.config ?? {},
        columns: buildColumns(node.columns, tests),
        tests,
        depends_on: node.depends_on?.nodes ?? [],
      });
    }

    for (const [key, src] of Object.entries(rawSources)) {
      // Re-key from manifest's 4-part "source.<pkg>.<source>.<table>" to plan's
      // "source.<source_name>.<table_name>".
      const indexKey = `source.${src.source_name}.${src.name}`;
      const tests = testsByTarget.get(key) ?? [];
      idx.nodes.set(indexKey, {
        kind: 'source',
        name: src.name,
        package_name: src.package_name,
        source_name: src.source_name,
        path: src.original_file_path,
        description: src.description ?? '',
        columns: buildColumns(src.columns, tests),
      });
    }

    for (const [key, macro] of Object.entries(rawMacros)) {
      idx.nodes.set(key, {
        kind: 'macro',
        name: macro.name,
        package_name: macro.package_name,
        path: macro.original_file_path,
        arguments: (macro.arguments ?? []).map((a: any) => ({
          name: a.name,
          type: a.type,
          description: a.description,
        })),
      });
    }

    // Index sidebar lookups and reverse dependencies from the finalized nodes.
    for (const [key, entry] of idx.nodes) {
      if (entry.kind === 'macro') continue;
      const uri = idx.uriOf(entry);
      if (!idx.modelsAndSourcesByUri.has(uri)) idx.modelsAndSourcesByUri.set(uri, entry);
      const patchUri = idx.patchUriOf(entry);
      // Shared YAML files keep the first matching node in manifest order.
      if (patchUri && !idx.modelsAndSourcesByUri.has(patchUri)) {
        idx.modelsAndSourcesByUri.set(patchUri, entry);
      }

      if (entry.kind !== 'model') continue;
      for (const parent of entry.depends_on) {
        const list = idx.childrenOf.get(parent) ?? [];
        list.push(key);
        idx.childrenOf.set(parent, list);
      }
    }

    return idx;
  }

  modelOrSourceAt(uri: string): ModelEntry | SourceEntry | undefined {
    return this.modelsAndSourcesByUri.get(uri);
  }

  getModel(pkg: string, name: string): ModelEntry | undefined {
    return this.nodes.get(`model.${pkg}.${name}`) as ModelEntry | undefined;
  }

  /** Find a model by name in any package (first match). */
  findModel(name: string): ModelEntry | undefined {
    for (const entry of this.nodes.values()) {
      if (entry.kind === 'model' && entry.name === name) return entry;
    }
    return undefined;
  }

  getSource(sourceName: string, tableName: string): SourceEntry | undefined {
    return this.nodes.get(`source.${sourceName}.${tableName}`) as SourceEntry | undefined;
  }

  getMacro(pkg: string, name: string): MacroEntry | undefined {
    return this.nodes.get(`macro.${pkg}.${name}`) as MacroEntry | undefined;
  }

  findMacro(name: string): MacroEntry | undefined {
    for (const entry of this.nodes.values()) {
      if (entry.kind === 'macro' && entry.name === name) return entry;
    }
    return undefined;
  }

  allModels(): ModelEntry[] {
    return [...this.nodes.values()].filter((n): n is ModelEntry => n.kind === 'model');
  }

  allSources(): SourceEntry[] {
    return [...this.nodes.values()].filter((n): n is SourceEntry => n.kind === 'source');
  }

  allMacros(): MacroEntry[] {
    return [...this.nodes.values()].filter((n): n is MacroEntry => n.kind === 'macro');
  }

  keyOf(entry: NodeEntry): string {
    if (entry.kind === 'model') return `model.${entry.package_name}.${entry.name}`;
    if (entry.kind === 'source') return `source.${entry.source_name}.${entry.name}`;
    return `macro.${entry.package_name}.${entry.name}`;
  }

  /** Absolute URI of the entry's source file in the project workspace. */
  uriOf(entry: NodeEntry): string {
    return Utils.joinPath(this.projectRoot, entry.path).toString();
  }

  /** Absolute URI of a model's yml property file, or undefined. */
  patchUriOf(entry: NodeEntry): string | undefined {
    if (entry.kind !== 'model' || !entry.patchPath) return undefined;
    return Utils.joinPath(this.projectRoot, entry.patchPath).toString();
  }
}

export type ManifestStatus = {
  state: 'loaded' | 'missing' | 'invalid' | 'unreadable';
  projectRoot: string;
  path: string;
  lastLoadedAt?: number;
  detail?: string;
};

/** Snapshot (or read failure) sent by the web client, which owns workspace filesystem access. */
export type ManifestUpdate = Pick<ManifestStatus, 'projectRoot' | 'path'> &
  ({ projectName: string; raw: string } | { state: 'missing' | 'unreadable'; detail: string });

export function parseManifest(raw: string): unknown {
  const manifest: unknown = JSON.parse(raw);
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Expected a dbt manifest object.');
  }
  const { nodes, sources, macros } = manifest as Record<string, unknown>;
  if (
    [nodes, sources, macros].some(
      (group) => group === null || typeof group !== 'object' || Array.isArray(group),
    )
  ) {
    throw new Error('Expected a dbt manifest with nodes, sources, and macros.');
  }
  return manifest;
}

function buildColumns(rawColumns: Record<string, any> | undefined, tests: Test[]): Column[] {
  if (!rawColumns) return [];
  return Object.values(rawColumns).map((c: any) => ({
    name: c.name,
    description: c.description ?? '',
    tests: tests.filter((t) => t.column === c.name).map((t) => t.name),
  }));
}
