const crypto = require('node:crypto');
const env = require('../env');

const { panelRequest, PterodactylError } = require('./panelRequest');
const identity = require('./panelIdentity');

function isConfigured() {
  return Boolean(env.activePanel.panelUrl && env.activePanel.apiKey);
}

function request(method, path, body, query) {
  return panelRequest({ ...env.activePanel, provider: env.panelProvider }, method, path, body, query);
}

function attrs(resource) {
  if (!resource) return null;
  if (!resource.attributes) return resource;
  return {
    ...resource.attributes,
    relationships: resource.attributes.relationships || resource.relationships,
  };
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

const NESTS_CHECK_INTERVAL = 10 * 60 * 1000;
let nestsCheck = { until: 0, answer: null };

// Pterodactyl 2.0 has no Nests, sorts Eggs by tag and moved its admin pages. The panel is asked
// again after a while, so upgrading it from 1.x needs no change or restart in Dash.
function panelHasNests() {
  if (env.panelProvider === 'pelican') return Promise.resolve(false);
  if (Date.now() >= nestsCheck.until) {
    const check = { until: Date.now() + NESTS_CHECK_INTERVAL };
    check.answer = request('GET', '/nests', null, { per_page: 1 }).then(() => true, (error) => {
      if (error.statusCode === 404) return false;
      check.until = Date.now() + 30 * 1000;
      return true;
    });
    nestsCheck = check;
  }
  return nestsCheck.answer;
}

async function adminPageUrl(kind, id) {
  const { panelUrl } = env.activePanel;
  if (!panelUrl || !id) return '';
  if (env.panelProvider === 'pelican') return panelUrl;
  const pages = await panelHasNests()
    ? { server: 'admin/servers/view', egg: 'admin/nests/egg' }
    : { server: 'panel/servers', egg: 'panel/eggs' };
  return `${panelUrl.replace(/\/+$/, '')}/${pages[kind]}/${encodeURIComponent(id)}`;
}

function parseEggEnvironment(egg, required = false) {
  const variables = egg.relationships?.variables?.data;
  if (!Array.isArray(variables)) {
    if (required) throw new PterodactylError(`Egg ${egg.id} 未回傳 variables，無法安全同步。`, 502);
    return {};
  }
  return Object.fromEntries(
    variables
      .map((item) => attrs(item))
      .filter((item) => item?.env_variable)
      .map((item) => [item.env_variable, item.default_value || ''])
  );
}

// Upgrading Pterodactyl to 2.0 turns each Nest into a tag, so that tag keeps the Egg in its old group.
function eggGroup(egg) {
  const tags = listAttrs(egg.relationships?.tags);
  return (tags.find((tag) => tag.legacy_nest_id) || tags[0])?.name || '';
}

async function listEggsWithoutNests() {
  const pelican = env.panelProvider === 'pelican';
  const eggs = await listAll('/eggs', { include: pelican ? 'variables' : 'variables,tags' });
  return eggs.map((egg) => ({
    egg_id: egg.id,
    egg_name: egg.name,
    egg_nests: pelican ? 'Pelican' : eggGroup(egg),
    egg_description: egg.description || '',
    docker_images: egg.docker_images || (egg.docker_image ? { Default: egg.docker_image } : {}),
    startup_command: egg.startup || Object.values(egg.startup_commands || {})[0] || '',
    environment: parseEggEnvironment(egg, true),
  }));
}

async function listEggs() {
  if (env.panelProvider === 'pelican') return listEggsWithoutNests();
  let nests;
  try {
    nests = await listAll('/nests');
  } catch (error) {
    if (error.statusCode === 404) return listEggsWithoutNests();
    throw error;
  }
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
  return eggs;
}

function normalizeServer(server) {
  // A single relationship is the resource itself, not a list under `data`.
  const user = attrs(server.relationships?.user?.data || server.relationships?.user);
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
    // Set by the administrator on the panel only.
    panel_limits: {
      swap: Number(server.limits?.swap ?? server.swap ?? 0),
      io: Number(server.limits?.io ?? server.io ?? 500),
      threads: server.limits?.threads ?? server.threads ?? null,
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

// The panels filter users by substring, so only an exact (case-insensitive) match counts.
async function findUserByFilter(field, value) {
  if (!value) return null;
  const matches = await listAll('/users', { [`filter[${field}]`]: value });
  return matches.find((item) => identity.canonical(item[field]) === identity.canonical(value)) || null;
}

function generatePassword() {
  return `${crypto.randomBytes(24).toString('base64url')}Aa1!`;
}

async function chooseUsername(user, current = null) {
  const options = identity.usernameOptions(user, env.panelProvider, current);
  if (current && identity.canonical(options[0]) === identity.canonical(current.username)) return options[0];
  for (const username of options) {
    const holder = await findUserByFilter('username', username);
    if (!holder || (current && Number(holder.id) === Number(current.id))) return username;
  }
  throw new PterodactylError(`Panel username ${options.join(' / ')} is already used by another panel account.`, 409);
}

async function createUser(user) {
  const password = generatePassword();
  const username = await chooseUsername(user);
  const payload = await request('POST', '/users', {
    ...identity.userPayload(user, env.panelProvider, env.branding.name, {}, username),
    ...(env.panelProvider === 'pterodactyl' ? { root_admin: false } : {}),
    password,
  });
  return { ...attrs(payload), initialPassword: password };
}

async function updateUser(panelId, user) {
  const current = await getUser(panelId);
  if (!identity.samePanelIdentity(current, user)) throw new PterodactylError('Panel account identity changed during synchronization.', 409);
  if (!needsUserUpdate(current, user)) return current;
  const username = await chooseUsername(user, current);
  const payload = await request('PATCH', `/users/${panelId}`, identity.userPayload(user, env.panelProvider, env.branding.name, current, username));
  return attrs(payload);
}

function needsUserUpdate(panelUser, user) {
  return identity.needsUserUpdate(panelUser, user, env.panelProvider, env.branding.name);
}

const { samePanelIdentity } = identity;

async function findOrCreatePanelUser(user) {
  const byExternalId = await findUserByExternalId(user.discord_id);
  if (byExternalId && samePanelIdentity(byExternalId, user)) {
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

async function ensurePanelUser(user) {
  const panelUser = await findOrCreatePanelUser(user);
  if (env.panelProvider === 'pelican' && !identity.isRootAdmin(panelUser) && panelUser.is_managed_externally !== true) {
    throw new PterodactylError('Pelican did not confirm external account management. Check the panel version and API permissions.', 502);
  }
  return panelUser;
}

async function getRootAdminProfileReview(user) {
  if (!isConfigured() || !user.panel_id) return null;
  const panelUser = await findUserByPanelId(user.panel_id);
  const suggestions = identity.rootAdminProfileSuggestions(panelUser, user, env.panelProvider);
  return suggestions ? { ...suggestions, panelUrl: env.activePanel.panelUrl } : null;
}

async function resetPassword(panelId, password) {
  const current = await getUser(panelId);
  if (identity.isRootAdmin(current)) throw new PterodactylError('Reset root administrator passwords in the hosting panel.', 403);
  const payload = await request('PATCH', `/users/${panelId}`, {
    email: current.email,
    username: current.username,
    ...(env.panelProvider === 'pterodactyl' ? { first_name: current.first_name, last_name: current.last_name } : {}),
    external_id: current.external_id,
    ...(env.panelProvider === 'pelican' ? { is_managed_externally: true } : {}),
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

// Automatic deployment lets the panel use any node in the Location, so Dash asks whether the chosen
// node has room and takes one of its free allocations.
async function freeAllocationId(node, egg, form) {
  const nodeId = Number(node.ptero_node_id);
  const pelican = env.panelProvider === 'pelican';
  if (!pelican) {
    const query = { memory: Number(form.ram), disk: Number(form.disk), egg: Number(egg.egg_id) };
    const nodes = await request('GET', '/nodes/deployable', null, query).catch((error) => {
      if (error.details?.errors?.[0]?.code === 'NoViableNodeException') return null;
      throw error;
    });
    if (!listAttrs(nodes).some((item) => Number(item.id) === nodeId)) throw new PterodactylError('NODE_FULL', 409);
  }
  const path = `/nodes/${nodeId}/allocations`;
  const allocations = pelican ? await listAll(path) : listAttrs(await request('GET', path, null, { 'filter[server_id]': 'none', per_page: 100 }));
  const free = allocations.filter((allocation) => !allocation.server_id && !allocation.assigned);
  if (!free.length) throw new PterodactylError('NODE_NO_PORTS', 409);
  return Number(free[crypto.randomInt(free.length)].id);
}

async function serverPlacement(node, egg, form) {
  if (form.allocation_id) return { allocation: { default: Number(form.allocation_id) } };
  try {
    return { allocation: { default: await freeAllocationId(node, egg, form) } };
  } catch (error) {
    // An older API key may not be allowed to read allocations. The panel then picks a node in the Location.
    if (env.panelProvider === 'pelican' || error.statusCode !== 403) throw error;
    const locations = [Number(node.location || env.activePanel.defaultLocationId || 1)];
    return { deploy: { locations, dedicated_ip: false, port_range: [] } };
  }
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

  for (let attempt = 1; ; attempt += 1) {
    const placement = await serverPlacement(node, egg, form);
    try {
      return attrs(await request('POST', '/servers', { ...payload, ...placement }));
    } catch (error) {
      // Another server took the free allocation first.
      const taken = !form.allocation_id && error.statusCode === 422 && /allocation/i.test(JSON.stringify(error.details?.errors || ''));
      if (!taken || attempt === 3) throw error;
    }
  }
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
    ...current.panel_limits, memory: Number(values.ram), disk: Number(values.disk), cpu: Number(values.cpu),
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

async function serverAction(server, action) {
  const id = server.ptero_server_id;
  if (!id) throw new PterodactylError('Server does not have a panel id.', 400);
  if (action === 'suspend') return request('POST', `/servers/${id}/suspend`);
  if (action === 'unsuspend') return request('POST', `/servers/${id}/unsuspend`);
  if (action === 'delete') return request('DELETE', `/servers/${id}`);
  throw new PterodactylError('Unsupported server action.', 400);
}

module.exports = {
  PterodactylError,
  adminPageUrl,
  createServer,
  ensurePanelUser,
  generatePassword,
  getRootAdminProfileReview,
  getServer,
  isConfigured,
  listEggs,
  listNodes,
  listServers,
  resetPassword,
  serverAction,
  testConnection,
  updateServerBuild,
  updateServerDetails,
};
