const { test, after } = require('node:test');
const assert = require('node:assert/strict');

for (const [, name] of require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) {
  process.env[name] = '';
}
Object.assign(process.env, {
  PANEL_PROVIDER: 'pelican',
  PANEL_URL: 'https://pelican.example.test',
  PANEL_APPLICATION_API_KEY: 'pelican-test-key',
});

const env = require('../src/env');
const panel = require('../src/services/pterodactyl');
const originalFetch = globalThis.fetch;
const requests = [];
let noFreeAllocation = false;
let pelicanUser = null;
let otherUsers = [];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  assert.equal(url.origin, 'https://pelican.example.test');
  assert.equal(options.headers.Authorization, 'Bearer pelican-test-key');
  assert.equal(options.headers.Accept, 'application/json');
  requests.push({ method: options.method, path: url.pathname, query: url.searchParams, body: options.body && JSON.parse(options.body) });
  if (url.pathname === '/api/application/users' && options.method === 'GET') {
    // Like the panels, the username filter matches substrings without regard to case.
    const filter = url.searchParams.get('filter[username]');
    const data = filter === null ? [] : otherUsers.filter((user) => user.username.toLowerCase().includes(filter.toLowerCase())).map((attributes) => ({ attributes }));
    return json({ data, meta: { pagination: { total: data.length } } });
  }
  if (url.pathname === '/api/application/users' && options.method === 'POST') {
    pelicanUser = { id: 2, ...JSON.parse(options.body) };
    return json({ attributes: pelicanUser }, 201);
  }
  if (url.pathname === '/api/application/users/external/123') return pelicanUser ? json({ attributes: pelicanUser }) : json({ errors: [{ detail: 'Not found' }] }, 404);
  if (url.pathname === '/api/application/users/2' && options.method === 'GET') return json({ attributes: pelicanUser || { id: 2, email: 'member@example.test', username: '123', external_id: '123' } });
  if (url.pathname === '/api/application/users/2' && options.method === 'PATCH') {
    pelicanUser = { ...(pelicanUser || { id: 2 }), ...JSON.parse(options.body) };
    return json({ attributes: pelicanUser });
  }
  if (url.pathname === '/api/application/eggs') return json({ data: [{
    attributes: { id: 31, name: 'Minecraft', docker_images: { Java: 'ghcr.io/example/java:21' }, startup: 'java -jar server.jar' },
    relationships: { variables: { data: [{ attributes: { env_variable: 'SERVER_JARFILE', default_value: 'server.jar' } }] } },
  }] });
  if (url.pathname === '/api/application/nodes') return json({ data: [{ attributes: { id: 4, name: 'Node 4', fqdn: 'node.example.test', memory: 8192, disk: 32768 } }] });
  if (url.pathname === '/api/application/nodes/4/allocations') return json({ data: [{ attributes: { id: 91, server_id: noFreeAllocation ? 100 : null, ip: '127.0.0.1', port: 25565 } }] });
  if (url.pathname === '/api/application/servers/7' && options.method === 'GET') return json({ attributes: { id: 7, uuid: 'test-uuid', allocation_id: 91, owner_id: 2, node_id: 4, egg_id: 31 } });
  if (url.pathname === '/api/application/servers/7/build' && options.method === 'PATCH') return json({ attributes: { id: 7 } });
  if (url.pathname === '/api/application/servers' && options.method === 'POST') return json({ attributes: { id: 7, uuid: 'test-uuid', identifier: 'test-id' } }, 201);
  throw new Error(`Unexpected mock request: ${options.method} ${url.pathname}`);
};

after(() => { globalThis.fetch = originalFetch; });

test('Pelican uses its own credentials and lists Eggs without Nests', async () => {
  assert.equal(env.panelProvider, 'pelican');
  assert.equal(env.links.panel, 'https://pelican.example.test');
  assert.deepEqual(await panel.testConnection(), { ok: true, totalUsers: 0 });
  const [egg] = await panel.listEggs();
  assert.equal(egg.egg_id, 31);
  assert.equal(egg.environment.SERVER_JARFILE, 'server.jar');
  assert.equal(requests.find((entry) => entry.path.endsWith('/eggs')).query.get('include'), 'variables');
  assert.equal(requests.some((entry) => entry.path.includes('/nests')), false);
});

