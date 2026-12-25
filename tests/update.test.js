const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { spawn, spawnSync } = require('node:child_process');
const signature = require('../src/services/update/signature');
const { extractRelease } = require('../src/services/update/tarball');
const { createSource } = require('../src/services/update/github');
const { createUpdater, createMaintenance, settingsFrom, compareVersions, nodeSatisfies, RESTART_EXIT_CODE } = require('../src/services/update');

const temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'dash-update-test-'));
after(() => {
  assert.ok(path.basename(temporary).startsWith('dash-update-test-'));
  fs.rmSync(temporary, { recursive: true, force: true });
});
let counter = 0;
const tempDir = (name) => fs.mkdtempSync(path.join(temporary, `${name}-${counter += 1}-`));

function tarHeader(name, { type = '0', size = 0, mode = 0o644, linkname = '' } = {}) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write(`${mode.toString(8).padStart(7, '0')}\0`, 100);
  header.write('0000000\0', 108);
  header.write('0000000\0', 116);
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
  header.write('00000000000\0', 136);
  header.write('        ', 148);
  header.write(type, 156);
  header.write(linkname, 157, 100);
  header.write('ustar\0', 257);
  header.write('00', 263);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return header;
}

function tarGz(entries) {
  const blocks = [];
  for (const entry of entries) {
    const data = Buffer.from(entry.data || '');
    blocks.push(tarHeader(entry.name, { ...entry, size: entry.type === '5' || entry.type === '2' ? 0 : data.length }));
    if (entry.type !== '5' && entry.type !== '2') blocks.push(data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(blocks));
}

function tarGzDirectory(directory, prefix) {
  const entries = [{ name: `${prefix}/`, type: '5' }];
  const walk = (current) => {
    for (const item of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(current, item.name);
      const name = `${prefix}/${path.relative(directory, file).split(path.sep).join('/')}`;
      if (item.isDirectory()) {
        entries.push({ name: `${name}/`, type: '5' });
        walk(file);
      } else entries.push({ name, data: fs.readFileSync(file) });
    }
  };
  walk(directory);
  return tarGz(entries);
}

const trialServer = `const http = require('node:http');
const { version } = require('../package.json');
const nonce = process.env.DASH_UPDATE_TRIAL;
const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html>ok'); });
if (nonce) {
  server.listen(0, '127.0.0.1', () => process.send({ type: 'scresdash:trial-ready', nonce, version, port: server.address().port }));
  process.on('SIGTERM', () => process.exit(0));
  process.on('disconnect', () => process.exit(0));
}
`;

function writeApp(directory, version, { server = trialServer } = {}) {
  const files = {
    'package.json': JSON.stringify({ name: 'scresdash', version, engines: { node: '>=20.0.0' }, scresdash: { updateProtocol: 1 } }),
    'package-lock.json': '{}',
    'src/server.js': server,
    'scripts/init-db.js': "const fs = require('node:fs');\nfs.mkdirSync('data', { recursive: true });\nfs.appendFileSync('data/migrated.txt', require('../package.json').version + '\\n');\n",
    'public/index.html': `<!doctype html><p>${version}</p>`,
  };
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    fs.writeFileSync(path.join(directory, name), content);
  }
}

