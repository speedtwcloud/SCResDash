const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name] = '';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-panel-migration-'));
Object.assign(process.env, { PANEL_PROVIDER: 'pterodactyl', DATABASE_DRIVER: 'sqlite', DATABASE_AUTO_INIT: 'true', DATABASE_PATH: path.join(root, 'initial.sqlite') });
const env = require('../src/env');
const db = require('../src/db');
const migration = require('../src/services/panelMigration');
const { main, updateEnv } = require('../scripts/migrate-panel');
const { samePanelIdentity } = require('../src/services/panelIdentity');
const nativeFetch = globalThis.fetch;
let serial = 0;

after(async () => {
  globalThis.fetch = nativeFetch;
  await db.close();
  assert.equal(path.dirname(path.resolve(root)), path.resolve(os.tmpdir()));
  fs.rmSync(root, { recursive: true, force: true });
});

async function fixture(t, provider = 'pelican') {
  const directory = path.join(root, String(serial++));
  fs.mkdirSync(directory);
  const databasePath = path.join(directory, 'dash.sqlite');
  env.database.path = databasePath;
  env.panelProvider = 'pterodactyl';
  env.activePanel = { panelUrl: 'https://old.example.test', apiKey: 'old-key' };
  await db.init();
  for (const [id, name, username] of [['123', 'Member', 'member'], ['456', 'Other Member', 'other.member']]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: name, discord_username: username, email: `${id}@example.test` });
    await db.updateUserPanelId(id, id === '123' ? 1 : 2);
  }
  await db.createServerRecord({ discord_id: '123', ptero_server_id: 7, uuid: 'persistent-uuid', identifier: 'old-id', name: 'Keep me',
    egg_id: 31, node_id: 4, cpu: 100, ram: 1024, disk: 4096 });
  await db.savePanelCredentials('123', { id: 'pending', panelId: 1, encrypted: 'opaque', expiresAt: '2099-01-01' });
  await db.close();
  const local = new DatabaseSync(databasePath);
  local.prepare("UPDATE users SET coin = 432, cpu = 300, admin = 1 WHERE discord_id = '123'").run();
  local.exec("INSERT INTO nodes(ptero_node_id, name) VALUES (4, 'Old node'); INSERT INTO egg(egg_id, egg_name) VALUES (31, 'Old egg')");
  local.close();
  const state = {
    provider, requests: [], failId: null, ignoreManaged: false, locations: [9],
    users: [
      { id: 11, external_id: '123', username: '123', email: '123@example.test', is_managed_externally: false },
      { id: 12, external_id: '456', username: '456', email: '456@example.test', is_managed_externally: false },
    ],
    servers: [{ id: 70, uuid: 'persistent-uuid', identifier: 'new-id', owner_id: 11, node_id: 40, egg_id: 310 }],
  };
  if (provider === 'pterodactyl') for (const user of state.users) { delete user.is_managed_externally; user.first_name = 'Old'; user.last_name = 'Name'; }
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://target.example.test');
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    const method = options.method;
    const body = options.body ? JSON.parse(options.body) : undefined;
    state.requests.push({ path: url.pathname, method, body });
    if (body) for (const field of ['password', 'root_admin', 'roles']) assert.equal(Object.hasOwn(body, field), false);
    const endpoint = url.pathname.replace('/api/application', '');
    // Every second request comes too soon and succeeds when it is repeated.
    if (state.limited && state.requests.length % 2) return new Response('{"message":"Too Many Attempts."}', { status: 429, headers: { 'Retry-After': '7' } });
    if (endpoint === '/eggs' || endpoint === '/nests') {
      const exists = endpoint === (state.provider === 'pelican' || state.panelVersion === 2 ? '/eggs' : '/nests');
      return exists ? json({ data: [] }) : json({}, 404);
    }
    if (endpoint === '/users') return json({ data: state.users.map((attributes) => ({ attributes })), meta: { pagination: { total_pages: 1 } } });
    if (endpoint === '/servers') return json({ data: state.servers.map((attributes) => ({ attributes })) });
    if (endpoint === '/locations' && state.provider === 'pelican') return json({}, 404);
    if (endpoint === '/locations') return json({ data: state.locations.map((id) => ({ attributes: { id, short: 'test-location' } })) });
    const user = state.users.find((item) => endpoint === `/users/${item.id}`);
    if (user) {
      if (method === 'PATCH') {
        if (user.root_admin) return json({ errors: [{ detail: 'Root admins cannot be edited via the application API.' }] }, 403);
        if (user.id === state.failId) return json({ message: 'Simulated write failure' }, 500);
        const previousManaged = user.is_managed_externally;
        Object.assign(user, body, { username: body.username.toLowerCase() });
        if (state.ignoreManaged) user.is_managed_externally = previousManaged;
      }
      return json({ attributes: user });
    }
    const server = state.servers.find((item) => endpoint === `/servers/${item.id}`);
    if (server) return json({ attributes: server });
    throw new Error(`Unexpected request: ${method} ${endpoint}`);
  });
  return { directory, databasePath, state, config: { panelUrl: 'https://target.example.test', apiKey: 'test-key' } };
}

