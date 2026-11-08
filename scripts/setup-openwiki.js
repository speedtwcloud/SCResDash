const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function main() {
  const root = path.resolve(__dirname, '..');
  const installRoot = path.join(root, 'node_modules/openwiki/dist/integrations/install');
  const { HostIntegrationInstaller } = await import(pathToFileURL(path.join(installRoot, 'installer.js')).href);
  const { HOST_TARGETS } = await import(pathToFileURL(path.join(installRoot, 'registry.js')).href);
  const result = await new HostIntegrationInstaller().install(HOST_TARGETS.codex, {
    scope: 'project',
    root,
    mcpServerCommand: { command: 'npx', args: ['--no-install', 'openwiki', 'mcp', '--host', 'codex'] },
  });
  console.log(`OpenWiki Codex integration ${result.changed ? 'installed' : 'already installed'}. Restart Codex in this repository to load it.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
