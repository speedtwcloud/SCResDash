#!/usr/bin/env node
// Installs Dash the way docs/setup describes, on a MySQL server nobody has logged in to.
//
// MySQL 8 remembers a password after the first login and then skips part of the handshake, so
// a test account that was used before hides connection problems (v0.7.0 shipped with one).
// Every run therefore starts a new container and account, and restarts MySQL to forget again.
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const { parseArgs } = require('node:util');
const { updateEnv } = require('./env-file');

const ROOT = path.join(__dirname, '..');
const IMAGE = 'mysql:8.4';
const usage = `用法：npm run release:check-install [-- --archive <dash.tar.gz> | --ref <Git 標籤或提交>] [--image <mysql:版本 | mariadb:版本>]

用全新的資料庫容器（預設 ${IMAGE}）與帳號，照 docs/setup 安裝一次 Dash，並確認資料庫重開後能自動恢復。
預設從目前的 HEAD 打包。需要 Linux、Docker、Git、tar 與 npm。容器與暫存檔結束後會刪除，
不會碰現有的 .env、資料庫與服務。`;

function run(command, args, { label = `${command} ${args[0]}`, ...options } = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  if (result.error) throw new Error(`${label} 無法執行：${result.error.message}`);
  if (result.status !== 0) throw new Error(`${label} 失敗（結束代碼 ${result.status}）。\n${`${result.stdout}${result.stderr}`.trim()}`);
  return result.stdout;
}

