#!/usr/bin/env node
// Updates a throwaway site to a signed package before it is published, the way an administrator does:
// the previous release runs under systemd and its own update button installs the new one.
//
// A published release reaches every site at once, so this has to happen first. GitHub is replaced by
// scripts/local-release-source.js; checking the real download stays a step after publishing.
//
// The previous release downloads, backs up and swaps the files, so the new version's updater does
// nothing in that run. A second update, to a copy with a higher version number, runs it as well.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, generateKeyPairSync, randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');
const { parseArgs } = require('node:util');
const { IMAGE, documentedSql, freePort, mysqlReady, run } = require('./check-fresh-install');
const { updateEnv } = require('./env-file');
const signature = require('../src/services/update/signature');

const DATABASES = ['sqlite', 'mysql'];
// Written out instead of read from trust.json, so a wrong name there is noticed.
const REPOSITORY = 'speedtwcloud/SCResDash';
const MEMBER = '100000000000000001';
const ADMIN = '100000000000000002';
// Rows that change while the site is used. Every other table must stay the same.
const ACTIVITY = new Set(['sessions', 'user_log', 'api_audit', 'api_idempotency', 'api_rate_limits', 'app_migration']);
// Dash stamps the settings row at every start.
const STAMPED = { config: ['updated_at'] };
const usage = `用法：npm run release:check-upgrade -- --archive <dash.tar.gz> [--from <vX.Y.Z | dash.tar.gz>] [--database <sqlite | mysql>]

在發布前，讓隔離的測試站從上一版更新到簽好的封包，再用新版的更新器更新一次。
封包旁要有 dash.tar.gz.sig。--from 預設是 GitHub 上最新的正式版，--database 預設兩種都測。
需要 Linux、systemd、root 權限、tar 與 npm，測 MySQL 時還需要 Docker。
測試用的服務、容器與檔案結束後會刪除，不會碰現有的站點、資料庫與服務。`;

// Newest first. An interrupt can come while anything is still starting, so each thing registers here
// before it exists, and the same list runs after a normal end, an error and a signal. Anything left
// behind fails the check.
const cleanups = [];
let leftovers = 0;
function cleanUp(remaining = 0) {
  while (cleanups.length > remaining) {
    try { cleanups.pop()(); } catch (error) {
      leftovers++;
      process.exitCode = 1;
      console.error(`沒有清理完成，請手動處理：${error.message}`);
    }
  }
}

