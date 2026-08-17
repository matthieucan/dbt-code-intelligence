import { Index, NodeEntry } from './manifest';

export interface ModelInfo {
  name: string;
  package_name: string;
  description: string;
  config: Record<string, unknown>;
  tests: { name: string; column?: string }[];
  parents: { name: string; type: 'model' | 'source'; uri: string }[];
  children: { name: string; type: 'model'; uri: string }[];
  columns: { name: string; description: string; tests: string[] }[];
}

/** Build the panel payload for the node whose source file is `uri`, or null. */
export function getModelInfo(index: Index, uri: string): ModelInfo | null {
  const entry = [...index.nodes.values()].find(
    (e) => index.uriOf(e) === uri || index.patchUriOf(e) === uri,
  );
  if (!entry || entry.kind === 'macro') return null;

  const info: ModelInfo = {
    name: entry.name,
    package_name: entry.package_name,
    description: entry.description,
    config: entry.kind === 'model' ? entry.config : {},
    tests: entry.kind === 'model' ? entry.tests : [],
    parents: [],
    children: [],
    columns: entry.columns,
  };

  // manifest node-key for this entry, matching depends_on / childrenOf format.
  const manifestKey =
    entry.kind === 'model'
      ? `model.${entry.package_name}.${entry.name}`
      : `source.${entry.package_name}.${entry.source_name}.${entry.name}`;

  if (entry.kind === 'model') {
    for (const parentKey of entry.depends_on) {
      const p = lookupManifestKey(index, parentKey);
      if (p && p.kind !== 'macro')
        info.parents.push({ name: p.name, type: p.kind, uri: index.uriOf(p) });
    }
  }

  for (const childKey of index.childrenOf.get(manifestKey) ?? []) {
    const c = index.nodes.get(childKey);
    if (c?.kind === 'model')
      info.children.push({ name: c.name, type: 'model', uri: index.uriOf(c) });
  }

  return info;
}

/** Resolve a manifest depends_on key, re-keying 4-part source keys to the index. */
function lookupManifestKey(index: Index, key: string): NodeEntry | undefined {
  if (key.startsWith('source.')) {
    const parts = key.split('.'); // source, pkg, source_name, table
    if (parts.length >= 4) return index.getSource(parts[2], parts.slice(3).join('.'));
  }
  return index.nodes.get(key);
}
