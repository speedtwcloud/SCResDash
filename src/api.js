const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const env = require('./env');
const db = require('./db');
const auth = require('./services/auth');
const externalApi = require('./externalApi');
const apiKeys = require('./services/apiKeys');
const apiStore = require('./apiStore');
const pterodactyl = require('./services/pterodactyl');
const panelAccounts = require('./services/panelAccounts');
const plugins = require('./services/plugins');
const discordCheck = require('./services/discordCheck');
const { accountState } = require('./services/loginRules');
const loginSettings = require('./services/loginSettings');
const { updater } = require('./services/update');
const { readBytes, readJson, sendJson } = require('./lib/http');

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const { sendError } = require('./lib/http');
const { createRouter } = require('./lib/router');

const UPGRADE_PLANS = [
  { id: 'cpu-50', resource: 'cpu', amount: 50, price: 30, title: '+50% CPU', detail: '適合需要更穩定 TPS 或短時間尖峰的服務。' },
  { id: 'ram-512', resource: 'ram', amount: 512, price: 40, title: '+512 MiB RAM', detail: 'Minecraft、Bot 或資料庫快取都很常用。' },
  { id: 'disk-1024', resource: 'disk', amount: 1024, price: 25, title: '+1 GiB 磁碟', detail: '用於世界檔、插件、備份暫存與 log。' },
  { id: 'database-1', resource: 'databases', amount: 1, price: 60, title: '+1 資料庫', detail: '給需要 MySQL 的插件或網站使用。' },
  { id: 'backup-1', resource: 'backup', amount: 1, price: 50, title: '+1 備份槽', detail: '讓重要服務能保留更多恢復點。' },
  { id: 'port-1', resource: 'additional_port', amount: 1, price: 50, title: '+1 額外 Port', detail: '適合 Voice、Query、Map 或多服務端口。' },
  { id: 'server-1', resource: 'max_server', amount: 1, price: 150, title: '+1 伺服器上限', detail: '建立另一個獨立服務或測試環境。' },
];

const RESOURCE_UPGRADE_ITEMS = [
  { resource: 'cpu', label: 'CPU', unitLabel: '%', priceLabel: '每 100%', order: 1 },
  { resource: 'ram', label: '記憶體', unitLabel: 'MiB', priceLabel: '每 1024 MiB', order: 2 },
  { resource: 'disk', label: '硬碟', unitLabel: 'MiB', priceLabel: '每 1024 MiB', order: 3 },
  { resource: 'max_server', label: '伺服器', unitLabel: '台', priceLabel: '每台', order: 4 },
  { resource: 'additional_port', label: '額外端口', unitLabel: '個', priceLabel: '每個', order: 5 },
  { resource: 'backup', label: '備份', unitLabel: '個', priceLabel: '每個', order: 6 },
  { resource: 'databases', label: '資料庫', unitLabel: '個', priceLabel: '每個', order: 7 },
];

async function pricedPlans() {
  const prices = await db.getResourcePrices();
  const priceFor = (resource, amount) => {
    const item = prices[resource];
    if (!item) return UPGRADE_PLANS.find((plan) => plan.resource === resource && plan.amount === amount)?.price || 0;
    return Math.max(Math.ceil((Number(item.price) * amount) / Math.max(Number(item.unit_amount), 1)), 0);
  };
  return UPGRADE_PLANS.map((plan) => ({
    ...plan,
    price: priceFor(plan.resource, plan.amount),
  }));
}

async function resourcePriceList() {
  const prices = await db.getResourcePrices();
  return RESOURCE_UPGRADE_ITEMS.map((item) => {
    const price = prices[item.resource] || {};
    return {
      ...item,
      price: toInt(price.price),
      unit_amount: Math.max(toInt(price.unit_amount, 1), 1),
    };
  });
}

async function resourceUpgradeQuote(body, user = null) {
  const raw = body?.resources && typeof body.resources === 'object' ? body.resources : body || {};
  const items = (await resourcePriceList())
    .map((item) => {
      const rawAmount = raw[item.resource];
      const amount = toInt(rawAmount);
      if (amount < 0) {
        throw Object.assign(new Error('RESOURCE_NEGATIVE'), { statusCode: 400, params: { resource: item.resource } });
      }
      if (amount === 0) return null;
      const itemPrice = Math.max(Math.ceil((item.price * amount) / item.unit_amount), 0);
      return {
        resource: item.resource,
        label: item.label,
        unit_label: item.unitLabel,
        amount,
        price: itemPrice,
      };
    })
    .filter(Boolean);
  const totalPrice = items.reduce((sum, item) => sum + item.price, 0);
  if (!items.length) {
    const error = new Error('RESOURCES_NOTHING_SELECTED');
    error.statusCode = 400;
    throw error;
  }
  return {
    items,
    resources: Object.fromEntries(items.map((item) => [item.resource, item.amount])),
    total_price: totalPrice,
    enough_coin: user ? toInt(user.coin) >= totalPrice : null,
  };
}

const SERVER_CREATE_PRICE_RESOURCES = ['cpu', 'ram', 'disk', 'additional_port', 'backup', 'databases'];

async function serverCreateQuote(request, user = null) {
  const config = await db.getConfig();
  const percent = Math.min(Math.max(toInt(config.server_create_price_percent), 0), 100);
  const requested = {
    cpu: toInt(request.cpu),
    ram: toInt(request.ram),
    disk: toInt(request.disk),
    additional_port: toInt(request.additional_port),
    backup: toInt(request.backup),
    databases: toInt(request.databases),
  };
  const priceItems = Object.fromEntries((await resourcePriceList()).map((item) => [item.resource, item]));
  const items = SERVER_CREATE_PRICE_RESOURCES.map((resource) => {
    const item = priceItems[resource];
    const amount = Math.max(toInt(requested[resource]), 0);
    if (!item || amount <= 0) return null;
    const price = Math.max(Math.ceil((item.price * amount) / item.unit_amount), 0);
    return {
      resource,
      label: item.label,
      unit_label: item.unitLabel,
      amount,
      price,
    };
  }).filter(Boolean);
  const subtotalPrice = items.reduce((sum, item) => sum + item.price, 0);
  const totalPrice = Math.max(Math.ceil((subtotalPrice * percent) / 100), 0);
  return {
    percent,
    items,
    subtotal_price: subtotalPrice,
    total_price: totalPrice,
    enough_coin: user ? toInt(user.coin) >= totalPrice : null,
  };
}

async function serverResourceUpdateQuote(server, request, user = null) {
  const config = await db.getConfig();
  const percent = Math.min(Math.max(toInt(config.server_create_price_percent), 0), 100);
  const priceItems = Object.fromEntries((await resourcePriceList()).map((item) => [item.resource, item]));
  const items = SERVER_CREATE_PRICE_RESOURCES.map((resource) => {
    const item = priceItems[resource];
    const amount = Math.max(toInt(request[resource]) - toInt(server[resource]), 0);
    if (!item || amount <= 0) return null;
    const price = Math.max(Math.ceil((item.price * amount) / item.unit_amount), 0);
    return {
      resource,
      label: item.label,
      unit_label: item.unitLabel,
      amount,
      price,
    };
  }).filter(Boolean);
  const subtotalPrice = items.reduce((sum, item) => sum + item.price, 0);
  const totalPrice = Math.max(Math.ceil((subtotalPrice * percent) / 100), 0);
  return {
    percent,
    items,
    resources: Object.fromEntries(items.map((item) => [item.resource, item.amount])),
    subtotal_price: subtotalPrice,
    total_price: totalPrice,
    enough_coin: user ? toInt(user.coin) >= totalPrice : null,
  };
}

