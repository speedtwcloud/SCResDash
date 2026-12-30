const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-member-servers-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
const env = require('../src/env');
const pterodactyl = require('../src/services/pterodactyl');
const { handleApi } = require('../src/api');

const ownerId = '400000000000000001';
const otherId = '400000000000000002';
const sessions = {};
let server;
let base;

async function signIn(id) {
  const token = crypto.randomBytes(32).toString('base64url');
  const csrf = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  await db.createSession({ id: sessionId, tokenHash: crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'), csrfToken: csrf,
    expiresAt: new Date(Date.now() + 86400000).toISOString() });
  await db.attachSessionUser(sessionId, id);
  sessions[id] = { Cookie: `dash_session=${token}`, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' };
}

before(async () => {
  await fixture.setup();
  await db.init();
  for (const id of [ownerId, otherId]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: `User ${id.slice(-1)}`, email: `${id}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
    await signIn(id);
  }
  server = http.createServer((req, res) => {
    handleApi(req, res, new URL(req.url, env.appUrl)).catch(() => { res.writeHead(500); res.end(); });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-member-servers-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

async function act(serverId, action, id) {
  const response = await fetch(`${base}/api/servers/${serverId}/${action}`, { method: 'POST', headers: sessions[id], body: '{}' });
  return { status: response.status, body: await response.json() };
}

async function createRecord(name) {
  return db.createServerRecord({ discord_id: ownerId, uuid: crypto.randomUUID(), identifier: name, name, egg_id: 1, node_id: 1,
    cpu: 100, ram: 1024, disk: 1024, databases: 0, backup: 0, additional_port: 0, status: 'running', suspended: 0 });
}

test('a failed installation is not shown as still installing', async (t) => {
  const record = await createRecord('broken');
  await db.replaceServerPanelIdentity(record.id, { ...record, ptero_server_id: 79, status: 'installing' });
  for (const status of ['install_failed', 'reinstall_failed', 'installing']) {
    const server = { id: 79, status, suspended: 0, node_id: 1, limits: { cpu: 100, ram: 1024, disk: 1024 }, feature_limits: { databases: 0, backup: 0, allocations: 0 } };
    t.mock.method(pterodactyl, 'isConfigured', () => true);
    t.mock.method(pterodactyl, 'getServer', async () => server);
    t.mock.method(pterodactyl, 'listServers', async () => [server]);
    const response = await fetch(`${base}/api/servers`, { headers: sessions[ownerId] });
    const shown = (await response.json()).servers.find((item) => item.id === record.id);
    assert.equal(JSON.stringify(shown).includes('install_failed'), status !== 'installing', status);
    t.mock.restoreAll();
  }
  await db.updateServerStatus(record.id, 'deleted', 0, '');
});

test('members cannot lift a suspension set by an administrator', async () => {
  const record = await createRecord('suspended');
  await db.updateServerStatus(record.id, 'suspended', 1, 'Unpaid', '');
  for (const action of ['unsuspend', 'suspend', 'reinstall']) {
    assert.deepEqual(await act(record.id, action, ownerId), { status: 404, body: { error: 'API_NOT_FOUND' } }, action);
  }
  const kept = await db.getServerForUser(ownerId, record.id);
  assert.deepEqual([kept.status, Number(kept.suspended), kept.suspend_reason], ['suspended', 1, 'Unpaid']);
});

test('members delete only their own servers, and the deletion is logged', async () => {
  const record = await createRecord('mine');
  assert.equal((await act(record.id, 'delete', otherId)).body.error, 'SERVER_NOT_FOUND');
  const removed = await act(record.id, 'delete', ownerId);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.server.status, 'deleted');
  assert.ok(removed.body.resources);
  assert.ok(!await db.getServerForUser(ownerId, record.id));
  const logs = await db.listUserLogs(ownerId);
  assert.ok((logs.logs || logs).some((log) => log.operate_type === 'server_delete' && log.detailed === '對伺服器 mine 執行 delete'));
});

async function send(url, body, id = ownerId) {
  const response = await fetch(base + url, { method: 'POST', headers: sessions[id], body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}

async function priceSetup(percent) {
  await db.updateConfig({ server_create_price_percent: percent });
  await db.updateResourcePrices({ cpu: 60, ram: 80, disk: 25 });
  await db.updateUserResources(ownerId, { cpu: 1000, ram: 20480, disk: 40960, max_server: 10, databases: 5, backup: 5, additional_port: 5, coin: 1000 });
}

const coins = async () => Number((await db.getUser(ownerId)).coin);

test('raising server resources charges exactly the shown share of the list price', async () => {
  for (const [percent, total] of [[50, 55], [100, 110], [0, 0]]) {
    await priceSetup(percent);
    const record = await createRecord(`rate-${percent}`);
    const larger = { cpu: 150, ram: 2048, disk: 1024, databases: 0, backup: 0, additional_port: 0 };
    const outdated = await send(`/api/servers/${record.identifier}/resources`, { ...larger, expected_price: total + 1 });
    assert.deepEqual([outdated.status, outdated.body.error, await coins()], [409, 'COST_CHANGED', 1000], 'another price than the page showed is not charged');

    const saved = await send(`/api/servers/${record.identifier}/resources`, { ...larger, expected_price: total });
    assert.equal(saved.status, 200);
    assert.equal(await coins(), 1000 - total);
    assert.equal(Number(saved.body.user.coin), 1000 - total);

    const smaller = await send(`/api/servers/${record.identifier}/resources`, { ...larger, cpu: 100, ram: 1024 });
    assert.equal(smaller.status, 200);
    assert.equal(await coins(), 1000 - total, 'lowering resources is not refunded');
    await db.deleteServerRecord(record.id);
  }
});

test('creating a server charges the same share, and buying quota charges the full price', async () => {
  await priceSetup(50);
  const [egg] = await db.listEggs();
  const [node] = await db.listNodes();
  const request = { name: 'priced', egg_id: egg.egg_id, node_id: node.ptero_node_id,
    cpu: 100, ram: 1024, disk: 3072, databases: 0, backup: 0, additional_port: 0 };
  assert.equal((await send('/api/servers', { ...request, expected_price: 107 })).body.error, 'COST_CHANGED');
  const { isProduction } = env;
  env.isProduction = true;
  const withoutPanel = await send('/api/servers', { ...request, expected_price: 108 });
  env.isProduction = isProduction;
  assert.deepEqual([withoutPanel.status, withoutPanel.body.error], [409, 'PANEL_NOT_CONFIGURED'], 'a production site never keeps a server without a panel');
  assert.equal(await coins(), 1000);
  const created = await send('/api/servers', { ...request, expected_price: 108 });
  assert.equal(created.status, 201);
  assert.equal(await coins(), 1000 - 108, '(60 + 80 + 75) x 50%, rounded up');

  await priceSetup(50);
  const before = await db.getResourceUsage(ownerId);
  const outdated = await send('/api/resources/upgrade', { resources: { cpu: 50, ram: 1024 }, expected_price: 100 });
  assert.deepEqual([outdated.status, outdated.body.error, await coins()], [409, 'COST_CHANGED', 1000]);
  assert.deepEqual(await db.getResourceUsage(ownerId), before);
  const bought = await send('/api/resources/upgrade', { resources: { cpu: 50, ram: 1024 }, expected_price: 110 });
  assert.equal(bought.body.quote.total_price, 110);
  assert.equal(await coins(), 1000 - 110);
});

test('two changes at the same time cannot both use the last free resources', async () => {
  await priceSetup(100);
  for (const { id } of await db.listServersForUser(ownerId)) await db.deleteServerRecord(id);
  const first = await createRecord('race-a');
  const second = await createRecord('race-b');
  await db.updateUserResources(ownerId, { cpu: 200, ram: 3072, disk: 2048, max_server: 3, coin: 1000 });
  const larger = { cpu: 100, ram: 2048, disk: 1024, databases: 0, backup: 0, additional_port: 0, expected_price: 80 };
  const answers = await Promise.all([first, second].map((record) => send(`/api/servers/${record.identifier}/resources`, larger)));
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
  assert.equal(answers.find((answer) => answer.status === 409).body.error, 'QUOTA_INSUFFICIENT');
  assert.equal(await coins(), 920);

  // The same change sent twice is charged once: the second no longer raises anything.
  await db.updateUserResources(ownerId, { ram: 8192, coin: 1000 });
  const loser = answers[0].status === 409 ? first : second;
  const twice = await Promise.all([1, 2].map(() => send(`/api/servers/${loser.identifier}/resources`, larger)));
  assert.deepEqual(twice.map((answer) => answer.status).sort(), [200, 409]);
  assert.equal(await coins(), 920);

  await db.updateUserResources(ownerId, { cpu: 1000, disk: 40960, max_server: 3, coin: 1000 });
  const [egg] = await db.listEggs();
  const [node] = await db.listNodes();
  const created = await Promise.all(['last-1', 'last-2'].map((name) => send('/api/servers', { name, egg_id: egg.egg_id, node_id: node.ptero_node_id, cpu: 100, ram: 1024, disk: 3072 })));
  assert.deepEqual(created.map((answer) => answer.body.error || 'created').sort(), ['SERVER_LIMIT_REACHED', 'created']);
});

test('changing the type cannot lift a suspension', async (t) => {
  await priceSetup(0);
  const [egg] = (await db.listEggs()).filter((item) => Number(item.egg_id) !== 1);
  const change = { egg_id: egg.egg_id, confirm_recreate: true };
  const record = await createRecord('type-change');
  await db.updateServerResources(record.id, { cpu: 400, ram: 8192, disk: 20480, databases: 0, backup: 0, additional_port: 0 });
  await db.updateServerStatus(record.id, 'suspended', 1, 'Unpaid', '');
  assert.deepEqual(await send(`/api/servers/${record.identifier}/egg`, change), { status: 409, body: { error: 'SERVER_SUSPENDED' } });
  const kept = await db.getServerForUser(ownerId, record.id);
  assert.deepEqual([kept.status, Number(kept.suspended), kept.suspend_reason, Number(kept.egg_id)], ['suspended', 1, 'Unpaid', 1]);

  // A suspension set on the panel itself counts as well, before Dash has noticed it.
  await db.replaceServerPanelIdentity(record.id, { ...kept, ptero_server_id: 77, status: 'running', suspended: 0 });
  t.mock.method(pterodactyl, 'isConfigured', () => true);
  t.mock.method(pterodactyl, 'getServer', async () => ({ id: 77, allocation_id: 5, node_id: 1, suspended: 1 }));
  const removed = t.mock.method(pterodactyl, 'serverAction', async () => {});
  assert.equal((await send(`/api/servers/${record.identifier}/egg`, change)).body.error, 'SERVER_SUSPENDED');
  assert.equal(removed.mock.callCount(), 0);
});

test('a session attached while its member was being banned gives no access', async () => {
  await db.setUserBan(otherId, { ban: true, ban_reason: 'spam', ban_expiry: 'never' });
  const token = crypto.randomBytes(32).toString('base64url');
  const sessionId = crypto.randomUUID();
  await db.createSession({ id: sessionId, tokenHash: crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'), csrfToken: 'csrf',
    expiresAt: new Date(Date.now() + 86400000).toISOString() });
  await db.attachSessionUser(sessionId, otherId);
  const get = async (url) => { const response = await fetch(base + url, { headers: { Cookie: `dash_session=${token}` } }); return [response.status, await response.json()]; };
  assert.deepEqual(await get('/api/servers'), [401, { error: 'AUTH_REQUIRED' }]);
  assert.equal((await get('/api/bootstrap'))[1].user, null);
  await db.setUserBan(otherId, { ban: false });
  assert.equal((await get('/api/servers'))[0], 200, 'lifting the ban gives the access back');
});

test('a request that waited is checked again, and administrator changes wait for it', { timeout: 15000 }, async (t) => {
  await priceSetup(100);
  require('../src/lib/rateLimit').reset();
  await signIn(otherId);
  await db.updateUserResources(otherId, { cpu: 200, ram: 8192, disk: 40960, databases: 0, backup: 0, additional_port: 0, max_server: 3, coin: 1000 });
  await db.updateUserAdmin(ownerId, true);
  const [egg] = await db.listEggs();
  const [node] = await db.listNodes();
  const request = { egg_id: egg.egg_id, node_id: node.ptero_node_id, cpu: 200, ram: 1024, disk: 3072 };
  // The panel answers only when the test says so.
  let answer;
  const asked = new Promise((resolve) => {
    t.mock.method(pterodactyl, 'createServer', async () => {
      resolve();
      await new Promise((go) => { answer = go; });
      return { id: 90, uuid: crypto.randomUUID(), identifier: 'waiting1' };
    });
  });
  t.mock.method(pterodactyl, 'isConfigured', () => true);
  t.mock.method(pterodactyl, 'getServer', async () => ({ id: 90 }));
  t.mock.method(require('../src/services/panelAccounts'), 'ensurePanelUser', async () => {});
  const creating = send('/api/servers', { ...request, name: 'waiting' }, otherId);
  const early = await Promise.race([asked, creating]);
  assert.equal(early, undefined, JSON.stringify(early));
  const waiting = send('/api/servers', { ...request, name: 'after-ban' }, otherId);
  const lowered = send(`/api/admin/users/discord-${otherId}/resources`, { cpu: 100, ram: 8192, disk: 40960, max_server: 3 });
  await new Promise((resolve) => setTimeout(resolve, 50));
  await db.setUserBan(otherId, { ban: true, ban_expiry: 'never' });
  answer();
  assert.equal((await creating).status, 201);
  assert.deepEqual(await waiting, { status: 401, body: { error: 'AUTH_REQUIRED' } }, 'a member banned while waiting');
  assert.deepEqual([(await lowered).status, (await lowered).body.error], [409, 'QUOTA_BELOW_USAGE'], 'the new server counts');
  await db.setUserBan(otherId, { ban: false });
  await db.updateUserAdmin(ownerId, false);
});

test('an increase counts from what the panel reports, as the page does', { timeout: 15000 }, async (t) => {
  await priceSetup(100);
  for (const { id } of await db.listServersForUser(ownerId)) await db.deleteServerRecord(id);
  await db.updateUserResources(ownerId, { cpu: 1000, ram: 8192, disk: 20480, max_server: 3, coin: 1000 });
  const record = await createRecord('changed-on-panel');
  await db.replaceServerPanelIdentity(record.id, { ...await db.getServerForUser(ownerId, record.id), ptero_server_id: 78 });
  const limits = { cpu: 200, ram: 1024, disk: 1024 };
  t.mock.method(pterodactyl, 'isConfigured', () => true);
  t.mock.method(pterodactyl, 'getServer', async () => ({ id: 78, limits: { ...limits }, feature_limits: { databases: 0, backup: 0, allocations: 0 } }));
  const sent = t.mock.method(pterodactyl, 'updateServerBuild', async (_server, values) => { Object.assign(limits, { cpu: values.cpu }); });
  const saved = await send(`/api/servers/${record.identifier}/resources`, { cpu: 300, ram: 1024, disk: 1024, expected_price: 60 });
  assert.deepEqual([saved.status, saved.body.server?.resource_update_price, sent.mock.callCount(), await coins()], [200, 60, 1, 940]);
});
