import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { URI, Utils } from 'vscode-uri';
import { computeDiagnostics } from '../diagnostics';
import { provideDefinition } from '../definition';
import { Index, parseManifest } from '../manifest';
import { getModelInfo } from '../modelInfo';

const dir = process.env.DBT_FIXTURE_DIR;
if (!dir) throw new Error('Set DBT_FIXTURE_DIR to the generated dbt project directory.');
const root = URI.file(dir);
const uri = (path: string) => Utils.joinPath(root, path).toString();
const index = Index.build(
  parseManifest(readFileSync(join(dir, 'target/manifest.json'), 'utf8')),
  root.toString(),
  'fixture_shop',
);

describe('dbt-generated compatibility manifest', () => {
  it('uses dbt-resolved dependencies for explicit and default model versions, packages and sources', () => {
    const info = getModelInfo(index, uri('models/overview.sql'));
    expect(info?.parents).toHaveLength(4);
    expect(info?.parents).toEqual(
      expect.arrayContaining([
        { name: 'orders', type: 'model', uri: uri('models/orders_v1.sql') },
        { name: 'orders', type: 'model', uri: uri('models/orders_v2.sql') },
        expect.objectContaining({ name: 'shared_orders', type: 'model' }),
        { name: 'payments', type: 'source', uri: uri('models/properties.yml') },
      ]),
    );
    expect(info?.columns).toContainEqual({ name: 'id', description: '', tests: ['not_null'] });
  });

  it('navigates to a source and distinguishes valid references from missing ones', () => {
    const text = `{{ source('raw', 'payments') }}
{{ ref('fixture_pkg', 'shared_orders') }}
{{ ref('missing_model') }}`;
    const offset = text.indexOf('payments');
    expect(provideDefinition(index, text, offset)?.uri).toBe(uri('models/properties.yml'));
    const document = TextDocument.create(uri('models/overview.sql'), 'sql', 1, text);
    expect(computeDiagnostics(index, document).map((diagnostic) => diagnostic.message)).toEqual([
      "dbt: model 'missing_model' not found in manifest.",
    ]);
  });
});
