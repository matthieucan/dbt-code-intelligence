import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { Index } from '../manifest';
import { computeDiagnostics } from '../diagnostics';
import { computeSymbols } from '../symbols';

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.fixture.json'), 'utf8'));
const idx = Index.build(manifest, 'file:///proj', 'jaffle_shop');
const doc = (text: string) => TextDocument.create('file:///proj/models/x.sql', 'sql', 1, text);

describe('diagnostics', () => {
  it('flags unknown ref and source, passes known ones', () => {
    const d = computeDiagnostics(
      idx,
      doc("{{ ref('customers') }} {{ ref('ghost') }} {{ source('stripe', 'nope') }}"),
    );
    expect(d.map((x) => x.message)).toEqual([
      "dbt: model 'ghost' not found in manifest.",
      "dbt: source 'stripe.nope' not found in manifest.",
    ]);
  });

  it('flags unknown 2-arg ref', () => {
    const d = computeDiagnostics(idx, doc("{{ ref('dbt_utils', 'missing') }}"));
    expect(d[0].message).toBe("dbt: model 'dbt_utils.missing' not found in manifest.");
  });

  it('skips non-literal args', () => {
    expect(computeDiagnostics(idx, doc("{{ ref(var('x')) }}"))).toEqual([]);
  });

  it('only checks sources with both names supplied as literals', () => {
    const text = "{{ source() }} {{ source('stripe') }} {{ source('stripe', var('table')) }}";
    expect(computeDiagnostics(idx, doc(text))).toEqual([]);
  });
});

describe('document symbols', () => {
  it('finds CTEs and jinja blocks', () => {
    const text =
      'with base as (\n  select 1\n), agg as (\n  select 2\n)\n{% block foo %}{% endblock %}';
    expect(computeSymbols(doc(text)).map((s) => s.name)).toEqual(['base', 'agg', 'foo']);
  });
});