const prepare = (f) => migration.prepareMigration(f.databasePath, f.config, 'Brand');
const backupDir = (f) => path.join(f.directory, `backup-${serial++}`);

test('Pelican preflight is read-only and apply remaps verified IDs, preserves resources, backs up and permits restart', async (t) => {
  const f = await fixture(t);
  const before = await migration.readSnapshot(f.databasePath);
  const plan = await prepare(f);
  assert.equal(plan.config.provider, 'pelican');
  assert.equal(plan.users.length, 2);
  assert.equal(plan.servers[0].panelId, 70);
  assert.equal(f.state.requests.every((item) => item.method === 'GET'), true);
  assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
  const directory = backupDir(f);
  await migration.applyMigration(f.databasePath, plan, directory);
  assert.deepEqual(await migration.readSnapshot(path.join(directory, 'dash.sqlite')), before);
  const actual = await migration.readSnapshot(f.databasePath);
  const member = actual.users.find((item) => item.discord_id === '123');
  assert.equal(member.panel_id, 11);
  assert.equal(member.panel_username, 'member');
  assert.equal(member.panel_managed_externally, 1);
  assert.equal(member.coin, 432);
  assert.equal(member.cpu, 300);
  assert.equal(member.admin, 1);
  assert.equal(actual.servers[0].ptero_server_id, 70);
  assert.equal(actual.servers[0].node_id, 40);
  assert.equal(actual.servers[0].egg_id, 310);
  assert.equal(actual.servers[0].ram, before.servers[0].ram);
  assert.equal(actual.nodes.length, 0);
  assert.equal(actual.eggs.length, 0);
  assert.equal(actual.credentials.length, 0);
  env.panelProvider = 'pelican'; env.activePanel = f.config;
  await db.init();
  assert.equal((await db.getUser('123')).panel_id, 11);
  await db.close();
  // A repeated run does not rewrite already correct accounts.
  assert.equal((await prepare(f)).users.some((item) => item.update), false);
});

test('a migration waits when the panel limits requests, and gives up when it never stops', async (t) => {
  const f = await fixture(t);
  const waits = [];
  f.config.wait = async (seconds) => { waits.push(seconds); };
  f.state.limited = true;
  await migration.applyMigration(f.databasePath, await prepare(f), backupDir(f));
  assert.ok(waits.length > 5 && waits.every((seconds) => seconds === 7), String(waits));
  const actual = await migration.readSnapshot(f.databasePath);
  assert.deepEqual(actual.users.map((item) => item.panel_id), [11, 12]);

  // Ctrl+C counts before the next request, not after the last one.
  const sent = f.state.requests.length;
  let asked = 0;
  await assert.rejects(migration.detectPanel({ ...f.config, assertActive: () => { if (asked++) throw new Error('stopped'); } }), /^Error: stopped$/);
  assert.equal(f.state.requests.length, sent + 1);

  waits.length = 0;
  globalThis.fetch.mock.mockImplementation(async () => new Response('', { status: 429 }));
  await assert.rejects(prepare(f), { statusCode: 429 });
  assert.deepEqual(waits, [30, 30]);
});

