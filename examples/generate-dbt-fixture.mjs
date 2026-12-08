import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const [size = 'compat', ...extra] = process.argv.slice(2);
const counts = new Map([
  ['compat', 24],
  ['demo', 512],
  ['1000', 1000],
  ['5000', 5000],
  ['10000', 10000],
]);
const count = counts.get(size);
if (count === undefined || extra.length) {
  process.stderr.write(
    'Usage: node examples/generate-dbt-fixture.mjs [compat|demo|1000|5000|10000]\n',
  );
  process.exit(1);
}

const examples = dirname(fileURLToPath(import.meta.url));
const output = join(examples, 'generated');
mkdirSync(output, { recursive: true });
const jaffle = join(examples, 'jaffle');
const project = mkdtempSync(join(output, `${size}-`));

function write(path, content) {
  const file = join(project, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

write(
  'dbt_project.yml',
  `name: fixture_shop
version: '1.0'
profile: fixture_shop
model-paths: [models]
`,
);
write(
  'profiles.yml',
  `fixture_shop:
  target: dev
  outputs:
    dev:
      type: duckdb
      path: ':memory:'
      threads: 1
`,
);
if (size === 'demo') {
  write('models/overview.sql', 'select 1 as id\n');
} else {
  write('packages.yml', 'packages:\n  - local: vendor/fixture_pkg\n');
  write('vendor/fixture_pkg/dbt_project.yml', "name: fixture_pkg\nversion: '1.0'\n");
  write('vendor/fixture_pkg/models/shared_orders.sql', 'select 1 as id\n');
  write('models/orders_v1.sql', 'select 1 as id\n');
  write('models/orders_v2.sql', 'select 2 as id\n');
  write(
    'models/properties.yml',
    `version: 2
models:
  - name: orders
    latest_version: 2
    versions:
      - v: 1
      - v: 2
  - name: overview
    columns:
      - name: id
        data_tests: [not_null]
sources:
  - name: raw
    tables:
      - name: payments
`,
  );
  write(
    'models/overview.sql',
    `select id from {{ ref('orders', version=1) }}
union all select id from {{ ref('orders') }}
union all select id from {{ ref('fixture_pkg', 'shared_orders') }}
union all select id from {{ source('raw', 'payments') }}
`,
  );
}

const name = (i) => `model_${String(i).padStart(5, '0')}`;
for (let i = 0; i < count; i++) {
  const parents = i < 16 ? ['overview'] : [name(i - 16), name(Math.floor(i / 2))];
  write(
    `models/generated/${name(i)}.sql`,
    parents.map((parent) => `select id from {{ ref('${parent}') }}\n`).join('union all '),
  );
}
if (size !== 'compat') {
  for (const [file, terms] of [
    ['report', 128],
    ['wide_report', 512],
  ]) {
    const selects = Array.from({ length: terms }, (_, i) => {
      const model = name(count - 1 - i);
      return `-- Select a branch from ${model}\nselect id\nfrom {{ ref('${model}') }}\n`;
    });
    const intro =
      size === 'demo'
        ? '-- Try completion or hover inside a ref(), then follow a parent in the dbt sidebar.\n\n'
        : '';
    write(`models/${file}.sql`, intro + selects.join('\nunion all\n\n'));
  }
}

for (const command of size === 'demo' ? ['parse'] : ['deps', 'parse']) {
  const result = spawnSync(
    'uv',
    ['run', '--project', jaffle, '--locked', 'dbt', command, '--profiles-dir', '.'],
    { cwd: project, stdio: ['ignore', 2, 2] },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
process.stdout.write(`${project}\n`);
