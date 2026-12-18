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
const { updater } = require('./services/update');
const { readBytes, readJson, sendJson } = require('./lib/http');

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const { sendError } = require('./lib/http');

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

function pricedPlans() {
  const prices = db.getResourcePrices();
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

function resourcePriceList() {
  const prices = db.getResourcePrices();
  return RESOURCE_UPGRADE_ITEMS.map((item) => {
    const price = prices[item.resource] || {};
    return {
      ...item,
      price: toInt(price.price),
      unit_amount: Math.max(toInt(price.unit_amount, 1), 1),
    };
  });
}

function resourceUpgradeQuote(body, user = null) {
  const raw = body?.resources && typeof body.resources === 'object' ? body.resources : body || {};
  const items = resourcePriceList()
    .map((item) => {
      const rawAmount = raw[item.resource];
      const amount = toInt(rawAmount);
      if (amount < 0) {
        const error = new Error(`${item.label} 不能是負數。`);
        error.statusCode = 400;
        throw error;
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
    const error = new Error('請至少輸入一項要擴充的資源。');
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

function serverCreateQuote(request, user = null) {
  const config = db.getConfig();
  const percent = Math.min(Math.max(toInt(config.server_create_price_percent), 0), 100);
  const requested = {
    cpu: toInt(request.cpu),
    ram: toInt(request.ram),
    disk: toInt(request.disk),
    additional_port: toInt(request.additional_port),
    backup: toInt(request.backup),
    databases: toInt(request.databases),
  };
  const priceItems = Object.fromEntries(resourcePriceList().map((item) => [item.resource, item]));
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

function serverResourceUpdateQuote(server, request, user = null) {
  const config = db.getConfig();
  const percent = Math.min(Math.max(toInt(config.server_create_price_percent), 0), 100);
  const priceItems = Object.fromEntries(resourcePriceList().map((item) => [item.resource, item]));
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

function adminUserStatus(user) {
  if (db.isBanActive(user)) {
    return {
      key: 'banned',
      label: '停權中',
      detail: `停權至 ${user.ban_expiry || 'never'}，原因：${user.ban_reason || '未提供'}`,
    };
  }
  const missingGuild = user.in_dc_server !== 1;
  const missingTerms = user.agree_terms !== 1;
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

function serializeAdminUserDetail(user) {
  return {
    user: serializeAdminUser(user),
    resources: db.getResourceUsage(user.discord_id),
    servers: db.listServersForUser(user.discord_id),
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

function localNodeName(nodeId) {
  const id = Number(nodeId || 0);
  if (!id) return '';
  const node = db.listAdminNodes().find((item) => Number(item.ptero_node_id) === id);
  return node?.display_name || node?.name || '';
}

function serializeAdminServer(record, panelServer) {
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
    node_name: panelServer?.node_name || record.node_name || localNodeName(panelServer?.node_id || record.node_id) || record.node_id || '-',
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

function serializeUserServer(record, panelServer, panelError = '') {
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
    node_name: panelServer?.node_name || record.node_name || localNodeName(panelServer?.node_id || record.node_id) || '-',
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
    return records.map((record) => serializeUserServer(record, null));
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
  return records.map((record) => {
    const match = panelByRecordId.get(record.id) || {};
    return serializeUserServer(record, match.panelServer, match.error);
  });
}

async function userServersPayload(user) {
  return serializeUserServers(db.listServersForUser(user.discord_id));
}

async function userServerPayload(user, identity) {
  const server = db.getServerByIdentityForUser(user.discord_id, identity);
  if (!server) throw Object.assign(new Error('找不到這台伺服器。'), { statusCode: 404 });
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

function matchPanelOwner(panelServer) {
  const ownerExternalId = String(panelServer.owner_external_id || '').trim();
  const ownerUsername = String(panelServer.owner_username || '').trim();
  const ownerLastName = String(panelServer.owner_last_name || '').trim();
  if (env.panelProvider === 'pelican') {
    // Discord display names are mutable and can be shared by multiple users.
    return ownerExternalId ? db.getUser(ownerExternalId) : db.getUserByPanelId(panelServer.owner_panel_id);
  }
  return (
    db.getUserByPanelId(panelServer.owner_panel_id) ||
    db.getUser(ownerExternalId) ||
    db.getUser(ownerUsername) ||
    db.getUserByDiscordName(ownerLastName)
  );
}

function serializeOrphanServer(panelServer) {
  const matchedUser = matchPanelOwner(panelServer);
  return {
    ptero_server_id: panelServer.id,
    name: panelServer.name,
    identifier: panelServer.identifier,
    uuid: panelServer.uuid,
    owner_last_name: panelServer.owner_last_name || panelServer.owner_username || matchedUser?.discord_name || '未設定',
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
    node_name: panelServer.node_name || localNodeName(panelServer.node_id) || panelServer.node_id || '-',
    admin_url: pteroAdminServerUrl(panelServer.id),
  };
}

async function adminServersPayload(url) {
  const records = db.listAdminServers();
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
    records.map((record) => serializeAdminServer(record, panelById.get(Number(record.ptero_server_id)))),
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
  const linkedIds = db.listActivePteroServerIds();
  return {
    orphans: panelServers.filter((server) => !linkedIds.has(Number(server.id))).map(serializeOrphanServer),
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

function currentUser(session) {
  return session.discord_id ? db.getUser(session.discord_id) : null;
}

function requireCurrentUser(res, session) {
  const user = currentUser(session);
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

function publicBootstrap(session) {
  const user = currentUser(session);
  const extensions = plugins.publicExtensions();
  return {
    config: serializeConfig(db.getConfig()),
    csrfToken: session.csrf_token,
    user: serializeUser(user),
    resources: user ? db.getResourceUsage(user.discord_id) : null,
    languages: listLanguages(extensions.languages),
    pluginCards: extensions.cards,
    upgradePlans: pricedPlans(),
    resourcePrices: resourcePriceList(),
  };
}

function validateServerRequest(body, egg) {
  const name = String(body.name || '').trim();
  if (name.length < 3 || name.length > 48) {
    throw Object.assign(new Error('伺服器名稱需要 3 到 48 個字元。'), { statusCode: 400 });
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
    throw Object.assign(new Error('伺服器名稱需要 3 到 48 個字元。'), { statusCode: 400 });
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

function assertResourceCapacity(user, request) {
  const usage = db.getResourceUsage(user.discord_id);
  const checks = [
    ['cpu', 'CPU'],
    ['ram', '記憶體'],
    ['disk', '磁碟'],
    ['databases', '資料庫'],
    ['backup', '備份'],
    ['additional_port', '額外 Port'],
  ];
  if (usage.used.server_count + 1 > usage.total.max_server) {
    throw Object.assign(new Error('你已達到可建立伺服器上限。'), { statusCode: 409 });
  }
  for (const [key, label] of checks) {
    if (usage.used[key] + request[key] > usage.total[key]) {
      throw Object.assign(new Error(`${label} 配額不足。`), { statusCode: 409 });
    }
  }
}

function assertResourceUpdateCapacity(user, server, request) {
  const usage = db.getResourceUsage(user.discord_id);
  const checks = [
    ['cpu', 'CPU'],
    ['ram', '記憶體'],
    ['disk', '磁碟'],
    ['databases', '資料庫'],
    ['backup', '備份'],
    ['additional_port', '額外 Port'],
  ];
  for (const [key, label] of checks) {
    const nextUsed = usage.used[key] - toInt(server[key]) + request[key];
    if (nextUsed > usage.total[key]) {
      throw Object.assign(new Error(`${label} 配額不足。`), { statusCode: 409 });
    }
  }
}

async function createServer(user, body) {
  const egg = db.getEgg(body.egg_id);
  if (!egg) throw Object.assign(new Error('找不到可用 Egg。'), { statusCode: 400 });
  const node = db.getNode(body.node_id);
  if (!node) throw Object.assign(new Error('找不到可用節點。'), { statusCode: 400 });
  const request = validateServerRequest(body, egg);
  assertResourceCapacity(user, request);
  const quote = serverCreateQuote(request, user);
  if (quote.total_price > 0 && !quote.enough_coin) {
    throw Object.assign(new Error('NOT_ENOUGH_COINS'), { statusCode: 409 });
  }
  let charged = false;
  if (quote.total_price > 0) {
    db.chargeUserCoins(user.discord_id, quote.total_price);
    charged = true;
  }

  let pteroServer = null;
  try {
    if (pterodactyl.isConfigured()) {
      let freshUser = user;
      if (!freshUser.panel_id) {
        await panelAccounts.ensurePanelUser(user);
        freshUser = db.getUser(user.discord_id);
      }
      pteroServer = await pterodactyl.createServer(freshUser, egg, node, request);
    }
  } catch (error) {
    if (charged) {
      try {
        db.refundUserCoins(user.discord_id, quote.total_price);
      } catch {
        // Keep the original creation error visible to the caller.
      }
    }
    throw error;
  }

  try {
    const uuid = pteroServer?.uuid || crypto.randomUUID();
    const record = db.createServerRecord({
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
  db.logUserAction(user.discord_id, 'server_create', `建立伺服器 ${request.name}`);
    return { ...record, create_price: quote.total_price };
  } catch (error) {
    if (charged) {
      try {
        db.refundUserCoins(user.discord_id, quote.total_price);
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
  throw Object.assign(new Error('面板尚未完成舊伺服器刪除，請稍後再試。'), { statusCode: 409 });
}

function requireEditableServer(user, identity) {
  const server = db.getServerByIdentityForUser(user.discord_id, identity);
  if (!server) throw Object.assign(new Error('找不到這台伺服器。'), { statusCode: 404 });
  if (server.status === 'pending_claim') {
    throw Object.assign(new Error('請先繼承這台伺服器後再進行管理。'), { statusCode: 409 });
  }
  return server;
}

async function updateUserServerName(user, identity, body) {
  const server = requireEditableServer(user, identity);
  const name = validateServerName(body);
  if (pterodactyl.isConfigured() && server.ptero_server_id) {
    await pterodactyl.updateServerDetails(server, { name });
  }
  db.updateServerName(server.id, name);
  db.logUserAction(user.discord_id, 'server_rename', `重新命名伺服器 ${server.name} -> ${name}`);
  return userServerPayload(user, server.identifier || server.id);
}

async function updateUserServerEgg(user, identity, body) {
  const server = requireEditableServer(user, identity);
  const egg = db.getEgg(body.egg_id);
  const previousEgg = db.getEgg(server.egg_id);
  if (!egg) throw Object.assign(new Error('找不到可用 Egg。'), { statusCode: 400 });
  if (toInt(egg.egg_id) === toInt(server.egg_id)) {
    throw Object.assign(new Error('此伺服器已經是這個類型，未進行任何變更。'), { statusCode: 409 });
  }
  if (body.confirm_recreate !== true) {
    throw Object.assign(new Error('更改伺服器類型需要確認刪除並重新建立伺服器。'), { statusCode: 409 });
  }
  if (server.cpu < toInt(egg.min_cpu) || server.ram < toInt(egg.min_ram) || server.disk < toInt(egg.min_disk)) {
    throw Object.assign(new Error('目前資源低於此類型的最低需求，請先調整資源。'), { statusCode: 409 });
  }
  let updated = server;
  let recreateWarning = '';
  if (!pterodactyl.isConfigured() || !server.ptero_server_id) {
    updated = db.updateServerEgg(server.id, egg.egg_id);
  } else {
    const panelServer = await pterodactyl.getServer(server.ptero_server_id);
    const allocationId = toInt(panelServer.allocation_id);
    if (!allocationId) {
      throw Object.assign(new Error('找不到原本的主要端口 allocation，無法保留端口重新建立。'), { statusCode: 409 });
    }
    const node = db.getNode(panelServer.node_id || server.node_id);
    if (!node) throw Object.assign(new Error('找不到原本的節點設定，無法重新建立伺服器。'), { statusCode: 409 });

    let freshUser = user;
    if (!freshUser.panel_id) {
      await panelAccounts.ensurePanelUser(user);
      freshUser = db.getUser(user.discord_id);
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
      db.updateServerStatus(server.id, 'recreating', server.suspended, '正在建立乾淨環境');
      await pterodactyl.serverAction(server, 'delete');
      await waitForPteroServerDeleted(server.ptero_server_id);
      deletionConfirmed = true;

      const pteroServer = await createPteroServerWithRetry(freshUser, egg, node, replacementRequest, 10);
      const uuid = pteroServer?.uuid || crypto.randomUUID();
      updated = db.replaceServerPanelIdentity(server.id, {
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
        db.updateServerStatus(server.id, server.status || 'running', server.suspended, server.suspend_reason || '');
        throw error;
      }

      if (previousEgg) {
        try {
          const restoredServer = await createPteroServerWithRetry(freshUser, previousEgg, node, replacementRequest, 8);
          const uuid = restoredServer?.uuid || crypto.randomUUID();
          updated = db.replaceServerPanelIdentity(server.id, {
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
          db.logUserAction(user.discord_id, 'server_egg_update_rollback', `更改 ${server.name} 類型失敗，已重建原類型。原因：${reason}`);
          recreateWarning = `更改類型失敗，已重建原本類型的乾淨伺服器。原因：${reason}`;
        } catch (restoreError) {
          const restoreReason = pterodactylErrorText(restoreError);
          db.updateServerStatus(server.id, 'recreate_failed', 0, `新類型失敗：${reason}；恢復失敗：${restoreReason}`);
          db.logUserAction(user.discord_id, 'server_egg_update_failed', `更改 ${server.name} 類型失敗，恢復原類型也失敗。原因：${reason} / ${restoreReason}`);
          throw Object.assign(new Error(`更改類型失敗，且無法自動恢復伺服器。原因：${reason}；恢復失敗：${restoreReason}`), { statusCode: 502 });
        }
      }

      if (!recreateWarning) {
        db.updateServerStatus(server.id, 'recreate_failed', 0, reason);
        db.logUserAction(user.discord_id, 'server_egg_update_failed', `更改 ${server.name} 類型失敗。原因：${reason}`);
        throw Object.assign(new Error(`更改類型失敗，且無法自動恢復伺服器。原因：${reason}`), { statusCode: 502 });
      }
    }
  }
  if (!recreateWarning) {
    db.logUserAction(user.discord_id, 'server_egg_update', `更新伺服器 ${server.name} 類型為 ${egg.egg_name}`);
  }
  const payload = await userServerPayload(user, updated.identifier || updated.id);
  if (recreateWarning) payload.recreate_warning = recreateWarning;
  return payload;
}

async function updateUserServerResources(user, identity, body) {
  const server = requireEditableServer(user, identity);
  const values = validateServerResourceBody(body);
  const egg = db.getEgg(server.egg_id);
  if (egg && (values.cpu < toInt(egg.min_cpu) || values.ram < toInt(egg.min_ram) || values.disk < toInt(egg.min_disk))) {
    throw Object.assign(new Error('資源低於目前伺服器類型的最低需求。'), { statusCode: 409 });
  }
  assertResourceUpdateCapacity(user, server, values);
  const quote = serverResourceUpdateQuote(server, values, user);
  if (quote.total_price > 0 && !quote.enough_coin) {
    throw Object.assign(new Error('NOT_ENOUGH_COINS'), { statusCode: 409 });
  }
  let charged = false;
  if (quote.total_price > 0) {
    db.chargeUserCoins(user.discord_id, quote.total_price);
    charged = true;
  }
  try {
    if (pterodactyl.isConfigured() && server.ptero_server_id) {
      await pterodactyl.updateServerBuild(server, values);
    }
    db.updateServerResources(server.id, values);
  } catch (error) {
    if (charged) {
      try {
        db.refundUserCoins(user.discord_id, quote.total_price);
      } catch {
        // Keep the original update error visible to the caller.
      }
    }
    throw error;
  }
  const logCost = quote.total_price > 0 ? `，花費 ${quote.total_price} 代幣` : '';
  db.logUserAction(user.discord_id, 'server_resources_update', `更新伺服器 ${server.name} 資源${logCost}`);
  const payload = await userServerPayload(user, server.identifier || server.id);
  payload.resource_update_price = quote.total_price;
  return payload;
}

async function handleServerAction(user, serverId, action) {
  const server = db.getServerForUser(user.discord_id, serverId);
  if (!server) throw Object.assign(new Error('找不到這台伺服器。'), { statusCode: 404 });
  const allowed = new Set(['suspend', 'unsuspend', 'reinstall', 'delete']);
  if (!allowed.has(action)) {
    throw Object.assign(new Error('不支援的伺服器操作。'), { statusCode: 400 });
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
    db.deleteServerRecord(server.id);
  } else if (action === 'suspend') {
    db.updateServerStatus(server.id, 'suspended', 1);
  } else if (action === 'unsuspend') {
    db.updateServerStatus(server.id, 'running', 0);
  } else if (action === 'reinstall') {
    db.updateServerStatus(server.id, 'installing', server.suspended);
  }

  db.logUserAction(user.discord_id, `server_${action}`, `對伺服器 ${server.name} 執行 ${action}`);
  return db.getServerForUser(user.discord_id, server.id) || { ...server, status: 'deleted' };
}

async function handleServerInherit(user, serverId) {
  const server = db.getServerForUser(user.discord_id, serverId);
  if (!server || server.status !== 'pending_claim') {
    throw Object.assign(new Error('找不到可繼承的伺服器。'), { statusCode: 404 });
  }

  assertResourceCapacity(user, {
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

  const updated = db.acceptPendingServer(server.id, next.status === 'pending_claim' ? 'running' : next.status, next.suspended);
  db.logUserAction(user.discord_id, 'server_inherit', `繼承伺服器 ${server.name}`);
  return updated;
}

async function resetPanelPassword(user) {
  const password = pterodactyl.generatePassword();
  if (pterodactyl.isConfigured()) {
    let freshUser = user;
    if (!freshUser.panel_id) {
      await panelAccounts.ensurePanelUser(user);
      freshUser = db.getUser(user.discord_id);
    }
    await pterodactyl.resetPassword(freshUser.panel_id, password);
  }
  db.deletePanelCredentials(user.discord_id);
  db.logUserAction(user.discord_id, 'panel_password_reset', '重設面板密碼');
  return password;
}

function handleError(res, error) {
  sendError(res, error);
}

function adminStatsPayload() {
  const stats = db.dashboardStats();
  return {
    stats,
    update: updater().summary(),
    cards: [
      { id: 'users', label: '總用戶數', value: stats.users, today: stats.usersToday, unit: '人' },
      { id: 'servers', label: '總伺服器數', value: stats.servers, today: stats.serversToday, unit: '台' },
    ],
  };
}

function adminPterodactylPayload() {
  return {
    provider: env.panelProvider,
    panelUrl: env.activePanel.panelUrl || '',
    apiKey: {
      configured: Boolean(env.activePanel.apiKey),
      masked: env.activePanel.apiKey ? '************' : '',
    },
    configured: pterodactyl.isConfigured(),
    counts: {
      nodes: db.listAdminNodes().length,
      eggs: db.listAdminEggs().length,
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

function adminDiscordPayload() {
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
  };
}

function configPayload() {
  return {
    config: db.getConfig(),
    prices: db.getResourcePrices(),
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
    const error = new Error('日期格式不正確。');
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
    const error = new Error('兌換代碼只能使用 4 到 64 個英數字、底線或連字號。');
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
    const error = new Error('結束時間不能早於開始時間。');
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
    const error = new Error('暫停到期時間必須晚於現在。');
    error.statusCode = 400;
    throw error;
  }
  return { reason, expiry: expiry || '' };
}

function requireAdminTarget(identity) {
  const target = db.getAdminUserByIdentity(decodePathPart(identity));
  if (!target) {
    const error = new Error('找不到這個用戶。');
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
  const server = db.getAdminServer(serverId);
  if (!server) throw Object.assign(new Error('找不到這台伺服器。'), { statusCode: 404 });
  const allowed = new Set(['suspend', 'unsuspend', 'delete']);
  if (!allowed.has(action)) throw Object.assign(new Error('不支援的伺服器操作。'), { statusCode: 400 });
  const suspendMeta = action === 'suspend' ? normalizeServerSuspendBody(body) : null;

  if (pterodactyl.isConfigured() && server.ptero_server_id) {
    try {
      await pterodactyl.serverAction(server, action);
    } catch (error) {
      if (!(action === 'delete' && isPanelMissingError(error))) throw error;
    }
  }

  if (action === 'delete') {
    db.deleteServerRecord(server.id);
  } else if (action === 'suspend') {
    db.updateServerStatus(server.id, 'suspended', 1, suspendMeta.reason, suspendMeta.expiry);
  } else {
    db.updateServerStatus(server.id, 'running', 0, '');
  }

  const detail =
    action === 'suspend'
      ? `暫停伺服器 ${server.name}，原因：${suspendMeta.reason}，到期：${suspendMeta.expiry || '永久'}`
      : action === 'unsuspend'
        ? `恢復伺服器 ${server.name}`
        : `刪除伺服器 ${server.name}`;
  db.logUserAction(adminUser.discord_id, `admin_server_${action}`, detail);
  return db.getAdminServer(server.id) || { ...server, status: 'deleted' };
}

async function claimOrphanServer(adminUser, pteroServerId) {
  if (!pterodactyl.isConfigured()) throw Object.assign(new Error('面板 API 尚未設定。'), { statusCode: 409 });
  if (db.getActiveServerByPteroId(pteroServerId)) {
    throw Object.assign(new Error('這台伺服器已經有 Dash 紀錄。'), { statusCode: 409 });
  }
  const panelServer = await pterodactyl.getServer(pteroServerId);
  const targetUser = matchPanelOwner(panelServer);
  if (!targetUser) {
    throw Object.assign(new Error('找不到可歸戶的 Dash 使用者。'), { statusCode: 404 });
  }
  const record = db.createServerRecord(serverRecordFromPanel(panelServer, targetUser.discord_id));
  db.logUserAction(adminUser.discord_id, 'admin_server_claim', `將伺服器 ${panelServer.name} 歸戶給 ${targetUser.discord_name}`);
  return { record, targetUser };
}

// Update errors carry a stable code for the UI and an optional technical detail.
async function handleAdminUpdate(req, res, url, user) {
  const update = updater();
  try {
    if (req.method === 'GET' && url.pathname === '/api/admin/update') {
      sendJson(res, 200, await update.payload());
    } else if (req.method === 'POST' && url.pathname === '/api/admin/update/check') {
      await update.check({ force: true });
      sendJson(res, 200, await update.payload({ refresh: false }));
    } else if (req.method === 'POST' && url.pathname === '/api/admin/update') {
      const body = await readJson(req);
      await update.start(user, body?.version);
      sendJson(res, 202, await update.payload({ refresh: false }));
    } else if (req.method === 'POST' && url.pathname === '/api/admin/update/dismiss') {
      const body = await readJson(req);
      update.dismiss(user, { confirm: body?.confirm === true });
      sendJson(res, 200, await update.payload({ refresh: false }));
    } else {
      sendJson(res, 404, { error: 'API_NOT_FOUND' });
    }
  } catch (error) {
    if (!error.code) throw error;
    const [, detail = ''] = String(error.message).split(/: (.*)/s);
    sendJson(res, error.statusCode || 500, { error: error.code, ...(detail ? { detail } : {}) });
  }
  return true;
}

async function handleAdminApi(req, res, url, user) {
  if (user.admin !== 1 || db.isBanActive(user)) {
    sendJson(res, 403, { error: 'ADMIN_REQUIRED' });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin') {
    // Refresh the cached release in the background (at most every few hours) for the console notice.
    updater().check().catch(() => {});
    sendJson(res, 200, adminStatsPayload());
    return true;
  }

  if (url.pathname === '/api/admin/update' || url.pathname.startsWith('/api/admin/update/')) {
    return handleAdminUpdate(req, res, url, user);
  }

  if (url.pathname === '/api/admin/plugins') {
    if (req.method === 'GET') {
      sendJson(res, 200, plugins.catalog());
      return true;
    }
    if (req.method === 'POST') {
      const logEvent = event => db.logUserAction(user.discord_id, 'admin_plugin_update',
        `${event.action}: ${event.id}${event.version ? '@' + event.version : ''}`);
      if (req.headers['content-type'] === 'application/zip') {
        const event = await plugins.importArchive(await readBytes(req, plugins.MAX_ARCHIVE_BYTES));
        logEvent(event);
        const imported = { id: event.id, version: event.version, category: event.category };
        sendJson(res, 200, { ...plugins.catalog(), imported, importedCategory: event.category });
        return true;
      }
      const body = await readJson(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { error: 'PLUGIN_ACTION_INVALID' });
        return true;
      }
      logEvent(plugins.applyAction(body));
      sendJson(res, 200, plugins.catalog());
      return true;
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/settings/dashboard') {
    sendJson(res, 200, configPayload());
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/settings/dashboard') {
    const body = await readJson(req);
    if (body.config) db.updateConfig(body.config);
    if (body.prices) db.updateResourcePrices(body.prices);
    db.logUserAction(user.discord_id, 'admin_dashboard_settings_update', '更新 Dashboard 設定');
    sendJson(res, 200, configPayload());
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/settings/pterodactyl') {
    sendJson(res, 200, adminPterodactylPayload());
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/settings/discord') {
    sendJson(res, 200, adminDiscordPayload());
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/settings/api') {
    sendJson(res, 200, externalApi.settings());
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/api-keys') {
    sendJson(res, 200, { keys: apiStore.listKeys().map(apiKeys.publicKey) });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/api-keys') {
    sendJson(res, 201, apiKeys.createKey(await readJson(req), user.discord_id));
    return true;
  }

  const keyMatch = url.pathname.match(/^\/api\/admin\/api-keys\/([a-f0-9]{16})(\/rotate)?$/);
  if (keyMatch && req.method === 'DELETE' && !keyMatch[2]) {
    sendJson(res, 200, { key: apiKeys.revokeKey(keyMatch[1], user.discord_id) });
    return true;
  }
  if (keyMatch && req.method === 'POST' && keyMatch[2]) {
    sendJson(res, 201, apiKeys.rotateKey(keyMatch[1], user.discord_id));
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/api-requests') {
    sendJson(res, 200, { requests: apiStore.listAudit() });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/settings/pterodactyl/test') {
    const result = await pterodactyl.testConnection();
    sendJson(res, 200, { ...adminPterodactylPayload(), test: result });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/settings/pterodactyl/nodes') {
    sendJson(res, 200, { provider: env.panelProvider, nodes: db.listAdminNodes() });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/settings/pterodactyl/nodes/sync') {
    const nodes = await pterodactyl.listNodes();
    for (const node of nodes) db.upsertNodeFromPanel(node);
    db.logUserAction(user.discord_id, 'admin_nodes_sync', `從 ${env.panelProvider} 同步 ${nodes.length} 個節點`);
    sendJson(res, 200, { synced: nodes.length, nodes: db.listAdminNodes() });
    return true;
  }

  const nodeUpdateMatch = url.pathname.match(/^\/api\/admin\/settings\/pterodactyl\/nodes\/(\d+)$/);
  if (req.method === 'POST' && nodeUpdateMatch) {
    const body = await readJson(req);
    const node = db.updateAdminNode(nodeUpdateMatch[1], body);
    if (!node) throw Object.assign(new Error('找不到節點。'), { statusCode: 404 });
    sendJson(res, 200, { node });
    return true;
  }

  const nodeDeleteMatch = url.pathname.match(/^\/api\/admin\/settings\/pterodactyl\/nodes\/(\d+)\/delete$/);
  if (req.method === 'POST' && nodeDeleteMatch) {
    db.deleteAdminNode(nodeDeleteMatch[1]);
    sendJson(res, 200, { nodes: db.listAdminNodes() });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/settings/pterodactyl/nests') {
    sendJson(res, 200, { provider: env.panelProvider, eggs: db.listAdminEggs() });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/settings/pterodactyl/nests/sync') {
    const result = await pterodactyl.listNestsWithEggs();
    for (const egg of result.eggs) db.upsertEggFromPanel(egg);
    db.logUserAction(user.discord_id, 'admin_eggs_sync', `從 ${env.panelProvider} 同步 ${result.eggs.length} 個 Egg`);
    sendJson(res, 200, { provider: env.panelProvider, synced: result.eggs.length, nests: result.nests.length, eggs: db.listAdminEggs() });
    return true;
  }

  const eggUpdateMatch = url.pathname.match(/^\/api\/admin\/settings\/pterodactyl\/eggs\/(\d+)$/);
  if (req.method === 'POST' && eggUpdateMatch) {
    const body = await readJson(req);
    const egg = db.updateAdminEgg(eggUpdateMatch[1], body);
    if (!egg) throw Object.assign(new Error('找不到 Egg。'), { statusCode: 404 });
    sendJson(res, 200, { egg });
    return true;
  }

  const eggDeleteMatch = url.pathname.match(/^\/api\/admin\/settings\/pterodactyl\/eggs\/(\d+)\/delete$/);
  if (req.method === 'POST' && eggDeleteMatch) {
    db.deleteAdminEgg(eggDeleteMatch[1]);
    sendJson(res, 200, { eggs: db.listAdminEggs() });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/users') {
    const { items, ...page } = db.listAdminUserPage(adminListOptions(url));
    sendJson(res, 200, { users: items.map(serializeAdminUser), ...page });
    return true;
  }

  const adminUserMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (req.method === 'GET' && adminUserMatch) {
    const target = requireAdminTarget(adminUserMatch[1]);
    sendJson(res, 200, serializeAdminUserDetail(target));
    return true;
  }

  const adminUserResourcesMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)\/resources$/);
  if (req.method === 'POST' && adminUserResourcesMatch) {
    const target = requireAdminTarget(adminUserResourcesMatch[1]);
    const body = await readJson(req);
    const used = db.getResourceUsage(target.discord_id).used;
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
        throw Object.assign(new Error(`${key} 配額不能低於目前使用量。`), { statusCode: 409 });
      }
    }
    const updated = db.updateUserResources(target.discord_id, body);
    db.logUserAction(user.discord_id, 'admin_user_resources_update', `更新 ${target.discord_name} 的資源配額`);
    sendJson(res, 200, serializeAdminUserDetail(updated));
    return true;
  }

  const adminUserBanMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)\/ban$/);
  if (req.method === 'POST' && adminUserBanMatch) {
    const target = requireAdminTarget(adminUserBanMatch[1]);
    if (target.discord_id === user.discord_id) throw Object.assign(new Error('不能停權自己的管理員帳號。'), { statusCode: 409 });
    const body = await readJson(req);
    const expiry = body.ban ? normalizeOptionalDate(body.ban_expiry) : '';
    const updated = db.setUserBan(target.discord_id, {
      ban: Boolean(body.ban),
      ban_reason: body.ban_reason,
      ban_expiry: expiry || 'never',
    });
    db.logUserAction(user.discord_id, body.ban ? 'admin_user_ban' : 'admin_user_unban', `${body.ban ? '停權' : '解除停權'} ${target.discord_name}`);
    sendJson(res, 200, serializeAdminUserDetail(updated));
    return true;
  }

  const adminUserDeleteMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)\/delete$/);
  if (req.method === 'POST' && adminUserDeleteMatch) {
    const target = requireAdminTarget(adminUserDeleteMatch[1]);
    if (target.discord_id === user.discord_id) throw Object.assign(new Error('不能刪除自己的管理員帳號。'), { statusCode: 409 });
    db.deleteUserAccount(target.discord_id);
    db.logUserAction(user.discord_id, 'admin_user_delete', `刪除 Dash 帳號 ${target.discord_name} (${target.discord_id})`);
    sendJson(res, 200, { deleted: true });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/codes') {
    const { items, ...page } = db.listAdminRedeemCodePage(adminListOptions(url));
    sendJson(res, 200, { codes: items, ...page });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/codes') {
    const code = db.createRedeemCode(normalizeRedeemCodeBody(await readJson(req)));
    db.logUserAction(user.discord_id, 'admin_code_create', `建立兌換碼 ${code.code}`);
    sendJson(res, 201, { code });
    return true;
  }

  const adminCodeToggleMatch = url.pathname.match(/^\/api\/admin\/codes\/([^/]+)\/active$/);
  if (req.method === 'POST' && adminCodeToggleMatch) {
    const body = await readJson(req);
    const codeValue = decodePathPart(adminCodeToggleMatch[1]);
    const code = db.setRedeemCodeActive(codeValue, Boolean(body.is_active));
    if (!code) throw Object.assign(new Error('找不到這個兌換碼。'), { statusCode: 404 });
    db.logUserAction(user.discord_id, body.is_active ? 'admin_code_enable' : 'admin_code_disable', `${body.is_active ? '啟用' : '停用'}兌換碼 ${code.code}`);
    sendJson(res, 200, { code });
    return true;
  }

  const adminCodeUpdateMatch = url.pathname.match(/^\/api\/admin\/codes\/([^/]+)\/update$/);
  if (req.method === 'POST' && adminCodeUpdateMatch) {
    const values = normalizeRedeemCodeValues(await readJson(req));
    const code = db.updateRedeemCode(decodePathPart(adminCodeUpdateMatch[1]), values);
    if (!code) throw Object.assign(new Error('找不到這個兌換碼。'), { statusCode: 404 });
    db.logUserAction(user.discord_id, 'admin_code_update', `更新兌換碼 ${code.code}`);
    sendJson(res, 200, { code });
    return true;
  }

  const adminCodeDeleteMatch = url.pathname.match(/^\/api\/admin\/codes\/([^/]+)\/delete$/);
  if (req.method === 'POST' && adminCodeDeleteMatch) {
    const code = decodePathPart(adminCodeDeleteMatch[1]);
    if (!db.deleteRedeemCode(code)) throw Object.assign(new Error('找不到這個兌換碼。'), { statusCode: 404 });
    db.logUserAction(user.discord_id, 'admin_code_delete', `刪除兌換碼 ${code.toUpperCase()}`);
    sendJson(res, 200, { deleted: true });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/servers') {
    sendJson(res, 200, await adminServersPayload(url));
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/servers/orphans') {
    sendJson(res, 200, await adminOrphanServersPayload());
    return true;
  }

  const adminOrphanClaimMatch = url.pathname.match(/^\/api\/admin\/servers\/orphans\/(\d+)\/claim$/);
  if (req.method === 'POST' && adminOrphanClaimMatch) {
    const result = await claimOrphanServer(user, adminOrphanClaimMatch[1]);
    sendJson(res, 200, {
      claimed: true,
      record: result.record,
      user: serializeAdminUser(result.targetUser),
    });
    return true;
  }

  const adminServerActionMatch = url.pathname.match(/^\/api\/admin\/servers\/(\d+)\/(suspend|unsuspend|delete)$/);
  if (req.method === 'POST' && adminServerActionMatch) {
    const action = adminServerActionMatch[2];
    const body = action === 'suspend' ? await readJson(req) : {};
    const server = await handleAdminServerAction(user, adminServerActionMatch[1], action, body);
    sendJson(res, 200, { server });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/logs') {
    sendJson(res, 200, { logs: db.listAdminLogs(logQueryOptions(url)).map(serializeAdminLog) });
    return true;
  }

  sendJson(res, 404, { error: 'ADMIN_API_NOT_FOUND' });
  return true;
}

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

    const session = auth.getOrCreateSession(req, res);
    if (req.method === 'GET' && url.pathname === '/api/bootstrap') {
      sendJson(res, 200, publicBootstrap(session));
      return true;
    }

    if (!auth.verifyCsrf(req, res, session)) return true;
    const user = requireCurrentUser(res, session);
    if (!user) return true;

    if (url.pathname.startsWith('/api/admin')) {
      return await handleAdminApi(req, res, url, user);
    }
    if (rejectRateLimited(req, res, url, user)) return true;

    if (req.method === 'GET' && url.pathname === '/api/me') {
      sendJson(res, 200, { user: serializeUser(user) });
      return true;
    }

    if (req.method === 'GET' && url.pathname === '/api/resources') {
      sendJson(res, 200, { resources: db.getResourceUsage(user.discord_id), prices: resourcePriceList() });
      return true;
    }

    if (req.method === 'GET' && url.pathname === '/api/catalog') {
      sendJson(res, 200, { eggs: db.listEggs(), nodes: db.listNodes() });
      return true;
    }

    if (req.method === 'GET' && url.pathname === '/api/servers') {
      sendJson(res, 200, { servers: await userServersPayload(user) });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/servers') {
      const body = await readJson(req);
      const server = await createServer(user, body);
      sendJson(res, 201, {
        server,
        resources: db.getResourceUsage(user.discord_id),
      });
      return true;
    }

    const serverDetailMatch = url.pathname.match(/^\/api\/servers\/([^/]+)$/);
    if (req.method === 'GET' && serverDetailMatch) {
      sendJson(res, 200, { server: await userServerPayload(user, decodePathPart(serverDetailMatch[1])) });
      return true;
    }

    const serverNameUpdateMatch = url.pathname.match(/^\/api\/servers\/([^/]+)\/name$/);
    if (req.method === 'POST' && serverNameUpdateMatch) {
      const server = await updateUserServerName(user, decodePathPart(serverNameUpdateMatch[1]), await readJson(req));
      sendJson(res, 200, { server, resources: db.getResourceUsage(user.discord_id) });
      return true;
    }

    const serverEggUpdateMatch = url.pathname.match(/^\/api\/servers\/([^/]+)\/egg$/);
    if (req.method === 'POST' && serverEggUpdateMatch) {
      const server = await updateUserServerEgg(user, decodePathPart(serverEggUpdateMatch[1]), await readJson(req));
      sendJson(res, 200, { server, resources: db.getResourceUsage(user.discord_id) });
      return true;
    }

    const serverResourceQuoteMatch = url.pathname.match(/^\/api\/servers\/([^/]+)\/resources\/quote$/);
    if (req.method === 'POST' && serverResourceQuoteMatch) {
      const server = requireEditableServer(user, decodePathPart(serverResourceQuoteMatch[1]));
      const values = validateServerResourceBody(await readJson(req));
      const egg = db.getEgg(server.egg_id);
      if (egg && (values.cpu < toInt(egg.min_cpu) || values.ram < toInt(egg.min_ram) || values.disk < toInt(egg.min_disk))) {
        throw Object.assign(new Error('資源低於目前伺服器類型的最低需求。'), { statusCode: 409 });
      }
      assertResourceUpdateCapacity(user, server, values);
      sendJson(res, 200, {
        quote: serverResourceUpdateQuote(server, values, user),
        user: serializeUser(db.getUser(user.discord_id)),
      });
      return true;
    }

    const serverResourceUpdateMatch = url.pathname.match(/^\/api\/servers\/([^/]+)\/resources$/);
    if (req.method === 'POST' && serverResourceUpdateMatch) {
      const server = await updateUserServerResources(user, decodePathPart(serverResourceUpdateMatch[1]), await readJson(req));
      sendJson(res, 200, {
        server,
        user: serializeUser(db.getUser(user.discord_id)),
        resources: db.getResourceUsage(user.discord_id),
      });
      return true;
    }

    const serverInheritMatch = url.pathname.match(/^\/api\/servers\/(\d+)\/inherit$/);
    if (req.method === 'POST' && serverInheritMatch) {
      const server = await handleServerInherit(user, serverInheritMatch[1]);
      sendJson(res, 200, {
        server,
        resources: db.getResourceUsage(user.discord_id),
      });
      return true;
    }

    const serverActionMatch = url.pathname.match(/^\/api\/servers\/(\d+)\/(suspend|unsuspend|reinstall|delete)$/);
    if (req.method === 'POST' && serverActionMatch) {
      const server = await handleServerAction(user, serverActionMatch[1], serverActionMatch[2]);
      sendJson(res, 200, {
        server,
        resources: db.getResourceUsage(user.discord_id),
      });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/redeem') {
      const body = await readJson(req);
      const result = db.redeemCodeForUser(user.discord_id, body.code);
      sendJson(res, 200, {
        result,
        user: serializeUser(db.getUser(user.discord_id)),
        resources: db.getResourceUsage(user.discord_id),
      });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/resources/upgrade/quote') {
      const quote = resourceUpgradeQuote(await readJson(req), user);
      sendJson(res, 200, { quote, user: serializeUser(db.getUser(user.discord_id)) });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/resources/upgrade') {
      const body = await readJson(req);
      let updated;
      let quote = null;
      if (body.plan_id) {
        const plan = pricedPlans().find((item) => item.id === body.plan_id);
        if (!plan) throw Object.assign(new Error('找不到這個擴充方案。'), { statusCode: 400 });
        updated = db.upgradeResource(user.discord_id, plan.resource, plan.amount, plan.price);
      } else {
        quote = resourceUpgradeQuote(body, user);
        updated = db.upgradeResources(user.discord_id, quote.resources, quote.total_price);
      }
      sendJson(res, 200, {
        user: serializeUser(updated),
        resources: db.getResourceUsage(user.discord_id),
        quote,
      });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/preferences') {
      const body = await readJson(req);
      if (body.language) {
        const exists = listLanguages().some((item) => item.code === body.language);
        if (!exists) throw Object.assign(new Error('找不到這個語言包。'), { statusCode: 400 });
        db.updateUserLanguage(user.discord_id, body.language);
      }
      sendJson(res, 200, { user: serializeUser(db.getUser(user.discord_id)) });
      return true;
    }

    if (req.method === 'GET' && url.pathname === '/api/panel/profile-review') {
      if (db.isBanActive(user) || !user.in_dc_server || !user.agree_terms) {
        sendJson(res, 403, { error: 'AUTH_REQUIRED' });
        return true;
      }
      sendJson(res, 200, { review: await pterodactyl.getRootAdminProfileReview(user) });
      return true;
    }

    if (url.pathname === '/api/panel/initial-credentials' && ['GET', 'DELETE'].includes(req.method)) {
      if (db.isBanActive(user) || !user.in_dc_server || !user.agree_terms) {
        sendJson(res, 403, { error: 'AUTH_REQUIRED' });
        return true;
      }
      if (req.method === 'GET') {
        sendJson(res, 200, { credentials: panelAccounts.getInitialCredentials(user) });
      } else {
        const body = await readJson(req);
        if (typeof body?.id !== 'string' || !body.id) {
          sendJson(res, 400, { error: 'CREDENTIAL_ID_REQUIRED' });
          return true;
        }
        db.deletePanelCredentials(user.discord_id, body.id);
        sendJson(res, 200, { acknowledged: true });
      }
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/panel/reset-password') {
      const temporaryPassword = await resetPanelPassword(user);
      sendJson(res, 200, {
        temporaryPassword,
        message: '密碼已重設，請立即到 panel 登入後更換。',
      });
      return true;
    }

    if (req.method === 'GET' && url.pathname === '/api/logs') {
      sendJson(res, 200, { logs: db.listUserLogs(user.discord_id, logQueryOptions(url)) });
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