test('a page in front of the panel does not decide which panel it is', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  f.state.panelVersion = 2;
  assert.equal(await migration.detectPanel(f.config), 'pterodactyl');
  const panel = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input, options) => (new URL(input).pathname.endsWith('/locations') ? new Response('<html>Not found</html>', { status: 404 }) : panel(input, options)));
  await assert.rejects(migration.detectPanel(f.config), { statusCode: 404 });
});

test('Pterodactyl detection renames to Discord usernames and stores the Discord ID in last_name', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  const plan = await prepare(f);
  assert.equal(plan.config.provider, 'pterodactyl');
  await migration.applyMigration(f.databasePath, plan, backupDir(f));
  const patch = f.state.requests.find((item) => item.method === 'PATCH');
  assert.equal(patch.body.username, 'member');
  assert.equal(patch.body.first_name, 'Brand');
  assert.equal(patch.body.last_name, '123');
  assert.equal(Object.hasOwn(patch.body, 'is_managed_externally'), false);
});

test('Pelican migration rebinds verified root admins and their servers without editing the admin profile', async (t) => {
  const f = await fixture(t);
  const admin = f.state.users[0];
  Object.assign(admin, { root_admin: true, external_id: null, username: 'panel-admin' });
  const database = new DatabaseSync(f.databasePath);
  // Root admins keep their name, so another user may still take the same Discord username.
  database.exec("UPDATE users SET discord_username = 'other.member' WHERE discord_id = '123'");
  database.close();
  const before = { ...admin };
  const plan = await prepare(f);
  assert.deepEqual(plan.users.filter((user) => user.update).map((user) => user.panelId), [12]);
  await migration.applyMigration(f.databasePath, plan, backupDir(f));
  assert.deepEqual(admin, before);
  assert.deepEqual(f.state.requests.filter((item) => item.method === 'PATCH').map((item) => item.path), ['/api/application/users/12']);
  const migrated = await migration.readSnapshot(f.databasePath);
  assert.equal(migrated.users[0].panel_id, admin.id);
  assert.equal(migrated.users[0].panel_username, admin.username);
  assert.equal(migrated.users[0].panel_managed_externally, 0);
  assert.equal(migrated.users[1].panel_managed_externally, 1);
  assert.equal(migrated.users[1].panel_username, 'other.member');
  assert.equal(migrated.servers[0].ptero_server_id, 70);
  assert.equal((await prepare(f)).users.some((item) => item.update), false);
});

test('promotion after preflight requires a fresh plan before editing the account', async (t) => {
  const f = await fixture(t);
  const plan = await prepare(f);
  f.state.users[0].root_admin = true;
  await assert.rejects(() => migration.applyMigration(f.databasePath, plan, backupDir(f)), /root admin status after preflight/);
  assert.ok(f.state.requests.every((item) => item.method === 'GET'));
  assert.equal((await migration.readSnapshot(f.databasePath)).binding[0].provider, 'pterodactyl');
});

test('migrates legacy SQLite without the new account columns and keeps names of users without a Discord username', async (t) => {
  const f = await fixture(t);
  const database = new DatabaseSync(f.databasePath);
  database.exec('ALTER TABLE users DROP COLUMN panel_username; ALTER TABLE users DROP COLUMN panel_managed_externally; ALTER TABLE users DROP COLUMN discord_username');
  database.close();
  await migration.applyMigration(f.databasePath, await prepare(f), backupDir(f));
  const migrated = await migration.readSnapshot(f.databasePath);
  assert.equal(migrated.users[0].panel_managed_externally, 1);
  assert.deepEqual(migrated.users.map((user) => user.panel_username), ['123', '456']);
  assert.ok(f.state.requests.filter((item) => item.method === 'PATCH').every((item) => ['123', '456'].includes(item.body.username)));
});