function fixture({ newServer, signWith, tamper, wrapped, extraEntry } = {}) {
  const root = tempDir('site');
  writeApp(root, '1.0.0');
  fs.mkdirSync(path.join(root, 'node_modules', 'old-dependency'), { recursive: true });
  fs.writeFileSync(path.join(root, '.env'), 'SESSION_SECRET=keep-me\n');
  const releaseSource = tempDir('release');
  writeApp(releaseSource, '1.1.0', newServer ? { server: newServer } : {});
  if (extraEntry) fs.writeFileSync(path.join(releaseSource, extraEntry), 'x');
  let archive = tarGzDirectory(releaseSource, wrapped ? 'dash-v1.1.0' : '.');
  const sha256 = crypto.createHash('sha256').update(archive).digest('hex');
  if (tamper) archive = Buffer.concat([archive, Buffer.from('x')]);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const signer = signWith || privateKey;
  const sig = Buffer.from(JSON.stringify(signature.signRelease({ version: '1.1.0', file: 'dash.tar.gz', sha256, privateKey: signer.export({ format: 'pem', type: 'pkcs8' }) })));
  const release = {
    version: '1.1.0', tag: 'v1.1.0', name: 'dash v1.1.0', notes: 'Notes', url: 'https://github.com/o/r/releases/tag/v1.1.0', publishedAt: null,
    archive: { id: 1, name: 'dash.tar.gz', size: archive.length, sha256 }, signature: { id: 2, name: 'dash.tar.gz.sig', size: sig.length },
  };
  const calls = { exit: [], restored: 0, backups: 0, actions: [] };
  const source = {
    latestRelease: async () => release,
    download: async (asset) => {
      const body = asset.id === 1 ? archive : sig;
      return { body, sha256: crypto.createHash('sha256').update(body).digest('hex') };
    },
  };
  const database = {
    driver: 'sqlite',
    async backup(directory) {
      calls.backups += 1;
      fs.writeFileSync(path.join(directory, 'database.sqlite'), 'db');
      return 'database.sqlite';
    },
    restore() {
      calls.restored += 1;
      return true;
    },
    restoreCommands: () => [],
    protectedPaths: [path.join(root, 'data', 'dash.sqlite')],
  };
  const options = {
    root, source, database, settings: settingsFrom({ mode: 'install', publicKeys: [signature.rawPublicKey(publicKey)], restart: 'exit' }),
    exit: code => calls.exit.push(code), installDependencies: async (directory) => fs.mkdirSync(path.join(directory, 'node_modules', 'new-dependency'), { recursive: true }),
    logAction: (...args) => calls.actions.push(args), skipLayoutCheck: true, container: false, platform: 'linux', environment: {}, npmCli: 'npm-cli.js',
    trialTimeoutMs: 20000, print: () => {},
  };
  return { root, release, calls, options, updater: createUpdater(options) };
}

const admin = { discord_id: '100000000000000001', discord_name: 'Admin', admin: 1 };
const read = (file) => fs.readFileSync(file, 'utf8');
const status = (root) => JSON.parse(read(path.join(root, 'data', 'update', 'status.json')));

test('release signatures bind the version, file name and SHA-256 to a trusted key', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const keys = signature.trustedKeys([signature.rawPublicKey(publicKey)]);
  const sha256 = 'a'.repeat(64);
  const signed = Buffer.from(JSON.stringify(signature.signRelease({ version: '1.2.3', file: 'dash.tar.gz', sha256, privateKey })));
  assert.equal(signature.verifyRelease({ version: '1.2.3', file: 'dash.tar.gz', sha256, signatureFile: signed, keys }), signature.keyId(publicKey));
  assert.throws(() => signature.verifyRelease({ version: '1.2.4', file: 'dash.tar.gz', sha256, signatureFile: signed, keys }), { code: 'UPDATE_SIGNATURE_MISMATCH' });
  assert.throws(() => signature.verifyRelease({ version: '1.2.3', file: 'dash.tar.gz', sha256: 'b'.repeat(64), signatureFile: signed, keys }), { code: 'UPDATE_SIGNATURE_MISMATCH' });
  assert.throws(() => signature.verifyRelease({ version: '1.2.3', file: 'other.tar.gz', sha256, signatureFile: signed, keys }), { code: 'UPDATE_SIGNATURE_MISMATCH' });
  const other = signature.trustedKeys([signature.rawPublicKey(crypto.generateKeyPairSync('ed25519').publicKey)]);
  assert.throws(() => signature.verifyRelease({ version: '1.2.3', file: 'dash.tar.gz', sha256, signatureFile: signed, keys: other }), { code: 'UPDATE_SIGNATURE_UNTRUSTED_KEY' });
  assert.throws(() => signature.verifyRelease({ version: '1.2.3', file: 'dash.tar.gz', sha256, signatureFile: Buffer.from('{}'), keys }), { code: 'UPDATE_SIGNATURE_INVALID' });
  const named = signature.trustedKeys([{ publisher: 'owner', key: signature.rawPublicKey(publicKey) }]);
  assert.ok(named.has(signature.keyId(publicKey)));
  assert.throws(() => signature.trustedKeys(['not-a-key']), { code: 'UPDATE_PUBLIC_KEY_INVALID' });
  assert.throws(() => signature.trustedKeys([{ publisher: 'owner' }]), { code: 'UPDATE_PUBLIC_KEY_INVALID' });
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ format: 'pem', type: 'spki' });
  assert.throws(() => signature.trustedKeys([rsa]), { code: 'UPDATE_PUBLIC_KEY_INVALID' });
});