// The statements a site owner copies from the guide, so the guide itself is checked too.
function documentedSql(password) {
  const guide = fs.readFileSync(path.join(ROOT, 'docs/setup/configuration.md'), 'utf8');
  const sql = guide.split(/^### MySQL$/m)[1]?.match(/^```sql\r?\n([\s\S]*?)^```/m)?.[1];
  if (!sql?.includes("CREATE USER 'dash'@'127.0.0.1' IDENTIFIED BY '換成你的密碼';")) {
    throw new Error('docs/setup/configuration.md 的資料庫帳號建立指令已改變，請同步調整這支檢查。');
  }
  return sql.replace('換成你的密碼', password);
}

// MariaDB's image has its own client and no X Protocol port to turn off.
function databaseServer(image) {
  const mariadb = /(?:^|\/)mariadb(?::|$)/.test(image);
  return { label: mariadb ? 'MariaDB' : 'MySQL', client: mariadb ? 'mariadb' : 'mysql', options: mariadb ? [] : ['--mysqlx=OFF'] };
}

async function freePort() {
  const server = net.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

// Waits for the server greeting without logging in, which would warm the login cache.
async function mysqlReady(port, container) {
  for (const deadline = Date.now() + 120000; Date.now() < deadline; await sleep(500)) {
    const greeted = await new Promise((resolve) => {
      const socket = net.connect(port, '127.0.0.1');
      const done = (value) => { socket.destroy(); resolve(value); };
      socket.setTimeout(2000, () => done(false));
      socket.once('data', (data) => done(data[4] === 10));
      socket.once('error', () => done(false));
      socket.once('close', () => done(false));
    });
    if (greeted) return;
  }
  throw new Error(`MySQL 沒有在 2 分鐘內就緒。\n${spawnSync('docker', ['logs', '--tail', '20', container], { encoding: 'utf8' }).stderr}`);
}

async function main() {
  const { values } = parseArgs({ options: { archive: { type: 'string' }, ref: { type: 'string' }, image: { type: 'string', default: IMAGE }, help: { type: 'boolean', short: 'h' } } });
  if (values.help) return console.log(usage);
  if (values.archive && values.ref) throw new Error(`--archive 與 --ref 只能擇一。\n${usage}`);
  if (process.platform !== 'linux') throw new Error('這支檢查需要 Linux 與 Docker，可在 Linux 主機執行，或查看 GitHub Actions 的「全新 MySQL 8 安裝」。');
  run('docker', ['info'], { label: 'Docker' });

  const { image } = values;
  const { label, client, options } = databaseServer(image);
  const container = `dash-install-check-${randomBytes(6).toString('hex')}`;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-install-check-'));
  const site = path.join(directory, 'site');
  let dash;
  let log = '';
  const cleanUp = () => {
    dash?.kill('SIGKILL');
    spawnSync('docker', ['rm', '--force', '--volumes', container], { stdio: 'ignore' });
    fs.rmSync(directory, { recursive: true, force: true });
  };
  for (const [signal, code] of [['SIGHUP', 129], ['SIGINT', 130], ['SIGTERM', 143]]) process.once(signal, () => { cleanUp(); process.exit(code); });

  try {
    const archive = values.archive ? path.resolve(values.archive) : path.join(directory, 'dash.tar.gz');
    if (!values.archive) run('git', ['-C', ROOT, 'archive', '--format=tar.gz', '-o', archive, values.ref || 'HEAD']);
    fs.mkdirSync(site);
    run('tar', ['-xzf', archive, '-C', site]);
    console.log(`1. 封包：${values.archive || values.ref || 'HEAD'}（v${JSON.parse(fs.readFileSync(path.join(site, 'package.json'), 'utf8')).version}）`);

    // The site must read its own .env, not settings of the shell that runs this check.
    const env = { ...process.env };
    for (const [, name] of fs.readFileSync(path.join(site, '.env.example'), 'utf8').matchAll(/^([A-Z_0-9]+)=/gm)) delete env[name];
    const npm = (...args) => run('npm', args, { cwd: site, env, label: `npm ${args.join(' ')}` });
    npm('ci', '--omit=dev');
    console.log('2. npm ci --omit=dev：完成');

    const mysqlPort = await freePort();
    const rootPassword = randomBytes(24).toString('hex');
    run('docker', ['run', '--detach', '--name', container, '--network', 'host', '--env', 'MYSQL_ROOT_PASSWORD', image,
      `--port=${mysqlPort}`, '--bind-address=127.0.0.1', ...options], { env: { ...process.env, MYSQL_ROOT_PASSWORD: rootPassword } });
    await mysqlReady(mysqlPort, container);
    const password = randomBytes(24).toString('hex');
    run('docker', ['exec', '--interactive', '--env', 'MYSQL_PWD', container, client, '--user=root', '--batch'],
      { input: documentedSql(password), env: { ...process.env, MYSQL_PWD: rootPassword }, label: '文件的資料庫帳號建立指令' });
    console.log('3. 照文件建立 dash 帳號：完成');

    const port = await freePort();
    npm('run', 'environment:init');
    const envFile = path.join(site, '.env');
    // What the settings wizard saves for a database server on the same host.
    fs.writeFileSync(envFile, updateEnv(fs.readFileSync(envFile, 'utf8'), {
      NODE_ENV: 'production', PORT: port, APP_URL: 'https://dash.example.com', ALLOW_DEV_LOGIN: 'false',
      DATABASE_DRIVER: 'mysql', MYSQL_HOST: '127.0.0.1', MYSQL_PORT: mysqlPort, MYSQL_DATABASE: 'dash',
      MYSQL_USER: 'dash', MYSQL_PASSWORD: password, MYSQL_TLS: 'false',
    }));
    // The guide leaves creating the database to the setup, which looks for it with this check first.
    const [found] = JSON.parse(run(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/setup-check.js', '--json', 'database'], { cwd: site, env, label: '資料庫檢查' })).database;
    if (found.state !== 'missing') throw new Error(`資料庫還沒建立，檢查卻回報 ${found.state}：${found.text}`);
    npm('run', 'db:init');
    console.log(`4. 第一次登入 ${label} 並建立資料庫：完成`);

    dash = spawn(process.execPath, ['src/server.js'], { cwd: site, env, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [dash.stdout, dash.stderr]) stream.on('data', (data) => { log += data; });
    const base = `http://127.0.0.1:${port}`;
    for (const deadline = Date.now() + 30000; !log.includes('HTTP: listening'); await sleep(200)) {
      if (dash.exitCode !== null) throw new Error('Dash 啟動後就結束了。');
      if (Date.now() > deadline) throw new Error('Dash 沒有在 30 秒內啟動。');
    }
    const home = await fetch(`${base}/`, { redirect: 'manual' });
    if (home.status !== 302 || home.headers.get('location') !== '/dashboard') throw new Error(`首頁回應 ${home.status}，應導向 /dashboard。`);

    async function visit(label, cookie) {
      const response = await fetch(`${base}/api/bootstrap`, { headers: cookie ? { Cookie: cookie } : {} });
      if (response.status !== 200) throw new Error(`${label}回應 ${response.status}：${await response.text()}`);
      return response.headers.getSetCookie()[0]?.split(';')[0];
    }
    const session = await visit('第一個請求');
    console.log('5. 啟動 Dash 並回應請求：完成');

    // A new visitor starts with a write, a returning one with a read.
    for (const [request, cookie] of [['寫入', undefined], ['讀取', session]]) {
      run('docker', ['restart', container]);
      await mysqlReady(mysqlPort, container);
      const renewed = await visit(`${label} 重開後的第一個請求（${request}）`, cookie);
      if (cookie && renewed) throw new Error(`${label} 重開後，原本的 session 沒有保留。`);
    }
    console.log(`6. ${label} 重開後，第一個寫入與第一個讀取都成功：完成`);
    console.log(`全新安裝檢查通過（${image}）。`);
  } catch (error) {
    if (log) error.message += `\nDash 日誌：\n${log.trim().split('\n').slice(-20).join('\n')}`;
    throw error;
  } finally {
    cleanUp();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`全新安裝檢查未通過：${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { IMAGE, documentedSql, freePort, mysqlReady, run };
