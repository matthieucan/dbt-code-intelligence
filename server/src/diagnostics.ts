import { Diagnostic, DiagnosticSeverity, Range } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { Index } from './manifest';
import { scanCalls } from './parse';
import { resolveRef, resolveSource } from './resolve';

/** Flag ref()/source() calls whose literal targets are absent from the index. */
export function computeDiagnostics(index: Index, doc: TextDocument): Diagnostic[] {
  const text = doc.getText();
  const diags: Diagnostic[] = [];

  for (const call of scanCalls(text)) {
    const [a0, a1] = call.args.map((a) => a.value);
    const range = Range.create(
      doc.positionAt(call.open + 1),
      doc.positionAt(Math.max(call.open + 1, call.close - 1)),
    );

    if (call.fn === 'ref') {
      // Only validate fully-literal calls.
      if (call.args.length >= 2) {
        if (a0 !== null && a1 !== null && !index.getModel(a0, a1)) {
          diags.push(err(range, `dbt: model '${a0}.${a1}' not found in manifest.`));
        }
      } else if (call.args.length === 1 && a0 !== null && !resolveRef(index, call)) {
        diags.push(err(range, `dbt: model '${a0}' not found in manifest.`));
      }
    } else {
      if (typeof a0 === 'string' && typeof a1 === 'string' && !index.getSource(a0, a1)) {
        diags.push(err(range, `dbt: source '${a0}.${a1}' not found in manifest.`));
      }
    }
  }
  return diags;
}

function err(range: Range, message: string): Diagnostic {
  return { severity: DiagnosticSeverity.Error, range, message, source: 'dbt' };
}
