/** Jinja/SQL text parsing helpers, shared by all LSP features. Regex/scan
 * based — no full parser. Nested-paren calls (e.g. ref(macro(), 'x')) are out
 * of scope per plan. */

export interface Arg {
  /** String-literal value, or null if the segment is not a plain literal. */
  value: string | null;
  /** Offset of the value's first char (inside the quotes), or segment start. */
  start: number;
  /** Offset just past the value's last char. */
  end: number;
}

export interface Call {
  fn: 'ref' | 'source';
  args: Arg[];
  /** Offset of the opening paren. */
  open: number;
  /** Offset just past the closing paren, or text end if unclosed. */
  close: number;
}

const isWord = (c: string) => /\w/.test(c);
const isSpace = (c: string) => /\s/.test(c);

/**
 * Parse comma-separated argument segments starting just after `open` (the
 * offset of `(`). Quote-aware; stops at the matching close paren (depth 0).
 */
function parseArgs(text: string, open: number): { args: Arg[]; close: number } {
  const args: Arg[] = [];
  let depth = 1;
  let i = open + 1;
  let segStart = i;
  let literal: Arg | null = null;
  let sawNonSpace = false;

  const pushSegment = (segEnd: number) => {
    args.push(literal ?? { value: null, start: segStart, end: segEnd });
    literal = null;
    sawNonSpace = false;
  };

  while (i < text.length) {
    const c = text[i];
    if (c === '"' || c === "'") {
      const strStart = i + 1;
      i++;
      while (i < text.length && text[i] !== c) i++;
      // A quoted string is a literal only if it is the whole segment.
      if (!sawNonSpace) literal = { value: text.slice(strStart, i), start: strStart, end: i };
      else literal = null;
      sawNonSpace = true;
      i++;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) {
        pushSegment(i);
        return { args, close: i + 1 };
      }
    } else if (c === ',' && depth === 1) {
      pushSegment(i);
      segStart = i + 1;
    } else if (!isSpace(c)) {
      sawNonSpace = true;
      if (!(c === '"' || c === "'")) literal = null;
    }
    i++;
  }
  pushSegment(text.length);
  return { args, close: text.length };
}

/** Scan every ref()/source() call in the text with literal-aware args. */
export function scanCalls(text: string): Call[] {
  const calls: Call[] = [];
  const re = /\b(ref|source)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const open = m.index + m[0].length - 1;
    const { args, close } = parseArgs(text, open);
    calls.push({ fn: m[1] as 'ref' | 'source', args, open, close });
    re.lastIndex = close; // don't re-scan inside this call
  }
  return calls;
}

/** The ref()/source() call whose parens enclose `offset`, if any. */
export function callAt(text: string, offset: number): Call | undefined {
  return scanCalls(text).find((c) => offset > c.open && offset <= c.close);
}

export type CompletionContext =
  | { kind: 'ref'; argIndex: number; arg0: string | null }
  | { kind: 'source'; argIndex: number; arg0: string | null }
  | { kind: 'macro' }
  | undefined;

/**
 * Determine the completion context at `offset`. For ref/source, scans left for
 * the nearest unmatched `(` (handles multiple calls on one line) and counts
 * unquoted commas to find the argument position.
 */
export function completionContext(text: string, offset: number): CompletionContext {
  // ref()/source(): find enclosing unmatched open paren.
  let depth = 0;
  for (let i = offset - 1; i >= 0; i--) {
    const c = text[i];
    if (c === ')') depth++;
    else if (c === '(') {
      if (depth === 0) {
        const name = identBefore(text, i);
        if (name === 'ref' || name === 'source') {
          const { args } = parseArgs(text, i);
          const argIndex = argIndexAt(text, i, offset);
          return { kind: name, argIndex, arg0: args[0]?.value ?? null };
        }
        return macroContext(text, offset);
      }
      depth--;
    }
  }
  return macroContext(text, offset);
}

/** Count unquoted commas between `open` and `offset` to get the arg position. */
function argIndexAt(text: string, open: number, offset: number): number {
  let idx = 0;
  let i = open + 1;
  while (i < offset && i < text.length) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < offset && i < text.length && text[i] !== c) i++;
    } else if (c === ',') idx++;
    i++;
  }
  return idx;
}

function identBefore(text: string, parenIdx: number): string {
  let j = parenIdx - 1;
  while (j >= 0 && isSpace(text[j])) j--;
  const end = j + 1;
  while (j >= 0 && isWord(text[j])) j--;
  return text.slice(j + 1, end);
}

/** Macro-name context: `{{` then optional whitespace then a partial word. */
function macroContext(text: string, offset: number): CompletionContext {
  const open = text.lastIndexOf('{{', offset - 1);
  if (open < 0) return undefined;
  if (text.lastIndexOf('}}', offset - 1) > open) return undefined; // already closed
  // Between `{{` and the current word: only whitespace allowed.
  let i = open + 2;
  while (i < offset && isSpace(text[i])) i++;
  // From here to offset must be word chars only (the partial macro name).
  for (let k = i; k < offset; k++) {
    if (!isWord(text[k])) return undefined;
  }
  return { kind: 'macro' };
}
