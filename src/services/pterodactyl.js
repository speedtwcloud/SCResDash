const crypto = require('node:crypto');
const env = require('../env');

class PterodactylError extends Error {
  constructor(message, statusCode, details) {
    super(message);
    this.name = 'PterodactylError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function isConfigured() {
  return Boolean(env.activePanel.panelUrl && env.activePanel.apiKey);
}

function apiUrl(path, query = {}) {
  const url = new URL(`/api/application${path}`, env.activePanel.panelUrl);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  return url.toString();
}

async function request(method, path, body, query) {
  if (!isConfigured()) {
    throw new PterodactylError(`${env.panelProvider} API is not configured.`, 500);
  }
  const response = await fetch(apiUrl(path, query), {
    method,
    headers: {
      Authorization: `Bearer ${env.activePanel.apiKey}`,
      Accept: env.panelProvider === 'pelican' ? 'application/json' : 'Application/vnd.pterodactyl.v1+json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }
  if (!response.ok) {
    // Upstream validation errors can echo submitted values. Never log a password.
    if (body?.password && payload) {
      payload = JSON.parse(JSON.stringify(payload).replaceAll(body.password, '[redacted]'));
    }
    const message =
      payload?.errors?.[0]?.detail ||
      payload?.errors?.[0]?.title ||
      payload?.message ||
      `${env.panelProvider} API returned ${response.status}.`;
    throw new PterodactylError(message, response.status, payload);
  }
  return payload;
}

function attrs(resource) {
  if (!resource) return null;
  if (!resource.attributes) return resource;
  return {
    ...resource.attributes,
    relationships: resource.attributes.relationships || resource.relationships,
  };
}

function firstListAttrs(payload) {
  const item = Array.isArray(payload?.data) ? payload.data[0] : null;
  return item ? attrs(item) : null;
}

function listAttrs(payload) {
  return Array.isArray(payload?.data) ? payload.data.map(attrs).filter(Boolean) : [];
}

async function listAll(path, query = {}) {
  const items = [];
  let page = 1;
  let totalPages = 1;
  do {
    const payload = await request('GET', path, null, { per_page: 100, ...query, page });
    items.push(...listAttrs(payload));
    totalPages = Number(payload?.meta?.pagination?.total_pages || 1);
    page += 1;
  } while (page <= totalPages);
  return items;
}

async function getUser(panelId) {
  const payload = await request('GET', `/users/${panelId}`);
  return attrs(payload);
}

async function testConnection() {
  const payload = await request('GET', '/users', null, { per_page: 1 });
  return {
    ok: true,
    totalUsers: Number(payload?.meta?.pagination?.total || 0),
  };
}

async function listNodes() {
  const nodes = await listAll('/nodes');
  return nodes.map((node) => ({
    ptero_node_id: node.id,
    name: node.name,
    display_name: node.name,
    description: node.description || '',
    location: (node.location_id ?? node.location) || '',
    fqdn: node.fqdn || '',
    scheme: node.scheme || 'https',
    max_ram: node.memory || 0,
    max_disk: node.disk || 0,
  }));
}

function parseEggEnvironment(egg) {
  const variables = egg.relationships?.variables?.data;
  if (!Array.isArray(variables)) {
    if (env.panelProvider === 'pelican') {
      throw new PterodactylError(`Pelican Egg ${egg.id} 未回傳 variables，無法安全同步。`, 502);
    }
    return {};
  }
  return Object.fromEntries(
    variables
      .map((item) => attrs(item))
      .filter((item) => item?.env_variable)
      .map((item) => [item.env_variable, item.default_value || ''])
  );
}

async function listNestsWithEggs() {
  if (env.panelProvider === 'pelican') {
    const pelicanEggs = await listAll('/eggs', { include: 'variables' });
    return {
      nests: [],
      eggs: pelicanEggs.map((egg) => ({
        egg_id: egg.id,
        egg_name: egg.name,
        egg_nests: 'Pelican',
        egg_description: egg.description || '',
        docker_images: egg.docker_images || (egg.docker_image ? { Default: egg.docker_image } : {}),
        startup_command: egg.startup || Object.values(egg.startup_commands || {})[0] || '',
        environment: parseEggEnvironment(egg),
      })),
    };
  }
  const nests = await listAll('/nests');
  const eggs = [];
  for (const nest of nests) {
    const nestEggs = await listAll(`/nests/${nest.id}/eggs`, { include: 'variables' });
    for (const egg of nestEggs) {
      eggs.push({
        egg_id: egg.id,
        egg_name: egg.name,
        egg_nests: nest.name,
        egg_description: egg.description || '',
        docker_images: egg.docker_images || {},
        startup_command: egg.startup || '',
        environment: parseEggEnvironment(egg),
      });
    }
  }
  return { nests, eggs };
}

function normalizeServer(server) {
  const user = attrs(server.relationships?.user?.data);
  const node = attrs(server.relationships?.node?.data);
  const resourceId = (value) => Number(value && typeof value === 'object' ? value.id : value || 0);
  return {
    id: Number(server.id || 0),
    uuid: server.uuid || '',
    identifier: server.identifier || String(server.uuid || '').slice(0, 8),
    name: server.name || '',
    description: server.description || '',
    external_id: server.external_id || '',
    status: server.status || '',
    suspended: server.suspended ? 1 : 0,
    allocation_id: resourceId(server.allocation || server.allocation_id),
    egg_id: resourceId(server.egg || server.egg_id),
    node_id: resourceId(server.node || server.node_id || node?.id),
    node_name: node?.name || '',
    owner_panel_id: resourceId(server.user || server.owner_id || user?.id),
    owner_email: user?.email || '',
    owner_username: user?.username || '',
    owner_first_name: user?.first_name || '',
    owner_last_name: user?.last_name || '',
    owner_external_id: user?.external_id || '',
    limits: {
      cpu: Number(server.limits?.cpu ?? server.cpu ?? 0),
      ram: Number(server.limits?.memory ?? server.memory ?? 0),
      disk: Number(server.limits?.disk ?? server.disk ?? 0),
    },
    feature_limits: {
      databases: Number(server.feature_limits?.databases ?? server.database_limit ?? 0),
      backup: Number(server.feature_limits?.backups ?? server.backup_limit ?? 0),
      allocations: Number(server.feature_limits?.allocations ?? server.allocation_limit ?? 0),
    },
  };
}

function mergeServerOwner(server, owner) {
  if (!owner) return server;
  return {
    ...server,
    owner_panel_id: Number(owner.id || server.owner_panel_id || 0),
    owner_email: owner.email || server.owner_email,
    owner_username: owner.username || server.owner_username,
    owner_first_name: owner.first_name || server.owner_first_name,
    owner_last_name: owner.last_name || server.owner_last_name,
    owner_external_id: owner.external_id || server.owner_external_id,
  };
}

async function hydrateServerOwners(servers) {
  const needsOwner = (server) => !server.owner_email || !server.owner_username || (env.panelProvider === 'pterodactyl' && !server.owner_last_name);
  const missingOwnerIds = [
    ...new Set(
      servers
        .filter((server) => server.owner_panel_id && needsOwner(server))
        .map((server) => server.owner_panel_id)
    ),
  ];
  if (!missingOwnerIds.length) return servers;

  const owners = new Map();
  await Promise.all(
    missingOwnerIds.map(async (ownerId) => {
      try {
        owners.set(ownerId, await getUser(ownerId));
      } catch {
        owners.set(ownerId, null);
      }
    })
  );

  return servers.map((server) => mergeServerOwner(server, owners.get(server.owner_panel_id)));
}

async function listServers() {
  const servers = await listAll('/servers', { include: 'user,node' });
  return hydrateServerOwners(servers.map(normalizeServer));
}

async function getServer(serverId) {
  const payload = await request('GET', `/servers/${serverId}`, null, { include: 'user,node' });
  const server = normalizeServer(attrs(payload));
  if (!server.owner_panel_id || (server.owner_email && server.owner_username && (env.panelProvider === 'pelican' || server.owner_last_name))) return server;
  try {
    return mergeServerOwner(server, await getUser(server.owner_panel_id));
  } catch {
    return server;
  }
}

async function findUserByPanelId(panelId) {
  if (!panelId) return null;
  try {
    return await getUser(panelId);
  } catch (error) {
    if (error.statusCode === 404) return null;
    throw error;
  }
}

async function findUserByExternalId(discordId) {
  try {
    const payload = await request('GET', `/users/external/${encodeURIComponent(discordId)}`);
    return attrs(payload);
  } catch (error) {
    if (error.statusCode === 404) return null;
    throw error;
  }
}

async function findUserByFilter(field, value) {
  if (!value) return null;
  const payload = await request('GET', '/users', null, { [`filter[${field}]`]: value });
  return firstListAttrs(payload);
}

function generatePassword() {
  return `${crypto.randomBytes(24).toString('base64url')}Aa1!`;
}

async function createUser(user) {
  const password = generatePassword();
  const payload = await request('POST', '/users', {
    email: user.email,
    username: user.discord_id,
    ...(env.panelProvider === 'pterodactyl' ? { first_name: env.branding.name, last_name: user.discord_name, root_admin: false } : {}),
    external_id: user.discord_id,
    language: 'en',
    password,
  });
  return { ...attrs(payload), initialPassword: password };
}

async function updateUser(panelId, user) {
  const current = await getUser(panelId);
  const payload = await request('PATCH', `/users/${panelId}`, {
    email: user.email || current.email,
    username: user.discord_id || current.username,
    ...(env.panelProvider === 'pterodactyl' ? { first_name: env.branding.name, last_name: user.discord_name || current.last_name } : {}),
    external_id: user.discord_id || current.external_id,
    language: current.language || 'en',
  });
  return attrs(payload);
}

function samePanelIdentity(panelUser, user) {
  if (!panelUser) return false;
  const panelEmail = String(panelUser.email || '').toLowerCase();
  const userEmail = String(user.email || '').toLowerCase();
  return (
    panelUser.external_id === user.discord_id ||
    panelUser.username === user.discord_id ||
    (panelEmail && userEmail && panelEmail === userEmail)
  );
}

function needsUserUpdate(panelUser, user) {
  return (
    panelUser.email !== user.email ||
    panelUser.username !== user.discord_id ||
    panelUser.external_id !== user.discord_id ||
    (env.panelProvider === 'pterodactyl' && (panelUser.first_name !== env.branding.name || panelUser.last_name !== user.discord_name))
  );
}

async function ensurePanelUser(user) {
  const byExternalId = await findUserByExternalId(user.discord_id);
  if (byExternalId) {
    return needsUserUpdate(byExternalId, user) ? updateUser(byExternalId.id, user) : byExternalId;
  }

  const byPanelId = await findUserByPanelId(user.panel_id);
  if (samePanelIdentity(byPanelId, user)) {
    return needsUserUpdate(byPanelId, user) ? updateUser(byPanelId.id, user) : byPanelId;
  }

  const byEmail = await findUserByFilter('email', user.email);
  if (samePanelIdentity(byEmail, user)) {
    return needsUserUpdate(byEmail, user) ? updateUser(byEmail.id, user) : byEmail;
  }

  const byUsername = await findUserByFilter('username', user.discord_id);
  if (samePanelIdentity(byUsername, user)) {
    return needsUserUpdate(byUsername, user) ? updateUser(byUsername.id, user) : byUsername;
  }

  return createUser(user);
}

async function resetPassword(panelId, password) {
  const current = await getUser(panelId);
  const payload = await request('PATCH', `/users/${panelId}`, {
    email: current.email,
    username: current.username,
    ...(env.panelProvider === 'pterodactyl' ? { first_name: current.first_name, last_name: current.last_name } : {}),
    external_id: current.external_id,
    language: current.language || 'en',
    password,
  });
  return attrs(payload);
}

function parseJsonObject(text, fallback = {}) {
  try {
    const parsed = JSON.parse(text || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function firstDockerImage(egg) {
  const images = parseJsonObject(egg.docker_images);
  return Object.values(images)[0] || 'ghcr.io/pterodactyl/yolks:java_21';
}

async function createServer(user, egg, node, form) {
  const limits = {
    memory: Number(form.ram),
    swap: 0,
    disk: Number(form.disk),
    io: 500,
    cpu: Number(form.cpu),
  };
  const featureLimits = {
    databases: Number(form.databases || 0),
    backups: Number(form.backup || 0),
    allocations: Number(form.additional_port || 0),
  };
  const payload = {
    name: form.name,
    user: Number(user.panel_id),
    egg: Number(egg.egg_id),
    docker_image: form.docker_image || firstDockerImage(egg),
    startup: egg.startup_command,
    environment: parseJsonObject(egg.environment),
    limits,
    feature_limits: featureLimits,
    oom_killer: true,
    start_on_completion: env.activePanel.startOnCompletion,
    external_id: `dash-${user.discord_id}-${Date.now()}`,
  };

  if (form.allocation_id) {
    payload.allocation = { default: Number(form.allocation_id) };
  } else if (env.panelProvider === 'pelican') {
    const allocations = await listAll(`/nodes/${Number(node.ptero_node_id)}/allocations`);
    const available = allocations.find((allocation) => !allocation.server_id && !allocation.assigned);
    if (!available) throw new PterodactylError('選定的 Pelican 節點沒有可用的連接埠。', 409);
    payload.allocation = { default: Number(available.id) };
  } else {
    payload.deploy = {
      locations: [Number(node.location || env.pterodactyl.defaultLocationId)],
      dedicated_ip: false,
      port_range: [],
    };
  }

  const created = await request('POST', '/servers', payload);
  return attrs(created);
}

async function updateServerDetails(server, values) {
  const current = await getServer(server.ptero_server_id);
  const payload = await request('PATCH', `/servers/${server.ptero_server_id}/details`, {
    name: values.name,
    user: Number(current.owner_panel_id || server.panel_id || server.owner_panel_id || 0),
    external_id: current.external_id || undefined,
    description: current.description || '',
  });
  return attrs(payload);
}

async function updateServerBuild(server, values) {
  const current = await getServer(server.ptero_server_id);
  const limits = {
    memory: Number(values.ram), swap: 0, disk: Number(values.disk), io: 500, cpu: Number(values.cpu), threads: null,
  };
  const featureLimits = {
    databases: Number(values.databases || 0),
    allocations: Number(values.additional_port || 0),
    backups: Number(values.backup || 0),
  };
  const payload = await request('PATCH', `/servers/${server.ptero_server_id}/build`, {
    allocation: Number(current.allocation_id || values.allocation_id || 0),
    ...(env.panelProvider === 'pelican' ? { limits } : limits),
    feature_limits: {
      ...featureLimits,
    },
  });
  return attrs(payload);
}

async function updateServerStartup(server, egg) {
  const payload = await request('PATCH', `/servers/${server.ptero_server_id}/startup`, {
    startup: egg.startup_command,
    environment: parseJsonObject(egg.environment),
    egg: Number(egg.egg_id),
    image: firstDockerImage(egg),
    skip_scripts: false,
  });
  return attrs(payload);
}

async function serverAction(server, action) {
  const id = server.ptero_server_id;
  if (!id) throw new PterodactylError('Server does not have a panel id.', 400);
  if (action === 'suspend') return request('POST', `/servers/${id}/suspend`);
  if (action === 'unsuspend') return request('POST', `/servers/${id}/unsuspend`);
  if (action === 'reinstall') return request('POST', `/servers/${id}/reinstall`);
  if (action === 'delete') return request('DELETE', `/servers/${id}`);
  throw new PterodactylError('Unsupported server action.', 400);
}

module.exports = {
  PterodactylError,
  createServer,
  ensurePanelUser,
  generatePassword,
  getServer,
  isConfigured,
  listNestsWithEggs,
  listNodes,
  listServers,
  resetPassword,
  serverAction,
  testConnection,
  updateServerBuild,
  updateServerDetails,
  updateServerStartup,
};