test('db:init adds the Discord username column and logins without one keep the stored value', async (t) => {
  const f = await fixture(t);
  const database = new DatabaseSync(f.databasePath);
  database.exec('ALTER TABLE users DROP COLUMN discord_username');
  database.close();
  await assert.rejects(async () => await db.init({ initialize: false }), /schema is outdated/);
  await db.init({ initialize: true });
  try {
    assert.equal((await db.getUser('123')).discord_username, '');
    await db.upsertUserFromDiscord({ discord_id: '123', discord_name: 'Member', discord_username: ' New.Name ', email: '123@example.test' });
    assert.equal((await db.getUser('123')).discord_username, 'new.name');
    await db.upsertUserFromDiscord({ discord_id: '123', discord_name: 'Renamed', email: '123@example.test' });
    assert.equal((await db.getUser('123')).discord_username, 'new.name');
  } finally { await db.close(); }
});

test('a username held by another panel account falls back to the Discord ID suffix', async (t) => {
  const f = await fixture(t);
  f.state.users.push({ id: 13, external_id: 'outsider', username: 'other.member', email: 'outsider@example.test' });
  const plan = await prepare(f);
  assert.equal(plan.users.find((user) => user.discordId === '456').desired.username, 'other.member-456');
  await migration.applyMigration(f.databasePath, plan, backupDir(f));
  assert.equal((await migration.readSnapshot(f.databasePath)).users[1].panel_username, 'other.member-456');
  assert.equal((await prepare(f)).users.some((item) => item.update), false);
});

test('UUID/owner mismatch and usernames taken with their fallback fail before any writes', async (t) => {
  const f = await fixture(t);
  f.state.servers[0].uuid = 'another-server-with-same-numeric-id';
  await assert.rejects(() => prepare(f), /not found by UUID/);
  f.state.servers[0].uuid = 'persistent-uuid';
  f.state.servers[0].owner_id = 12;
  await assert.rejects(() => prepare(f), /Owner mismatch/);
  f.state.servers[0].owner_id = 11;
  f.state.users.push({ id: 13, external_id: 'outsider', username: 'other.member', email: 'outsider@example.test' },
    { id: 14, external_id: 'another', username: 'other.member-456', email: 'another@example.test' });
  await assert.rejects(() => prepare(f), /already used by panel user 13/);
  f.state.users.splice(2);
  // Two Dash users wanting the same name: the second gets the fallback unless a kept name already holds it.
  const database = new DatabaseSync(f.databasePath);
  database.exec("UPDATE users SET discord_username = 'member' WHERE discord_id = '456'");
  database.close();
  assert.deepEqual((await prepare(f)).users.map((user) => user.desired.username), ['member', 'member-456']);
  f.state.users.push({ id: 14, external_id: 'another', username: 'member-456', email: 'another@example.test' });
  await assert.rejects(() => prepare(f), /Duplicate target username for Discord ID 456/);
  assert.equal(f.state.requests.some((item) => item.method !== 'GET'), false);
});

test('external IDs override email and mutable names never prove identity', async (t) => {
  const f = await fixture(t);
  f.state.users[0].external_id = 'someone-else';
  await assert.rejects(() => prepare(f), /No verified target account/);
  assert.equal(samePanelIdentity({ username: 'Member', email: 'other@example.test' }, { discord_id: '123', discord_name: 'Member', email: '123@example.test' }), false);
  assert.equal(samePanelIdentity({ external_id: 'foreign', username: '123', email: '123@example.test' }, { discord_id: '123', email: '123@example.test' }), false);
});