test('release CLI verifies the root package version and rejects renamed archives', () => {
  const archive = path.join(tempDir('cli'), 'dash.tar.gz');
  const body = tarGz([{ name: 'package.json', data: JSON.stringify({ name: require('../package.json').name, version: '1.2.3' }) }]);
  fs.writeFileSync(archive, body);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const sha256 = crypto.createHash('sha256').update(body).digest('hex');
  const signed = signature.signRelease({ file: 'dash.tar.gz', version: '1.2.3', sha256, privateKey });
  fs.writeFileSync(archive + '.sig', JSON.stringify(signed));
  const verify = (...args) => spawnSync(process.execPath, [require.resolve('../scripts/release-key'), 'verify', ...args], {
    encoding: 'utf8', env: { ...process.env, DASH_UPDATE_PUBLIC_KEYS: signature.rawPublicKey(publicKey) },
  });
  const result = verify(archive);
  assert.equal(result.status, 0, result.stderr);
  assert.match(verify(archive, '--version', '1.2.4').stderr, /does not match/);
  assert.match(verify('dash-v1.2.3.tar.gz').stderr, /must be named/);
  for (const version of ['01.2.3', '1.02.3', '1.2.03', '1000000.2.3']) {
    const data = JSON.stringify({ name: require('../package.json').name, version });
    fs.writeFileSync(archive, tarGz([{ name: 'package.json', data }]));
    const invalid = verify(archive);
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /Invalid package\.json version/);
  }
});

test('release CLI writes a checksum file that sha256sum accepts and verify checks', () => {
  const directory = tempDir('cli-sign');
  const archive = path.join(directory, 'dash.tar.gz');
  const body = tarGz([{ name: 'package.json', data: JSON.stringify({ name: require('../package.json').name, version: '1.2.3' }) }]);
  fs.writeFileSync(archive, body);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const keyFile = path.join(directory, 'test.key');
  fs.writeFileSync(keyFile, privateKey.export({ format: 'pem', type: 'pkcs8' }));
  const run = (...args) => spawnSync(process.execPath, [require.resolve('../scripts/release-key'), ...args], {
    encoding: 'utf8', env: { ...process.env, DASH_UPDATE_PUBLIC_KEYS: signature.rawPublicKey(publicKey) },
  });
  const signed = run('sign', archive, '--key', keyFile);
  assert.equal(signed.status, 0, signed.stderr);
  const sha256 = crypto.createHash('sha256').update(body).digest('hex');
  assert.equal(read(`${archive}.sha256`), `${sha256}  dash.tar.gz\n`);
  assert.equal(run('verify', archive).status, 0);
  fs.writeFileSync(`${archive}.sha256`, `${'0'.repeat(64)}  dash.tar.gz\n`);
  const mismatched = run('verify', archive);
  assert.equal(mismatched.status, 1);
  assert.match(mismatched.stderr, /sha256 does not match the archive/);
  fs.unlinkSync(`${archive}.sha256`);
  assert.equal(run('verify', archive).status, 0, 'releases without a checksum file still verify');
});

