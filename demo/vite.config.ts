import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'esnext',
    // The extension host needs real URLs for its iframe and nested classic worker.
    assetsInlineLimit: 0,
  },
  worker: { format: 'es' },
  plugins: [
    {
      name: 'vscode-inline-css',
      enforce: 'pre',
      async resolveId(source, importer, options) {
        if (!source.endsWith('.css')) return;
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (resolved?.id.includes('/node_modules/@codingame/monaco-vscode-')) {
          // CodinGame imports CSS as text to inject into the workbench container.
          return { ...resolved, id: `${resolved.id}?inline` };
        }
      },
    },
  ],
});