test('Pelican provisions and resets accounts without Pterodactyl-only name fields', async () => {
  requests.length = 0;
  pelicanUser = null;
  const user = { discord_id: '123', discord_name: 'Member', discord_username: 'member.name', email: 'member@example.test' };
  const created = await panel.ensurePanelUser(user);
  assert.equal(created.id, 2);
  assert.ok(created.initialPassword);
  const post = requests.find((entry) => entry.method === 'POST' && entry.path.endsWith('/users'));
  assert.equal(post.body.username, 'member.name');
  assert.equal(post.body.external_id, '123');
  assert.equal(post.body.is_managed_externally, true);
  for (const field of ['first_name', 'last_name', 'root_admin']) assert.equal(post.body[field], undefined);

  requests.length = 0;
  await panel.ensurePanelUser(user);
  assert.equal(requests.some((entry) => entry.method === 'PATCH'), false);

  await panel.resetPassword(2, 'new-test-password');
  const patch = requests.find((entry) => entry.method === 'PATCH');
  assert.equal(patch.body.password, 'new-test-password');
  assert.equal(patch.body.first_name, undefined);
  assert.equal(patch.body.last_name, undefined);
  assert.equal(patch.body.is_managed_externally, true);
});

test('Pelican renames legacy accounts to the Discord username and ignores display name changes', async () => {
  requests.length = 0;
  pelicanUser = { id: 2, email: 'member@example.test', username: '新名稱 member', external_id: '123', is_managed_externally: false };
  await panel.ensurePanelUser({ discord_id: '123', discord_name: '新名稱 Member', discord_username: 'Member.Name', email: 'member@example.test' });
  const patch = requests.find((entry) => entry.method === 'PATCH');
  assert.equal(patch.body.username, 'member.name');
  assert.equal(patch.body.external_id, '123');
  assert.equal(patch.body.is_managed_externally, true);
  assert.equal(patch.body.password, undefined);
  assert.equal(requests.some((entry) => entry.method === 'POST'), false);
  // Pelican normalizes emails to lowercase; a new display name is not part of the Pelican account.
  requests.length = 0;
  await panel.ensurePanelUser({ discord_id: '123', discord_name: 'Another Name', discord_username: 'member.name', email: 'MEMBER@example.test' });
  assert.equal(requests.some((entry) => entry.method === 'PATCH'), false);
});

test('Pelican falls back to a Discord ID suffix only when another account holds the exact username', async () => {
  const user = { discord_id: '123', discord_name: 'Member', discord_username: 'member', email: 'member@example.test' };
  try {
    otherUsers = [{ id: 8, username: 'member2' }];
    requests.length = 0;
    pelicanUser = { id: 2, email: 'member@example.test', username: 'old', external_id: '123', is_managed_externally: true };
    await panel.ensurePanelUser(user);
    assert.equal(requests.find((entry) => entry.method === 'PATCH').body.username, 'member');

    otherUsers = [{ id: 8, username: 'member2' }, { id: 9, username: 'Member' }];
    pelicanUser.username = 'old';
    requests.length = 0;
    await panel.ensurePanelUser(user);
    assert.equal(requests.find((entry) => entry.method === 'PATCH').body.username, 'member-123');
    requests.length = 0;
    await panel.ensurePanelUser(user);
    assert.equal(requests.some((entry) => entry.method === 'PATCH'), false);

    otherUsers.push({ id: 10, username: 'member-123' });
    pelicanUser.username = 'old';
    await assert.rejects(() => panel.ensurePanelUser(user), { statusCode: 409 });
  } finally { otherUsers = []; }
});