function toInt(value, fallback = 0) {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function serializeUser(user) {
  if (!user) return null;
  return {
    discord_id: user.discord_id,
    discord_name: user.discord_name,
    email: user.email,
    avatar_url: user.avatar_url,
    panel_id: user.panel_id,
    admin: user.admin === 1,
    in_dc_server: user.in_dc_server === 1,
    agree_terms: user.agree_terms === 1,
    coin: user.coin,
    cpu: user.cpu,
    ram: user.ram,
    disk: user.disk,
    databases: user.databases,
    backup: user.backup,
    additional_port: user.additional_port,
    max_server: user.max_server,
    language: user.language,
    created_at: user.created_at,
  };
}

const userState = (user) => accountState(user, db.isBanActive(user));

function adminUserStatus(user) {
  const { key, missingGuild, missingTerms } = userState(user);
  if (key === 'banned') {
    return {
      key: 'banned',
      label: '停權中',
      detail: `停權至 ${user.ban_expiry || 'never'}，原因：${user.ban_reason || '未提供'}`,
    };
  }
  if (missingGuild && missingTerms) {
    return { key: 'incomplete', label: '未完成註冊流程', detail: '未加入社群和同意條款' };
  }
  if (missingGuild) return { key: 'incomplete', label: '未完成註冊流程', detail: '未加入社群' };
  if (missingTerms) return { key: 'incomplete', label: '未完成註冊流程', detail: '未同意條款' };
  return { key: 'normal', label: '正常', detail: '正常' };
}

function adminUserIdentity(user) {
  return user.panel_id ? String(user.panel_id) : `discord-${user.discord_id}`;
}

function serializeAdminUser(user) {
  return {
    ...serializeUser(user),
    ban: user.ban,
    ban_reason: user.ban_reason,
    ban_expiry: user.ban_expiry,
    updated_at: user.updated_at,
    admin_identity: adminUserIdentity(user),
    status: adminUserStatus(user),
  };
}

async function serializeAdminUserDetail(user) {
  return {
    user: serializeAdminUser(user),
    requirements: await loginSettings.requirements(),
    resources: await db.getResourceUsage(user.discord_id),
    servers: await db.listServersForUser(user.discord_id),
  };
}

function serializeAdminLog(log) {
  return {
    ...log,
    actor_identity: log.panel_id ? String(log.panel_id) : `discord-${log.discord_id}`,
    actor_name: log.discord_name || log.email || log.discord_id || '未知用戶',
  };
}

function pteroAdminServerUrl(pteroServerId) {
  if (!env.activePanel.panelUrl || !pteroServerId) return '';
  if (env.panelProvider === 'pelican') return env.activePanel.panelUrl;
  return `${env.activePanel.panelUrl.replace(/\/+$/, '')}/admin/servers/view/${encodeURIComponent(pteroServerId)}`;
}

function pteroClientServerUrl(identifier) {
  if (!env.activePanel.panelUrl || !identifier) return '';
  if (env.panelProvider === 'pelican') return env.activePanel.panelUrl;
  return `${env.activePanel.panelUrl.replace(/\/+$/, '')}/server/${encodeURIComponent(identifier)}`;
}

function panelServerState(panelServer, fallback = {}) {
  if (!panelServer) {
    return {
      key: fallback.status === 'pending_claim' ? 'pendingClaim' : 'unknown',
      label: fallback.status === 'pending_claim' ? '待繼承' : '未對照',
      detail: fallback.status === 'pending_claim' ? '等待使用者確認繼承' : '尚未取得面板狀態',
      suspended: fallback.suspended ? 1 : 0,
      status: fallback.status || 'unknown',
    };
  }

  if (panelServer.suspended) {
    return {
      key: 'suspended',
      label: '暫停中',
      detail: '伺服器目前在面板上為暫停狀態',
      suspended: 1,
      status: 'suspended',
    };
  }

  const rawStatus = String(panelServer.status || '').toLowerCase();
  if (rawStatus.includes('install')) {
    return {
      key: 'installing',
      label: '安裝中',
      detail: rawStatus || 'installing',
      suspended: 0,
      status: 'installing',
    };
  }

  return {
    key: 'normal',
    label: '正常',
    detail: rawStatus || 'running',
    suspended: 0,
    status: 'running',
  };
}

function serverRecordState(record, panelServer) {
  if (record.status === 'recreating') {
    return {
      key: 'pendingClaim',
      label: '重新建立中',
      detail: record.suspend_reason || '正在建立乾淨環境，請稍候。',
      reason: record.suspend_reason || '',
      status: 'recreating',
    };
  }

  if (record.status === 'recreate_failed') {
    return {
      key: 'bad',
      label: '重新建立失敗',
      detail: record.suspend_reason || '請聯繫管理員處理。',
      reason: record.suspend_reason || '',
      status: 'recreate_failed',
    };
  }

  if (record.status === 'pending_claim') {
    return {
      key: 'pending',
      label: '待繼承',
      detail: '管理員已歸戶，等待使用者在儀表板確認繼承。',
      reason: '',
      status: 'pending_claim',
    };
  }

  if (record.ptero_server_id && !panelServer && pterodactyl.isConfigured()) {
    return {
      key: 'bad',
      label: '面板遺失',
      detail: 'Dash 有紀錄，但面板上找不到這台伺服器。',
      reason: '',
      status: 'panel_missing',
    };
  }

  const state = panelServerState(panelServer, record);
  if (state.status === 'suspended') {
    const reason = record.suspend_reason || '無';
    const expiry = String(record.suspend_expiry || '').trim();
    return {
      ...state,
      detail: `原因：${reason}，到期：${expiry || '永久'}`,
      reason,
      expiry,
    };
  }
  return { ...state, reason: '', expiry: '' };
}

async function localNodeName(nodeId) {
  const id = Number(nodeId || 0);
  if (!id) return '';
  const node = (await db.listAdminNodes()).find((item) => Number(item.ptero_node_id) === id);
  return node?.display_name || node?.name || '';
}

async function serializeAdminServer(record, panelServer) {
  const state = serverRecordState(record, panelServer);
  return {
    id: record.id,
    ptero_server_id: record.ptero_server_id,
    uuid: panelServer?.uuid || record.uuid,
    identifier: panelServer?.identifier || record.identifier,
    name: panelServer?.name || record.name,
    owner_identity: record.owner_panel_id ? String(record.owner_panel_id) : `discord-${record.discord_id}`,
    owner_discord_id: record.discord_id,
    owner_name: record.owner_name || record.discord_id,
    owner_email: record.owner_email || '',
    owner_panel_id: record.owner_panel_id || null,
    egg_name: record.egg_name || '',
    node_id: panelServer?.node_id || record.node_id,
    node_name: panelServer?.node_name || record.node_name || await localNodeName(panelServer?.node_id || record.node_id) || record.node_id || '-',
    cpu: panelServer?.limits?.cpu ?? record.cpu,
    ram: panelServer?.limits?.ram ?? record.ram,
    disk: panelServer?.limits?.disk ?? record.disk,
    status: state,
    suspended: state.suspended ?? record.suspended,
    admin_url: pteroAdminServerUrl(record.ptero_server_id),
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

async function serializeUserServer(record, panelServer, panelError = '') {
  let status = serverRecordState(record, panelServer);
  if (panelError) {
    status = {
      key: 'bad',
      label: '錯誤',
      detail: panelError,
      reason: panelError,
      status: 'error',
      suspended: record.suspended,
    };
  }
  return {
    id: record.id,
    ptero_server_id: record.ptero_server_id,
    uuid: panelServer?.uuid || record.uuid,
    identifier: panelServer?.identifier || record.identifier,
    name: panelServer?.name || record.name,
    egg_id: panelServer?.egg_id || record.egg_id,
    egg_name: record.egg_name || '',
    egg_nests: record.egg_nests || '',
    node_id: panelServer?.node_id || record.node_id,
    node_name: panelServer?.node_name || record.node_name || await localNodeName(panelServer?.node_id || record.node_id) || '-',
    cpu: panelServer?.limits?.cpu ?? record.cpu,
    ram: panelServer?.limits?.ram ?? record.ram,
    disk: panelServer?.limits?.disk ?? record.disk,
    databases: panelServer?.feature_limits?.databases ?? record.databases,
    backup: panelServer?.feature_limits?.backup ?? record.backup,
    additional_port: panelServer?.feature_limits?.allocations ?? record.additional_port,
    status: status.status || record.status,
    status_info: status,
    suspended: status.suspended ?? record.suspended,
    panel_url: pteroClientServerUrl(panelServer?.identifier || record.identifier),
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

async function serializeUserServers(records) {
  if (!pterodactyl.isConfigured()) {
    return Promise.all(records.map((record) => serializeUserServer(record, null)));
  }
  const entries = await Promise.all(
    records.map(async (record) => {
      if (!record.ptero_server_id) return [record.id, { panelServer: null, error: '' }];
      try {
        return [record.id, { panelServer: await pterodactyl.getServer(record.ptero_server_id), error: '' }];
      } catch (error) {
        return [record.id, { panelServer: null, error: error.statusCode === 404 ? '' : error.message || '取得面板狀態失敗，請聯繫管理員。' }];
      }
    })
  );
  const panelByRecordId = new Map(entries);
  return Promise.all(records.map((record) => {
    const match = panelByRecordId.get(record.id) || {};
    return serializeUserServer(record, match.panelServer, match.error);
  }));
}

async function userServersPayload(user) {
  return serializeUserServers(await db.listServersForUser(user.discord_id));
}

async function userServerPayload(user, identity) {
  const server = await db.getServerByIdentityForUser(user.discord_id, identity);
  if (!server) throw Object.assign(new Error('SERVER_NOT_FOUND'), { statusCode: 404 });
  const [serialized] = await serializeUserServers([server]);
  return serialized;
}

function filterAdminServers(servers, url) {
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const owner = String(url.searchParams.get('owner') || '').trim().toLowerCase();
  const node = String(url.searchParams.get('node') || '').trim().toLowerCase();
  const status = String(url.searchParams.get('status') || '').trim();

  return servers.filter((server) => {
    if (q) {
      const haystack = [
        server.name,
        server.identifier,
        server.uuid,
        server.ptero_server_id,
        server.owner_name,
        server.owner_email,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (owner) {
      const haystack = [server.owner_name, server.owner_email, server.owner_discord_id, server.owner_panel_id].join(' ').toLowerCase();
      if (!haystack.includes(owner)) return false;
    }
    if (node) {
      const haystack = [server.node_name, server.node_id].join(' ').toLowerCase();
      if (!haystack.includes(node)) return false;
    }
    if (status && server.status.status !== status && server.status.key !== status) return false;
    return true;
  });
}

async function matchPanelOwner(panelServer) {
  const ownerExternalId = String(panelServer.owner_external_id || '').trim();
  const ownerUsername = String(panelServer.owner_username || '').trim();
  const ownerLastName = String(panelServer.owner_last_name || '').trim();
  if (env.panelProvider === 'pelican') {
    // Discord display names are mutable and can be shared by multiple users.
    return ownerExternalId ? await db.getUser(ownerExternalId) : await db.getUserByPanelId(panelServer.owner_panel_id);
  }
  // Dash stores the Discord ID in last_name; older accounts used the Discord ID username or display name.
  return (
    await db.getUserByPanelId(panelServer.owner_panel_id) ||
    await db.getUser(ownerExternalId) ||
    await db.getUser(ownerLastName) ||
    await db.getUser(ownerUsername) ||
    await db.getUserByDiscordName(ownerLastName)
  );
}

async function serializeOrphanServer(panelServer) {
  const matchedUser = await matchPanelOwner(panelServer);
  return {
    ptero_server_id: panelServer.id,
    name: panelServer.name,
    identifier: panelServer.identifier,
    uuid: panelServer.uuid,
    owner_last_name: panelServer.owner_username || panelServer.owner_last_name || matchedUser?.discord_name || '未設定',
    owner_panel_id: panelServer.owner_panel_id,
    match_label: matchedUser ? '找到' : '未找到',
    matched_user: matchedUser
      ? {
          identity: adminUserIdentity(matchedUser),
          discord_id: matchedUser.discord_id,
          discord_name: matchedUser.discord_name,
          email: matchedUser.email,
        }
      : null,
    node_name: panelServer.node_name || await localNodeName(panelServer.node_id) || panelServer.node_id || '-',
    admin_url: pteroAdminServerUrl(panelServer.id),
  };
}

async function adminServersPayload(url) {
  const records = await db.listAdminServers();
  let panelServers = [];
  let panelError = '';
  if (pterodactyl.isConfigured()) {
    try {
      panelServers = await pterodactyl.listServers();
    } catch (error) {
      panelError = error.message || '面板對照失敗';
    }
  }
  const panelById = new Map(panelServers.map((server) => [Number(server.id), server]));
  const servers = filterAdminServers(
    await Promise.all(records.map((record) => serializeAdminServer(record, panelById.get(Number(record.ptero_server_id))))),
    url
  );
  return {
    servers,
    panelError,
    panelUrl: env.activePanel.panelUrl || '',
    pterodactylConfigured: pterodactyl.isConfigured(),
  };
}

async function adminOrphanServersPayload() {
  if (!pterodactyl.isConfigured()) {
    return { orphans: [], panelUrl: env.activePanel.panelUrl || '', pterodactylConfigured: false };
  }
  const panelServers = await pterodactyl.listServers();
  const linkedIds = await db.listActivePteroServerIds();
  return {
    orphans: await Promise.all(panelServers.filter((server) => !linkedIds.has(Number(server.id))).map(serializeOrphanServer)),
    panelUrl: env.activePanel.panelUrl || '',
    pterodactylConfigured: true,
  };
}

function serverRecordFromPanel(panelServer, discordId) {
  return {
    discord_id: discordId,
    ptero_server_id: panelServer.id,
    uuid: panelServer.uuid,
    identifier: panelServer.identifier,
    name: panelServer.name,
    egg_id: panelServer.egg_id || null,
    node_id: panelServer.node_id || null,
    cpu: panelServer.limits.cpu,
    ram: panelServer.limits.ram,
    disk: panelServer.limits.disk,
    databases: panelServer.feature_limits.databases,
    backup: panelServer.feature_limits.backup,
    additional_port: Math.max(panelServer.feature_limits.allocations, 0),
    status: 'pending_claim',
    suspended: panelServer.suspended,
    suspend_reason: '',
  };
}

function serializeConfig(config) {
  return {
    name: config.name,
    ico: config.ico,
    banner: config.banner,
    background: config.background,
    updated_at: config.updated_at,
    default_language: config.default_language,
    light_hex_color: config.light_hex_color,
    deep_hex_color: config.deep_hex_color,
    panel_light_hex_color: config.panel_light_hex_color,
    panel_deep_hex_color: config.panel_deep_hex_color,
    sidebar_light_hex_color: config.sidebar_light_hex_color,
    sidebar_deep_hex_color: config.sidebar_deep_hex_color,
    user_dock_light_hex_color: config.user_dock_light_hex_color,
    user_dock_deep_hex_color: config.user_dock_deep_hex_color,
    user_dock_light_text_hex_color: config.user_dock_light_text_hex_color,
    user_dock_deep_text_hex_color: config.user_dock_deep_text_hex_color,
    panel_opacity: config.panel_opacity,
    menu_opacity: config.menu_opacity,
    background_blur: config.background_blur,
    server_create_price_percent: toInt(config.server_create_price_percent),
    links: env.links,
    panel_provider: env.panelProvider,
    sidebar_banner: config.sidebar_banner || config.ico,
    pterodactyl_configured: pterodactyl.isConfigured(),
    dev_login_enabled: env.allowDevLogin && !pterodactyl.isConfigured(),
  };
}

function listLanguages(extensions = plugins.publicExtensions().languages) {
  const dir = path.join(PUBLIC_ROOT, 'locales');
  const languages = new Map();
  for (const entry of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    if (entry.isDirectory()) {
      const code = entry.name;
      const manifestPath = path.join(dir, code, 'manifest.json');
      if (!fs.existsSync(manifestPath)) continue;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        languages.set(code, {
          code: manifest.code || code,
          name: manifest.name || manifest.nativeName || code,
          nativeName: manifest.nativeName || manifest.name || code,
          direction: manifest.direction || 'ltr',
        });
      } catch {
        languages.set(code, { code, name: code, nativeName: code, direction: 'ltr' });
      }
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.json')) {
      const code = entry.name.replace(/\.json$/, '');
      if (languages.has(code)) continue;
      try {
        const json = JSON.parse(fs.readFileSync(path.join(dir, entry.name), 'utf8'));
        languages.set(code, {
          code,
          name: json['language.name'] || code,
          nativeName: json['language.nativeName'] || json['language.name'] || code,
          direction: json['language.direction'] || 'ltr',
        });
      } catch {
        languages.set(code, { code, name: code, nativeName: code, direction: 'ltr' });
      }
    }
  }
  for (const item of extensions) {
    if (![...languages.keys()].some(code => code.toLowerCase() === item.code.toLowerCase())) languages.set(item.code, item);
  }
  return [...languages.values()].sort((a, b) => a.code.localeCompare(b.code));
}

async function currentUser(session) {
  return session.discord_id ? await db.getUser(session.discord_id) : null;
}

async function requireCurrentUser(res, session) {
  const user = await currentUser(session);
  if (!user) {
    sendJson(res, 401, { error: 'AUTH_REQUIRED' });
    return null;
  }
  return user;
}

const rateLimit = require('./lib/rateLimit');

// Quotes only calculate a price, so they are left out like reads.
function memberRateRules(method, pathname) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method) || pathname.endsWith('/quote')) return [];
  if (pathname === '/api/redeem') return ['write', 'redeem'];
  if (pathname === '/api/servers') return ['write', 'server.create'];
  if (/^\/api\/servers\/[^/]+\/(?:egg|reinstall)$/.test(pathname)) return ['write', 'server.rebuild'];
  if (pathname === '/api/panel/reset-password') return ['write', 'panel.password'];
  return ['write'];
}

function rejectRateLimited(req, res, url, user) {
  const { allowed, retryAfter } = rateLimit.consume(user.discord_id, memberRateRules(req.method, url.pathname));
  if (allowed) return false;
  res.setHeader('Retry-After', String(retryAfter));
  sendJson(res, 429, { error: 'RATE_LIMITED', retry_after: retryAfter });
  return true;
}

async function publicBootstrap(session) {
  const user = await currentUser(session);
  const extensions = plugins.publicExtensions();
  return {
    config: serializeConfig(await db.getConfig()),
    csrfToken: session.csrf_token,
    user: serializeUser(user),
    resources: user ? await db.getResourceUsage(user.discord_id) : null,
    languages: listLanguages(extensions.languages),
    pluginCards: extensions.cards,
    upgradePlans: await pricedPlans(),
    resourcePrices: await resourcePriceList(),
  };
}

function validateServerRequest(body, egg) {
  const name = String(body.name || '').trim();
  if (name.length < 3 || name.length > 48) {
    throw Object.assign(new Error('SERVER_NAME_LENGTH'), { statusCode: 400 });
  }
  const minimumResource = (value) => Math.max(toInt(value), 1);
  const values = {
    name,
    egg_id: toInt(body.egg_id),
    node_id: toInt(body.node_id),
    cpu: Math.max(toInt(body.cpu), minimumResource(egg.min_cpu)),
    ram: Math.max(toInt(body.ram), minimumResource(egg.min_ram)),
    disk: Math.max(toInt(body.disk), minimumResource(egg.min_disk)),
    databases: Math.max(toInt(body.databases), 0),
    backup: Math.max(toInt(body.backup), 0),
    additional_port: Math.max(toInt(body.additional_port), 0),
    allocation_id: body.allocation_id ? toInt(body.allocation_id) : null,
  };
  return values;
}

function validateServerName(body) {
  const name = String(body.name || '').trim();
  if (name.length < 3 || name.length > 48) {
    throw Object.assign(new Error('SERVER_NAME_LENGTH'), { statusCode: 400 });
  }
  return name;
}

function validateServerResourceBody(body) {
  return {
    cpu: Math.max(toInt(body.cpu), 1),
    ram: Math.max(toInt(body.ram), 1),
    disk: Math.max(toInt(body.disk), 1),
    databases: Math.max(toInt(body.databases), 0),
    backup: Math.max(toInt(body.backup), 0),
    additional_port: Math.max(toInt(body.additional_port), 0),
  };
}

async function assertResourceCapacity(user, request) {
  const usage = await db.getResourceUsage(user.discord_id);
  const checks = ['cpu', 'ram', 'disk', 'databases', 'backup', 'additional_port'];
  if (usage.used.server_count + 1 > usage.total.max_server) {
    throw Object.assign(new Error('SERVER_LIMIT_REACHED'), { statusCode: 409 });
  }
  for (const key of checks) {
    if (usage.used[key] + request[key] > usage.total[key]) {
      throw Object.assign(new Error('QUOTA_INSUFFICIENT'), { statusCode: 409, params: { resource: key } });
    }
  }
}

async function assertResourceUpdateCapacity(user, server, request) {
  const usage = await db.getResourceUsage(user.discord_id);
  const checks = ['cpu', 'ram', 'disk', 'databases', 'backup', 'additional_port'];
  for (const key of checks) {
    const nextUsed = usage.used[key] - toInt(server[key]) + request[key];
    if (nextUsed > usage.total[key]) {
      throw Object.assign(new Error('QUOTA_INSUFFICIENT'), { statusCode: 409, params: { resource: key } });
    }
  }
}

async function createServer(user, body) {
  const egg = await db.getEgg(body.egg_id);
  if (!egg) throw Object.assign(new Error('EGG_UNAVAILABLE'), { statusCode: 400 });
  const node = await db.getNode(body.node_id);
  if (!node) throw Object.assign(new Error('NODE_UNAVAILABLE'), { statusCode: 400 });
  const request = validateServerRequest(body, egg);
  await assertResourceCapacity(user, request);
  const quote = await serverCreateQuote(request, user);
  if (quote.total_price > 0 && !quote.enough_coin) {
    throw Object.assign(new Error('NOT_ENOUGH_COINS'), { statusCode: 409 });
  }
  let charged = false;
  if (quote.total_price > 0) {
    await db.chargeUserCoins(user.discord_id, quote.total_price);
    charged = true;
  }

  let pteroServer = null;
  try {
    if (pterodactyl.isConfigured()) {
      let freshUser = user;
      if (!freshUser.panel_id) {
        await panelAccounts.ensurePanelUser(user);
        freshUser = await db.getUser(user.discord_id);
      }
      pteroServer = await pterodactyl.createServer(freshUser, egg, node, request);
    }
  } catch (error) {
    if (charged) {
      try {
        await db.refundUserCoins(user.discord_id, quote.total_price);
      } catch {
        // Keep the original creation error visible to the caller.
      }
    }
    throw error;
  }

  try {
    const uuid = pteroServer?.uuid || crypto.randomUUID();
    const record = await db.createServerRecord({
      discord_id: user.discord_id,
      ptero_server_id: pteroServer?.id || null,
      uuid,
      identifier: pteroServer?.identifier || uuid.slice(0, 8),
      name: request.name,
      egg_id: egg.egg_id,
      node_id: node.ptero_node_id,
      cpu: request.cpu,
      ram: request.ram,
      disk: request.disk,
      databases: request.databases,
      backup: request.backup,
      additional_port: request.additional_port,
      status: pteroServer ? 'installing' : 'running',
      suspended: 0,
    });
  await db.logUserAction(user.discord_id, 'server_create', `建立伺服器 ${request.name}`);
    return { ...record, create_price: quote.total_price };
  } catch (error) {
    if (charged) {
      try {
        await db.refundUserCoins(user.discord_id, quote.total_price);
      } catch {
        // Keep the original creation error visible to the caller.
      }
    }
    throw error;
  }
}

async function createPteroServerWithRetry(user, egg, node, request, attempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await pterodactyl.createServer(user, egg, node, request);
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
    }
  }
  throw lastError;
}

function pterodactylErrorText(error) {
  const errors = Array.isArray(error?.details?.errors) ? error.details.errors : [];
  const detail = errors
    .map((item) => [item.source?.field, item.detail || item.title].filter(Boolean).join(': '))
    .filter(Boolean)
    .join('；');
  return detail || error?.message || '面板 API 發生未知錯誤。';
}

function isPanelMissingError(error) {
  const text = `${error?.message || ''} ${JSON.stringify(error?.details || {})}`.toLowerCase();
  return error?.statusCode === 404 || text.includes('no query results') || text.includes('not found');
}

async function waitForPteroServerDeleted(serverId, attempts = 18) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await pterodactyl.getServer(serverId);
    } catch (error) {
      if (error.statusCode === 404) return true;
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(1000 + attempt * 250, 3500)));
  }
  throw Object.assign(new Error('SERVER_DELETE_PENDING'), { statusCode: 409 });
}

