const path = require('node:path');
const { pathToFileURL } = require('node:url');

// 兩個 coding agent 共用同一份 openwiki/ 與 Claims，只各自安裝本機 Skill 與 MCP 設定。
const HOSTS = [
  { id: 'codex', restart: 'Restart Codex in this repository to load it.' },
  { id: 'claude', restart: 'Restart Claude Code in this repository and approve the project MCP server.' },
];

async function main() {
  const root = path.resolve(__dirname, '..');
  const installRoot = path.join(root, 'node_modules/openwiki/dist/integrations/install');
  const { HostIntegrationInstaller } = await import(pathToFileURL(path.join(installRoot, 'installer.js')).href);
  const { HOST_TARGETS } = await import(pathToFileURL(path.join(installRoot, 'registry.js')).href);
  const installer = new HostIntegrationInstaller();
  for (const host of HOSTS) {
    const target = HOST_TARGETS[host.id];
    const args = ['--no-install', 'openwiki', 'mcp', '--host', host.id];
    // Claude Code 在原生 Windows 需經 cmd /c 才能啟動 npx。
    const mcpServerCommand = host.id === 'claude' && process.platform === 'win32'
      ? { command: 'cmd', args: ['/c', 'npx', ...args] }
      : { command: 'npx', args };
    const result = await installer.install(target, { scope: 'project', root, mcpServerCommand });
    console.log(`OpenWiki ${target.displayName} integration ${result.changed ? 'installed' : 'already installed'}. ${host.restart}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
