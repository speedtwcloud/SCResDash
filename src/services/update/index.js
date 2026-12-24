// One-click updates from signed GitHub releases.
//
// Nothing live changes until the new release is downloaded, verified, unpacked
// and has its dependencies installed in a staging folder. Dash then enters
// maintenance mode, backs up the database and .env, moves the current program
// files aside, moves the new ones in, migrates the database with the new
// release and starts the new release once on a loopback port. Only when that
// trial boot answers does this process exit so the service manager starts the
// new version. Any failure after the swap puts the old files and database back
// while this (old) process keeps serving.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { createSource } = require('./github');
const { extractRelease } = require('./tarball');
const signature = require('./signature');
const trust = require('./trust.json');

const STEPS = ['preflight', 'download', 'extract', 'dependencies', 'maintenance', 'backup', 'swap', 'migrate', 'verify', 'restart'];
// Steps after which the program files on disk may already be the new release.
const FILES_TOUCHED = new Set(['swap', 'migrate', 'verify']);
const TERMINAL = new Set(['succeeded', 'failed', 'rolled_back', 'rollback_failed', 'interrupted']);
const UNRESOLVED = new Set(['rollback_failed', 'interrupted']);
const RESTART_EXIT_CODE = 75;
const TRIAL_ENV = 'DASH_UPDATE_TRIAL';
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;
const MIN_FREE_BYTES = 300 * 1024 * 1024;
const CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const CHECK_RETRY_MS = 5 * 60 * 1000;
const FORCED_CHECK_INTERVAL_MS = 30 * 1000;
const KEEP_BACKUPS = 3;
const LOG_LINES = 200;
const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

function fail(code, detail = '') {
  return Object.assign(new Error(detail ? `${code}: ${detail}` : code), { code });
}