async function requireEditableServer(user, identity) {
  const server = await db.getServerByIdentityForUser(user.discord_id, identity);
  if (!server) throw Object.assign(new Error('SERVER_NOT_FOUND'), { statusCode: 404 });
  if (server.status === 'pending_claim') {
    throw Object.assign(new Error('SERVER_CLAIM_REQUIRED'), { statusCode: 409 });
  }
  return server;
}

async function updateUserServerName(user, identity, body) {
  const server = await requireEditableServer(user, identity);
  const name = validateServerName(body);
  if (pterodactyl.isConfigured() && server.ptero_server_id) {
    await pterodactyl.updateServerDetails(server, { name });
  }
  await db.updateServerName(server.id, name);
  await db.logUserAction(user.discord_id, 'server_rename', `重新命名伺服器 ${server.name} -> ${name}`);
  return userServerPayload(user, server.identifier || server.id);
}

async function updateUserServerEgg(user, identity, body) {
  const server = await requireEditableServer(user, identity);
  const egg = await db.getEgg(body.egg_id);
  const previousEgg = await db.getEgg(server.egg_id);
  if (!egg) throw Object.assign(new Error('EGG_UNAVAILABLE'), { statusCode: 400 });
  if (toInt(egg.egg_id) === toInt(server.egg_id)) {
    throw Object.assign(new Error('SERVER_SAME_TYPE'), { statusCode: 409 });
  }
  if (body.confirm_recreate !== true) {
    throw Object.assign(new Error('SERVER_RECREATE_CONFIRM_REQUIRED'), { statusCode: 409 });
  }
  if (server.cpu < toInt(egg.min_cpu) || server.ram < toInt(egg.min_ram) || server.disk < toInt(egg.min_disk)) {
    throw Object.assign(new Error('SERVER_BELOW_EGG_MINIMUM'), { statusCode: 409 });
  }
  let updated = server;
  let recreateWarning = '';
  if (!pterodactyl.isConfigured() || !server.ptero_server_id) {
    updated = await db.updateServerEgg(server.id, egg.egg_id);
  } else {
    const panelServer = await pterodactyl.getServer(server.ptero_server_id);
    const allocationId = toInt(panelServer.allocation_id);
    if (!allocationId) {
      throw Object.assign(new Error('SERVER_ALLOCATION_MISSING'), { statusCode: 409 });
    }
    const node = await db.getNode(panelServer.node_id || server.node_id);
    if (!node) throw Object.assign(new Error('SERVER_NODE_MISSING'), { statusCode: 409 });

    let freshUser = user;
    if (!freshUser.panel_id) {
      await panelAccounts.ensurePanelUser(user);
      freshUser = await db.getUser(user.discord_id);
    }

    const replacementRequest = {
      name: panelServer.name || server.name,
      cpu: panelServer.limits?.cpu ?? server.cpu,
      ram: panelServer.limits?.ram ?? server.ram,
      disk: panelServer.limits?.disk ?? server.disk,
      databases: panelServer.feature_limits?.databases ?? server.databases,
      backup: panelServer.feature_limits?.backup ?? server.backup,
      additional_port: panelServer.feature_limits?.allocations ?? server.additional_port,
      allocation_id: allocationId,
    };

    let deletionConfirmed = false;
    try {
      await db.updateServerStatus(server.id, 'recreating', server.suspended, '正在建立乾淨環境');
      await pterodactyl.serverAction(server, 'delete');
      await waitForPteroServerDeleted(server.ptero_server_id);
      deletionConfirmed = true;

      const pteroServer = await createPteroServerWithRetry(freshUser, egg, node, replacementRequest, 10);
      const uuid = pteroServer?.uuid || crypto.randomUUID();
      updated = await db.replaceServerPanelIdentity(server.id, {
        ptero_server_id: pteroServer?.id || null,
        uuid,
        identifier: pteroServer?.identifier || uuid.slice(0, 8),
        name: replacementRequest.name,
        egg_id: egg.egg_id,
        node_id: node.ptero_node_id,
        cpu: replacementRequest.cpu,
        ram: replacementRequest.ram,
        disk: replacementRequest.disk,
        databases: replacementRequest.databases,
        backup: replacementRequest.backup,
        additional_port: replacementRequest.additional_port,
        status: 'installing',
        suspended: 0,
      });
    } catch (error) {
      const reason = pterodactylErrorText(error);
      if (!deletionConfirmed) {
        await db.updateServerStatus(server.id, server.status || 'running', server.suspended, server.suspend_reason || '');
        throw error;
      }

      if (previousEgg) {
        try {
          const restoredServer = await createPteroServerWithRetry(freshUser, previousEgg, node, replacementRequest, 8);
          const uuid = restoredServer?.uuid || crypto.randomUUID();
          updated = await db.replaceServerPanelIdentity(server.id, {
            ptero_server_id: restoredServer?.id || null,
            uuid,
            identifier: restoredServer?.identifier || uuid.slice(0, 8),
            name: replacementRequest.name,
            egg_id: previousEgg.egg_id,
            node_id: node.ptero_node_id,
            cpu: replacementRequest.cpu,
            ram: replacementRequest.ram,
            disk: replacementRequest.disk,
            databases: replacementRequest.databases,
            backup: replacementRequest.backup,
            additional_port: replacementRequest.additional_port,
            status: 'installing',
            suspended: 0,
          });
          await db.logUserAction(user.discord_id, 'server_egg_update_rollback', `更改 ${server.name} 類型失敗，已重建原類型。原因：${reason}`);
          recreateWarning = { code: 'SERVER_TYPE_ROLLED_BACK', params: { reason } };
        } catch (restoreError) {
          const restoreReason = pterodactylErrorText(restoreError);
          await db.updateServerStatus(server.id, 'recreate_failed', 0, `新類型失敗：${reason}；恢復失敗：${restoreReason}`);
          await db.logUserAction(user.discord_id, 'server_egg_update_failed', `更改 ${server.name} 類型失敗，恢復原類型也失敗。原因：${reason} / ${restoreReason}`);
          throw Object.assign(new Error('SERVER_TYPE_RESTORE_FAILED'), { statusCode: 502, params: { reason, restoreReason } });
        }
      }

      if (!recreateWarning) {
        await db.updateServerStatus(server.id, 'recreate_failed', 0, reason);
        await db.logUserAction(user.discord_id, 'server_egg_update_failed', `更改 ${server.name} 類型失敗。原因：${reason}`);
        throw Object.assign(new Error('SERVER_TYPE_CHANGE_FAILED'), { statusCode: 502, params: { reason } });
      }
    }
  }
  if (!recreateWarning) {
    await db.logUserAction(user.discord_id, 'server_egg_update', `更新伺服器 ${server.name} 類型為 ${egg.egg_name}`);
  }
  const payload = await userServerPayload(user, updated.identifier || updated.id);
  if (recreateWarning) payload.recreate_warning = recreateWarning;
  return payload;
}