test('release archives extract only regular files and folders at the archive root', () => {
  const good = tarGz([
    { name: './', type: '5' }, { name: 'src/', type: '5' },
    { name: 'src/server.js', data: 'ok' }, { name: 'run.sh', data: '#!/bin/sh', mode: 0o755 },
  ]);
  const destination = tempDir('extract');
  assert.deepEqual(extractRelease(good, path.join(destination, 'out')), ['run.sh', 'src']);
  assert.equal(read(path.join(destination, 'out', 'src', 'server.js')), 'ok');
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(destination, 'out', 'run.sh')).mode & 0o100, 0o100);

  const rejects = [
    [[{ name: '../escape.js', data: 'x' }], 'UPDATE_ARCHIVE_UNSAFE_PATH'],
    [[{ name: '/etc/passwd', data: 'x' }], 'UPDATE_ARCHIVE_UNSAFE_PATH'],
    [[{ name: './../server.js', data: 'x' }], 'UPDATE_ARCHIVE_UNSAFE_PATH'],
    [[{ name: 'link', type: '2', linkname: '/etc/passwd' }], 'UPDATE_ARCHIVE_UNSAFE_ENTRY'],
    [[{ name: 'hard', type: '1', linkname: 'a' }], 'UPDATE_ARCHIVE_UNSAFE_ENTRY'],
    [[{ name: 'a.js', data: '1' }, { name: './a.js', data: '2' }], 'UPDATE_ARCHIVE_UNSAFE_ENTRY'],
    [[{ name: './.env', data: 'SECRET=1' }], 'UPDATE_ARCHIVE_PROTECTED_PATH'],
    [[{ name: 'data/dash.sqlite', data: 'x' }], 'UPDATE_ARCHIVE_PROTECTED_PATH'],
  ];
  for (const [entries, code] of rejects) {
    const forbiddenTopLevel = name => ['.env', 'data'].includes(name);
    assert.throws(() => extractRelease(tarGz(entries), path.join(tempDir('extract'), 'out'), { forbiddenTopLevel }), { code }, JSON.stringify(entries));
  }
  const truncated = zlib.gzipSync(zlib.gunzipSync(good).subarray(0, 1024));
  assert.throws(() => extractRelease(truncated, path.join(tempDir('extract'), 'out')), { code: 'UPDATE_ARCHIVE_INVALID' });
  assert.throws(() => extractRelease(Buffer.from('not gzip'), path.join(tempDir('extract'), 'out')), { code: 'UPDATE_ARCHIVE_INVALID' });
});

