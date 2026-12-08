import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { Index } from '../manifest';
import { provideCompletions } from '../completions';

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../../examples/jaffle/target/manifest.json'), 'utf8'),
);
const idx = Index.build(manifest, 'file:///proj', 'jaffle_shop');

const complete = (line: string) =>
  provideCompletions(idx, line.replace('|', ''), line.indexOf('|'));

describe('ref completions', () => {
  it('suggests all models at arg 0 with 1-arg form for same package', () => {
    const items = complete('{{ ref(|) }}');
    const cust = items.find((i) => i.label === 'customers')!;
    expect(cust.insertText).toBe("'customers'");
    const shared = items.find((i) => i.label === 'shared_model')!;
    expect(shared.insertText).toBe("'dbt_utils', 'shared_model'"); // cross-package 2-arg form
  });

  it('inserts bare name when the cursor is already inside quotes', () => {
    const items = complete("{{ ref('|') }}");
    expect(items.find((i) => i.label === 'customers')!.insertText).toBe('customers');
  });

  it('filters arg 1 to the package named in arg 0', () => {
    const items = complete("{{ ref('dbt_utils', '|') }}");
    expect(items.map((i) => i.label)).toEqual(['shared_model']);
  });

  it('falls back to all models when arg 0 package is unknown', () => {
    const items = complete("{{ ref('nope', '|') }}");
    expect(items.length).toBe(3);
    expect(items[0].detail).toContain('package not found');
  });
});

describe('source completions', () => {
  it('suggests distinct source names at arg 0', () => {
    expect(complete('{{ source(|) }}').map((i) => i.label)).toEqual(['stripe']);
  });
  it('filters tables by source name at arg 1', () => {
    expect(complete("{{ source('stripe', '|') }}").map((i) => i.label)).toEqual(['payments']);
  });
});

describe('macro completions', () => {
  it('suggests macros with argument snippets', () => {
    const items = complete('{{ cents|');
    const m = items.find((i) => i.label === 'cents_to_dollars')!;
    expect(m.insertText).toBe('cents_to_dollars(${1:column_name}, ${2:scale})');
  });
});