async function updateUserServerResources(user, identity, body) {
  const server = await requireEditableServer(user, identity);
  const values = validateServerResourceBody(body);
  const egg = await db.getEgg(server.egg_id);
  if (egg && (values.cpu < toInt(egg.min_cpu) || values.ram < toInt(egg.min_ram) || values.disk < toInt(egg.min_disk))) {
    throw Object.assign(new Error('SERVER_BELOW_EGG_MINIMUM'), { statusCode: 409 });
  }
  await assertResourceUpdateCapacity(user, server, values);
  const quote = await serverResourceUpdateQuote(server, values, user);
  if (quote.total_price > 0 && !quote.enough_coin) {
    throw Object.assign(new Error('NOT_ENOUGH_COINS'), { statusCode: 409 });
  }
  let charged = false;
  if (quote.total_price > 0) {
    await db.chargeUserCoins(user.discord_id, quote.total_price);
    charged = true;
  }
  try {
    if (pterodactyl.isConfigured() && server.ptero_server_id) {
      await pterodactyl.updateServerBuild(server, values);
    }
    await db.updateServerResources(server.id, values);
  } catch (error) {
    if (charged) {
      try {
        await db.refundUserCoins(user.discord_id, quote.total_price);
      } catch {
        // Keep the original update error visible to the caller.
      }
    }
    throw error;
  }
  const logCost = quote.total_price > 0 ? `，花費 ${quote.total_price} 代幣` : '';
  await db.logUserAction(user.discord_id, 'server_resources_update', `更新伺服器 ${server.name} 資源${logCost}`);
  const payload = await userServerPayload(user, server.identifier || server.id);
  payload.resource_update_price = quote.total_price;
  return payload;
}

