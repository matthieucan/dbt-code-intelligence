import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { Index } from '../manifest';
import { provideDefinition } from '../definition';
import { provideHover } from '../hover';

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../../examples/jaffle/target/manifest.json'), 'utf8'),
);
const idx = Index.build(manifest, 'file:///proj', 'jaffle_shop');
const at = (s: string) => ({ text: s.replace('|', ''), offset: s.indexOf('|') });

describe('go-to-definition', () => {
  it('resolves 1-arg ref to the model file', () => {
    const { text, offset } = at("{{ ref('cust|omers') }}");
    expect(provideDefinition(idx, text, offset)?.uri).toBe(
      'file:///proj/models/marts/customers.sql',
    );
  });
  it('resolves a ref within a virtual workspace, preserving authority and encoding', () => {
    const virtual = Index.build(manifest, 'demo://workspace/Jaffle%20Shop', 'jaffle_shop');
    const { text, offset } = at("{{ ref('cust|omers') }}");
    expect(provideDefinition(virtual, text, offset)?.uri).toBe(
      'demo://workspace/Jaffle%20Shop/models/marts/customers.sql',
    );
  });
  it('resolves 2-arg ref across packages', () => {
    const { text, offset } = at("{{ ref('dbt_utils', 'shared|_model') }}");
    expect(provideDefinition(idx, text, offset)?.uri).toBe('file:///proj/models/shared_model.sql');
  });
  it('resolves source to its yml file', () => {
    const { text, offset } = at("{{ source('stripe', 'pay|ments') }}");
    expect(provideDefinition(idx, text, offset)?.uri).toBe(
      'file:///proj/models/staging/_sources.yml',
    );
  });
  it('returns null for unknown model', () => {
    const { text, offset } = at("{{ ref('gh|ost') }}");
    expect(provideDefinition(idx, text, offset)).toBeNull();
  });
});

describe('hover', () => {
  it('shows model description and columns', () => {
    const { text, offset } = at("{{ ref('cust|omers') }}");
    const md = (provideHover(idx, text, offset)!.contents as { value: string }).value;
    expect(md).toContain('One row per customer.');
    expect(md).toContain('customer_id');
  });
  it('shows source description', () => {
    const { text, offset } = at("{{ source('stripe', 'pay|ments') }}");
    const md = (provideHover(idx, text, offset)!.contents as { value: string }).value;
    expect(md).toContain('Raw Stripe payments.');
  });
});