test('partial remote failure rolls local changes back and can be resumed without changing passwords', async (t) => {
  const f = await fixture(t);
  const before = await migration.readSnapshot(f.databasePath);
  f.state.failId = 12;
  await assert.rejects(() => prepare(f).then((plan) => migration.applyMigration(f.databasePath, plan, backupDir(f))), /Simulated write failure/);
  assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
  assert.equal(f.state.users[0].is_managed_externally, true);
  f.state.failId = null;
  await migration.applyMigration(f.databasePath, await prepare(f), backupDir(f));
  assert.equal((await migration.readSnapshot(f.databasePath)).binding[0].provider, 'pelican');
});

test('unsupported external management and locally changed data refuse to commit', async (t) => {
  const f = await fixture(t);
  const before = await migration.readSnapshot(f.databasePath);
  f.state.ignoreManaged = true;
  await assert.rejects(() => prepare(f).then((plan) => migration.applyMigration(f.databasePath, plan, backupDir(f))), /did not retain/);
  assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
  f.state.ignoreManaged = false;
  const plan = await prepare(f);
  const database = new DatabaseSync(f.databasePath);
  database.exec("UPDATE users SET coin = coin + 1 WHERE discord_id = '123'");
  database.close();
  f.state.requests.length = 0;
  await assert.rejects(() => migration.applyMigration(f.databasePath, plan, backupDir(f)), /data changed/);
  assert.equal(f.state.requests.length, 0);
});

test('an account reassigned after preflight is not overwritten', async (t) => {
  const f = await fixture(t);
  const plan = await prepare(f);
  f.state.users[0].external_id = 'another-discord-id';
  f.state.requests.length = 0;
  await assert.rejects(() => migration.applyMigration(f.databasePath, plan, backupDir(f)), /changed identity after preflight/);
  assert.equal(f.state.requests.some((item) => item.method === 'PATCH'), false);
  assert.equal((await migration.readSnapshot(f.databasePath)).binding[0].provider, 'pterodactyl');
});

test('Pterodactyl 2.0 has no Nests and is still not taken for Pelican', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  f.state.panelVersion = 2;
  assert.equal((await prepare(f)).config.provider, 'pterodactyl');
  f.state.provider = 'pelican';
  assert.equal(await migration.detectPanel(f.config), 'pelican');
});

test('detection refuses forbidden, HTML and ambiguous responses', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 403 }));
  await assert.rejects(() => migration.detectPanel({ panelUrl: 'https://target.example.test', apiKey: 'test-key' }), { statusCode: 403 });
  globalThis.fetch = async () => new Response('<html>Login</html>');
  await assert.rejects(() => migration.detectPanel({ panelUrl: 'https://target.example.test', apiKey: 'test-key' }), /Application API user list/);
  globalThis.fetch = async () => new Response('{"data":[]}');
  await assert.rejects(() => migration.detectPanel({ panelUrl: 'https://target.example.test', apiKey: 'test-key' }), /ambiguous/);
});

test('npm script entrypoint previews, then backs up .env and persists the detected provider', async (t) => {
  const f = await fixture(t);
  const originalCwd = process.cwd();
  const originalEnv = '# keep comment\r\nSESSION_SECRET=keep-secret\r\nPANEL_PROVIDER=pterodactyl\r\n';
  fs.writeFileSync(path.join(f.directory, '.env'), originalEnv);
  env.activePanel = f.config;
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await main(['--non-interactive']);
    assert.equal(fs.readFileSync('.env', 'utf8'), originalEnv);
    assert.equal(fs.existsSync('backups'), false);
    await main(['--non-interactive', '--apply']);
    const updated = fs.readFileSync('.env', 'utf8');
    assert.match(updated, /PANEL_PROVIDER=pelican/);
    assert.match(updated, /PANEL_URL=https:\/\/target.example.test/);
    assert.match(updated, /PANEL_APPLICATION_API_KEY=test-key/);
    assert.match(updated, /SESSION_SECRET=keep-secret/);
    const saved = fs.readdirSync('backups')[0];
    assert.equal(fs.readFileSync(path.join('backups', saved, '.env'), 'utf8'), originalEnv);
    assert.equal(fs.existsSync(path.join('backups', saved, 'dash.sqlite')), true);
  } finally { process.chdir(originalCwd); }
  assert.equal(updateEnv('PANEL_PROVIDER=x\nPANEL_PROVIDER=y\nOTHER=1\n', { PANEL_PROVIDER: 'pelican' }), 'PANEL_PROVIDER=pelican\nOTHER=1\n');
});