test('the GitHub source pins hosts, keeps the token on the API host and checks asset sizes', async (t) => {
  const seen = [];
  const payload = Buffer.from('release bytes');
  const cdn = http.createServer((req, res) => {
    seen.push({ host: 'cdn', auth: req.headers.authorization });
    res.end(payload);
  });
  await new Promise(resolve => cdn.listen(0, '127.0.0.1', resolve));
  const cdnHost = `127.0.0.1:${cdn.address().port}`;
  const api = http.createServer((req, res) => {
    seen.push({ host: 'api', url: req.url, auth: req.headers.authorization });
    if (req.url === '/repos/o/r/releases/latest') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        tag_name: 'v1.2.3', name: 'dash v1.2.3', body: 'Notes', html_url: 'https://evil.example/', assets: [
          { id: 5, name: 'dash.tar.gz', size: payload.length, digest: `sha256:${'c'.repeat(64)}` },
          { id: 6, name: 'dash.tar.gz.sig', size: 100 },
        ],
      }));
    } else if (req.url === '/repos/o/r/releases/tags/v1.0.0') {
      res.end(JSON.stringify({ tag_name: 'v1.0.0', assets: [
        { id: 7, name: 'dash-v1.0.0.tar.gz', size: 1, digest: `sha256:${'c'.repeat(64)}` },
      ] }));
    } else if (req.url === '/repos/o/r/releases/tags/v9.9.9') {
      res.end(JSON.stringify({ tag_name: 'v9.9.9', prerelease: true, assets: [] }));
    } else if (req.url === '/repos/o/r/releases/assets/5') {
      res.writeHead(302, { Location: `http://${cdnHost}/asset` }).end();
    } else if (req.url === '/repos/o/r/releases/assets/7') {
      res.writeHead(302, { Location: 'http://127.0.0.1:1/elsewhere' }).end();
    } else res.writeHead(404).end();
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  t.after(() => { api.close(); cdn.close(); });
  const apiHost = `127.0.0.1:${api.address().port}`;
  const source = createSource({ repository: 'o/r', token: 'secret-token', apiBase: `http://${apiHost}`, allowedHosts: [apiHost, cdnHost], allowHttp: true });

  const release = await source.latestRelease();
  assert.equal(release.version, '1.2.3');
  assert.equal(release.url, 'https://github.com/o/r/releases/tag/v1.2.3');
  assert.deepEqual(release.archive, { id: 5, name: 'dash.tar.gz', size: payload.length, sha256: 'c'.repeat(64) });
  assert.equal(release.signature.id, 6);
  assert.equal((await source.release('1.0.0')).archive, null);
  assert.equal(await source.release('9.9.9'), null);

  const download = await source.download(release.archive, 1024);
  assert.deepEqual(download.body, payload);
  assert.equal(download.sha256, crypto.createHash('sha256').update(payload).digest('hex'));
  assert.ok(seen.filter(item => item.host === 'api').every(item => item.auth === 'Bearer secret-token'));
  assert.ok(seen.filter(item => item.host === 'cdn').every(item => item.auth === undefined));

  await assert.rejects(source.download({ ...release.archive, size: payload.length + 1 }, 1024), { code: 'UPDATE_DOWNLOAD_INCOMPLETE' });
  await assert.rejects(source.download(release.archive, 4), { code: 'UPDATE_ARCHIVE_TOO_LARGE' });
  await assert.rejects(source.download({ id: 7, size: 10 }, 1024), { code: 'UPDATE_SOURCE_UNTRUSTED' });
  assert.throws(() => createSource({ repository: '../../etc' }), { code: 'UPDATE_REPOSITORY_INVALID' });
  assert.throws(() => createSource({ repository: 'o/r', apiBase: 'http://api.github.com' }), { code: 'UPDATE_SOURCE_UNTRUSTED' }, 'plain HTTP needs the test-only flag');
});

test('a rejected token falls back to anonymous access only when the repository is public', async (t) => {
  const seen = [];
  let publicRepository = true;
  const release = JSON.stringify({ tag_name: 'v1.2.3', assets: [] });
  const respond = (status, headers = {}) => new Response(status === 200 ? release : 'no', { status, headers });
  const fetchImpl = async (url, { headers }) => {
    seen.push(headers.Authorization);
    if (headers.Authorization) return respond(401);
    return respond(publicRepository ? 200 : 404);
  };
  const warnings = [];
  t.mock.method(console, 'warn', (line) => warnings.push(line));

  const open = createSource({ repository: 'o/r', token: 'expired-token', fetchImpl });
  assert.equal((await open.latestRelease()).version, '1.2.3');
  await open.latestRelease();
  assert.deepEqual(seen, ['Bearer expired-token', undefined, undefined], 'the rejected token is not sent again');
  assert.equal(warnings.length, 1);
  assert.ok(!warnings[0].includes('expired-token'));

  publicRepository = false;
  const closed = createSource({ repository: 'o/r', token: 'expired-token', fetchImpl });
  await assert.rejects(closed.latestRelease(), { code: 'UPDATE_SOURCE_FORBIDDEN', status: 401 });
  const anonymous = createSource({ repository: 'o/r', fetchImpl });
  await assert.rejects(anonymous.latestRelease(), { code: 'UPDATE_RELEASE_NOT_FOUND' });
  assert.equal(warnings.length, 1);
});

