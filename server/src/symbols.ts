import { DocumentSymbol, Range, SymbolKind } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';

// CTEs (`with foo as (` / `, bar as (`) and Jinja block tags. Regex scan only —
// no SQL/Jinja parser. ponytail: naive CTE scan, misses nested/aliased edge cases.
const CTE = /(?:\bwith\b|,)\s+(\w+)\s+as\s*\(/gi;
const BLOCK = /\{%\s*block\s+(\w+)\s*%\}/g;

export function computeSymbols(doc: TextDocument): DocumentSymbol[] {
  const text = doc.getText();
  const symbols: DocumentSymbol[] = [];
  collect(CTE, text, doc, SymbolKind.Class, 'CTE', symbols);
  collect(BLOCK, text, doc, SymbolKind.Namespace, 'block', symbols);
  return symbols.sort((a, b) => a.range.start.line - b.range.start.line);
}

function collect(
  re: RegExp,
  text: string,
  doc: TextDocument,
  kind: SymbolKind,
  detail: string,
  out: DocumentSymbol[],
): void {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const nameStart = m.index + m[0].indexOf(m[1]);
    const range = Range.create(doc.positionAt(m.index), doc.positionAt(m.index + m[0].length));
    const selection = Range.create(
      doc.positionAt(nameStart),
      doc.positionAt(nameStart + m[1].length),
    );
    out.push({ name: m[1], detail, kind, range, selectionRange: selection });
  }
}
