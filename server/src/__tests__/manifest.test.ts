import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { Index } from '../manifest';

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../../examples/jaffle/target/manifest.json'), 'utf8'),
);
const idx = Index.build(manifest, '/proj', 'jaffle_shop');

describe('Index.build', () => {
  it('keys models by manifest node-key format', () => {
    expect(idx.getModel('jaffle_shop', 'customers')?.name).toBe('customers');
    expect(idx.getModel('dbt_utils', 'shared_model')?.package_name).toBe('dbt_utils');
    expect(idx.getModel('jaffle_shop', 'nope')).toBeUndefined();
  });

  it('re-keys sources by source_name.table_name', () => {
    const src = idx.getSource('stripe', 'payments');
    expect(src?.kind).toBe('source');
    expect(src?.description).toBe('Raw Stripe payments.');
    expect(src?.columns.map((c) => c.name)).toEqual(['payment_id', 'amount']);
  });

  it('indexes macros with arguments', () => {
    const m = idx.getMacro('jaffle_shop', 'cents_to_dollars');
    expect(m?.arguments.map((a) => a.name)).toEqual(['column_name', 'scale']);
  });

  it('attaches tests to models and columns', () => {
    const customers = idx.getModel('jaffle_shop', 'customers')!;
    expect(customers.tests.map((t) => t.name).sort()).toEqual(['not_null', 'unique']);
    const pk = customers.columns.find((c) => c.name === 'customer_id')!;
    expect(pk.tests.sort()).toEqual(['not_null', 'unique']);
  });

  it('builds reverse dependency map', () => {
    expect(idx.childrenOf.get('model.jaffle_shop.stg_customers')).toEqual([
      'model.jaffle_shop.customers',
    ]);
    expect(idx.childrenOf.get('source.jaffle_shop.stripe.payments')?.sort()).toEqual([
      'model.jaffle_shop.customers',
      'model.jaffle_shop.stg_customers',
    ]);
  });

  it('allModels / allSources / allMacros filter by kind', () => {
    expect(idx.allModels().length).toBe(3);
    expect(idx.allSources().length).toBe(1);
    expect(idx.allMacros().length).toBe(1);
  });

  it('resolves URIs against project root', () => {
    expect(idx.uriOf(idx.getModel('jaffle_shop', 'customers')!)).toBe(
      'file:///proj/models/marts/customers.sql',
    );
  });

  it('empty index degrades to no results', () => {
    const e = Index.empty('/proj', 'jaffle_shop');
    expect(e.allModels()).toEqual([]);
    expect(e.getModel('jaffle_shop', 'customers')).toBeUndefined();
  });
});