test('GitHub request limits are told apart from refused access and carry the retry time', async () => {
  const reset = Math.floor(Date.now() / 1000) + 1800;
  const cases = [
    [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }, reset * 1000],
    [429, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }, reset * 1000],
    [403, { 'x-ratelimit-remaining': '12', 'x-ratelimit-reset': String(reset), 'retry-after': '120' }, Date.now() + 120000],
    [429, {}, Date.now() + 60000],
  ];
  for (const [status, headers, expected] of cases) {
    const source = createSource({ repository: 'o/r', token: 'token', fetchImpl: async () => new Response('no', { status, headers }) });
    await assert.rejects(source.latestRelease(), (error) => {
      assert.equal(error.code, 'UPDATE_SOURCE_RATE_LIMITED');
      assert.ok(Math.abs(error.retryAt - expected) < 5000, `${status} ${JSON.stringify(headers)}`);
      return true;
    });
  }
  const refused = createSource({ repository: 'o/r', token: 'token', fetchImpl: async () => new Response('no', { status: 403, headers: { 'x-ratelimit-remaining': '12' } }) });
  await assert.rejects(refused.latestRelease(), { code: 'UPDATE_SOURCE_FORBIDDEN' });
});

test('a reached request limit is shown with its retry time and GitHub is not asked again before it', async (t) => {
  const { updater, options, release } = fixture();
  let calls = 0;
  const retryAt = Date.now() + 600000;
  options.source.latestRelease = async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error('UPDATE_SOURCE_RATE_LIMITED'), { code: 'UPDATE_SOURCE_RATE_LIMITED', retryAt });
    return release;
  };
  const limited = await updater.payload();
  assert.equal(limited.checkError, 'UPDATE_SOURCE_RATE_LIMITED');
  assert.equal(limited.checkRetryAt, new Date(retryAt).toISOString());
  await assert.rejects(updater.start(admin, '1.1.0'), { code: 'UPDATE_SOURCE_RATE_LIMITED', statusCode: 502 });
  await updater.check({ force: true });
  assert.equal(calls, 1);

  t.mock.timers.enable({ apis: ['Date'], now: retryAt + 1000 });
  const recovered = await updater.payload();
  assert.equal(calls, 2);
  assert.deepEqual([recovered.checkError, recovered.checkRetryAt, recovered.latest.version], [null, null, '1.1.0']);
});

test('an update swaps in the verified release, migrates it, checks it boots and restarts', async () => {
  const { root, calls, updater, options } = fixture();
  await updater.check();
  assert.equal((await updater.payload({ refresh: false })).available, true);
  await updater.start(admin, '1.1.0');
  await updater.wait();
  const result = status(root);
  assert.equal(result.state, 'restarting', JSON.stringify(result.log, null, 2));
  assert.deepEqual(calls.exit, [RESTART_EXIT_CODE]);
  assert.equal(JSON.parse(read(path.join(root, 'package.json'))).version, '1.1.0');
  assert.equal(read(path.join(root, 'data', 'migrated.txt')), '1.1.0\n');
  assert.ok(fs.existsSync(path.join(root, 'node_modules', 'new-dependency')));
  assert.equal(read(path.join(root, '.env')), 'SESSION_SECRET=keep-me\n');
  const backup = result.backup;
  assert.equal(JSON.parse(read(path.join(backup, 'files', 'package.json'))).version, '1.0.0');
  assert.ok(fs.existsSync(path.join(backup, 'files', 'node_modules', 'old-dependency')));
  assert.equal(read(path.join(backup, '.env')), 'SESSION_SECRET=keep-me\n');
  assert.match(read(path.join(backup, 'RESTORE.txt')), /v1\.0\.0 -> v1\.1\.0/);
  assert.equal(calls.backups, 1);
  assert.equal(updater.maintenance.active, true, 'maintenance stays on until the process restarts');

  const restarted = createUpdater({ ...options, version: undefined });
  assert.equal(restarted.finalizeBoot().state, 'succeeded');
  assert.equal(status(root).state, 'succeeded');
  assert.equal(restarted.summary().current, '1.1.0');
  assert.match(calls.actions.at(-1)[2], /已更新 Dash v1\.0\.0 → v1\.1\.0/);
});