function scriptedPrompts(answers) {
  const labels = [];
  let closed = false;
  const answer = (type, label) => {
    labels.push({ type, label });
    assert.ok(answers.length, `Unexpected question: ${label}`);
    return Promise.resolve(answers.shift());
  };
  return { labels, get closed() { return closed; }, ask: (label) => answer('ask', label),
    secret: (label) => answer('secret', label), close: () => { closed = true; } };
}

test('interactive Pelican wizard collects a hidden key and writes common settings only after confirmation', async (t) => {
  const f = await fixture(t);
  const cwd = process.cwd();
  const originalEnv = '# Keep other settings\nSESSION_SECRET=untouched\nPANEL_PROVIDER=pterodactyl\nPANEL_URL=https://old.example.test\nPTERODACTYL_PANEL_URL=https://old.example.test\nPTERODACTYL_APPLICATION_API_KEY=old-key\nPELICAN_PANEL_URL=https://unused.example.test\nPELICAN_APPLICATION_API_KEY=unused-key\nPANEL_DEFAULT_LOCATION_ID=1\n';
  fs.writeFileSync(path.join(f.directory, '.env'), originalEnv);
  const prompts = scriptedPrompts(['https://target.example.test/', 'test-key', 'no', 'yes']);
  const output = [];
  t.mock.method(console, 'log', (line) => output.push(String(line)));
  process.chdir(f.directory);
  try {
    await main([], { prompts });
    const updated = fs.readFileSync('.env', 'utf8');
    assert.match(updated, /PANEL_PROVIDER=pelican/);
    assert.match(updated, /PANEL_URL=https:\/\/target.example.test/);
    assert.match(updated, /PANEL_APPLICATION_API_KEY=test-key/);
    assert.match(updated, /PANEL_SERVER_START_ON_COMPLETION=false/);
    assert.match(updated, /SESSION_SECRET=untouched/);
    assert.doesNotMatch(updated, /^(PTERODACTYL_|PELICAN_|PANEL_DEFAULT_LOCATION_ID=)/m);
    assert.equal(output.some((line) => line.includes('test-key')), false);
    assert.equal(prompts.labels.some((item) => item.label.includes('Location')), false);
    assert.equal(prompts.labels.find((item) => item.label.includes('API Key')).type, 'secret');
    assert.equal(fs.readFileSync(path.join('backups', fs.readdirSync('backups')[0], '.env'), 'utf8'), originalEnv);
    assert.equal((await migration.readSnapshot(f.databasePath)).binding[0].provider, 'pelican');
    assert.equal(prompts.closed, true);
  } finally { process.chdir(cwd); }
});

test('interactive Pterodactyl setup validates its Location and saves the provider-specific common field', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  f.state.locations = [8, 9];
  const cwd = process.cwd();
  fs.writeFileSync(path.join(f.directory, '.env'), 'PANEL_PROVIDER=pelican\nPELICAN_APPLICATION_API_KEY=unused\n');
  const prompts = scriptedPrompts(['bad address', 'https://target.example.test', 'test-key', '999', '9', '', 'yes']);
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await main([], { prompts });
    const updated = fs.readFileSync('.env', 'utf8');
    assert.match(updated, /PANEL_PROVIDER=pterodactyl/);
    assert.match(updated, /PANEL_DEFAULT_LOCATION_ID=9/);
    assert.doesNotMatch(updated, /^PELICAN_/m);
    assert.equal(prompts.labels.filter((item) => item.label.includes('Location ID')).length, 2);
  } finally { process.chdir(cwd); }
});

