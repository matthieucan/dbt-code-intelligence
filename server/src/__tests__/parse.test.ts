import { describe, expect, it } from 'vitest';
import { callAt, closerNeedingSpace, completionContext, scanCalls } from '../parse';

// Cursor position is marked with | in these helpers.
const at = (s: string) => {
  const offset = s.indexOf('|');
  return { text: s.replace('|', ''), offset };
};

describe('scanCalls', () => {
  it('extracts literal args from ref/source', () => {
    const calls = scanCalls(
      "select * from {{ ref('stg_customers') }} join {{ source('stripe', 'payments') }}",
    );
    expect(calls.map((c) => c.fn)).toEqual(['ref', 'source']);
    expect(calls[0].args.map((a) => a.value)).toEqual(['stg_customers']);
    expect(calls[1].args.map((a) => a.value)).toEqual(['stripe', 'payments']);
  });

  it('marks non-literal args as null', () => {
    const calls = scanCalls("ref(var('x'), 'model')");
    expect(calls[0].args.map((a) => a.value)).toEqual([null, 'model']);
  });

  it('ignores refs in comments and still finds real calls after them', () => {
    // Unbalanced `ref(`/`source(` in comments must not swallow the real call.
    const text = [
      '-- example:  {{ ref(  and  {{ source(',
      "select * from {{ ref('stg_customers') }}",
      "/* {{ ref('commented_out') }} */",
      "join {{ source('stripe', 'payments') }}",
    ].join('\n');
    const calls = scanCalls(text);
    expect(calls.map((c) => c.args.map((a) => a.value))).toEqual([
      ['stg_customers'],
      ['stripe', 'payments'],
    ]);
  });

  it('bounds a malformed unclosed call to its {{ }} expression', () => {
    const calls = scanCalls("{{ ref('a' }} select {{ ref('b') }}");
    expect(calls.map((c) => c.args[0].value)).toEqual(['a', 'b']);
  });
});

describe('callAt', () => {
  it('finds the enclosing call at the cursor', () => {
    const { text, offset } = at("{{ ref('cust|omers') }}");
    expect(callAt(text, offset)?.args[0].value).toBe('customers');
  });
  it('returns undefined outside any call', () => {
    const { text, offset } = at('select |1');
    expect(callAt(text, offset)).toBeUndefined();
  });
});

describe('completionContext', () => {
  it('detects ref arg 0', () => {
    const { text, offset } = at('{{ ref(|) }}');
    expect(completionContext(text, offset)).toMatchObject({ kind: 'ref', argIndex: 0 });
  });

  it('counts commas for ref arg 1 and captures arg0', () => {
    const { text, offset } = at("{{ ref('dbt_utils', |) }}");
    expect(completionContext(text, offset)).toMatchObject({
      kind: 'ref',
      argIndex: 1,
      arg0: 'dbt_utils',
    });
  });

  it('handles multiple calls on one line (nearest unmatched paren)', () => {
    const { text, offset } = at("{{ ref('a') == source('stripe', |) }}");
    expect(completionContext(text, offset)).toMatchObject({
      kind: 'source',
      argIndex: 1,
      arg0: 'stripe',
    });
  });

  it('detects macro-name context inside {{ }}', () => {
    const { text, offset } = at('{{ cents|');
    expect(completionContext(text, offset)).toMatchObject({ kind: 'macro' });
  });

  it('is not macro context after {{ }} closes', () => {
    const { text, offset } = at('{{ x }} plain| text');
    expect(completionContext(text, offset)).toBeUndefined();
  });
});

describe('closerNeedingSpace', () => {
  const off = (s: string) => closerNeedingSpace(s.replace('|', ''), s.indexOf('|'));
  it('flags a glued }} after the cursor', () => {
    // "{{ ref('|')}}" -> closer at the first `}` index
    expect(off("{{ ref('|')}}")).toBe(10);
  });
  it('flags a glued %} closer', () => {
    expect(off("{% set x = ref('|')%}")).toBe(18);
  });
  it('leaves an already-spaced closer alone', () => {
    expect(off("{{ ref('|') }}")).toBeUndefined();
  });
  it('bails when a new opener intervenes before any closer', () => {
    expect(off("{{ ref('|') and {{ other }}")).toBeUndefined();
  });
  it('returns undefined when no closer follows', () => {
    expect(off("{{ ref('|'")).toBeUndefined();
  });
});