async function handleServerAction(user, serverId, action) {
  const server = await db.getServerForUser(user.discord_id, serverId);
  if (!server) throw Object.assign(new Error('SERVER_NOT_FOUND'), { statusCode: 404 });
  const allowed = new Set(['suspend', 'unsuspend', 'reinstall', 'delete']);
  if (!allowed.has(action)) {
    throw Object.assign(new Error('SERVER_ACTION_UNSUPPORTED'), { statusCode: 400 });
  }

  let panelMissing = false;
  if (pterodactyl.isConfigured() && server.ptero_server_id) {
    try {
      await pterodactyl.serverAction(server, action);
    } catch (error) {
      if (action === 'delete' && isPanelMissingError(error)) {
        panelMissing = true;
      } else {
        throw error;
      }
    }
  }

  if (action === 'delete') {
    await db.deleteServerRecord(server.id);
  } else if (action === 'suspend') {
    await db.updateServerStatus(server.id, 'suspended', 1);
  } else if (action === 'unsuspend') {
    await db.updateServerStatus(server.id, 'running', 0);
  } else if (action === 'reinstall') {
    await db.updateServerStatus(server.id, 'installing', server.suspended);
  }

  await db.logUserAction(user.discord_id, `server_${action}`, `對伺服器 ${server.name} 執行 ${action}`);
  return await db.getServerForUser(user.discord_id, server.id) || { ...server, status: 'deleted' };
}

async function handleServerInherit(user, serverId) {
  const server = await db.getServerForUser(user.discord_id, serverId);
  if (!server || server.status !== 'pending_claim') {
    throw Object.assign(new Error('SERVER_CLAIM_NOT_FOUND'), { statusCode: 404 });
  }

  await assertResourceCapacity(user, {
    cpu: server.cpu,
    ram: server.ram,
    disk: server.disk,
    databases: server.databases,
    backup: server.backup,
    additional_port: server.additional_port,
  });

  let next = { status: 'running', suspended: 0 };
  if (pterodactyl.isConfigured() && server.ptero_server_id) {
    const panelServer = await pterodactyl.getServer(server.ptero_server_id);
    next = panelServerState(panelServer, server);
  }

  const updated = await db.acceptPendingServer(server.id, next.status === 'pending_claim' ? 'running' : next.status, next.suspended);
  await db.logUserAction(user.discord_id, 'server_inherit', `繼承伺服器 ${server.name}`);
  return updated;
}

async function resetPanelPassword(user) {
  const password = pterodactyl.generatePassword();
  if (pterodactyl.isConfigured()) {
    let freshUser = user;
    if (!freshUser.panel_id) {
      await panelAccounts.ensurePanelUser(user);
      freshUser = await db.getUser(user.discord_id);
    }
    await pterodactyl.resetPassword(freshUser.panel_id, password);
  }
  await db.deletePanelCredentials(user.discord_id);
  await db.logUserAction(user.discord_id, 'panel_password_reset', '重設面板密碼');
  return password;
}

function handleError(res, error) {
  sendError(res, error);
}

async function adminStatsPayload() {
  const stats = await db.dashboardStats();
  return {
    stats,
    update: updater().summary(),
    cards: [
      { id: 'users', label: '總用戶數', value: stats.users, today: stats.usersToday, unit: '人' },
      { id: 'servers', label: '總伺服器數', value: stats.servers, today: stats.serversToday, unit: '台' },
    ],
  };
}

async function adminPterodactylPayload() {
  return {
    provider: env.panelProvider,
    panelUrl: env.activePanel.panelUrl || '',
    apiKey: {
      configured: Boolean(env.activePanel.apiKey),
      masked: env.activePanel.apiKey ? '************' : '',
    },
    configured: pterodactyl.isConfigured(),
    counts: {
      nodes: (await db.listAdminNodes()).length,
      eggs: (await db.listAdminEggs()).length,
    },
  };
}

function maskedSecret(value) {
  return value ? '************' : '';
}

function configuredSecret(value) {
  return {
    configured: Boolean(value),
    masked: maskedSecret(value),
  };
}

async function adminDiscordPayload() {
  return {
    oauth: {
      clientId: env.discord.clientId || '',
      clientSecret: configuredSecret(env.discord.clientSecret),
      redirectUri: env.discord.redirectUri || '',
      configured: Boolean(env.discord.clientId && env.discord.clientSecret && env.discord.redirectUri),
    },
    discordBot: {
      guildId: env.discord.guildId || '',
      termsRoleId: env.discord.termsRoleId || '',
      botToken: configuredSecret(env.discord.botToken),
      configured: Boolean(env.discord.guildId && env.discord.botToken),
    },
    rules: await loginSettings.adminRules(),
  };
}

async function configPayload() {
  return {
    config: await db.getConfig(),
    prices: await db.getResourcePrices(),
  };
}

function decodePathPart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeOptionalDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    const error = new Error('DATE_INVALID');
    error.statusCode = 400;
    throw error;
  }
  return date.toISOString();
}

