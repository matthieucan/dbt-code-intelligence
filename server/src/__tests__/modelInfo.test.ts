import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { Index } from '../manifest';
import { getModelInfo } from '../modelInfo';

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.fixture.json'), 'utf8'));
const idx = Index.build(manifest, 'file:///proj', 'jaffle_shop');

describe('getModelInfo', () => {
  it('builds parents (incl. re-keyed sources) and children for a model', () => {
    const info = getModelInfo(idx, 'file:///proj/models/marts/customers.sql')!;
    expect(info.name).toBe('customers');
    expect(info.config).toMatchObject({ materialized: 'table' });
    expect(info.tests.map((t) => t.name).sort()).toEqual(['not_null', 'unique']);
    expect(info.parents.map((p) => `${p.type}:${p.name}`).sort()).toEqual([
      'model:stg_customers',
      'source:payments',
    ]);
    expect(info.columns.find((c) => c.name === 'customer_id')?.tests.sort()).toEqual([
      'not_null',
      'unique',
    ]);
  });

  it('resolves a model from its yml property file (patch_path)', () => {
    const info = getModelInfo(idx, 'file:///proj/models/marts/customers.yml')!;
    expect(info.name).toBe('customers');
    expect(info.parents.map((p) => p.name).sort()).toEqual(['payments', 'stg_customers']);
  });

  it('resolves a source file to its children', () => {
    const info = getModelInfo(idx, 'file:///proj/models/staging/_sources.yml')!;
    expect(info.name).toBe('payments');
    expect(info.children.map((c) => c.name).sort()).toEqual(['customers', 'stg_customers']);
  });

  it('keeps the first model when multiple models share a YAML file in a virtual workspace', () => {
    const shared = Index.build(
      {
        nodes: Object.fromEntries(
          ['first', 'second'].map((name) => [
            `model.project.${name}`,
            {
              resource_type: 'model',
              name,
              package_name: 'project',
              original_file_path: `models/${name}.sql`,
              patch_path: 'project://models/shared properties.yml',
            },
          ]),
        ),
      },
      'demo://workspace/Jaffle%20Shop',
      'project',
    );
    const yaml = 'demo://workspace/Jaffle%20Shop/models/shared%20properties.yml';
    expect(getModelInfo(shared, yaml)?.name).toBe('first');
    expect(getModelInfo(shared, 'demo://workspace/Jaffle%20Shop/models/second.sql')?.name).toBe(
      'second',
    );
  });

  it('returns null for an unknown file', () => {
    expect(getModelInfo(idx, 'file:///proj/models/unknown.sql')).toBeNull();
  });
});
