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
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log('node tests/preview.js [--role admin|user] [--port 3110]\n使用 --port 0 自動選埠。開啟輸出的登入網址，Ctrl+C 結束並清除暫存資料。');
  process.exit(0);
}
if (!['admin', 'user'].includes(values.role)) throw new Error('角色請選擇 admin 或 user。');
const port = Number(values.port);
if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port > 65535) throw new Error('埠號範圍為 0–65535。');

const root = path.resolve(__dirname, '..');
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
process.chdir(root);
globalThis.fetch = () => { throw new Error('隔離預覽已停用伺服器對外請求。'); };

db = require('../src/db');
db.init();
const demoId = '000000000000000001';
for (const [id, name] of [[demoId, 'Demo User'], ['000000000000000002', '預覽成員']]) {
  db.upsertUserFromDiscord({ discord_id: id, discord_name: name, email: `user${id.slice(-1)}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
}
db.updateUserAdmin(demoId, values.role === 'admin');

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
