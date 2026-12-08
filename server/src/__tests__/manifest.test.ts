import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Index, ManifestStatus } from '../manifest';
import { ManifestWatcher } from '../manifestNode';

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../../examples/jaffle/target/manifest.json'), 'utf8'),
);
const idx = Index.build(manifest, 'file:///proj', 'jaffle_shop');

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
    const e = Index.empty('file:///proj', 'jaffle_shop');
    expect(e.allModels()).toEqual([]);
    expect(e.getModel('jaffle_shop', 'customers')).toBeUndefined();
  });
});

describe('ManifestWatcher', () => {
  it('distinguishes load failures and keeps serving the last successful index until recovery', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbt-manifest-'));
    const artifact = path.join(root, 'manifest.json');
    const loads: { status: ManifestStatus; index: Index | undefined }[] = [];
    const watcher = new ManifestWatcher(root, 'manifest.json', (status, index) => {
      loads.push({ status, index });
    });

    try {
      watcher.start();
      expect(loads.pop()).toMatchObject({ status: { state: 'missing', path: artifact } });

      fs.writeFileSync(artifact, '{}');
      watcher.reload();
      expect(loads.pop()).toMatchObject({ status: { state: 'invalid' }, index: undefined });

      fs.writeFileSync(artifact, JSON.stringify(manifest));
      watcher.reload();
      const loaded = loads.pop()!;
      expect(loaded.status.state).toBe('loaded');
      expect(loaded.status.lastLoadedAt).toEqual(expect.any(Number));
      expect(loaded.index?.getModel('jaffle_shop', 'customers')?.name).toBe('customers');

      fs.writeFileSync(artifact, '{');
      watcher.reload();
      const invalid = loads.pop()!;
      expect(invalid.status.state).toBe('invalid');
      expect(invalid.status.lastLoadedAt).toBe(loaded.status.lastLoadedAt);
      expect(invalid.index).toBe(loaded.index);

      fs.unlinkSync(artifact);
      watcher.reload();
      expect(loads.pop()?.status.state).toBe('missing');

      fs.mkdirSync(artifact);
      watcher.reload();
      const unreadable = loads.pop()!;
      expect(unreadable.status.state).toBe('unreadable');
      expect(unreadable.index).toBe(loaded.index);

      fs.rmdirSync(artifact);
      fs.writeFileSync(artifact, JSON.stringify({ nodes: {}, sources: {}, macros: {} }));
      watcher.reload();
      const recovered = loads.pop()!;
      expect(recovered.status.state).toBe('loaded');
      expect(recovered.index?.getModel('jaffle_shop', 'customers')).toBeUndefined();
    } finally {
      watcher.dispose();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