test('Pelican creates on the selected node using a free allocation', async () => {
  requests.length = 0;
  noFreeAllocation = false;
  const [node] = await panel.listNodes();
  assert.equal(node.ptero_node_id, 4);
  const created = await panel.createServer(
    { panel_id: 2, discord_id: '123' },
    { egg_id: 31, docker_images: JSON.stringify({ Java: 'ghcr.io/example/java:21' }), startup_command: 'java -jar server.jar', environment: JSON.stringify({ SERVER_JARFILE: 'server.jar' }) },
    node,
    { name: 'Example', cpu: 100, ram: 1024, disk: 4096, databases: 1, backup: 1, additional_port: 0 }
  );
  assert.equal(created.id, 7);
  const post = requests.find((entry) => entry.method === 'POST' && entry.path.endsWith('/servers'));
  assert.equal(post.body.allocation.default, 91);
  assert.equal(post.body.deploy, undefined);
  assert.equal(post.body.egg, 31);
  assert.equal(post.body.environment.SERVER_JARFILE, 'server.jar');
});

test('Pelican refuses creation when the selected node has no free allocation', async () => {
  requests.length = 0;
  noFreeAllocation = true;
  await assert.rejects(() => panel.createServer(
    { panel_id: 2, discord_id: '123' },
    { egg_id: 31, docker_images: '{}', startup_command: 'java', environment: '{}' },
    { ptero_node_id: 4 },
    { name: 'Example', cpu: 100, ram: 1024, disk: 4096 }
  ), { message: 'NODE_NO_PORTS', statusCode: 409 });
  assert.equal(requests.some((entry) => entry.method === 'POST'), false);
});

test('Pterodactyl 1.x and 2.0 list Eggs and link to their own admin pages', async (t) => {
  const eggs = [{
    attributes: { id: 3, name: 'Paper', docker_images: { Java: 'ghcr.io/example/java:25' }, startup: 'java -jar server.jar' },
    relationships: {
      variables: { data: [{ attributes: { env_variable: 'SERVER_JARFILE', default_value: 'server.jar' } }] },
      tags: { data: [{ attributes: { id: 2, name: 'Java', legacy_nest_id: null } }, { attributes: { id: 1, name: 'Minecraft', legacy_nest_id: 1 } }] },
    },
  }];
  let version = 1;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const lists = {
      1: { '/nests': [{ attributes: { id: 1, name: 'Minecraft' } }], '/nests/1/eggs': eggs },
      2: { '/eggs': eggs },
    }[version];
    const data = lists[new URL(input).pathname.replace('/api/application', '')];
    return data ? json({ data }) : json({ errors: [{ detail: 'The route could not be found.' }] }, 404);
  });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => { env.panelProvider = 'pelican'; });
  env.panelProvider = 'pterodactyl';

  const before = await panel.listEggs();
  assert.equal(before[0].egg_nests, 'Minecraft');
  assert.equal(await panel.adminPageUrl('egg', 3), 'https://pelican.example.test/admin/nests/egg/3');
  assert.equal(await panel.adminPageUrl('server', 7), 'https://pelican.example.test/admin/servers/view/7');

  // The panel is upgraded while Dash keeps running.
  version = 2;
  assert.deepEqual(await panel.listEggs(), before);
  t.mock.timers.tick(11 * 60 * 1000);
  assert.equal(await panel.adminPageUrl('egg', 3), 'https://pelican.example.test/panel/eggs/3');
  assert.equal(await panel.adminPageUrl('server', 7), 'https://pelican.example.test/panel/servers/7');
});