function randomRedeemCode() {
  return `SC-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function normalizeRedeemCodeBody(body) {
  let code = String(body.code || '').trim().toUpperCase();
  if (!code) code = randomRedeemCode();
  if (!/^[A-Z0-9_-]{4,64}$/.test(code)) {
    const error = new Error('REDEEM_CODE_INVALID_FORMAT');
    error.statusCode = 400;
    throw error;
  }
  return { code, ...normalizeRedeemCodeValues(body), is_active: body.is_active !== false };
}

/** 兌換碼可編輯的欄位：類型、上限、期間與獎勵。建立與編輯共用同一套檢查。 */
function normalizeRedeemCodeValues(body) {
  const valid_from = normalizeOptionalDate(body.valid_from);
  const valid_until = normalizeOptionalDate(body.valid_until);
  if (valid_from && valid_until && new Date(valid_until).getTime() < new Date(valid_from).getTime()) {
    const error = new Error('DATE_RANGE_INVALID');
    error.statusCode = 400;
    throw error;
  }
  return {
    max_uses: toInt(body.max_uses, 1),
    type: body.type === 'reusable' || body.reusable ? 'reusable' : 'single',
    valid_from,
    valid_until,
    prize_coin: toInt(body.prize_coin),
    prize_cpu: toInt(body.prize_cpu),
    prize_ram: toInt(body.prize_ram),
    prize_disk: toInt(body.prize_disk),
    prize_databases: toInt(body.prize_databases),
    prize_backup: toInt(body.prize_backup),
    prize_port: toInt(body.prize_port),
    prize_server: toInt(body.prize_server),
  };
}

function normalizeServerSuspendBody(body) {
  const reason = String(body.suspend_reason || body.reason || '').trim() || '未提供';
  const expiry = normalizeOptionalDate(body.suspend_expiry || body.expiry || '');
  if (expiry && new Date(expiry).getTime() <= Date.now()) {
    const error = new Error('SUSPEND_EXPIRY_PAST');
    error.statusCode = 400;
    throw error;
  }
  return { reason, expiry: expiry || '' };
}

async function requireAdminTarget(identity) {
  const target = await db.getAdminUserByIdentity(decodePathPart(identity));
  if (!target) {
    const error = new Error('USER_NOT_FOUND');
    error.statusCode = 404;
    throw error;
  }
  return target;
}

function adminListOptions(url) {
  const value = (name) => url.searchParams.get(name) || '';
  return {
    q: value('q'), status: value('status'), type: value('type'), role: value('role'), guild: value('guild'),
    terms: value('terms'), order: value('order'), page: value('page'), size: value('size'),
  };
}

function logQueryOptions(url) {
  return {
    q: url.searchParams.get('q') || '',
    type: url.searchParams.get('type') || '',
    user: url.searchParams.get('user') || '',
    from: url.searchParams.get('from') || '',
    until: url.searchParams.get('until') || '',
    limit: url.searchParams.get('limit') || '',
  };
}

async function handleAdminServerAction(adminUser, serverId, action, body = {}) {
  const server = await db.getAdminServer(serverId);
  if (!server) throw Object.assign(new Error('SERVER_NOT_FOUND'), { statusCode: 404 });
  const allowed = new Set(['suspend', 'unsuspend', 'delete']);
  if (!allowed.has(action)) throw Object.assign(new Error('SERVER_ACTION_UNSUPPORTED'), { statusCode: 400 });
  const suspendMeta = action === 'suspend' ? normalizeServerSuspendBody(body) : null;

  if (pterodactyl.isConfigured() && server.ptero_server_id) {
    try {
      await pterodactyl.serverAction(server, action);
    } catch (error) {
      if (!(action === 'delete' && isPanelMissingError(error))) throw error;
    }
  }

  if (action === 'delete') {
    await db.deleteServerRecord(server.id);
  } else if (action === 'suspend') {
    await db.updateServerStatus(server.id, 'suspended', 1, suspendMeta.reason, suspendMeta.expiry);
  } else {
    await db.updateServerStatus(server.id, 'running', 0, '');
  }

  const detail =
    action === 'suspend'
      ? `暫停伺服器 ${server.name}，原因：${suspendMeta.reason}，到期：${suspendMeta.expiry || '永久'}`
      : action === 'unsuspend'
        ? `恢復伺服器 ${server.name}`
        : `刪除伺服器 ${server.name}`;
  await db.logUserAction(adminUser.discord_id, `admin_server_${action}`, detail);
  return await db.getAdminServer(server.id) || { ...server, status: 'deleted' };
}

async function claimOrphanServer(adminUser, pteroServerId) {
  if (!pterodactyl.isConfigured()) throw Object.assign(new Error('PANEL_NOT_CONFIGURED'), { statusCode: 409 });
  if (await db.getActiveServerByPteroId(pteroServerId)) {
    throw Object.assign(new Error('SERVER_ALREADY_LINKED'), { statusCode: 409 });
  }
  const panelServer = await pterodactyl.getServer(pteroServerId);
  const targetUser = await matchPanelOwner(panelServer);
  if (!targetUser) {
    throw Object.assign(new Error('CLAIM_USER_NOT_FOUND'), { statusCode: 404 });
  }
  const record = await db.createServerRecord(serverRecordFromPanel(panelServer, targetUser.discord_id));
  await db.logUserAction(adminUser.discord_id, 'admin_server_claim', `將伺服器 ${panelServer.name} 歸戶給 ${targetUser.discord_name}`);
  return { record, targetUser };
}

// Update errors carry a stable code for the UI, with any technical detail after ": " in the message.
function updateRoute(action) {
  return async ({ req, res, user }) => {
    try {
      const [status, payload] = await action(updater(), { req, user });
      sendJson(res, status, payload);
    } catch (error) {
      if (!error.code) throw error;
      const [, detail = ''] = String(error.message).split(/: (.*)/s);
      sendJson(res, error.statusCode || 500, { error: error.code, ...(detail ? { detail } : {}) });
    }
  };
}

// Admin console API. Every route here is reached only by an active administrator.
const adminRoutes = createRouter([
  ['GET', '/api/admin', async ({ res }) => {
    // Refresh the cached release in the background (at most every few hours) for the console notice.
    updater().check().catch(() => {});
    sendJson(res, 200, await adminStatsPayload());
  }],
  ['GET', '/api/admin/update', updateRoute(async update => [200, await update.payload()])],
  ['POST', '/api/admin/update/check', updateRoute(async (update) => {
    await update.check({ force: true });
    return [200, await update.payload({ refresh: false })];
  })],
  ['POST', '/api/admin/update', updateRoute(async (update, { req, user }) => {
    const body = await readJson(req);
    await update.start(user, body?.version);
    return [202, await update.payload({ refresh: false })];
  })],
  ['POST', '/api/admin/update/dismiss', updateRoute(async (update, { req, user }) => {
    const body = await readJson(req);
    update.dismiss(user, { confirm: body?.confirm === true });
    return [200, await update.payload({ refresh: false })];
  })],
  ['GET', '/api/admin/plugins', async ({ res }) => {
    sendJson(res, 200, plugins.catalog());
  }],
  ['POST', '/api/admin/plugins', async ({ req, res, user }) => {
    const logEvent = async event => await db.logUserAction(user.discord_id, 'admin_plugin_update',
      `${event.action}: ${event.id}${event.version ? '@' + event.version : ''}`);
    if (req.headers['content-type'] === 'application/zip') {
      const event = await plugins.importArchive(await readBytes(req, plugins.MAX_ARCHIVE_BYTES));
      await logEvent(event);
      const imported = { id: event.id, version: event.version, category: event.category };
      sendJson(res, 200, { ...plugins.catalog(), imported, importedCategory: event.category });
      return;
    }
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { error: 'PLUGIN_ACTION_INVALID' });
      return;
    }
    await logEvent(plugins.applyAction(body));
    sendJson(res, 200, plugins.catalog());
  }],
  ['GET', '/api/admin/settings/dashboard', async ({ res }) => {
    sendJson(res, 200, await configPayload());
  }],
  ['POST', '/api/admin/settings/dashboard', async ({ req, res, user }) => {
    const body = await readJson(req);
    await db.atomic(async () => {
      if (body.config) await db.updateConfig(body.config);
      if (body.prices) await db.updateResourcePrices(body.prices);
      await db.logUserAction(user.discord_id, 'admin_dashboard_settings_update', '更新 Dashboard 設定');
    });
    sendJson(res, 200, await configPayload());
  }],
  ['GET', '/api/admin/settings/pterodactyl', async ({ res }) => {
    sendJson(res, 200, await adminPterodactylPayload());
  }],
  ['GET', '/api/admin/settings/discord', async ({ res }) => {
    sendJson(res, 200, await adminDiscordPayload());
  }],
  ['POST', '/api/admin/settings/discord/rules', async ({ req, res, user }) => {
    await loginSettings.save(await readJson(req), user);
    sendJson(res, 200, await adminDiscordPayload());
  }],
  // Separate from the settings above, which must show even while Discord is slow or down.
  ['GET', '/api/admin/settings/discord/check', async ({ res }) => {
    sendJson(res, 200, { check: await discordCheck.check(await loginSettings.current()) });
  }],
  ['POST', '/api/admin/settings/discord/check', async ({ res }) => {
    sendJson(res, 200, { check: await discordCheck.check(await loginSettings.current(), { fresh: true }) });
  }],
  ['GET', '/api/admin/settings/api', async ({ res }) => {
    sendJson(res, 200, externalApi.settings());
  }],
  ['GET', '/api/admin/api-keys', async ({ res }) => {
    sendJson(res, 200, { keys: await Promise.all((await apiStore.listKeys()).map(apiKeys.publicKey)) });
  }],
  ['POST', '/api/admin/api-keys', async ({ req, res, user }) => {
    sendJson(res, 201, await apiKeys.createKey(await readJson(req), user.discord_id));
  }],
  ['DELETE', '/api/admin/api-keys/:id([a-f0-9]{16})', async ({ res, user, params }) => {
    sendJson(res, 200, { key: await apiKeys.revokeKey(params.id, user.discord_id) });
  }],
  ['POST', '/api/admin/api-keys/:id([a-f0-9]{16})/rotate', async ({ res, user, params }) => {
    sendJson(res, 201, await apiKeys.rotateKey(params.id, user.discord_id));
  }],
  ['GET', '/api/admin/api-requests', async ({ res }) => {
    sendJson(res, 200, { requests: await apiStore.listAudit() });
  }],
  ['POST', '/api/admin/settings/pterodactyl/test', async ({ res }) => {
    const result = await pterodactyl.testConnection();
    sendJson(res, 200, { ...await adminPterodactylPayload(), test: result });
  }],
  ['GET', '/api/admin/settings/pterodactyl/nodes', async ({ res }) => {
    sendJson(res, 200, { provider: env.panelProvider, nodes: await db.listAdminNodes() });
  }],
  ['POST', '/api/admin/settings/pterodactyl/nodes/sync', async ({ res, user }) => {
    const nodes = await pterodactyl.listNodes();
    for (const node of nodes) await db.upsertNodeFromPanel(node);
    await db.logUserAction(user.discord_id, 'admin_nodes_sync', `從 ${env.panelProvider} 同步 ${nodes.length} 個節點`);
    sendJson(res, 200, { synced: nodes.length, nodes: await db.listAdminNodes() });
  }],
  ['POST', '/api/admin/settings/pterodactyl/nodes/:id(\\d+)', async ({ req, res, params }) => {
    const body = await readJson(req);
    const node = await db.updateAdminNode(params.id, body);
    if (!node) throw Object.assign(new Error('NODE_NOT_FOUND'), { statusCode: 404 });
    sendJson(res, 200, { node });
  }],
  ['POST', '/api/admin/settings/pterodactyl/nodes/:id(\\d+)/delete', async ({ res, params }) => {
    await db.deleteAdminNode(params.id);
    sendJson(res, 200, { nodes: await db.listAdminNodes() });
  }],
  ['GET', '/api/admin/settings/pterodactyl/nests', async ({ res }) => {
    sendJson(res, 200, { provider: env.panelProvider, eggs: await db.listAdminEggs() });
  }],
  ['POST', '/api/admin/settings/pterodactyl/nests/sync', async ({ res, user }) => {
    const result = await pterodactyl.listNestsWithEggs();
    for (const egg of result.eggs) await db.upsertEggFromPanel(egg);
    await db.logUserAction(user.discord_id, 'admin_eggs_sync', `從 ${env.panelProvider} 同步 ${result.eggs.length} 個 Egg`);
    sendJson(res, 200, { provider: env.panelProvider, synced: result.eggs.length, nests: result.nests.length, eggs: await db.listAdminEggs() });
  }],
  ['POST', '/api/admin/settings/pterodactyl/eggs/:id(\\d+)', async ({ req, res, params }) => {
    const body = await readJson(req);
    const egg = await db.updateAdminEgg(params.id, body);
    if (!egg) throw Object.assign(new Error('EGG_NOT_FOUND'), { statusCode: 404 });
    sendJson(res, 200, { egg });
  }],
  ['POST', '/api/admin/settings/pterodactyl/eggs/:id(\\d+)/delete', async ({ res, params }) => {
    await db.deleteAdminEgg(params.id);
    sendJson(res, 200, { eggs: await db.listAdminEggs() });
  }],
  ['GET', '/api/admin/users', async ({ res, url }) => {
    const { items, ...page } = await db.listAdminUserPage(adminListOptions(url));
    sendJson(res, 200, { users: items.map(serializeAdminUser), requirements: await loginSettings.requirements(), ...page });
  }],
  ['GET', '/api/admin/users/:identity', async ({ res, params }) => {
    const target = await requireAdminTarget(params.identity);
    sendJson(res, 200, await serializeAdminUserDetail(target));
  }],
  ['POST', '/api/admin/users/:identity/resources', async ({ req, res, user, params }) => {
    const target = await requireAdminTarget(params.identity);
    const body = await readJson(req);
    // Checked and saved in one transaction, so a server created in between cannot exceed the new quota.
    const updated = await db.atomic(async () => {
      const used = (await db.getResourceUsage(target.discord_id)).used;
      const minimums = {
        cpu: used.cpu,
        ram: used.ram,
        disk: used.disk,
        databases: used.databases,
        backup: used.backup,
        additional_port: used.additional_port,
        max_server: used.server_count,
      };
      for (const [key, minimum] of Object.entries(minimums)) {
        if (toInt(body[key], minimum) < minimum) {
          throw Object.assign(new Error('QUOTA_BELOW_USAGE'), { statusCode: 409, params: { resource: key } });
        }
      }
      const saved = await db.updateUserResources(target.discord_id, body);
      await db.logUserAction(user.discord_id, 'admin_user_resources_update', `更新 ${target.discord_name} 的資源配額`);
      return saved;
    });
    sendJson(res, 200, await serializeAdminUserDetail(updated));
  }],
  ['POST', '/api/admin/users/:identity/ban', async ({ req, res, user, params }) => {
    const target = await requireAdminTarget(params.identity);
    if (target.discord_id === user.discord_id) throw Object.assign(new Error('ADMIN_CANNOT_BAN_SELF'), { statusCode: 409 });
    const body = await readJson(req);
    const expiry = body.ban ? normalizeOptionalDate(body.ban_expiry) : '';
    const updated = await db.setUserBan(target.discord_id, {
      ban: Boolean(body.ban),
      ban_reason: body.ban_reason,
      ban_expiry: expiry || 'never',
    });
    await db.logUserAction(user.discord_id, body.ban ? 'admin_user_ban' : 'admin_user_unban', `${body.ban ? '停權' : '解除停權'} ${target.discord_name}`);
    sendJson(res, 200, await serializeAdminUserDetail(updated));
  }],
  ['POST', '/api/admin/users/:identity/delete', async ({ res, user, params }) => {
    const target = await requireAdminTarget(params.identity);
    if (target.discord_id === user.discord_id) throw Object.assign(new Error('ADMIN_CANNOT_DELETE_SELF'), { statusCode: 409 });
    await db.deleteUserAccount(target.discord_id);
    await db.logUserAction(user.discord_id, 'admin_user_delete', `刪除 Dash 帳號 ${target.discord_name} (${target.discord_id})`);
    sendJson(res, 200, { deleted: true });
  }],
  ['GET', '/api/admin/codes', async ({ res, url }) => {
    const { items, ...page } = await db.listAdminRedeemCodePage(adminListOptions(url));
    sendJson(res, 200, { codes: items, ...page });
  }],
  ['POST', '/api/admin/codes', async ({ req, res, user }) => {
    const code = await db.createRedeemCode(normalizeRedeemCodeBody(await readJson(req)));
    await db.logUserAction(user.discord_id, 'admin_code_create', `建立兌換碼 ${code.code}`);
    sendJson(res, 201, { code });
  }],
  ['POST', '/api/admin/codes/:code/active', async ({ req, res, user, params }) => {
    const body = await readJson(req);
    const codeValue = decodePathPart(params.code);
    const code = await db.setRedeemCodeActive(codeValue, Boolean(body.is_active));
    if (!code) throw Object.assign(new Error('ADMIN_CODE_NOT_FOUND'), { statusCode: 404 });
    await db.logUserAction(user.discord_id, body.is_active ? 'admin_code_enable' : 'admin_code_disable', `${body.is_active ? '啟用' : '停用'}兌換碼 ${code.code}`);
    sendJson(res, 200, { code });
  }],
  ['POST', '/api/admin/codes/:code/update', async ({ req, res, user, params }) => {
    const values = normalizeRedeemCodeValues(await readJson(req));
    const code = await db.updateRedeemCode(decodePathPart(params.code), values);
    if (!code) throw Object.assign(new Error('ADMIN_CODE_NOT_FOUND'), { statusCode: 404 });
    await db.logUserAction(user.discord_id, 'admin_code_update', `更新兌換碼 ${code.code}`);
    sendJson(res, 200, { code });
  }],
  ['POST', '/api/admin/codes/:code/delete', async ({ res, user, params }) => {
    const code = decodePathPart(params.code);
    if (!await db.deleteRedeemCode(code)) throw Object.assign(new Error('ADMIN_CODE_NOT_FOUND'), { statusCode: 404 });
    await db.logUserAction(user.discord_id, 'admin_code_delete', `刪除兌換碼 ${code.toUpperCase()}`);
    sendJson(res, 200, { deleted: true });
  }],
  ['GET', '/api/admin/servers', async ({ res, url }) => {
    sendJson(res, 200, await adminServersPayload(url));
  }],
  ['GET', '/api/admin/servers/orphans', async ({ res }) => {
    sendJson(res, 200, await adminOrphanServersPayload());
  }],
  ['POST', '/api/admin/servers/orphans/:id(\\d+)/claim', async ({ res, user, params }) => {
    const result = await claimOrphanServer(user, params.id);
    sendJson(res, 200, {
      claimed: true,
      record: result.record,
      user: serializeAdminUser(result.targetUser),
    });
  }],
  ['POST', '/api/admin/servers/:id(\\d+)/:action(suspend|unsuspend|delete)', async ({ req, res, user, params }) => {
    const action = params.action;
    const body = action === 'suspend' ? await readJson(req) : {};
    const server = await handleAdminServerAction(user, params.id, action, body);
    sendJson(res, 200, { server });
  }],
  ['GET', '/api/admin/logs', async ({ res, url }) => {
    sendJson(res, 200, { logs: (await db.listAdminLogs(logQueryOptions(url))).map(serializeAdminLog) });
  }],
]);

async function handleAdminApi(req, res, url, user) {
  if (user.admin !== 1 || db.isBanActive(user)) {
    sendJson(res, 403, { error: 'ADMIN_REQUIRED' });
    return true;
  }
  const found = adminRoutes.match(req.method, url.pathname);
  if (!found) {
    sendJson(res, 404, { error: 'ADMIN_API_NOT_FOUND' });
    return true;
  }
  await found.route.handler({ req, res, url, user, params: found.params });
  return true;
}

// Panel account details need a member who may use the panel at all.
function rejectPanelAccess(res, user) {
  if (userState(user).key === 'normal') return false;
  sendJson(res, 403, { error: 'AUTH_REQUIRED' });
  return true;
}

// Member API: signed-in users, after CSRF and rate-limit checks.
const memberRoutes = createRouter([
  ['GET', '/api/me', async ({ res, user }) => {
    sendJson(res, 200, { user: serializeUser(user) });
  }],
  ['GET', '/api/resources', async ({ res, user }) => {
    sendJson(res, 200, { resources: await db.getResourceUsage(user.discord_id), prices: await resourcePriceList() });
  }],
  ['GET', '/api/catalog', async ({ res }) => {
    sendJson(res, 200, { eggs: await db.listEggs(), nodes: await db.listNodes() });
  }],
  ['GET', '/api/servers', async ({ res, user }) => {
    sendJson(res, 200, { servers: await userServersPayload(user) });
  }],
  ['POST', '/api/servers', async ({ req, res, user }) => {
    const body = await readJson(req);
    const server = await createServer(user, body);
    sendJson(res, 201, {
      server,
      resources: await db.getResourceUsage(user.discord_id),
    });
  }],
  ['GET', '/api/servers/:id', async ({ res, user, params }) => {
    sendJson(res, 200, { server: await userServerPayload(user, decodePathPart(params.id)) });
  }],
  ['POST', '/api/servers/:id/name', async ({ req, res, user, params }) => {
    const server = await updateUserServerName(user, decodePathPart(params.id), await readJson(req));
    sendJson(res, 200, { server, resources: await db.getResourceUsage(user.discord_id) });
  }],
  ['POST', '/api/servers/:id/egg', async ({ req, res, user, params }) => {
    const server = await updateUserServerEgg(user, decodePathPart(params.id), await readJson(req));
    sendJson(res, 200, { server, resources: await db.getResourceUsage(user.discord_id) });
  }],
  ['POST', '/api/servers/:id/resources/quote', async ({ req, res, user, params }) => {
    const server = await requireEditableServer(user, decodePathPart(params.id));
    const values = validateServerResourceBody(await readJson(req));
    const egg = await db.getEgg(server.egg_id);
    if (egg && (values.cpu < toInt(egg.min_cpu) || values.ram < toInt(egg.min_ram) || values.disk < toInt(egg.min_disk))) {
      throw Object.assign(new Error('SERVER_BELOW_EGG_MINIMUM'), { statusCode: 409 });
    }
    await assertResourceUpdateCapacity(user, server, values);
    sendJson(res, 200, {
      quote: await serverResourceUpdateQuote(server, values, user),
      user: serializeUser(await db.getUser(user.discord_id)),
    });
  }],
  ['POST', '/api/servers/:id/resources', async ({ req, res, user, params }) => {
    const server = await updateUserServerResources(user, decodePathPart(params.id), await readJson(req));
    sendJson(res, 200, {
      server,
      user: serializeUser(await db.getUser(user.discord_id)),
      resources: await db.getResourceUsage(user.discord_id),
    });
  }],
  ['POST', '/api/servers/:id(\\d+)/inherit', async ({ res, user, params }) => {
    const server = await handleServerInherit(user, params.id);
    sendJson(res, 200, {
      server,
      resources: await db.getResourceUsage(user.discord_id),
    });
  }],
  ['POST', '/api/servers/:id(\\d+)/:action(suspend|unsuspend|reinstall|delete)', async ({ res, user, params }) => {
    const server = await handleServerAction(user, params.id, params.action);
    sendJson(res, 200, {
      server,
      resources: await db.getResourceUsage(user.discord_id),
    });
  }],
  ['POST', '/api/redeem', async ({ req, res, user }) => {
    const body = await readJson(req);
    const result = await db.redeemCodeForUser(user.discord_id, body.code);
    sendJson(res, 200, {
      result,
      user: serializeUser(await db.getUser(user.discord_id)),
      resources: await db.getResourceUsage(user.discord_id),
    });
  }],
  ['POST', '/api/resources/upgrade/quote', async ({ req, res, user }) => {
    const quote = await resourceUpgradeQuote(await readJson(req), user);
    sendJson(res, 200, { quote, user: serializeUser(await db.getUser(user.discord_id)) });
  }],
  ['POST', '/api/resources/upgrade', async ({ req, res, user }) => {
    const body = await readJson(req);
    let updated;
    let quote = null;
    if (body.plan_id) {
      const plan = (await pricedPlans()).find((item) => item.id === body.plan_id);
      if (!plan) throw Object.assign(new Error('UPGRADE_PLAN_NOT_FOUND'), { statusCode: 400 });
      updated = await db.upgradeResource(user.discord_id, plan.resource, plan.amount, plan.price);
    } else {
      quote = await resourceUpgradeQuote(body, user);
      updated = await db.upgradeResources(user.discord_id, quote.resources, quote.total_price);
    }
    sendJson(res, 200, {
      user: serializeUser(updated),
      resources: await db.getResourceUsage(user.discord_id),
      quote,
    });
  }],
  ['POST', '/api/preferences', async ({ req, res, user }) => {
    const body = await readJson(req);
    if (body.language) {
      const exists = listLanguages().some((item) => item.code === body.language);
      if (!exists) throw Object.assign(new Error('LANGUAGE_NOT_FOUND'), { statusCode: 400 });
      await db.updateUserLanguage(user.discord_id, body.language);
    }
    sendJson(res, 200, { user: serializeUser(await db.getUser(user.discord_id)) });
  }],
  ['GET', '/api/panel/profile-review', async ({ res, user }) => {
    if (rejectPanelAccess(res, user)) return;
    sendJson(res, 200, { review: await pterodactyl.getRootAdminProfileReview(user) });
  }],
  ['GET', '/api/panel/initial-credentials', async ({ res, user }) => {
    if (rejectPanelAccess(res, user)) return;
    sendJson(res, 200, { credentials: await panelAccounts.getInitialCredentials(user) });
  }],
  ['DELETE', '/api/panel/initial-credentials', async ({ req, res, user }) => {
    if (rejectPanelAccess(res, user)) return;
    const body = await readJson(req);
    if (typeof body?.id !== 'string' || !body.id) {
      sendJson(res, 400, { error: 'CREDENTIAL_ID_REQUIRED' });
      return;
    }
    await db.deletePanelCredentials(user.discord_id, body.id);
    sendJson(res, 200, { acknowledged: true });
  }],
  ['POST', '/api/panel/reset-password', async ({ res, user }) => {
    const temporaryPassword = await resetPanelPassword(user);
    sendJson(res, 200, {
      temporaryPassword,
      message: '密碼已重設，請立即到 panel 登入後更換。',
    });
  }],
  ['GET', '/api/logs', async ({ res, url, user }) => {
    sendJson(res, 200, { logs: await db.listUserLogs(user.discord_id, logQueryOptions(url)) });
  }],
]);

async function handleApi(req, res, url) {
  try {
    if (url.pathname === '/api/v1' || url.pathname.startsWith('/api/v1/')) {
      return await externalApi.handleExternalApi(req, res, url);
    }
    // Versioned paths never fall through to cookie/session authentication.
    if (/^\/api\/v[0-9]+(?:\/|$)/.test(url.pathname)) {
      sendJson(res, 404, { error: 'API_VERSION_NOT_FOUND' });
      return true;
    }

    const session = await auth.getOrCreateSession(req, res);
    if (req.method === 'GET' && url.pathname === '/api/bootstrap') {
      sendJson(res, 200, await publicBootstrap(session));
      return true;
    }

    if (!auth.verifyCsrf(req, res, session)) return true;
    const user = await requireCurrentUser(res, session);
    if (!user) return true;

    if (url.pathname.startsWith('/api/admin')) {
      return await handleAdminApi(req, res, url, user);
    }
    if (rejectRateLimited(req, res, url, user)) return true;

    const found = memberRoutes.match(req.method, url.pathname);
    if (found) {
      await found.route.handler({ req, res, url, user, params: found.params });
      return true;
    }

    sendJson(res, 404, { error: 'API_NOT_FOUND' });
    return true;
  } catch (error) {
    handleError(res, error);
    return true;
  }
}

module.exports = {
  UPGRADE_PLANS,
  handleApi,
};
