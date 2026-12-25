// 以一次性的本機資料執行真正的 Dash HTTP 服務與開發登入。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { parseArgs } = require('node:util');

const { values } = parseArgs({ options: {
  role: { type: 'string', default: 'admin' },
  port: { type: 'string', default: '3110' },
  plugin: { type: 'string', multiple: true },
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log([
    'node tests/preview.js [--role admin|user] [--port 3110] [--plugin <套件目錄>]',
    '使用 --port 0 自動選埠。開啟輸出的登入網址，Ctrl+C 結束並清除暫存資料。',
    '--plugin 可重複指定，將套件複製到這次預覽的外掛目錄並安裝；功能外掛與語言包會啟用，主題會套用。',
  ].join('\n'));
  process.exit(0);
}
if (!['admin', 'user'].includes(values.role)) throw new Error('角色請選擇 admin 或 user。');
const port = Number(values.port);
if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port > 65535) throw new Error('埠號範圍為 0–65535。');

const root = path.resolve(__dirname, '..');
// 預覽會切換工作目錄，先以呼叫端目錄解析套件路徑。
const pluginSources = (values.plugin || []).map(source => path.resolve(source));
const tempRoot = fs.realpathSync(os.tmpdir());
const directory = fs.mkdtempSync(path.join(tempRoot, 'scresdash-preview-'));
let db;
process.on('exit', () => {
  db?.close();
  if (path.dirname(directory) === tempRoot && path.basename(directory).startsWith('scresdash-preview-')) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
if (process.send) process.on('disconnect', () => process.exit(0));

// 從空目錄載入 env，避免讀取 checkout 的 .env 或沿用父程序的站點設定。
process.chdir(directory);
for (const key of Object.keys(process.env)) {
  if (!/^(SystemRoot|windir|PATH|PATHEXT|TMP|TEMP|TMPDIR|LANG|LC_ALL|TZ)$/i.test(key)) delete process.env[key];
}
Object.assign(process.env, {
  NODE_ENV: 'development',
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
  APP_URL: 'http://127.0.0.1',
  ALLOW_DEV_LOGIN: 'true',
  DATABASE_DRIVER: 'sqlite',
  DATABASE_AUTO_INIT: 'true',
  DATABASE_PATH: path.join(directory, 'preview.sqlite'),
  DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
  // The preview never contacts GitHub; mock /api/admin/update to review update states.
  DASH_UPDATE_MODE: 'off',
});
const env = require('../src/env');
require('../src/lib/siteImages'); // 站點圖片同樣留在預覽目錄。
process.chdir(root);
globalThis.fetch = () => { throw new Error('隔離預覽已停用伺服器對外請求。'); };

// 資料庫的操作都是非同步的，先準備好示範帳號再啟動服務。
async function main() {
  db = require('../src/db');
  await db.init();
  const demoId = '000000000000000001';
  for (const [id, name] of [[demoId, 'Demo User'], ['000000000000000002', '預覽成員']]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: name, email: `user${id.slice(-1)}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
  }
  await db.updateUserAdmin(demoId, values.role === 'admin');

  // 套件以複本載入，避免預覽改動開發中的目錄；修改後重新啟動預覽即可看到新內容。
  if (pluginSources.length) {
    const { readManifestFile } = require('../src/services/pluginManifest');
    const plugins = require('../src/services/plugins');
    for (const source of pluginSources) {
      let item;
      try { item = readManifestFile(source); } catch (error) {
        throw new Error(`${source} 無法載入：${error.message}${error.field ? `（${error.field}）` : ''}。可用 npm run plugin:check 查看原因。`);
      }
      const target = path.join(process.env.DASH_PLUGINS_DIR, 'packages', item.id, item.version);
      fs.cpSync(source, target, { recursive: true, filter: file =>
        !path.relative(source, file).split(/[\\/]/).some(part => part === '.git' || part === 'node_modules') });
      const installed = plugins.catalog().items.some(entry => entry.id === item.id && entry.installed);
      plugins.applyAction({ id: item.id, action: installed ? 'update' : 'install', version: item.version });
      plugins.applyAction({ id: item.id, action: item.category === 'theme' ? 'activate' : 'enable' });
      console.log(`已載入套件 ${item.name}（${item.id}@${item.version}）。`);
    }
  }

  // 正式服務的進入點會自行 listen。只在本測試程序攔截這一次建立，固定到 loopback。
  const createServer = http.createServer;
  http.createServer = (...args) => {
    http.createServer = createServer;
    const server = createServer(...args);
    const listen = server.listen;
    server.listen = (_configuredPort, onReady) => listen.call(server, port, '127.0.0.1', () => {
      env.port = server.address().port;
      env.appUrl = `http://127.0.0.1:${env.port}`;
      env.discord.redirectUri = env.appUrl + '/auth/discord/callback';
      onReady();
      console.log(`隔離預覽（${values.role}）登入網址：${env.appUrl}/auth/discord`);
      process.send?.({ origin: env.appUrl, role: values.role });
    });
    return server;
  };
  require('../src/server');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