test('a release that fails its trial boot is rolled back while the old process keeps serving', async () => {
  const { root, calls, updater } = fixture({ newServer: "throw new Error('boom from the new release');\n" });
  await updater.check();
  await updater.start(admin, '1.1.0');
  await updater.wait();
  const result = status(root);
  assert.equal(result.state, 'rolled_back', JSON.stringify(result.log, null, 2));
  assert.equal(result.message, 'UPDATE_TRIAL_FAILED');
  assert.ok(result.log.some(line => line.text.includes('boom from the new release')));
  assert.equal(JSON.parse(read(path.join(root, 'package.json'))).version, '1.0.0');
  assert.ok(fs.existsSync(path.join(root, 'node_modules', 'old-dependency')));
  assert.equal(calls.restored, 1);
  assert.deepEqual(calls.exit, []);
  assert.equal(updater.maintenance.active, false);
  assert.equal(fs.existsSync(path.join(root, 'data', 'update', 'staging')), false);
  updater.dismiss(admin);
  assert.equal(fs.existsSync(path.join(root, 'data', 'update', 'status.json')), false);
});

test('a bad signature or checksum stops the update before anything live changes', async () => {
  for (const [name, setup, code] of [
    ['signature', { signWith: crypto.generateKeyPairSync('ed25519').privateKey }, 'UPDATE_SIGNATURE_UNTRUSTED_KEY'],
    ['checksum', { tamper: true }, 'UPDATE_CHECKSUM_MISMATCH'],
    ['wrapped archive', { wrapped: true }, 'UPDATE_RELEASE_INVALID'],
    ['protected path', { extraEntry: '.env' }, 'UPDATE_ARCHIVE_PROTECTED_PATH'],
  ]) {
    const { root, calls, updater } = fixture(setup);
    await updater.check();
    await updater.start(admin, '1.1.0');
    await updater.wait();
    const result = status(root);
    assert.equal(result.state, 'failed', name);
    assert.equal(result.message, code, name);
    assert.equal(JSON.parse(read(path.join(root, 'package.json'))).version, '1.0.0', name);
    assert.equal(calls.backups, 0, name);
    assert.equal(updater.maintenance.active, false, name);
  }
});

