const esbuild = require('esbuild');

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const shared = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vscode'],
  sourcemap: !production,
  minify: production,
  logLevel: 'info',
};

const targets = [
  { entryPoints: ['client/src/extension.ts'], outfile: 'dist/extension.js' },
  { entryPoints: ['server/src/server.ts'], outfile: 'dist/server.js' },
  {
    entryPoints: ['client/src/browser.ts'],
    outfile: 'dist/extension-web.js',
    platform: 'browser',
  },
  {
    entryPoints: ['server/src/browser.ts'],
    outfile: 'dist/server-web.js',
    platform: 'browser',
    format: 'iife',
  },
];

async function main() {
  const ctxs = await Promise.all(targets.map((t) => esbuild.context({ ...shared, ...t })));
  if (watch) {
    await Promise.all(ctxs.map((c) => c.watch()));
  } else {
    await Promise.all(ctxs.map((c) => c.rebuild()));
    await Promise.all(ctxs.map((c) => c.dispose()));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