test('the only Location is used without a question, and several need a choice', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  const cwd = process.cwd();
  fs.writeFileSync(path.join(f.directory, '.env'), 'PANEL_PROVIDER=pterodactyl\n');
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  process.env.TEST_PANEL_KEY = 'test-key';
  const automatic = ['--apply', '--non-interactive', '--url', 'https://target.example.test', '--key-env', 'TEST_PANEL_KEY'];
  try {
    f.state.locations = [8, 9];
    await assert.rejects(() => main(automatic), /several Locations.*--location/);
    f.state.locations = [9];
    const prompts = scriptedPrompts(['https://target.example.test', 'test-key', '', 'yes']);
    await main([], { prompts });
    assert.equal(prompts.labels.some((item) => item.label.includes('Location')), false);
    assert.match(fs.readFileSync('.env', 'utf8'), /^PANEL_DEFAULT_LOCATION_ID=9$/m);
  } finally {
    delete process.env.TEST_PANEL_KEY;
    process.chdir(cwd);
  }
});

test('wizard cancellation and failed API checks preserve .env and SQLite without creating backups', async (t) => {
  const f = await fixture(t);
  const cwd = process.cwd();
  const originalEnv = 'PANEL_PROVIDER=pterodactyl\n';
  fs.writeFileSync(path.join(f.directory, '.env'), originalEnv);
  const before = await migration.readSnapshot(f.databasePath);
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await main([], { prompts: scriptedPrompts(['https://target.example.test', 'test-key', '', 'no']) });
    assert.equal(fs.readFileSync('.env', 'utf8'), originalEnv);
    assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
    assert.equal(fs.existsSync('backups'), false);
    // A refused key is asked for again and is not offered as the saved one.
    const prompts = scriptedPrompts(['https://target.example.test', 'test-key', '']);
    globalThis.fetch = async () => new Response('{"message":"Invalid key test-key"}', { status: 403 });
    await assert.rejects(() => main([], { prompts }), /Unexpected question: Application API Key \(hidden\)/);
    assert.equal(prompts.closed, true);
    process.env.TEST_PANEL_KEY = 'test-key';
    await assert.rejects(() => main(['--non-interactive', '--url', 'https://target.example.test', '--key-env', 'TEST_PANEL_KEY']), /Invalid key \[redacted\]/);
    delete process.env.TEST_PANEL_KEY;
    assert.equal(fs.readFileSync('.env', 'utf8'), originalEnv);
    assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
    assert.equal(fs.existsSync('backups'), false);
  } finally { process.chdir(cwd); }
});

test('interactive dry-run remains read-only without a final apply question', async (t) => {
  const f = await fixture(t);
  const cwd = process.cwd();
  fs.writeFileSync(path.join(f.directory, '.env'), 'PANEL_PROVIDER=pterodactyl\n');
  const before = await migration.readSnapshot(f.databasePath);
  const prompts = scriptedPrompts(['https://target.example.test', 'test-key', 'yes']);
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await main(['--dry-run'], { prompts });
    assert.equal(fs.existsSync('backups'), false);
    assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
    assert.equal(prompts.labels.some((item) => item.label.includes('Stop ALL')), false);
  } finally { process.chdir(cwd); }
});