function compareVersions(left, right) {
  const a = String(left).split('.').map(Number);
  const b = String(right).split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

function readJsonFile(file, maxBytes = 1024 * 1024) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > maxBytes) throw fail('UPDATE_RELEASE_INVALID', path.basename(file));
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeFileAtomic(file, content, mode = 0o600) {
  const temporary = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(temporary, content, { mode });
  fs.renameSync(temporary, file);
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function exists(file) {
  try {
    fs.lstatSync(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function writable(file) {
  try {
    fs.accessSync(file, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function nodeSatisfies(range, version = process.versions.node) {
  const match = /^\s*>=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?\s*$/.exec(String(range || ''));
  if (!match) return true;
  return compareVersions(version, `${match[1]}.${match[2] || 0}.${match[3] || 0}`) >= 0;
}

function findNpmCli() {
  const directory = path.dirname(process.execPath);
  const candidates = [
    process.env.npm_execpath,
    path.join(directory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(directory, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter(file => typeof file === 'string' && file.endsWith('npm-cli.js'));
  return candidates.find(file => fs.existsSync(file)) || null;
}

// npm and the migration only see what they need. The GitHub token never reaches npm.
function childEnv(extra = {}) {
  const keep = /^(PATH|HOME|USER|LOGNAME|LANG|LC_ALL|TMPDIR|TZ|SYSTEMROOT|http_proxy|https_proxy|HTTP_PROXY|HTTPS_PROXY|no_proxy|NO_PROXY|NODE_EXTRA_CA_CERTS|npm_config_registry|npm_config_cache|npm_config_userconfig)$/;
  return { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => keep.test(key))), ...extra };
}

function runProcess(file, args, { cwd, env, timeout }) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { cwd, env, timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      const output = `${stdout || ''}${stderr || ''}`.trim();
      if (error) {
        reject(Object.assign(fail('UPDATE_COMMAND_FAILED', error.killed ? 'timed out' : `exit ${error.code ?? error.signal}`), { output }));
      } else resolve(output);
    });
  });
}

function tail(text, lines = 12) {
  return String(text || '').split(/\r?\n/).filter(Boolean).slice(-lines);
}

function defaultDatabase() {
  const env = require('../../env');
  const db = require('../../db');
  const config = env.database;
  return {
    driver: config.driver,
    async backup(directory) {
      if (config.driver === 'mysql') {
        const { openDatabase } = require('../../database');
        const { writeMysqlBackup } = require('../../database/mysqlBackup');
        const connection = await openDatabase(config);
        try {
          // One transaction, so every table is read from the same snapshot.
          await connection.transaction(() => writeMysqlBackup(connection, path.join(directory, 'database.sql')));
        } finally {
          await connection.close();
        }
        return 'database.sql';
      }
      const { DatabaseSync, backup } = require('node:sqlite');
      const source = new DatabaseSync(config.path, { readOnly: true });
      try {
        await backup(source, path.join(directory, 'database.sqlite'));
      } finally {
        source.close();
      }
      return 'database.sqlite';
    },
    // MySQL schema changes are additive, so the old release can keep using the
    // migrated schema. The dump stays in the backup folder for a manual restore.
    async restore(directory) {
      if (config.driver === 'mysql') return false;
      await db.close();
      const mode = fs.statSync(config.path).mode & 0o777;
      const temporary = `${config.path}.restore-${process.pid}`;
      fs.copyFileSync(path.join(directory, 'database.sqlite'), temporary);
      fs.chmodSync(temporary, mode);
      fs.renameSync(temporary, config.path);
      for (const suffix of ['-wal', '-shm']) fs.rmSync(`${config.path}${suffix}`, { force: true });
      await db.init();
      return true;
    },
    restoreCommands(directory) {
      if (config.driver === 'mysql') {
        return [`# MySQL: restore ${path.join(directory, 'database.sql')} into an empty database only if the old release cannot use the current schema.`];
      }
      return [
        `cp ${shellQuote(path.join(directory, 'database.sqlite'))} ${shellQuote(config.path)}`,
        `rm -f ${shellQuote(`${config.path}-wal`)} ${shellQuote(`${config.path}-shm`)}`,
      ];
    },
    protectedPaths: config.driver === 'sqlite' ? [config.path] : [],
  };
}

function createMaintenance() {
  let active = false;
  let inflight = 0;
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="15"><title>Updating</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,"Noto Sans TC",sans-serif;background:#f4f7fb;color:#18212f}main{max-width:28rem;padding:2rem;text-align:center}h1{font-size:1.25rem}p{color:#566173;line-height:1.6}@media(prefers-color-scheme:dark){body{background:#0d1420;color:#e8eef8}p{color:#a9b4c6}}</style></head><body><main><h1>系統更新中</h1><p>網站正在更新，通常一分鐘內就會恢復，本頁會自動重新整理。</p><h1 lang="en">Updating</h1><p lang="en">This site is being updated and will be back shortly. The page refreshes automatically.</p></main></body></html>`;
  return {
    get active() { return active; },
    enter() { active = true; },
    leave() { active = false; },
    // The update status stays reachable so admins can follow the progress.
    allows(req, url) {
      return req.method === 'GET' && url.pathname === '/api/admin/update';
    },
    track(res) {
      inflight += 1;
      res.once('close', () => { inflight -= 1; });
    },
    async drain(timeoutMs = 15000) {
      const deadline = Date.now() + timeoutMs;
      while (inflight > 0 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
      return inflight;
    },
    respond(req, res, url) {
      const headers = { 'Retry-After': '30', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
      if (url.pathname.startsWith('/api/')) {
        res.writeHead(503, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'MAINTENANCE' }));
        return;
      }
      res.writeHead(503, { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
      res.end(req.method === 'HEAD' ? undefined : html);
    },
  };
}

function settingsFrom(updateEnv = {}) {
  const repository = updateEnv.repository || trust.repository;
  const keyTexts = [...trust.publicKeys, ...(updateEnv.publicKeys || [])];
  let keys = new Map();
  let keyError = null;
  try {
    keys = signature.trustedKeys(keyTexts);
  } catch (error) {
    keyError = error.code || 'UPDATE_PUBLIC_KEY_INVALID';
  }
  // Signed releases are the default. Only an explicit false (for a fork without keys) turns the check off.
  const requireSignature = updateEnv.requireSignature !== false;
  return {
    mode: ['install', 'check', 'off'].includes(updateEnv.mode) ? updateEnv.mode : 'install',
    repository,
    token: updateEnv.token || '',
    keys,
    keyError,
    requireSignature,
    restart: updateEnv.restart || '',
  };
}

function createUpdater(options = {}) {
  const root = path.resolve(options.root || path.join(__dirname, '..', '..', '..'));
  const pkg = readJsonFile(path.join(root, 'package.json'));
  const currentVersion = options.version || pkg.version;
  const settings = options.settings || settingsFrom(require('../../env').update);
  const stateDir = path.join(root, 'data', 'update');
  const statusFile = path.join(stateDir, 'status.json');
  const maintenance = options.maintenance || createMaintenance();
  const exit = options.exit || ((code) => setTimeout(() => process.exit(code), 1500));
  const logAction = options.logAction || ((discordId, type, detail) => {
    Promise.resolve().then(() => require('../../db').logUserAction(discordId, type, detail))
      .catch((error) => console.warn('[Dash] Update log failed:', error.message));
  });
  const platform = options.platform || process.platform;
  const environment = options.environment || process.env;
  const trialTimeoutMs = options.trialTimeoutMs || 60000;
  const print = options.print || ((line) => console.log(`[Dash] Update: ${line}`));
  let database = options.database || null;
  let source = options.source || null;
  let cache = { checkedAt: 0, release: null, error: null };
  let checking = null;
  let job = null;
  let launching = false;
  let trialChild = null;

  const db = () => (database ||= defaultDatabase());
  const releaseSource = () => (source ||= createSource({ repository: settings.repository, token: settings.token }));

  function readStatus() {
    try {
      const status = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
      return status && typeof status === 'object' ? status : null;
    } catch {
      return null;
    }
  }

  function writeStatus(status) {
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    writeFileAtomic(statusFile, `${JSON.stringify({ ...status, updatedAt: new Date().toISOString() }, null, 2)}\n`);
    return status;
  }

  function supervisor() {
    if (settings.restart === 'exit') return 'configured';
    if (environment.INVOCATION_ID) return 'systemd';
    if (environment.PM2_HOME || environment.pm_id !== undefined) return 'pm2';
    return null;
  }

  function inContainer() {
    return options.container ?? (fs.existsSync('/.dockerenv') || fs.existsSync('/run/.containerenv'));
  }

  function protectedNames() {
    const names = new Set(['.env', 'data', '.git', 'node_modules', '.dash-update']);
    const paths = [...db().protectedPaths, environment.DASH_PLUGINS_DIR ? path.resolve(environment.DASH_PLUGINS_DIR) : ''];
    for (const file of paths.filter(Boolean)) {
      const relative = path.relative(root, file);
      if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) names.add(relative.split(path.sep)[0]);
    }
    return names;
  }

  function forbiddenTopLevel(name) {
    return protectedNames().has(name) || /^\.env(?!\.example$)/.test(name);
  }

  // Staging and backups must share a filesystem with the install so every move is a rename.
  function workDir() {
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    if (fs.statSync(stateDir).dev === fs.statSync(root).dev) return stateDir;
    const fallback = path.join(root, '.dash-update');
    fs.mkdirSync(fallback, { recursive: true, mode: 0o700 });
    return fallback;
  }

  function publicRelease(release) {
    if (!release) return null;
    return {
      version: release.version, name: release.name, notes: release.notes, url: release.url, publishedAt: release.publishedAt,
      signed: Boolean(release.signature), packaged: Boolean(release.archive),
    };
  }

  async function check({ force = false } = {}) {
    if (settings.mode === 'off') return cache;
    // GitHub asks clients not to retry before the time it gave.
    if (cache.retryAt > Date.now()) return cache;
    const age = Date.now() - cache.checkedAt;
    const fresh = cache.error ? age < CHECK_RETRY_MS : age < CHECK_TTL_MS;
    if ((fresh && !force) || (force && age < FORCED_CHECK_INTERVAL_MS)) return cache;
    checking ||= (async () => {
      try {
        cache = { checkedAt: Date.now(), release: await releaseSource().latestRelease(), error: null };
      } catch (error) {
        cache = { checkedAt: Date.now(), release: cache.release, error: error.code || 'UPDATE_SOURCE_UNREACHABLE', retryAt: error.retryAt };
      } finally {
        checking = null;
      }
      return cache;
    })();
    return checking;
  }

  function available(release = cache.release) {
    return Boolean(release && compareVersions(release.version, currentVersion) > 0);
  }

  function preflight(release = cache.release, { launch = false } = {}) {
    const errors = [];
    const warnings = [];
    const add = (list, code, detail = '') => list.push(detail ? { code, detail } : { code });
    if (settings.mode !== 'install') add(errors, 'UPDATE_DISABLED');
    if (platform === 'win32') add(errors, 'UPDATE_PLATFORM_UNSUPPORTED');
    else if (inContainer()) add(errors, 'UPDATE_CONTAINER');
    if (exists(path.join(root, '.git'))) add(errors, 'UPDATE_GIT_CHECKOUT');
    if (!options.skipLayoutCheck && fs.realpathSync(process.cwd()) !== fs.realpathSync(root)) add(errors, 'UPDATE_LAYOUT');
    if (platform !== 'win32' && !supervisor()) add(errors, 'UPDATE_NO_SUPERVISOR');
    if (!(options.npmCli || findNpmCli())) add(errors, 'UPDATE_NPM_MISSING');
    const status = readStatus();
    if (job || (launching && !launch) || ['running', 'restarting'].includes(status?.state)) add(errors, 'UPDATE_BUSY');
    if (status && UNRESOLVED.has(status.state)) add(errors, 'UPDATE_UNRESOLVED');
    if (settings.keyError) add(errors, settings.keyError);
    if (settings.requireSignature && !settings.keys.size) add(errors, 'UPDATE_SIGNATURE_NOT_CONFIGURED');
    if (!settings.requireSignature) add(warnings, 'UPDATE_SIGNATURE_OFF');
    if (db().driver === 'mysql') add(warnings, 'UPDATE_MYSQL_NO_RESTORE');
    for (const target of [root, stateDir, ...['src', 'public', 'scripts', 'node_modules', 'package.json'].map(name => path.join(root, name))]) {
      if (exists(target) && !writable(target)) {
        add(errors, 'UPDATE_NOT_WRITABLE', target);
        break;
      }
    }
    try {
      const stat = fs.statfsSync(root);
      if (stat.bavail * stat.bsize < MIN_FREE_BYTES) add(errors, 'UPDATE_DISK_SPACE');
    } catch {}
    if (!release) add(errors, 'UPDATE_NO_RELEASE');
    else if (!available(release)) add(errors, 'UPDATE_NOT_NEWER');
    else if (!release.archive) add(errors, 'UPDATE_ASSET_MISSING');
    else if (settings.requireSignature && !release.signature) add(errors, 'UPDATE_SIGNATURE_MISSING');
    return { errors, warnings };
  }

  function summary() {
    const status = readStatus();
    return {
      mode: settings.mode,
      current: currentVersion,
      latest: cache.release?.version || null,
      available: settings.mode !== 'off' && available(),
      state: status?.state || null,
      maintenance: maintenance.active,
    };
  }

  async function payload({ refresh = true } = {}) {
    if (refresh && !maintenance.active && !job) await check();
    const status = readStatus();
    return {
      mode: settings.mode,
      current: currentVersion,
      repository: settings.repository,
      verification: { sha256: true, signature: settings.requireSignature },
      checkedAt: cache.checkedAt ? new Date(cache.checkedAt).toISOString() : null,
      checkError: cache.error,
      checkRetryAt: cache.retryAt ? new Date(cache.retryAt).toISOString() : null,
      latest: publicRelease(cache.release),
      available: settings.mode !== 'off' && available(),
      preflight: settings.mode === 'install' ? preflight() : { errors: [], warnings: [] },
      maintenance: maintenance.active,
      status: status ? { ...status, swap: undefined } : null,
      steps: STEPS,
    };
  }

  async function start(user, version) {
    if (!user?.discord_id || user.admin !== 1) throw Object.assign(fail('ADMIN_REQUIRED'), { statusCode: 403 });
    if (!VERSION.test(String(version || ''))) throw Object.assign(fail('UPDATE_VERSION_INVALID'), { statusCode: 400 });
    if (settings.mode !== 'install') throw Object.assign(fail('UPDATE_DISABLED'), { statusCode: 409 });
    if (job || launching) throw Object.assign(fail('UPDATE_BUSY'), { statusCode: 409 });
    launching = true;
    let release;
    try {
      // Always confirm against GitHub right before starting; the cache may be hours old.
      cache.checkedAt = 0;
      await check();
      if (cache.error) throw Object.assign(fail(cache.error), { statusCode: 502 });
      if (cache.release?.version !== version) throw Object.assign(fail('UPDATE_VERSION_CHANGED'), { statusCode: 409 });
      const { errors } = preflight(cache.release, { launch: true });
      if (errors.length) throw Object.assign(fail(errors[0].code, errors[0].detail), { statusCode: 409 });
      release = cache.release;
    } finally {
      launching = false;
    }
    const id = `${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${crypto.randomBytes(3).toString('hex')}`;
    const status = writeStatus({
      id, state: 'running', step: 'preflight', from: currentVersion, to: release.version,
      startedBy: user.discord_id, startedByName: String(user.discord_name || ''), startedAt: new Date().toISOString(),
      finishedAt: null, message: null, log: [], backup: null, database: null,
    });
    logAction(user.discord_id, 'admin_system_update', `開始更新 Dash v${currentVersion} → v${release.version}`);
    job = run(status, release).finally(() => { job = null; });
    return status;
  }

  async function run(status, release) {
    let filesTouched = false;
    let backupDir = null;
    const swap = { moved: [], installed: [] };
    const log = (text) => {
      const line = String(text).replace(/\s+$/, '');
      status.log = [...status.log, { at: new Date().toISOString(), text: line }].slice(-LOG_LINES);
      writeStatus(status);
      print(line);
    };
    const step = (name) => {
      status.step = name;
      if (FILES_TOUCHED.has(name)) filesTouched = true;
      log(`== ${name}`);
    };
    let staging = null;
    try {
      const work = workDir();
      staging = path.join(work, 'staging');
      const releaseDir = path.join(staging, 'release');
      fs.rmSync(staging, { recursive: true, force: true });
      fs.mkdirSync(staging, { recursive: true, mode: 0o700 });

      step('download');
      const archiveName = 'dash.tar.gz';
      log(`Downloading ${archiveName} (${release.archive.size} bytes) from ${settings.repository}`);
      const archive = await releaseSource().download(release.archive, MAX_ARCHIVE_BYTES);
      if (!crypto.timingSafeEqual(Buffer.from(archive.sha256), Buffer.from(release.archive.sha256))) throw fail('UPDATE_CHECKSUM_MISMATCH');
      log(`SHA-256 verified: ${archive.sha256}`);
      if (settings.requireSignature) {
        const signatureFile = await releaseSource().download(release.signature, signature.MAX_SIGNATURE_FILE_BYTES);
        const keyId = signature.verifyRelease({
          version: release.version, file: archiveName, sha256: archive.sha256, signatureFile: signatureFile.body, keys: settings.keys,
        });
        log(`Signature verified with trusted key ${keyId}`);
      } else log('Signature check is turned off; only the SHA-256 was verified.');

      step('extract');
      const topLevel = extractRelease(archive.body, releaseDir, { forbiddenTopLevel });
      if (!topLevel.includes('package.json')) throw fail('UPDATE_RELEASE_INVALID', 'Missing root package.json');
      const next = readJsonFile(path.join(releaseDir, 'package.json'));
      if (next.name !== pkg.name || next.version !== release.version) throw fail('UPDATE_RELEASE_INVALID', 'package.json does not match the release');
      if (!(Number(next.scresdash?.updateProtocol) >= 1)) throw fail('UPDATE_RELEASE_UNSUPPORTED');
      if (!nodeSatisfies(next.engines?.node)) throw fail('UPDATE_NODE_UNSUPPORTED', `${next.engines.node} (running ${process.versions.node})`);
      for (const file of ['src/server.js', 'scripts/init-db.js', 'package-lock.json']) {
        if (!fs.statSync(path.join(releaseDir, file), { throwIfNoEntry: false })?.isFile()) throw fail('UPDATE_RELEASE_INVALID', `missing ${file}`);
      }
      log(`Unpacked ${topLevel.join(', ')}`);

      step('dependencies');
      if (options.installDependencies) await options.installDependencies(releaseDir);
      else {
        const npm = options.npmCli || findNpmCli();
        const output = await runProcess(process.execPath, [npm, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
          cwd: releaseDir,
          env: childEnv({ NODE_ENV: 'production', npm_config_update_notifier: 'false', ...(process.env.HOME ? {} : { npm_config_cache: path.join(work, 'npm-cache') }) }),
          timeout: 10 * 60 * 1000,
        }).catch((error) => {
          for (const line of tail(error.output)) log(line);
          throw error;
        });
        for (const line of tail(output, 4)) log(line);
      }

      step('maintenance');
      maintenance.enter();
      const waiting = await maintenance.drain();
      log(waiting ? `Continuing with ${waiting} request(s) still open` : 'Maintenance mode on; open requests finished');

      step('backup');
      backupDir = path.join(work, 'backups', status.id);
      fs.mkdirSync(path.join(backupDir, 'files'), { recursive: true, mode: 0o700 });
      if (exists(path.join(root, '.env'))) {
        fs.copyFileSync(path.join(root, '.env'), path.join(backupDir, '.env'));
        fs.chmodSync(path.join(backupDir, '.env'), 0o600);
      }
      status.database = await db().backup(backupDir);
      fs.chmodSync(path.join(backupDir, status.database), 0o600);
      status.backup = backupDir;
      const managed = [...new Set([...topLevel, 'node_modules'])].sort();
      fs.writeFileSync(path.join(backupDir, 'RESTORE.txt'), restoreGuide(status, backupDir, managed), { mode: 0o600 });
      log(`Backed up .env and the database to ${backupDir}`);

      step('swap');
      for (const name of managed) {
        if (!exists(path.join(root, name))) continue;
        fs.renameSync(path.join(root, name), path.join(backupDir, 'files', name));
        swap.moved.push(name);
        status.swap = swap;
        writeStatus(status);
      }
      for (const name of managed) {
        if (!exists(path.join(releaseDir, name))) continue;
        fs.renameSync(path.join(releaseDir, name), path.join(root, name));
        swap.installed.push(name);
        status.swap = swap;
        writeStatus(status);
      }
      log(`Replaced ${managed.join(', ')}`);

      step('migrate');
      if (options.migrate) await options.migrate(root);
      else {
        const output = await runProcess(process.execPath, [path.join(root, 'scripts', 'init-db.js')], {
          cwd: root, env: process.env, timeout: 5 * 60 * 1000,
        }).catch((error) => {
          for (const line of tail(error.output)) log(line);
          throw error;
        });
        for (const line of tail(output, 4)) log(line);
      }

      step('verify');
      await trialBoot(release.version, log);
      log(`v${release.version} started and answered on a loopback port`);

      step('restart');
      status.state = 'restarting';
      log(`Restarting into v${release.version}`);
      exit(RESTART_EXIT_CODE);
    } catch (error) {
      log(`Failed: ${error.message}`);
      status.message = error.code || 'UPDATE_FAILED';
      status.finishedAt = new Date().toISOString();
      if (!filesTouched && !maintenance.active) {
        status.state = 'failed';
        if (staging) fs.rmSync(staging, { recursive: true, force: true });
        writeStatus(status);
        logAction(status.startedBy, 'admin_system_update', `更新 Dash v${status.from} → v${status.to} 失敗，未變更任何檔案`);
        return;
      }
      await rollback(status, swap, backupDir, staging, log);
    }
  }

  async function rollback(status, swap, backupDir, staging, log) {
    if (trialChild) trialChild.kill('SIGKILL');
    const problems = [];
    const failedDir = path.join(staging || path.join(root, '.dash-update'), 'failed');
    for (const name of [...swap.installed].reverse()) {
      try {
        fs.mkdirSync(failedDir, { recursive: true, mode: 0o700 });
        fs.renameSync(path.join(root, name), path.join(failedDir, name));
      } catch (error) {
        problems.push(`${name}: ${error.message}`);
      }
    }
    for (const name of [...swap.moved].reverse()) {
      try {
        fs.renameSync(path.join(backupDir, 'files', name), path.join(root, name));
      } catch (error) {
        problems.push(`${name}: ${error.message}`);
      }
    }
    let databaseRestored = null;
    if (!problems.length && status.database && swap.installed.length) {
      try {
        databaseRestored = await db().restore(backupDir);
        log(databaseRestored ? 'Database restored from the backup' : 'Database kept; its backup stays in the backup folder');
      } catch (error) {
        problems.push(`database: ${error.message}`);
      }
    }
    status.rollback = { files: problems.length ? 'failed' : swap.moved.length || swap.installed.length ? 'restored' : 'unchanged', database: databaseRestored };
    if (problems.length) {
      for (const problem of problems) log(`Rollback problem: ${problem}`);
      status.state = 'rollback_failed';
      log(`Could not restore everything. Dash stays in maintenance mode; follow ${backupDir ? path.join(backupDir, 'RESTORE.txt') : 'the update guide'}`);
      writeStatus(status);
      logAction(status.startedBy, 'admin_system_update', `更新 Dash v${status.from} → v${status.to} 失敗，無法自動還原`);
      return;
    }
    status.state = 'rolled_back';
    log(`Back on v${status.from}`);
    writeStatus(status);
    maintenance.leave();
    if (staging) fs.rmSync(staging, { recursive: true, force: true });
    logAction(status.startedBy, 'admin_system_update', `更新 Dash v${status.from} → v${status.to} 失敗，已還原 v${status.from}`);
  }

  function restoreGuide(status, backupDir, managed) {
    const lines = [
      `SCResDash update ${status.id}: v${status.from} -> v${status.to}`,
      `Backup created ${new Date().toISOString()} in ${backupDir}`,
      '',
      'Dash restores the previous version by itself when an update fails.',
      'Use these commands only if the update was interrupted and Dash does not start.',
      'Run them as the Dash service account after stopping the service:',
      '',
      `cd ${shellQuote(root)}`,
    ];
    for (const name of managed) {
      lines.push(`[ -e ${shellQuote(path.join(backupDir, 'files', name))} ] && rm -rf ${shellQuote(path.join(root, name))} && mv ${shellQuote(path.join(backupDir, 'files', name))} ${shellQuote(path.join(root, name))}`);
    }
    lines.push(...db().restoreCommands(backupDir));
    lines.push(`cp ${shellQuote(path.join(backupDir, '.env'))} ${shellQuote(path.join(root, '.env'))}  # only if .env was changed`, '');
    return `${lines.join('\n')}\n`;
  }

  function trialBoot(version, log) {
    return new Promise((resolve, reject) => {
      const nonce = crypto.randomBytes(16).toString('hex');
      let settled = false;
      let output = '';
      const child = spawn(process.execPath, [path.join(root, 'src', 'server.js')], {
        cwd: root, env: { ...process.env, [TRIAL_ENV]: nonce }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true,
      });
      trialChild = child;
      const collect = (chunk) => { output = `${output}${chunk}`.slice(-8192); };
      child.stdout.on('data', collect);
      child.stderr.on('data', collect);
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) {
          for (const line of tail(output)) log(line);
          child.kill('SIGKILL');
          trialChild = null;
          reject(error);
          return;
        }
        child.once('exit', () => { trialChild = null; });
        child.kill('SIGTERM');
        resolve();
      };
      const timer = setTimeout(() => finish(fail('UPDATE_TRIAL_FAILED', 'no answer in time')), trialTimeoutMs);
      child.on('error', error => finish(fail('UPDATE_TRIAL_FAILED', error.message)));
      child.on('exit', (code, signal) => finish(fail('UPDATE_TRIAL_FAILED', `exited (${code ?? signal})`)));
      child.on('message', (message) => {
        if (message?.type !== 'scresdash:trial-ready' || message.nonce !== nonce) return;
        if (message.version !== version) return finish(fail('UPDATE_TRIAL_FAILED', `reported v${message.version}`));
        const request = http.get({ host: '127.0.0.1', port: message.port, path: '/index.html', timeout: 15000 }, (response) => {
          response.resume();
          if (response.statusCode === 200 && /text\/html/.test(String(response.headers['content-type']))) finish();
          else finish(fail('UPDATE_TRIAL_FAILED', `HTTP ${response.statusCode}`));
        });
        request.on('timeout', () => request.destroy(new Error('timed out')));
        request.on('error', error => finish(fail('UPDATE_TRIAL_FAILED', error.message)));
      });
    });
  }

  // Called once the (possibly new) server listens. Settles what the previous process left.
  function finalizeBoot() {
    const status = readStatus();
    if (!status) return null;
    if (status.state === 'restarting') {
      const ok = status.to === currentVersion;
      status.state = ok ? 'succeeded' : 'failed';
      status.message = ok ? null : 'UPDATE_RESTART_VERSION_MISMATCH';
      status.finishedAt = new Date().toISOString();
      status.log = [...(status.log || []), { at: status.finishedAt, text: ok ? `Dash v${currentVersion} is running` : `Dash started as v${currentVersion} instead of v${status.to}` }].slice(-LOG_LINES);
      writeStatus(status);
      logAction(status.startedBy, 'admin_system_update', ok ? `已更新 Dash v${status.from} → v${status.to}` : `更新後的版本不符：v${currentVersion}`);
      if (ok) cleanup();
    } else if (status.state === 'running') {
      const touched = FILES_TOUCHED.has(status.step);
      status.state = touched ? 'interrupted' : 'failed';
      status.message = 'UPDATE_INTERRUPTED';
      status.finishedAt = new Date().toISOString();
      writeStatus(status);
      logAction(status.startedBy, 'admin_system_update', `更新 Dash v${status.from} → v${status.to} 中斷`);
    }
    return status;
  }

  function cleanup() {
    try {
      const work = workDir();
      fs.rmSync(path.join(work, 'staging'), { recursive: true, force: true });
      const backups = path.join(work, 'backups');
      const names = fs.existsSync(backups) ? fs.readdirSync(backups).sort() : [];
      for (const name of names.slice(0, Math.max(names.length - KEEP_BACKUPS, 0))) {
        fs.rmSync(path.join(backups, name), { recursive: true, force: true });
      }
    } catch (error) {
      console.warn('[Dash] Update cleanup failed:', error.message);
    }
  }

  function dismiss(user, { confirm = false } = {}) {
    if (job) throw Object.assign(fail('UPDATE_BUSY'), { statusCode: 409 });
    const status = readStatus();
    if (!status) return null;
    if (!TERMINAL.has(status.state)) throw Object.assign(fail('UPDATE_BUSY'), { statusCode: 409 });
    if (UNRESOLVED.has(status.state) && confirm !== true) throw Object.assign(fail('UPDATE_CONFIRM_REQUIRED'), { statusCode: 400 });
    fs.rmSync(statusFile, { force: true });
    if (UNRESOLVED.has(status.state)) {
      maintenance.leave();
      logAction(user.discord_id, 'admin_system_update', `確認已處理 Dash v${status.from} → v${status.to} 的更新問題`);
    }
    return null;
  }

  return {
    maintenance, check, preflight, payload, summary, start, dismiss, finalizeBoot,
    get running() { return Boolean(job); },
    get settings() { return settings; },
    wait: () => job || Promise.resolve(),
  };
}

let instance = null;
function updater() {
  instance ||= createUpdater();
  return instance;
}

module.exports = { STEPS, RESTART_EXIT_CODE, TRIAL_ENV, compareVersions, nodeSatisfies, settingsFrom, createMaintenance, createUpdater, updater };
