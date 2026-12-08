import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const generator = fileURLToPath(new URL('../examples/generate-dbt-fixture.mjs', import.meta.url));
const project = execFileSync(process.execPath, [generator, 'demo'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
}).trim();
const output = new URL('./generated/', import.meta.url);

try {
  const paths = ['dbt_project.yml', 'target/manifest.json'];
  for (const entry of readdirSync(join(project, 'models'), {
    recursive: true,
    withFileTypes: true,
  })) {
    if (entry.isFile()) paths.push(relative(project, join(entry.parentPath, entry.name)));
  }
  const files = paths
    .sort()
    .map((path) => [path.split(sep).join('/'), readFileSync(join(project, path), 'utf8')]);
  mkdirSync(output, { recursive: true });
  writeFileSync(new URL('large-project.json', output), JSON.stringify(files));
} finally {
  rmSync(project, { recursive: true, force: true });
}