test('Pterodactyl creates on the selected node only while it has room and a free allocation', async (t) => {
  const sent = [];
  let viable = [1, 4];
  let allocations = [{ id: 91, assigned: false }];
  let refusal = null;
  const error = (status, body) => json({ errors: [body] }, status);
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const path = url.pathname.replace('/api/application', '');
    if (path === '/nodes/deployable') {
      assert.equal(url.searchParams.get('memory'), '1024');
      assert.equal(url.searchParams.get('disk'), '4096');
      if (!viable.length) return error(400, { code: 'NoViableNodeException', detail: 'No nodes' });
      return json({ data: viable.map((id) => ({ attributes: { id } })) });
    }
    if (path === '/nodes/4/allocations') {
      if (allocations === 'denied') return error(403, { detail: 'This action is unauthorized.' });
      return json({ data: allocations.map((attributes) => ({ attributes })) });
    }
    assert.equal(`${options.method} ${path}`, 'POST /servers');
    sent.push(JSON.parse(options.body));
    const refused = refusal;
    refusal = null;
    return refused || json({ attributes: { id: 7, uuid: 'test-uuid', node: 4 } }, 201);
  });
  t.after(() => { env.panelProvider = 'pelican'; });
  env.panelProvider = 'pterodactyl';
  const create = () => panel.createServer({ panel_id: 2, discord_id: '123' }, { egg_id: 31, docker_images: '{}', startup_command: 'java', environment: '{}' },
    { ptero_node_id: 4, location: 6 }, { name: 'Example', cpu: 100, ram: 1024, disk: 4096 });

  assert.equal((await create()).node, 4);
  assert.deepEqual(sent[0].allocation, { default: 91 });
  assert.equal(sent[0].deploy, undefined);

  // Another server took the allocation between the two requests.
  refusal = error(422, { code: 'ValidationException', detail: 'The selected allocation.default is invalid.', meta: { source_field: 'allocation.default' } });
  sent.length = 0;
  await create();
  assert.equal(sent.length, 2);

  sent.length = 0;
  allocations = [];
  await assert.rejects(create, { message: 'NODE_NO_PORTS', statusCode: 409 });
  viable = [1];
  await assert.rejects(create, { message: 'NODE_FULL', statusCode: 409 });
  viable = [];
  await assert.rejects(create, { message: 'NODE_FULL', statusCode: 409 });
  assert.equal(sent.length, 0);

  // The node itself refusing the server is not a reason to use another node.
  viable = [4];
  allocations = [{ id: 91, assigned: false }];
  refusal = error(403, { code: 'DaemonConnectionException', detail: 'An error occurred on the remote host' });
  await assert.rejects(create, { statusCode: 403 });
  assert.equal(sent.length, 1);
  sent.length = 0;

  // A key without access to allocations keeps working as before.
  viable = [4];
  allocations = 'denied';
  await create();
  assert.deepEqual(sent[0].deploy, { locations: [6], dedicated_ip: false, port_range: [] });
  assert.equal(sent[0].allocation, undefined);
});

test('changing resources keeps the limits only the panel administrator sets', async (t) => {
  let patch;
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    if (options.method === 'PATCH') patch = JSON.parse(options.body);
    return json({ attributes: { id: 7, user: 2, allocation: 91, limits: { memory: 1024, swap: 256, disk: 4096, io: 300, cpu: 100, threads: '0-1' } },
      relationships: { user: { attributes: { id: 2, email: 'member@example.test', username: 'member', last_name: 'Dash' } } } });
  });
  t.after(() => { env.panelProvider = 'pelican'; });
  env.panelProvider = 'pterodactyl';
  await panel.updateServerBuild({ ptero_server_id: 7 }, { cpu: 200, ram: 2048, disk: 8192 });
  assert.deepEqual([patch.memory, patch.swap, patch.disk, patch.io, patch.cpu, patch.threads], [2048, 256, 8192, 300, 200, '0-1']);
  assert.equal((await panel.getServer(7)).owner_username, 'member');
});

test('Pelican build updates send nested limits expected by its API', async () => {
  requests.length = 0;
  await panel.updateServerBuild({ ptero_server_id: 7 }, { cpu: 200, ram: 2048, disk: 8192, databases: 2, backup: 3, additional_port: 1 });
  const patch = requests.find((entry) => entry.method === 'PATCH');
  assert.equal(patch.body.allocation, 91);
  assert.equal(patch.body.limits.memory, 2048);
  assert.equal(patch.body.limits.cpu, 200);
  assert.equal(patch.body.memory, undefined);
  assert.equal(patch.body.feature_limits.backups, 3);
});