test('updates refuse unsafe installs, stale versions and missing signatures', async () => {
  const { root, updater, options, release } = fixture();
  await updater.check();
  await assert.rejects(updater.start(admin, '1.2.0'), { code: 'UPDATE_VERSION_CHANGED' });
  await assert.rejects(updater.start(admin, '../1'), { code: 'UPDATE_VERSION_INVALID' });
  await assert.rejects(updater.start({ ...admin, admin: 0 }, '1.1.0'), { code: 'ADMIN_REQUIRED' });
  const codes = (overrides) => createUpdater({ ...options, ...overrides }).preflight(release).errors.map(error => error.code);
  assert.ok(codes({ platform: 'win32' }).includes('UPDATE_PLATFORM_UNSUPPORTED'));
  assert.ok(codes({ container: true }).includes('UPDATE_CONTAINER'));
  assert.ok(codes({ settings: { ...options.settings, restart: '' } }).includes('UPDATE_NO_SUPERVISOR'));
  assert.ok(!codes({ settings: { ...options.settings, restart: '' }, environment: { INVOCATION_ID: 'x' } }).includes('UPDATE_NO_SUPERVISOR'));
  assert.ok(codes({ settings: settingsFrom({ mode: 'check', restart: 'exit' }) }).includes('UPDATE_DISABLED'));
  assert.equal(settingsFrom({}).requireSignature, true, 'signatures are required unless .env turns them off');
  assert.ok(codes({ settings: { ...settingsFrom({ restart: 'exit' }), keys: new Map() } }).includes('UPDATE_SIGNATURE_NOT_CONFIGURED'));
  const unsigned = createUpdater(options).preflight({ ...release, signature: null }).errors.map(error => error.code);
  assert.ok(unsigned.includes('UPDATE_SIGNATURE_MISSING'));
  assert.ok(createUpdater({ ...options, settings: settingsFrom({ requireSignature: false, restart: 'exit' }) }).preflight(release).warnings.some(item => item.code === 'UPDATE_SIGNATURE_OFF'));
  fs.mkdirSync(path.join(root, '.git'));
  assert.ok(createUpdater(options).preflight(release).errors.some(error => error.code === 'UPDATE_GIT_CHECKOUT'));
});

test('maintenance mode answers 503 except for the update status', async () => {
  const maintenance = createMaintenance();
  const statusUrl = new URL('http://x/api/admin/update');
  assert.equal(maintenance.allows({ method: 'GET' }, statusUrl), true);
  assert.equal(maintenance.allows({ method: 'POST' }, statusUrl), false);
  const response = () => {
    const result = { headers: null, body: '' };
    return { result, writeHead: (code, headers) => { result.code = code; result.headers = headers; }, end: (body = '') => { result.body = body; } };
  };
  const api = response();
  maintenance.respond({ method: 'GET' }, api, new URL('http://x/api/servers'));
  assert.equal(api.result.code, 503);
  assert.deepEqual(JSON.parse(api.result.body), { error: 'MAINTENANCE' });
  const page = response();
  maintenance.respond({ method: 'GET' }, page, new URL('http://x/dashboard'));
  assert.match(page.result.body, /系統更新中/);
  assert.match(page.result.headers['Content-Security-Policy'], /default-src 'none'/);
});

test('version helpers compare numerically', () => {
  assert.equal(compareVersions('0.10.0', '0.9.9'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(nodeSatisfies('>=24.0.0', '24.1.0'), true);
  assert.equal(nodeSatisfies('>=24.0.0', '22.9.0'), false);
});

test('the real server answers the trial boot protocol on loopback only', async () => {
  const directory = tempDir('trial');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|SYSTEMROOT|TMP|TEMP|TMPDIR|HOME)$/i.test(key)));
  for (const name of read(path.join(__dirname, '../src/env.js')).matchAll(/process\.env\.([A-Z_0-9]+)/g)) env[name[1]] = '';
  Object.assign(env, {
    NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), DATABASE_DRIVER: 'sqlite', DATABASE_AUTO_INIT: 'true',
    DATABASE_PATH: path.join(directory, 'trial.sqlite'), DASH_PLUGINS_DIR: path.join(directory, 'plugins'), DASH_UPDATE_TRIAL: 'nonce-1',
  });
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], { cwd: path.join(__dirname, '..'), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const message = await new Promise((resolve, reject) => {
    child.once('message', resolve);
    child.once('exit', code => reject(new Error(`exited ${code}: ${output}`)));
  });
  const { version } = require('../package.json');
  assert.deepEqual({ ...message, port: typeof message.port }, { type: 'scresdash:trial-ready', nonce: 'nonce-1', version, port: 'number' });
  const response = await fetch(`http://127.0.0.1:${message.port}/index.html`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  const exited = new Promise(resolve => child.once('exit', resolve));
  child.kill('SIGTERM');
  const code = await exited;
  assert.ok(code === 0 || process.platform === 'win32', output);
});