function temporaryDirectory() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-upgrade-check-'));
  cleanups.push(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

const read = (file) => fs.readFileSync(file, 'utf8');
const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const versionOf = (directory) => JSON.parse(read(path.join(directory, 'package.json'))).version;

// Two members with different balances, so a value that lands on the wrong member is noticed.
const SEED = `
const db = require('./src/db'), auth = require('./src/services/auth');
(async () => {
  await db.init();
  for (const [id, name, coin] of [['${MEMBER}', 'Member', 100], ['${ADMIN}', 'Admin', 250]]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: name, email: name + '@example.test' }, { inDiscord: true, agreeTerms: true });
    await db.updateUserResources(id, { coin, cpu: coin * 2, ram: coin * 10 });
    await db.createServerRecord({ discord_id: id, ptero_server_id: coin, name: name + ' server', egg_id: 1, node_id: 1, cpu: coin, ram: 512, disk: 1024 });
  }
  await db.updateUserAdmin('${ADMIN}', true);
  await db.updateConfig({ name: 'Upgrade check', default_coin: 42 });
  await db.createRedeemCode({ code: 'UPGRADE-CHECK', max_uses: 5, type: 'reusable', prize_coin: 7 });
  let cookie = '';
  const response = { getHeader() {}, removeHeader() {}, setHeader(name, value) { if (/cookie/i.test(name)) cookie = [].concat(value).pop().split(';')[0]; } };
  const session = await auth.getOrCreateSession({ headers: {} }, response);
  await auth.loginSession(session, '${ADMIN}', response);
  await db.close();
  process.stdout.write('\\n' + cookie);
})().catch((error) => { console.error(error); process.exitCode = 1; });`;

function sqliteDatabase(site) {
  const { DatabaseSync } = require('node:sqlite');
  const open = (file) => (sql) => {
    const connection = new DatabaseSync(file, { readOnly: true });
    try { return connection.prepare(sql).all().map((row) => Object.values(row)[0]); } finally { connection.close(); }
  };
  return {
    settings: { DATABASE_DRIVER: 'sqlite' },
    query: open(path.join(site, 'data/dash.sqlite')),
    tables: "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    columns: (table) => `SELECT name FROM pragma_table_info('${table}')`,
    quote: '"',
    backup: (directory, scratch) => {
      const copy = path.join(scratch, 'backup.sqlite');
      fs.copyFileSync(path.join(directory, 'database.sqlite'), copy);
      return open(copy);
    },
  };
}

async function mysqlDatabase() {
  const container = `dash-upgrade-check-${randomBytes(6).toString('hex')}`;
  const MYSQL_PWD = randomBytes(24).toString('hex');
  const client = (input, database = []) => run('docker', ['exec', '--interactive', '--env', 'MYSQL_PWD', container, 'mysql', '--user=root', '--batch', '--raw', '--default-character-set=utf8mb4', ...database],
    { input, env: { ...process.env, MYSQL_PWD }, label: 'MySQL' });
  const open = (name) => (sql) => client(sql, ['--skip-column-names', name]).split('\n').filter(Boolean);
  const port = await freePort();
  cleanups.push(() => {
    spawnSync('docker', ['rm', '--force', '--volumes', container], { stdio: 'ignore' });
    if (run('docker', ['ps', '--all', '--quiet', '--filter', `name=^/${container}$`]).trim()) throw new Error(`Docker 容器 ${container} 還在。`);
  });
  run('docker', ['run', '--detach', '--name', container, '--network', 'host', '--env', 'MYSQL_ROOT_PASSWORD', IMAGE,
    `--port=${port}`, '--bind-address=127.0.0.1', '--mysqlx=OFF'], { env: { ...process.env, MYSQL_ROOT_PASSWORD: MYSQL_PWD } });
  await mysqlReady(port, container);
  const password = client(documentedSql()).split('\n').find((line) => line.startsWith('dash\t'))?.split('\t')[2];
  if (!password) throw new Error('MySQL 沒有回傳 dash 帳號的密碼。');
  return {
    settings: {
      DATABASE_DRIVER: 'mysql', MYSQL_HOST: '127.0.0.1', MYSQL_PORT: port, MYSQL_DATABASE: 'dash', MYSQL_USER: 'dash', MYSQL_PASSWORD: password, MYSQL_TLS: 'false',
    },
    query: open('dash'),
    tables: 'SHOW TABLES',
    columns: (table) => `SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = '${table}' ORDER BY ordinal_position`,
    quote: '`',
    backup: (directory) => {
      client('DROP DATABASE IF EXISTS upgrade_check; CREATE DATABASE upgrade_check;');
      client(read(path.join(directory, 'database.sql')), ['upgrade_check']);
      return open('upgrade_check');
    },
  };
}

// Every row as JSON. The columns come from the first snapshot, because a release may add new ones.
function snapshot(database, query, columns) {
  columns ||= Object.fromEntries(query(database.tables).filter((table) => !ACTIVITY.has(table)).sort()
    .map((table) => [table, query(database.columns(table)).filter((column) => !STAMPED[table]?.includes(column))]));
  const { quote } = database;
  return { columns, rows: Object.fromEntries(Object.entries(columns).map(([table, names]) => [table,
    query(`SELECT json_array(${names.map((name) => `${quote}${name}${quote}`).join(', ')}) FROM ${quote}${table}${quote}`).map((row) => JSON.stringify(JSON.parse(row))).sort()])) };
}

function compare(label, before, after) {
  const changed = Object.keys(before).filter((table) => JSON.stringify(before[table]) !== JSON.stringify(after[table]));
  if (changed.length) throw new Error(`${label}和更新前不同：${changed.map((table) => `${table}\n  前：${before[table].join('\n      ')}\n  後：${after[table].join('\n      ')}`).join('\n')}`);
}

// The same package under a version no site will ever see, signed with a key that exists only here.
function nextRelease(archive, directory, privateKey) {
  const content = path.join(directory, 'content');
  fs.mkdirSync(content);
  run('tar', ['-xzf', archive, '-C', content]);
  const version = `${versionOf(content).split('.').slice(0, 2).join('.')}.999999`;
  for (const name of ['package.json', 'package-lock.json']) {
    const file = path.join(content, name);
    const data = JSON.parse(read(file));
    data.version = version;
    if (data.packages) data.packages[''].version = version;
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  }
  const release = path.join(directory, 'dash.tar.gz');
  run('tar', ['-czf', release, '-C', content, ...fs.readdirSync(content)]);
  fs.writeFileSync(`${release}.sig`, JSON.stringify(signature.signRelease({ version, file: 'dash.tar.gz', sha256: sha256(release), privateKey })));
  return { archive: release, version };
}

async function checkDatabase(kind, { archive, version, previous }) {
  const name = `dash-upgrade-check-${randomBytes(6).toString('hex')}`;
  const started = cleanups.length;
  const directory = temporaryDirectory();
  const site = path.join(directory, 'site');
  const releases = path.join(directory, 'release');
  const unitFile = `/run/systemd/system/${name}.service`;
  const systemctl = (...args) => run('systemctl', args, { label: `systemctl ${args[0]}` }).trim();
  const property = (key) => systemctl('show', name, '--property', key, '--value');
  try {
    for (const folder of [site, releases, path.join(directory, 'next')]) fs.mkdirSync(folder);
    run('tar', ['-xzf', previous, '-C', site]);
    const from = versionOf(site);
    if (from === version) throw new Error(`上一版和封包都是 v${version}，請用 --from 指定較舊的版本。`);
    const database = kind === 'mysql' ? await mysqlDatabase() : sqliteDatabase(site);

    // The site must read its own .env, not settings of the shell that runs this check.
    const env = { ...process.env, HOME: directory };
    for (const [, key] of read(path.join(site, '.env.example')).matchAll(/^([A-Z_0-9]+)=/gm)) delete env[key];
    const npm = (...args) => run('npm', args, { cwd: site, env, label: `npm ${args.join(' ')}` });
    npm('ci', '--omit=dev');
    npm('run', 'environment:init');
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const port = await freePort();
    const envFile = path.join(site, '.env');
    fs.writeFileSync(envFile, updateEnv(read(envFile), {
      NODE_ENV: 'production', PORT: port, LISTEN_HOST: '127.0.0.1', APP_URL: `http://127.0.0.1:${port}`, ALLOW_DEV_LOGIN: 'false',
      DASH_UPDATE_PUBLIC_KEYS: signature.rawPublicKey(publicKey), ...database.settings,
    }));
    npm('run', 'db:init');
    const cookie = run(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', SEED], { cwd: site, env, label: '建立測試資料' }).split('\n').pop();

    // The documented service file, with this account's home and the local release source added.
    // MySQL runs in a container here; without the change the unit could start the host's own MySQL.
    fs.chmodSync(directory, 0o755);
    run('chown', ['-R', `nobody:${run('id', ['-gn', 'nobody']).trim()}`, site]);
    npm('run', 'setup:service');
    cleanups.push(() => {
      spawnSync('systemctl', ['stop', name], { stdio: 'ignore' });
      fs.rmSync(unitFile, { force: true });
      spawnSync('systemctl', ['daemon-reload'], { stdio: 'ignore' });
      spawnSync('systemctl', ['reset-failed', name], { stdio: 'ignore' });
      if (property('MainPID') !== '0' || property('LoadState') !== 'not-found') throw new Error(`systemd 服務 ${name} 還在。`);
    });
    fs.writeFileSync(unitFile, read(path.join(site, 'data/dash.service')).replaceAll(' mysql.service', '').replace('[Service]\n', `[Service]
Environment=HOME=${path.join(site, 'data')}
Environment=DASH_CHECK_RELEASE_DIR=${releases}
Environment=DASH_CHECK_REPOSITORY=${REPOSITORY}
Environment="NODE_OPTIONS=--require ${path.join(directory, 'local-release-source.js')}"
`));
    fs.copyFileSync(path.join(__dirname, 'local-release-source.js'), path.join(directory, 'local-release-source.js'));
    systemctl('daemon-reload');
    systemctl('start', name);

    const base = `http://127.0.0.1:${port}`;
    const request = (pathname, options = {}) => fetch(base + pathname, { ...options, headers: { Cookie: cookie, ...options.headers }, signal: AbortSignal.timeout(20000) });
    async function bootstrap() {
      for (const deadline = Date.now() + 60000; ; await sleep(300)) {
        const response = await request('/api/bootstrap').catch(() => null);
        if (response?.ok) return response.json();
        if (Date.now() > deadline) throw new Error('Dash 沒有在 1 分鐘內回應。');
      }
    }

    async function update(release, updater) {
      fs.copyFileSync(release.archive, path.join(releases, 'dash.tar.gz'));
      fs.copyFileSync(`${release.archive}.sig`, path.join(releases, 'dash.tar.gz.sig'));
      fs.writeFileSync(path.join(releases, 'version'), release.version);
      const { csrfToken, user } = await bootstrap();
      if (!user) throw new Error('測試管理員沒有登入。');
      const settings = sha256(envFile);
      const before = snapshot(database, database.query);
      const previousProcess = property('MainPID');
      const restarts = Number(property('NRestarts'));
      const post = async (pathname, body) => {
        const response = await request(pathname, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, body: JSON.stringify(body) });
        if (!response.ok) throw new Error(`${pathname} 回應 ${response.status}：${(await response.text()).slice(0, 1000)}`);
      };
      await post('/api/admin/update/check', {});
      await post('/api/admin/update', { version: release.version });

      const statusFile = path.join(site, 'data/update/status.json');
      let status;
      for (const deadline = Date.now() + 5 * 60000; ; await sleep(500)) {
        try { status = JSON.parse(read(statusFile)); } catch { status = null; }
        if (status?.to === release.version && !['running', 'restarting'].includes(status.state)) break;
        if (Date.now() > deadline) throw new Error(`更新沒有在 5 分鐘內結束，停在 ${status?.step || '開始前'}。`);
      }
      const running = await bootstrap();
      if (status.state !== 'succeeded' || versionOf(site) !== release.version) {
        throw new Error(`更新結果是 ${status.state}（${status.message || '沒有訊息'}），目前版本 v${versionOf(site)}。\n${(status.log || []).map((line) => line.text).join('\n')}`);
      }
      if (property('MainPID') === previousProcess || Number(property('NRestarts')) !== restarts + 1) throw new Error('systemd 沒有剛好重新啟動 Dash 一次。');
      if (sha256(envFile) !== settings) throw new Error('.env 在更新後改變。');
      if (running.user?.discord_id !== user.discord_id || JSON.stringify(running.user) !== JSON.stringify(user)) throw new Error('登入狀態或管理員資料在更新後改變。');
      compare('資料', before.rows, snapshot(database, database.query, before.columns).rows);
      if (sha256(path.join(status.backup, '.env')) !== settings) throw new Error('備份的 .env 和更新前不同。');
      compare('備份', before.rows, snapshot(database, database.backup(status.backup, directory), before.columns).rows);
      console.log(`   v${status.from} 更新到 v${status.to}（${updater}）：完成`);
    }

    console.log(kind === 'mysql' ? 'MySQL' : 'SQLite');
    await update({ archive, version }, '上一版的更新器，正式簽章');
    await update(nextRelease(archive, path.join(directory, 'next'), privateKey), '新版的更新器，測試金鑰');
  } catch (error) {
    const log = spawnSync('journalctl', ['--unit', name, '--no-pager', '--output', 'cat', '--lines', '20'], { encoding: 'utf8' }).stdout?.trim();
    if (log) error.message += `\nDash 日誌：\n${log}`;
    throw error;
  } finally {
    cleanUp(started);
  }
}

async function previousRelease(value, directory) {
  if (value && !/^v\d+\.\d+\.\d+$/.test(value)) return path.resolve(value);
  const response = await fetch(`https://github.com/${REPOSITORY}/releases/${value ? `download/${value}` : 'latest/download'}/dash.tar.gz`);
  if (!response.ok) throw new Error(`無法下載${value ? ` ${value} ` : '最新正式版'}：HTTP ${response.status}`);
  const file = path.join(directory, 'previous.tar.gz');
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  return file;
}

async function main() {
  const { values } = parseArgs({ options: { archive: { type: 'string' }, from: { type: 'string' }, database: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help) return console.log(usage);
  if (!values.archive || (values.database && !DATABASES.includes(values.database))) throw new Error(usage);
  if (process.platform !== 'linux' || process.getuid() !== 0 || !fs.existsSync('/run/systemd/system')) throw new Error('這支檢查需要在有 systemd 的 Linux 主機用 root 執行。');
  const archive = path.resolve(values.archive);
  if (!fs.existsSync(`${archive}.sig`)) throw new Error(`找不到 ${archive}.sig，請先簽署封包。`);
  const kinds = values.database ? [values.database] : DATABASES;
  if (kinds.includes('mysql')) run('docker', ['info'], { label: 'Docker' });

  process.once('exit', () => cleanUp());
  for (const [signal, code] of [['SIGHUP', 129], ['SIGINT', 130], ['SIGTERM', 143]]) process.once(signal, () => process.exit(code));
  const version = JSON.parse(run('tar', ['-xzOf', archive, 'package.json'])).version;
  const previous = await previousRelease(values.from, temporaryDirectory());
  console.log(`封包 v${version}，SHA-256 ${sha256(archive)}`);
  for (const kind of kinds) await checkDatabase(kind, { archive, version, previous });
  cleanUp();
  if (leftovers) throw new Error('更新成功，但測試用的東西沒有清理完成。');
  const skipped = DATABASES.filter((kind) => !kinds.includes(kind));
  console.log(`發布前升級檢查通過。${skipped.length ? `沒有測 ${skipped.join('、')}。` : ''}`);
}

main().catch((error) => {
  console.error(`發布前升級檢查未通過：${error.message}`);
  process.exitCode = 1;
});
