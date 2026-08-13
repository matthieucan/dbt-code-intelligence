import { Index, ModelEntry, NodeEntry, SourceEntry } from './manifest';
import { Call } from './parse';

/** Resolve a ref() call to its model, honouring 1-arg and 2-arg forms. */
export function resolveRef(index: Index, call: Call): ModelEntry | undefined {
  const [a0, a1] = call.args.map((a) => a.value);
  if (a0 && a1) return index.getModel(a0, a1); // ref('pkg', 'model')
  if (a0) return index.getModel(index.projectName, a0) ?? index.findModel(a0); // ref('model')
  return undefined;
}

/** Resolve a source() call to its source table. */
export function resolveSource(index: Index, call: Call): SourceEntry | undefined {
  const [a0, a1] = call.args.map((a) => a.value);
  if (a0 && a1) return index.getSource(a0, a1);
  return undefined;
}

export function resolveCall(index: Index, call: Call): NodeEntry | undefined {
  return call.fn === 'ref' ? resolveRef(index, call) : resolveSource(index, call);
}
