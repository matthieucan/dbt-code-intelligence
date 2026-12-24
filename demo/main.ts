import { initialize } from '@codingame/monaco-vscode-api';
import { ExtensionHostKind, registerExtension } from '@codingame/monaco-vscode-api/extensions';
import { URI } from '@codingame/monaco-vscode-api/vscode/vs/base/common/uri';
import type { IExtensionManifest } from '@codingame/monaco-vscode-api/vscode/vs/platform/extensions/common/extensions';
import getConfigurationServiceOverride from '@codingame/monaco-vscode-configuration-service-override';
import getExplorerServiceOverride from '@codingame/monaco-vscode-explorer-service-override';
import getExtensionsServiceOverride from '@codingame/monaco-vscode-extensions-service-override';
import { initFile } from '@codingame/monaco-vscode-files-service-override';
import getLanguagesServiceOverride from '@codingame/monaco-vscode-languages-service-override';
import getMarkersServiceOverride from '@codingame/monaco-vscode-markers-service-override';
import getModelServiceOverride from '@codingame/monaco-vscode-model-service-override';
import getNotificationsServiceOverride from '@codingame/monaco-vscode-notifications-service-override';
import getOutputServiceOverride from '@codingame/monaco-vscode-output-service-override';
import getSearchServiceOverride from '@codingame/monaco-vscode-search-service-override';
import getTextMateServiceOverride from '@codingame/monaco-vscode-textmate-service-override';
import getThemeServiceOverride from '@codingame/monaco-vscode-theme-service-override';
import getWorkbenchServiceOverride from '@codingame/monaco-vscode-workbench-service-override';
import '@codingame/monaco-vscode-sql-default-extension';
import '@codingame/monaco-vscode-theme-defaults-default-extension';
import '@codingame/monaco-vscode-yaml-default-extension';

import editorWorker from '@codingame/monaco-vscode-api/workers/editor.worker?worker&url';
import extensionHostWorker from '@codingame/monaco-vscode-api/workers/extensionHost.worker?worker&url';
import outputWorker from '@codingame/monaco-vscode-output-service-override/worker?worker&url';
import textMateWorker from '@codingame/monaco-vscode-textmate-service-override/worker?worker&url';
import extensionUrl from '../dist/extension-web.js?url';
import serverUrl from '../dist/server-web.js?url';
import manifest from '../examples/jaffle/target/manifest.json?raw';
import sidebarIconUrl from '../media/dbt-sparkles.svg?url';
import extensionIconUrl from '../media/dbt-sparkles.png?url';
import extensionManifest from '../package.json';

const workbench = document.getElementById('workbench')!;
const loading = document.getElementById('loading')!;
const workspace = URI.file('/jaffle');

const workerUrls: Partial<Record<string, string>> = {
  editorWorkerService: editorWorker,
  extensionHostWorkerMain: extensionHostWorker,
  OutputLinkDetectionWorker: outputWorker,
  TextMateWorker: textMateWorker,
};

window.MonacoEnvironment = {
  getWorkerUrl: (_moduleId: string, label: string) => workerUrls[label],
  getWorkerOptions: (_moduleId: string, label: string) =>
    workerUrls[label] === undefined ? undefined : { type: 'module' as const },
};

const fixturePrefix = '../examples/jaffle/';
const fixtureFiles = import.meta.glob<string>(
  [
    '../examples/jaffle/{macros,models,seeds,tests}/**/*.{sql,yml,csv}',
    '../examples/jaffle/dbt_project.yml',
  ],
  { query: '?raw', import: 'default', eager: true },
);

async function startWorkbench() {
  // CodinGame's default file provider is a writable, page-local memory filesystem.
  for (const [source, contents] of Object.entries(fixtureFiles)) {
    await initFile(URI.joinPath(workspace, source.slice(fixturePrefix.length)), contents);
  }
  await initFile(URI.joinPath(workspace, 'target/manifest.json'), manifest);
  const { properties } = extensionManifest.contributes.configuration;
  await initFile(
    URI.joinPath(workspace, '.vscode/settings.json'),
    JSON.stringify(
      {
        'dbt.modelActions': properties['dbt.modelActions'].default,
        'dbt.projectActions': properties['dbt.projectActions'].default,
      },
      null,
      2,
    ) + '\n',
  );

  const extension = registerExtension(
    extensionManifest as IExtensionManifest,
    ExtensionHostKind.LocalWebWorker,
  );
  // Keep the extension-relative paths used by VS Code and by the browser extension's Worker.
  for (const [path, url] of [
    [extensionManifest.browser, extensionUrl],
    ['dist/server-web.js', serverUrl],
    [extensionManifest.icon, extensionIconUrl],
    ['media/dbt-sparkles.svg', sidebarIconUrl],
  ]) {
    extension.registerFileUrl(path, new URL(url, document.baseURI).href);
  }

  await initialize(
    {
      ...getConfigurationServiceOverride(),
      ...getExplorerServiceOverride(),
      ...getExtensionsServiceOverride({ enableWorkerExtensionHost: true }),
      ...getLanguagesServiceOverride(),
      ...getMarkersServiceOverride(),
      ...getModelServiceOverride(),
      ...getNotificationsServiceOverride(),
      ...getOutputServiceOverride(),
      ...getSearchServiceOverride(),
      ...getTextMateServiceOverride(),
      ...getThemeServiceOverride(),
      ...getWorkbenchServiceOverride(),
    },
    workbench,
    {
      workspaceProvider: {
        workspace: { folderUri: workspace },
        trusted: true,
        open: async () => false,
      },
      configurationDefaults: {
        'workbench.colorTheme': 'Dark Modern',
        'workbench.startupEditor': 'none',
        'workbench.secondarySideBar.defaultVisibility': 'hidden',
        'telemetry.telemetryLevel': 'off',
      },
      productConfiguration: {
        nameShort: 'dbt Code Intelligence',
        nameLong: 'dbt Code Intelligence Demo',
        // Never use Code OSS's default external webview host.
        webviewContentExternalBaseUrlTemplate: '',
      },
      defaultLayout: {
        editors: [{ uri: URI.joinPath(workspace, 'models/marts/fct_orders.sql') }],
        views: [{ id: 'dbt.projectActions' }],
        force: true,
      },
    },
    { userHome: URI.file('/') },
  );
}

startWorkbench().then(
  () => loading.remove(),
  (error: unknown) => {
    console.error('Unable to open the dbt Code Intelligence demo:', error);
    loading.textContent = 'Could not open the Jaffle Shop demo. Reload the page to try again.';
  },
);
