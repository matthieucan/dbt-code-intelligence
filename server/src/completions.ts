import { CompletionItem, CompletionItemKind, InsertTextFormat } from 'vscode-languageserver';
import { Index } from './manifest';
import { completionContext } from './parse';

/** dbt/Jinja builtins that live outside the manifest — never suggest as macros. */
const BUILTINS = new Set([
  'config',
  'ref',
  'source',
  'adapter',
  'env_var',
  'this',
  'var',
  'execute',
  'modules',
]);

export function provideCompletions(index: Index, text: string, offset: number): CompletionItem[] {
  const ctx = completionContext(text, offset);
  if (!ctx) return [];
  const inQuote = text[offset - 1] === "'" || text[offset - 1] === '"';
  const quoted = (s: string) => (inQuote ? s : `'${s}'`);

  if (ctx.kind === 'ref') return refCompletions(index, ctx.argIndex, ctx.arg0, inQuote, quoted);
  if (ctx.kind === 'source') return sourceCompletions(index, ctx.argIndex, ctx.arg0, quoted);
  if (ctx.kind === 'macro') return macroCompletions(index);
  return [];
}

function refCompletions(
  index: Index,
  argIndex: number,
  arg0: string | null,
  inQuote: boolean,
  quoted: (s: string) => string,
): CompletionItem[] {
  if (argIndex === 0) {
    return index.allModels().map((m) => {
      const samePkg = m.package_name === index.projectName;
      const insert = inQuote
        ? m.name
        : samePkg
          ? `'${m.name}'`
          : `'${m.package_name}', '${m.name}'`;
      return {
        label: m.name,
        kind: CompletionItemKind.Class,
        detail: `package: ${m.package_name}`,
        documentation: m.description || undefined,
        insertText: insert,
      };
    });
  }
  if (argIndex === 1) {
    const inPkg = index.allModels().filter((m) => m.package_name === arg0);
    if (inPkg.length === 0) {
      return index.allModels().map((m) => ({
        label: m.name,
        kind: CompletionItemKind.Class,
        detail: `package not found in manifest (from ${m.package_name})`,
        insertText: quoted(m.name),
      }));
    }
    return inPkg.map((m) => ({
      label: m.name,
      kind: CompletionItemKind.Class,
      detail: `package: ${m.package_name}`,
      documentation: m.description || undefined,
      insertText: quoted(m.name),
    }));
  }
  return [];
}

function sourceCompletions(
  index: Index,
  argIndex: number,
  arg0: string | null,
  quoted: (s: string) => string,
): CompletionItem[] {
  if (argIndex === 0) {
    const names = [...new Set(index.allSources().map((s) => s.source_name))];
    return names.map((name) => ({
      label: name,
      kind: CompletionItemKind.Module,
      detail: 'source',
      insertText: quoted(name),
    }));
  }
  if (argIndex === 1) {
    return index
      .allSources()
      .filter((s) => s.source_name === arg0)
      .map((s) => ({
        label: s.name,
        kind: CompletionItemKind.Class,
        detail: `source: ${s.source_name}`,
        documentation: s.description || undefined,
        insertText: quoted(s.name),
      }));
  }
  return [];
}

function macroCompletions(index: Index): CompletionItem[] {
  return index
    .allMacros()
    .filter((m) => !BUILTINS.has(m.name))
    .map((m) => {
      const snippetArgs = m.arguments.map((a, i) => `\${${i + 1}:${a.name}}`).join(', ');
      const signature = m.arguments.map((a) => a.name).join(', ');
      return {
        label: m.name,
        kind: CompletionItemKind.Function,
        detail: `macro: ${m.package_name}(${signature})`,
        insertText: `${m.name}(${snippetArgs})`,
        insertTextFormat: InsertTextFormat.Snippet,
      };
    });
}