test('blank answers display and retain all existing settings without printing the API key', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  const cwd = process.cwd();
  env.activePanel = { ...f.config, defaultLocationId: 9, startOnCompletion: false };
  fs.writeFileSync(path.join(f.directory, '.env'), 'PANEL_PROVIDER=pterodactyl\nPANEL_URL=https://target.example.test\nPANEL_APPLICATION_API_KEY=test-key\nPANEL_DEFAULT_LOCATION_ID=9\nPANEL_SERVER_START_ON_COMPLETION=false\n');
  f.state.locations = [8, 9];
  const prompts = scriptedPrompts(['', '', '', '', 'yes']);
  const output = [];
  t.mock.method(console, 'log', (line) => output.push(String(line)));
  process.chdir(f.directory);
  try {
    await main([], { prompts });
    const updated = fs.readFileSync('.env', 'utf8');
    assert.match(updated, /^PANEL_URL=https:\/\/target.example.test$/m);
    assert.match(updated, /^PANEL_APPLICATION_API_KEY=test-key$/m);
    assert.match(updated, /^PANEL_DEFAULT_LOCATION_ID=9$/m);
    assert.match(updated, /^PANEL_SERVER_START_ON_COMPLETION=false$/m);
    assert.match(prompts.labels[0].label, /\(https:\/\/target\.example\.test\)/);
    assert.match(prompts.labels[1].label, /\(\*{12}\)/);
    assert.match(prompts.labels[2].label, /\(9\)/);
    assert.match(prompts.labels[3].label, /\(no\)/);
    assert.equal(prompts.labels.some((item) => item.label.includes('Enter to keep')), false);
    assert.equal([...prompts.labels.map((item) => item.label), ...output].some((line) => line.includes('test-key')), false);
  } finally { process.chdir(cwd); }
});

test('changing only the address keeps a blank API key and start option unchanged', async (t) => {
  const f = await fixture(t);
  const cwd = process.cwd();
  env.activePanel = { panelUrl: 'https://old.example.test', apiKey: 'test-key', startOnCompletion: false };
  fs.writeFileSync(path.join(f.directory, '.env'), 'PANEL_PROVIDER=pterodactyl\n');
  const prompts = scriptedPrompts(['https://target.example.test', '', '', 'yes']);
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await main([], { prompts });
    const updated = fs.readFileSync('.env', 'utf8');
    assert.match(updated, /^PANEL_URL=https:\/\/target.example.test$/m);
    assert.match(updated, /^PANEL_APPLICATION_API_KEY=test-key$/m);
    assert.match(updated, /^PANEL_SERVER_START_ON_COMPLETION=false$/m);
  } finally { process.chdir(cwd); }
});

test('an unavailable saved Location is shown and blank input does not silently select another', async (t) => {
  const f = await fixture(t, 'pterodactyl');
  const cwd = process.cwd();
  env.activePanel = { ...f.config, defaultLocationId: 99, startOnCompletion: true };
  fs.writeFileSync(path.join(f.directory, '.env'), 'PANEL_PROVIDER=pterodactyl\n');
  const prompts = scriptedPrompts(['', '', '', '9', '']);
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await main(['--dry-run'], { prompts });
    const locationLabels = prompts.labels.filter((item) => item.label.includes('Location ID'));
    assert.equal(locationLabels.length, 2);
    assert.equal(locationLabels.every((item) => item.label.includes('(99)')), true);
    assert.equal(fs.existsSync('backups'), false);
  } finally { process.chdir(cwd); }
});

test('cancellation received while checking the panel prevents application even with --apply', async (t) => {
  const f = await fixture(t);
  const cwd = process.cwd();
  const text = 'PANEL_PROVIDER=pterodactyl\n';
  fs.writeFileSync(path.join(f.directory, '.env'), text);
  const before = await migration.readSnapshot(f.databasePath);
  const prompts = scriptedPrompts(['https://target.example.test', 'test-key', 'yes']);
  prompts.assertActive = () => { throw new Error('Panel setup cancelled.'); };
  t.mock.method(console, 'log', () => {});
  process.chdir(f.directory);
  try {
    await assert.rejects(() => main(['--apply'], { prompts }), /setup cancelled/);
    assert.equal(fs.readFileSync('.env', 'utf8'), text);
    assert.equal(fs.existsSync('backups'), false);
    assert.deepEqual(await migration.readSnapshot(f.databasePath), before);
  } finally { process.chdir(cwd); }
});
