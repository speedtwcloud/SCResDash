// What a site gets from its settings when it is new, and what stays as it was for an existing one.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const names = [...fs.readFileSync(path.join(root, 'src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)].map(([, name]) => name);

function site(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-site-defaults-'));
  const servers = [];
  t.after(async () => {
    await Promise.all(servers.map((server) => server.stop()));
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  });
  const environment = { ...process.env, ...Object.fromEntries(names.map((name) => [name, ''])),
    DATABASE_DRIVER: 'sqlite', DATABASE_PATH: path.join(directory, 'dash.sqlite'), DASH_PLUGINS_DIR: path.join(directory, 'plugins'), SESSION_SECRET: crypto.randomBytes(32).toString('hex') };
  const start = (args, settings) => spawn(process.execPath, ['--disable-warning=ExperimentalWarning', ...args],
    { cwd: directory, env: { ...environment, ...settings }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  return {
    async script(code, settings) {
      const child = start(['-e', code, root], settings);
      let output = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output += data; });
      const status = await new Promise((resolve) => child.once('close', resolve));
      assert.equal(status, 0, output);
      return JSON.parse(output);
    },
    // Resolves when Dash listens or gives up.
    async server(settings) {
      const child = start([path.join(root, 'src/server.js')], settings);
      const closed = new Promise((resolve) => child.once('close', resolve));
      const running = { log: '', stop: () => { child.kill(); return closed; } };
      servers.push(running);
      await new Promise((resolve) => {
        closed.then(resolve);
        for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { running.log += data; if (/HTTP: listening/.test(running.log)) resolve(); });
      });
      running.code = child.exitCode;
      return running;
    },
  };
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const readEnv = "const env = require(process.argv[1] + '/src/env'); console.log(JSON.stringify(env))";
const readDatabase = `(async () => {
  const db = require(process.argv[1] + '/src/db');
  await db.init({ initialize: true });
  if (process.env.REMOVE_EXAMPLES) {
    for (const { egg_id } of await db.listEggs()) await db.deleteAdminEgg(egg_id);
    await db.close();
    await db.init({ initialize: true });
  }
  const codes = (await db.listAdminRedeemCodePage()).items.map(({ code }) => code);
  console.log(JSON.stringify({ codes, eggs: (await db.listEggs()).length, nodes: (await db.listNodes()).length, prices: Object.keys(await db.getResourcePrices()).length }));
  await db.close();
})()`;

test('links from an old settings file that lead nowhere are not shown', async (t) => {
  const dash = site(t);
  const { links } = await dash.script(readEnv, {
    OFFICIAL_SITE_URL: 'https://example.com', DOCS_URL: 'https://docs.example.com', TERMS_URL: 'https://example.com/terms', PRIVACY_URL: 'https://example.com/privacy',
  });
  assert.deepEqual([links.official, links.docs, links.terms, links.privacy], ['#', '#', '#', '#']);
  const real = { OFFICIAL_SITE_URL: 'https://example.com.tw', DOCS_URL: 'https://docs.example.test', TERMS_URL: 'https://my-example.com/terms', PRIVACY_URL: 'https://site.test/?from=example.com' };
  const kept = (await dash.script(readEnv, real)).links;
  assert.deepEqual([kept.official, kept.docs, kept.terms, kept.privacy], Object.values(real));
});

test('settings that are not there leave an existing site listening as before and the demo sign-in off', async (t) => {
  const env = await site(t).script(readEnv, {});
  assert.equal(env.listenHost, '');
  assert.equal(env.allowDevLogin, false);
  assert.equal(env.activePanel.defaultLocationId, undefined);
});

test('only a new development database gets examples, and only once', async (t) => {
  const development = await site(t).script(readDatabase, {});
  assert.deepEqual(development.codes, [], 'the source code is public, so it contains no redeem code');
  assert.ok(development.eggs > 0 && development.nodes > 0);
  const production = await site(t).script(readDatabase, { NODE_ENV: 'production' });
  assert.deepEqual([production.codes, production.eggs, production.nodes], [[], 0, 0]);
  assert.equal(production.prices, development.prices);
  const removed = await site(t).script(readDatabase, { REMOVE_EXAMPLES: '1' });
  assert.equal(removed.eggs, 0, 'a deleted example does not come back with the next start');
});

test('LISTEN_HOST limits who can connect, and a busy port is explained', async (t) => {
  const dash = site(t);
  const PORT = String(await freePort());
  const first = await dash.server({ PORT, LISTEN_HOST: '127.0.0.1' });
  assert.match(first.log, new RegExp(`HTTP: listening on 127\\.0\\.0\\.1:${PORT} `));
  assert.equal((await fetch(`http://127.0.0.1:${PORT}/`, { redirect: 'manual' })).status, 302);
  const outside = Object.values(os.networkInterfaces()).flat().find(({ family, internal }) => family === 'IPv4' && !internal);
  if (outside) await assert.rejects(fetch(`http://${outside.address}:${PORT}/`, { signal: AbortSignal.timeout(3000) }));
  const second = await dash.server({ PORT, LISTEN_HOST: '127.0.0.1' });
  assert.equal(second.code, 1);
  assert.match(second.log, /cannot listen on 127\.0\.0\.1:\d+: another program already uses it/);
  await first.stop();
  const open = await dash.server({ PORT });
  assert.match(open.log, new RegExp(`HTTP: listening on port ${PORT} `));
});

test('an address without https:// is explained instead of failing with the first visitor', async (t) => {
  const { code, log } = await site(t).server({ PORT: String(await freePort()), APP_URL: 'dash.example.test' });
  assert.equal(code, 1);
  assert.match(log, /APP_URL must be a full web address such as https:\/\/dash\.example\.com, not "dash\.example\.test"/);
});

test('the shared demo sign-in needs a local address and must be switched on', async (t) => {
  const dash = site(t);
  for (const [settings, location] of [
    [{ ALLOW_DEV_LOGIN: 'true', APP_URL: 'http://localhost:3000' }, /^\/dashboard/],
    [{ ALLOW_DEV_LOGIN: 'true', APP_URL: 'https://dash.example.test' }, /oauth_not_configured/],
    [{ APP_URL: 'http://localhost:3000' }, /oauth_not_configured/],
  ]) {
    const PORT = String(await freePort());
    const server = await dash.server({ PORT, LISTEN_HOST: '127.0.0.1', ...settings });
    const response = await fetch(`http://127.0.0.1:${PORT}/auth/discord`, { redirect: 'manual' }).catch((error) => assert.fail(`${JSON.stringify(settings)}: ${error.cause}\n${server.log}`));
    assert.match(response.headers.get('location'), location, JSON.stringify(settings));
    await server.stop();
  }
});
