import { Location, Position, Range } from 'vscode-languageserver';
import { Index } from './manifest';
import { callAt } from './parse';
import { resolveCall } from './resolve';

const TOP: Range = Range.create(Position.create(0, 0), Position.create(0, 0));

/** Go-to-definition for ref()/source() calls. (Macro go-to-def is deferred.) */
export function provideDefinition(index: Index, text: string, offset: number): Location | null {
  const call = callAt(text, offset);
  if (!call) return null;
  const entry = resolveCall(index, call);
  if (!entry) return null;
  return Location.create(index.uriOf(entry), TOP);
}
