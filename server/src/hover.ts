import { Hover, MarkupKind } from 'vscode-languageserver';
import { Index, NodeEntry } from './manifest';
import { callAt } from './parse';
import { resolveCall } from './resolve';

/** Hover info for ref()/source() calls: description + column list. */
export function provideHover(index: Index, text: string, offset: number): Hover | null {
  const call = callAt(text, offset);
  if (!call) return null;
  const entry = resolveCall(index, call);
  if (!entry) return null;
  return { contents: { kind: MarkupKind.Markdown, value: renderEntry(entry) } };
}

function renderEntry(entry: NodeEntry): string {
  if (entry.kind === 'macro') return `**macro** \`${entry.name}\``;
  const title =
    entry.kind === 'model'
      ? `**model** \`${entry.name}\``
      : `**source** \`${entry.source_name}.${entry.name}\``;
  const lines = [title, ''];
  if (entry.description) lines.push(entry.description, '');
  if (entry.columns.length) {
    lines.push('| Column | Description |', '| --- | --- |');
    for (const c of entry.columns)
      lines.push(`| \`${c.name}\` | ${c.description.replace(/\n/g, ' ')} |`);
  }
  return lines.join('\n');
}
