const env = require('./env');
const { openDatabase, createSchema, columnNames, ensureColumns, assertTables } = require('./database');
const { transaction } = require('./database/transaction');

let database;

// Sign-in rules saved by an administrator. NULL follows the environment.
const LOGIN_RULE_COLUMNS = Object.freeze({
  requireGuild: 'login_require_guild', autoJoin: 'login_auto_join', requireRole: 'login_require_role',
});

function db() {
  if (!database) {
    throw new Error('Database has not been initialized.');
  }
  return database;
}

// Runs several statements or db functions as one transaction; see database/transaction.js.
function atomic(action) {
  return transaction(db(), action);
}

// SQLite closes at once; MySQL connections finish closing when the promise resolves.
function close() {
  const connection = database;
  database = undefined;
  return connection ? connection.close() : Promise.resolve();
}

function nowIso() {
  return new Date().toISOString();
}

function toInt(value, fallback = 0) {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function normalizeHexColor(value) {
  const hex = String(value || '').trim();
  const match = hex.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return '';
  const raw = match[1];
  const normalized = raw.length === 3 ? raw.split('').map((part) => part + part).join('') : raw;
  return `#${normalized.toLowerCase()}`;
}

async function init({ config = env.database, initialize = config.autoInit } = {}) {
  await close();
  database = await openDatabase(config, { create: initialize });
  try {
    const schema = schemaSql();
    const apiStore = require('./apiStore');
    if (!initialize) {
      const names = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((table) => table[1]);
      await assertTables(database, names);
      // Logins use these columns, so an unmigrated database must fail at startup, not at sign-in.
      const settings = await columnNames(database, 'config');
      if (!(await columnNames(database, 'users')).has('discord_username') || !Object.values(LOGIN_RULE_COLUMNS).every((column) => settings.has(column))) {
        throw new Error('The Dash database schema is outdated. Run npm run db:init.');
      }
      await apiStore.init(database, false);
      if (!await db().prepare('SELECT id FROM config WHERE id = 1').get()) throw new Error('The Dash database has no site settings. Run npm run db:init.');
      await ensurePanelBinding(false);
      return;
    }
    await createSchema(database, schema);
    await apiStore.init(database);
    await migrateSchema();
    await seedDefaults();
    await migrateBrandingDefaults();
    await replaceRemovedImages();
    await ensurePanelBinding();
    await pruneDeletedServerRecords();
    await pruneOrphanRedeemLogs();
    await pruneLogs();
    await prunePanelCredentials();
    await pruneExpiredSessions();
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

function schemaSql() {
  return `
    CREATE TABLE IF NOT EXISTS panel_binding (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL CHECK (provider IN ('pterodactyl', 'pelican')),
      panel_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_migration (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      ico TEXT NOT NULL DEFAULT '/assets/brand/speedcloud-avatar.svg',
      banner TEXT NOT NULL DEFAULT '',
      sidebar_banner TEXT NOT NULL DEFAULT '',
      background TEXT NOT NULL DEFAULT '',
      default_language TEXT NOT NULL DEFAULT 'zh-TW',
      light_hex_color TEXT NOT NULL DEFAULT '#f3f7ff',
      deep_hex_color TEXT NOT NULL DEFAULT '#20243c',
      panel_light_hex_color TEXT NOT NULL DEFAULT '#ffffff',
      panel_deep_hex_color TEXT NOT NULL DEFAULT '#2b304d',
      sidebar_light_hex_color TEXT NOT NULL DEFAULT '#fcfbff',
      sidebar_deep_hex_color TEXT NOT NULL DEFAULT '#272b46',
      user_dock_light_hex_color TEXT NOT NULL DEFAULT '#eae9fb',
      user_dock_deep_hex_color TEXT NOT NULL DEFAULT '#383e60',
      user_dock_light_text_hex_color TEXT NOT NULL DEFAULT '#444363',
      user_dock_deep_text_hex_color TEXT NOT NULL DEFAULT '#f4f8ff',
      default_coin INTEGER NOT NULL DEFAULT 100,
      default_cpu INTEGER NOT NULL DEFAULT 100,
      default_ram INTEGER NOT NULL DEFAULT 1024,
      default_disk INTEGER NOT NULL DEFAULT 4096,
      default_databases INTEGER NOT NULL DEFAULT 1,
      default_backup INTEGER NOT NULL DEFAULT 1,
      default_additional_port INTEGER NOT NULL DEFAULT 0,
      default_max_server INTEGER NOT NULL DEFAULT 1,
      log_retention_days INTEGER NOT NULL DEFAULT 90,
      panel_opacity INTEGER NOT NULL DEFAULT 92,
      menu_opacity INTEGER NOT NULL DEFAULT 98,
      background_blur INTEGER NOT NULL DEFAULT 58,
      server_create_price_percent INTEGER NOT NULL DEFAULT 0,
      login_require_guild INTEGER,
      login_auto_join INTEGER,
      login_require_role INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      discord_id TEXT PRIMARY KEY,
      discord_name TEXT NOT NULL,
      discord_username TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      avatar_url TEXT NOT NULL DEFAULT '',
      panel_id INTEGER,
      panel_username TEXT NOT NULL DEFAULT '',
      panel_managed_externally INTEGER NOT NULL DEFAULT 0 CHECK (panel_managed_externally IN (0, 1)),
      admin INTEGER NOT NULL DEFAULT 0 CHECK (admin IN (0, 1)),
      in_dc_server INTEGER NOT NULL DEFAULT 0 CHECK (in_dc_server IN (0, 1)),
      agree_terms INTEGER NOT NULL DEFAULT 0 CHECK (agree_terms IN (0, 1)),
      ban INTEGER NOT NULL DEFAULT 0 CHECK (ban IN (0, 1)),
      ban_reason TEXT NOT NULL DEFAULT '',
      ban_expiry TEXT NOT NULL DEFAULT '',
      coin INTEGER NOT NULL DEFAULT 0,
      cpu INTEGER NOT NULL DEFAULT 0,
      ram INTEGER NOT NULL DEFAULT 0,
      disk INTEGER NOT NULL DEFAULT 0,
      databases INTEGER NOT NULL DEFAULT 0,
      backup INTEGER NOT NULL DEFAULT 0,
      additional_port INTEGER NOT NULL DEFAULT 0,
      max_server INTEGER NOT NULL DEFAULT 0,
      language TEXT NOT NULL DEFAULT 'zh-TW',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS panel_credentials (
      discord_id TEXT PRIMARY KEY REFERENCES users(discord_id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      panel_id INTEGER NOT NULL,
      encrypted_credentials TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS redeem_code (
      code TEXT PRIMARY KEY,
      max_uses INTEGER NOT NULL DEFAULT 1,
      used_count INTEGER NOT NULL DEFAULT 0,
      type TEXT NOT NULL DEFAULT 'single' CHECK (type IN ('single', 'reusable')),
      valid_from TEXT,
      valid_until TEXT,
      prize_coin INTEGER,
      prize_cpu INTEGER,
      prize_ram INTEGER,
      prize_disk INTEGER,
      prize_databases INTEGER,
      prize_backup INTEGER,
      prize_port INTEGER,
      prize_server INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS egg (
      egg_id INTEGER PRIMARY KEY,
      egg_name TEXT NOT NULL,
      egg_nests TEXT NOT NULL DEFAULT '',
      egg_description TEXT NOT NULL DEFAULT '',
      docker_images TEXT NOT NULL DEFAULT '{}',
      startup_command TEXT NOT NULL DEFAULT '',
      environment TEXT NOT NULL DEFAULT '{}',
      min_cpu INTEGER NOT NULL DEFAULT 0,
      min_ram INTEGER NOT NULL DEFAULT 0,
      min_disk INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS nodes (
      ptero_node_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      fqdn TEXT NOT NULL DEFAULT '',
      scheme TEXT NOT NULL DEFAULT 'https' CHECK (scheme IN ('http', 'https')),
      max_ram INTEGER NOT NULL DEFAULT 0,
      max_disk INTEGER NOT NULL DEFAULT 0,
      priority INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS resource_price (
      resource TEXT PRIMARY KEY,
      price INTEGER NOT NULL DEFAULT 0,
      unit_amount INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS redeem_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      discord_id TEXT NOT NULL REFERENCES users(discord_id) ON DELETE CASCADE,
      redeem_code TEXT NOT NULL,
      redeem_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (discord_id, redeem_code)
    );

    CREATE TABLE IF NOT EXISTS user_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      discord_id TEXT NOT NULL REFERENCES users(discord_id) ON DELETE CASCADE,
      operate_type TEXT NOT NULL,
      detailed TEXT NOT NULL,
      operate_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      discord_id TEXT REFERENCES users(discord_id) ON DELETE SET NULL,
      csrf_token TEXT NOT NULL,
      oauth_state TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS server_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      discord_id TEXT NOT NULL REFERENCES users(discord_id) ON DELETE CASCADE,
      ptero_server_id INTEGER,
      uuid TEXT NOT NULL DEFAULT '',
      identifier TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      egg_id INTEGER,
      node_id INTEGER,
      cpu INTEGER NOT NULL,
      ram INTEGER NOT NULL,
      disk INTEGER NOT NULL,
      databases INTEGER NOT NULL DEFAULT 0,
      backup INTEGER NOT NULL DEFAULT 0,
      additional_port INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'running',
      suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0, 1)),
      suspend_reason TEXT NOT NULL DEFAULT '',
      suspend_expiry TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `;
}

async function ensurePanelBinding(allowUpdate = true) {
  const provider = env.panelProvider;
  const panelUrl = env.activePanel.panelUrl || '';
  const binding = await db().prepare('SELECT provider, panel_url FROM panel_binding WHERE id = 1').get();
  const linked = await db().prepare(`SELECT
    EXISTS(SELECT 1 FROM users WHERE panel_id IS NOT NULL) AS users,
    EXISTS(SELECT 1 FROM server_records WHERE ptero_server_id IS NOT NULL AND status != 'deleted') AS servers`).get();
  const hasLinkedRecords = Boolean(linked.users || linked.servers);
  if (!binding) {
    if (provider === 'pelican' && hasLinkedRecords) {
      throw new Error('Existing panel IDs belong to Pterodactyl. Migrate and verify them before selecting Pelican.');
    }
    if (!allowUpdate) throw new Error('Initialize the Dash panel binding with npm run db:init or npm run environment:panel.');
    await transaction(db(), async () => {
      if (provider === 'pelican') await db().exec('UPDATE nodes SET is_active = 0; UPDATE egg SET is_active = 0;');
      await db().prepare('INSERT INTO panel_binding (id, provider, panel_url) VALUES (1, ?, ?)').run(provider, panelUrl);
    });
    return;
  }
  if (binding.provider === provider && (binding.panel_url === panelUrl || !binding.panel_url || !panelUrl)) {
    if (allowUpdate && !binding.panel_url && panelUrl) await db().prepare('UPDATE panel_binding SET panel_url = ? WHERE id = 1').run(panelUrl);
    return;
  }
  if (hasLinkedRecords) {
    throw new Error('Panel provider or URL changed while linked panel IDs exist. Verify migration before reusing this database.');
  }
  if (!allowUpdate) throw new Error('Panel provider or URL changed. Run npm run environment:panel to verify the new settings.');
  await transaction(db(), async () => {
    await db().exec('UPDATE nodes SET is_active = 0; UPDATE egg SET is_active = 0;');
    await db().prepare('UPDATE panel_binding SET provider = ?, panel_url = ? WHERE id = 1').run(provider, panelUrl);
  });
}

async function ensureColumn(table, column, definition) {
  await ensureColumns(db(), table, { [column]: definition });
}

async function migrateSchema() {
  await ensureColumn('users', 'discord_username', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('users', 'panel_username', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('users', 'panel_managed_externally', 'INTEGER NOT NULL DEFAULT 0 CHECK (panel_managed_externally IN (0, 1))');
  await ensureColumn('nodes', 'display_name', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('nodes', 'priority', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('config', 'log_retention_days', 'INTEGER NOT NULL DEFAULT 90');
  await ensureColumn('config', 'panel_opacity', 'INTEGER NOT NULL DEFAULT 92');
  await ensureColumn('config', 'menu_opacity', 'INTEGER NOT NULL DEFAULT 98');
  await ensureColumn('config', 'background_blur', 'INTEGER NOT NULL DEFAULT 58');
  await ensureColumn('config', 'server_create_price_percent', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('config', 'panel_light_hex_color', "TEXT NOT NULL DEFAULT '#ffffff'");
  await ensureColumn('config', 'panel_deep_hex_color', "TEXT NOT NULL DEFAULT '#0c1628'");
  await ensureColumn('config', 'sidebar_light_hex_color', "TEXT NOT NULL DEFAULT '#0a1020'");
  await ensureColumn('config', 'sidebar_deep_hex_color', "TEXT NOT NULL DEFAULT '#070d1a'");
  await ensureColumn('config', 'sidebar_banner', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('config', 'user_dock_light_hex_color', "TEXT NOT NULL DEFAULT '#10233d'");
  await ensureColumn('config', 'user_dock_deep_hex_color', "TEXT NOT NULL DEFAULT '#0c2436'");
  await ensureColumn('config', 'user_dock_light_text_hex_color', "TEXT NOT NULL DEFAULT '#f4f8ff'");
  await ensureColumn('config', 'user_dock_deep_text_hex_color', "TEXT NOT NULL DEFAULT '#f4f8ff'");
  for (const column of Object.values(LOGIN_RULE_COLUMNS)) await ensureColumn('config', column, 'INTEGER');
  await ensureColumn('server_records', 'suspend_reason', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('server_records', 'suspend_expiry', "TEXT NOT NULL DEFAULT ''");
}

async function seedDefaults() {
  const config = env.branding;
  await db()
    .prepare(
      `INSERT OR IGNORE INTO config (
        id, name, default_language, light_hex_color, deep_hex_color,
        default_coin, default_cpu, default_ram, default_disk, default_databases,
        default_backup, default_additional_port, default_max_server
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      config.name,
      config.defaultLanguage,
      config.lightHexColor,
      config.darkHexColor,
      config.defaultCoin,
      config.defaultCpu,
      config.defaultRam,
      config.defaultDisk,
      config.defaultDatabases,
      config.defaultBackup,
      config.defaultAdditionalPort,
      config.defaultMaxServer
    );

  await db()
    .prepare(
      `UPDATE config
       SET name = CASE WHEN name IN ('', 'NovaDash') THEN ? ELSE name END,
           updated_at = ?
       WHERE id = 1`
    )
    .run(config.name, nowIso());

  await db()
    .prepare(
      `INSERT OR IGNORE INTO egg (
        egg_id, egg_name, egg_nests, egg_description, docker_images,
        startup_command, environment, min_cpu, min_ram, min_disk
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      1,
      'Minecraft Paper',
      'Minecraft',
      '適合 Paper/Spigot 類 Minecraft 伺服器。',
      JSON.stringify({ Java_21: 'ghcr.io/pterodactyl/yolks:java_21' }),
      'java -Xms128M -XX:MaxRAMPercentage=95.0 -jar {{SERVER_JARFILE}}',
      JSON.stringify({
        MINECRAFT_VERSION: 'latest',
        SERVER_JARFILE: 'server.jar',
        DL_PATH: '',
        BUILD_NUMBER: 'latest',
      }),
      50,
      512,
      1024
    );

  await db()
    .prepare(
      `INSERT OR IGNORE INTO egg (
        egg_id, egg_name, egg_nests, egg_description, docker_images,
        startup_command, environment, min_cpu, min_ram, min_disk
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      2,
      'Node.js App',
      'Generic',
      '適合 Discord Bot 或輕量 Node.js 服務。',
      JSON.stringify({ Node_20: 'ghcr.io/parkervcp/yolks:nodejs_20' }),
      'npm start',
      JSON.stringify({ USER_UPLOAD: '1', AUTO_UPDATE: '0' }),
      25,
      256,
      512
    );

  await db()
    .prepare(
      `INSERT OR IGNORE INTO nodes (
        ptero_node_id, name, description, location, fqdn, scheme, max_ram, max_disk
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(1, 'Default Node', '預設節點，正式上線前請在資料庫更新為實際節點。', String(env.activePanel.defaultLocationId || ''), 'node.example.com', 'https', 65536, 524288);

  await db()
    .prepare(
      `INSERT OR IGNORE INTO redeem_code (
        code, max_uses, used_count, type, prize_coin, created_at, is_active
      ) VALUES (?, 0, 0, 'reusable', ?, ?, 1)`
    )
    .run('WELCOME', 100, nowIso());

  const priceDefaults = [
    ['cpu', 60, 100],
    ['ram', 80, 1024],
    ['disk', 25, 1024],
    ['max_server', 150, 1],
    ['additional_port', 50, 1],
    ['backup', 50, 1],
    ['databases', 60, 1],
  ];
  const priceInsert = db().prepare(
    `INSERT OR IGNORE INTO resource_price (resource, price, unit_amount, updated_at)
     VALUES (?, ?, ?, ?)`
  );
  for (const [resource, price, unitAmount] of priceDefaults) {
    await priceInsert.run(resource, price, unitAmount, nowIso());
  }
}

async function migrateBrandingDefaults() {
  const name = 'current-branding-settings';
  if (await db().prepare('SELECT 1 FROM app_migration WHERE name = ?').get(name)) return;
  await transaction(db(), async () => {
    await db().prepare(`UPDATE config SET
      ico = CASE WHEN ico IN (
        '', '/assets/favicon.svg', '/assets/brand/icon.png', '/assets/brand/speedcloud-logo.png'
      ) THEN '/assets/brand/speedcloud-avatar.svg' ELSE ico END,
      banner = CASE WHEN banner IN (
        '', '/assets/banner.svg', '/assets/brand/login-banner.png'
      ) THEN '' ELSE banner END,
      sidebar_banner = CASE WHEN sidebar_banner IN (
        '', '/assets/banner.svg', '/assets/brand/login-banner.png', '/assets/brand/speedcloud.png',
        '/assets/brand/speedcloud-lockup.png', '/assets/brand/speedcloud-lockup-dark.png',
        '/assets/brand/speedcloud-lockup.svg', '/assets/brand/speedcloud-lockup-dark.svg'
      ) THEN '' ELSE sidebar_banner END,
      light_hex_color = CASE WHEN light_hex_color IN ('#eef7f8', '#f4f7fb') THEN '#f3f7ff' ELSE light_hex_color END,
      deep_hex_color = CASE WHEN deep_hex_color IN ('#071316', '#10141f') THEN '#20243c' ELSE deep_hex_color END,
      panel_deep_hex_color = CASE WHEN panel_deep_hex_color = '#0c1628' THEN '#2b304d' ELSE panel_deep_hex_color END,
      sidebar_light_hex_color = CASE WHEN sidebar_light_hex_color = '#0a1020' THEN '#fcfbff' ELSE sidebar_light_hex_color END,
      sidebar_deep_hex_color = CASE WHEN sidebar_deep_hex_color = '#070d1a' THEN '#272b46' ELSE sidebar_deep_hex_color END,
      user_dock_light_hex_color = CASE WHEN user_dock_light_hex_color = '#10233d' THEN '#eae9fb' ELSE user_dock_light_hex_color END,
      user_dock_deep_hex_color = CASE WHEN user_dock_deep_hex_color = '#0c2436' THEN '#383e60' ELSE user_dock_deep_hex_color END,
      user_dock_light_text_hex_color = CASE WHEN user_dock_light_text_hex_color = '#f4f8ff' THEN '#444363' ELSE user_dock_light_text_hex_color END,
      updated_at = ? WHERE id = 1`).run(nowIso());
    await db().prepare('INSERT INTO app_migration (name, applied_at) VALUES (?, ?)').run(name, nowIso());
  });
}

// Bundled images that no longer ship. A site that still names one gets the matching default instead of
// a broken image: a cloud icon, or nothing for the logos, which then show the site's icon and name.
const REMOVED_IMAGES = {
  '/assets/brand/speedcloud-logo.svg': ['/assets/brand/speedcloud-logo.png'],
  '/assets/brand/speedcloud-avatar.svg': [
    '/assets/favicon.svg', '/assets/brand/favicon.svg', '/assets/brand/favicon.png', '/assets/brand/icon.png',
    '/assets/brand/speedcloud-avatar.png', '/assets/brand/speedcloud-favicon.svg',
  ],
  '': [
    '/assets/brand/speedcloud-header-light.svg', '/assets/brand/speedcloud-header-dark.svg',
    '/assets/brand/speedcloud-stacked-light.svg', '/assets/brand/speedcloud-stacked-dark.svg',
    '/assets/banner.svg', '/assets/brand/login-banner.png', '/assets/brand/speedcloud.png',
    '/assets/brand/speedcloud-lockup.png', '/assets/brand/speedcloud-lockup.svg',
    '/assets/brand/speedcloud-lockup-dark.png', '/assets/brand/speedcloud-lockup-dark.svg',
    '/assets/brand/speedcloud-lockup-dark-preview.png', '/assets/brand/speedcloud-lockup-dark-preview.svg',
  ],
};

async function replaceRemovedImages() {
  const name = 'removed-bundled-images';
  if (await db().prepare('SELECT 1 FROM app_migration WHERE name = ?').get(name)) return;
  await transaction(db(), async () => {
    for (const column of ['ico', 'banner', 'sidebar_banner', 'background']) {
      for (const [image, removed] of Object.entries(REMOVED_IMAGES)) {
        await db().prepare(`UPDATE config SET ${column} = ? WHERE id = 1 AND ${column} IN (${removed.map(() => '?').join(', ')})`).run(image, ...removed);
      }
    }
    await db().prepare('INSERT INTO app_migration (name, applied_at) VALUES (?, ?)').run(name, nowIso());
  });
}

async function getConfig() {
  return await db().prepare('SELECT * FROM config WHERE id = 1').get();
}

async function getLoginRules() {
  const config = await getConfig();
  return Object.fromEntries(Object.entries(LOGIN_RULE_COLUMNS)
    .map(([name, column]) => [name, config?.[column] === null || config?.[column] === undefined ? null : config[column] === 1]));
}

// Separate from updateConfig, so saving the dashboard settings can never change who may sign in.
// `expected` is what the caller based the change on; anything else means someone saved in between.
async function saveLoginRules(values, { expected, actor, detail } = {}) {
  return await transaction(db(), async () => {
    const names = Object.keys(LOGIN_RULE_COLUMNS);
    const stored = await getLoginRules();
    if (expected && names.some((name) => stored[name] !== expected[name])) {
      throw Object.assign(new Error('LOGIN_RULES_CHANGED'), { statusCode: 409 });
    }
    await db().prepare(`UPDATE config SET ${names.map((name) => `${LOGIN_RULE_COLUMNS[name]} = ?`).join(', ')}, updated_at = ? WHERE id = 1`)
      .run(...names.map((name) => (typeof values[name] === 'boolean' ? Number(values[name]) : null)), nowIso());
    if (actor) await logUserAction(actor, 'admin_login_rules_update', detail);
    return await getLoginRules();
  });
}

const CONFIG_COLUMNS = new Set([
  'name',
  'ico',
  'banner',
  'sidebar_banner',
  'background',
  'default_language',
  'light_hex_color',
  'deep_hex_color',
  'panel_light_hex_color',
  'panel_deep_hex_color',
  'sidebar_light_hex_color',
  'sidebar_deep_hex_color',
  'user_dock_light_hex_color',
  'user_dock_deep_hex_color',
  'user_dock_light_text_hex_color',
  'user_dock_deep_text_hex_color',
  'default_coin',
  'default_cpu',
  'default_ram',
  'default_disk',
  'default_databases',
  'default_backup',
  'default_additional_port',
  'default_max_server',
  'log_retention_days',
  'panel_opacity',
  'menu_opacity',
  'background_blur',
  'server_create_price_percent',
]);

const CONFIG_COLOR_COLUMNS = new Set([
  'light_hex_color',
  'deep_hex_color',
  'panel_light_hex_color',
  'panel_deep_hex_color',
  'sidebar_light_hex_color',
  'sidebar_deep_hex_color',
  'user_dock_light_hex_color',
  'user_dock_deep_hex_color',
  'user_dock_light_text_hex_color',
  'user_dock_deep_text_hex_color',
]);

async function updateConfig(values) {
  return await transaction(db(), async () => {
    const current = await getConfig();
    const next = { ...current };
    for (const [key, value] of Object.entries(values || {})) {
      if (!CONFIG_COLUMNS.has(key)) continue;
      if (key === 'panel_opacity') {
        next[key] = Math.min(Math.max(toInt(value, 92), 0), 100);
      } else if (key === 'menu_opacity') {
        next[key] = Math.min(Math.max(toInt(value, 98), 0), 100);
      } else if (key === 'background_blur') {
        next[key] = Math.min(Math.max(toInt(value, 58), 0), 100);
      } else if (key === 'server_create_price_percent') {
        next[key] = Math.min(Math.max(toInt(value), 0), 100);
      } else if (key.startsWith('default_') || key === 'log_retention_days') {
        next[key] = Math.max(toInt(value), 0);
      } else if (CONFIG_COLOR_COLUMNS.has(key)) {
        const color = normalizeHexColor(value);
        if (color) next[key] = color;
      } else {
        next[key] = String(value || '').trim();
      }
    }
    await db()
      .prepare(
        `UPDATE config SET
          name = ?, ico = ?, banner = ?, sidebar_banner = ?, background = ?, default_language = ?,
          light_hex_color = ?, deep_hex_color = ?, panel_light_hex_color = ?, panel_deep_hex_color = ?,
          sidebar_light_hex_color = ?, sidebar_deep_hex_color = ?, user_dock_light_hex_color = ?,
          user_dock_deep_hex_color = ?, user_dock_light_text_hex_color = ?, user_dock_deep_text_hex_color = ?,
          default_coin = ?, default_cpu = ?,
          default_ram = ?, default_disk = ?, default_databases = ?, default_backup = ?,
          default_additional_port = ?, default_max_server = ?, log_retention_days = ?, panel_opacity = ?, menu_opacity = ?, background_blur = ?,
          server_create_price_percent = ?, updated_at = ?
         WHERE id = 1`
      )
      .run(
        next.name,
        next.ico,
        next.banner,
        next.sidebar_banner,
        next.background,
        next.default_language,
        next.light_hex_color,
        next.deep_hex_color,
        next.panel_light_hex_color,
        next.panel_deep_hex_color,
        next.sidebar_light_hex_color,
        next.sidebar_deep_hex_color,
        next.user_dock_light_hex_color,
        next.user_dock_deep_hex_color,
        next.user_dock_light_text_hex_color,
        next.user_dock_deep_text_hex_color,
        toInt(next.default_coin),
        toInt(next.default_cpu),
        toInt(next.default_ram),
        toInt(next.default_disk),
        toInt(next.default_databases),
        toInt(next.default_backup),
        toInt(next.default_additional_port),
        toInt(next.default_max_server),
        toInt(next.log_retention_days, 90),
        Math.min(Math.max(toInt(next.panel_opacity, 92), 0), 100),
        Math.min(Math.max(toInt(next.menu_opacity, 98), 0), 100),
        Math.min(Math.max(toInt(next.background_blur, 58), 0), 100),
        Math.min(Math.max(toInt(next.server_create_price_percent), 0), 100),
        nowIso()
      );
    await pruneLogs(toInt(next.log_retention_days, 90));
    return await getConfig();
  });
}

async function getResourcePrices() {
  const rows = await db().prepare('SELECT * FROM resource_price ORDER BY resource ASC').all();
  return Object.fromEntries(rows.map((row) => [row.resource, row]));
}

async function updateResourcePrices(values) {
  return await transaction(db(), async () => {
    const allowed = new Set(['cpu', 'ram', 'disk', 'max_server', 'additional_port', 'backup', 'databases']);
    const update = db().prepare('UPDATE resource_price SET price = ?, updated_at = ? WHERE resource = ?');
    for (const [resource, value] of Object.entries(values || {})) {
      if (!allowed.has(resource)) continue;
      await update.run(Math.max(toInt(value), 0), nowIso(), resource);
    }
    return await getResourcePrices();
  });
}

async function findSessionByTokenHash(tokenHash) {
  return await db()
    .prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .get(tokenHash, nowIso());
}

async function createSession(session) {
  await db()
    .prepare(
      `INSERT INTO sessions (id, token_hash, csrf_token, expires_at)
       VALUES (?, ?, ?, ?)`
    )
    .run(session.id, session.tokenHash, session.csrfToken, session.expiresAt);
}

async function touchSession(id, expiresAt) {
  await db()
    .prepare('UPDATE sessions SET expires_at = ?, updated_at = ? WHERE id = ?')
    .run(expiresAt, nowIso(), id);
}

// Login replaces the token and CSRF secret so a token known before sign-in stops working.
async function rotateSession(id, values) {
  await db()
    .prepare("UPDATE sessions SET token_hash = ?, csrf_token = ?, discord_id = ?, oauth_state = '', expires_at = ?, updated_at = ? WHERE id = ?")
    .run(values.tokenHash, values.csrfToken, values.discordId, values.expiresAt, nowIso(), id);
}

async function pruneExpiredSessions(now = nowIso()) {
  return (await db().prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)).changes;
}

async function setSessionOAuthState(id, state) {
  await db()
    .prepare('UPDATE sessions SET oauth_state = ?, updated_at = ? WHERE id = ?')
    .run(state || '', nowIso(), id);
}

async function attachSessionUser(id, discordId) {
  await db()
    .prepare("UPDATE sessions SET discord_id = ?, oauth_state = '', updated_at = ? WHERE id = ?")
    .run(discordId, nowIso(), id);
}

async function clearSessionUser(id) {
  await db()
    .prepare("UPDATE sessions SET discord_id = NULL, oauth_state = '', updated_at = ? WHERE id = ?")
    .run(nowIso(), id);
}

async function deleteSessionByTokenHash(tokenHash) {
  await db().prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

async function getUser(discordId, forUpdate = false) {
  if (!discordId) return null;
  const lock = forUpdate && db().dialect === 'mysql' ? ' FOR UPDATE' : '';
  return await db().prepare(`SELECT * FROM users WHERE discord_id = ?${lock}`).get(discordId);
}

async function upsertUserFromDiscord(profile, flags = {}) {
  return await transaction(db(), async () => {
    const config = await getConfig();
    const existing = await getUser(profile.discord_id);
    // Profiles without a username (older callers) keep the stored one rather than erasing it.
    const discordUsername = profile.discord_username === undefined
      ? existing?.discord_username || ''
      : String(profile.discord_username || '').trim().toLowerCase();
    if (!existing) {
      await db()
        .prepare(
          `INSERT INTO users (
            discord_id, discord_name, discord_username, email, avatar_url, in_dc_server, agree_terms,
            coin, cpu, ram, disk, databases, backup, additional_port, max_server, language
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          profile.discord_id,
          profile.discord_name,
          discordUsername,
          profile.email,
          profile.avatar_url || '',
          flags.inDiscord ? 1 : 0,
          flags.agreeTerms ? 1 : 0,
          config.default_coin,
          config.default_cpu,
          config.default_ram,
          config.default_disk,
          config.default_databases,
          config.default_backup,
          config.default_additional_port,
          config.default_max_server,
          config.default_language
        );
    } else {
      await db()
        .prepare(
          `UPDATE users
           SET discord_name = ?, discord_username = ?, email = ?, avatar_url = ?, in_dc_server = ?,
               agree_terms = ?, updated_at = ?
           WHERE discord_id = ?`
        )
        .run(
          profile.discord_name,
          discordUsername,
          profile.email,
          profile.avatar_url || '',
          flags.inDiscord ? 1 : 0,
          flags.agreeTerms ? 1 : 0,
          nowIso(),
          profile.discord_id
        );
    }
    return await getUser(profile.discord_id);
  });
}

async function updateUserPanelId(discordId, panelId) {
  await db()
    .prepare("UPDATE users SET panel_username = CASE WHEN panel_id = ? THEN panel_username ELSE '' END, panel_managed_externally = CASE WHEN panel_id = ? THEN panel_managed_externally ELSE 0 END, panel_id = ?, updated_at = ? WHERE discord_id = ?")
    .run(panelId, panelId, panelId, nowIso(), discordId);
}

async function updateUserPanelAccount(discordId, panelUser) {
  await db()
    .prepare('UPDATE users SET panel_id = ?, panel_username = ?, panel_managed_externally = ?, updated_at = ? WHERE discord_id = ?')
    .run(panelUser.id, panelUser.username || '', panelUser.is_managed_externally === true ? 1 : 0, nowIso(), discordId);
}

async function prunePanelCredentials() {
  await db().prepare('DELETE FROM panel_credentials WHERE expires_at <= ?').run(nowIso());
}

async function savePanelCredentials(discordId, credentials) {
  await prunePanelCredentials();
  await db().prepare(`INSERT INTO panel_credentials (discord_id, id, panel_id, encrypted_credentials, expires_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(discord_id) DO UPDATE SET id = excluded.id, panel_id = excluded.panel_id,
      encrypted_credentials = excluded.encrypted_credentials, expires_at = excluded.expires_at`)
    .run(discordId, credentials.id, credentials.panelId, credentials.encrypted, credentials.expiresAt);
}

async function getPanelCredentials(discordId) {
  await prunePanelCredentials();
  return await db().prepare(`SELECT credentials.* FROM panel_credentials AS credentials
    JOIN users ON users.discord_id = credentials.discord_id AND users.panel_id = credentials.panel_id
    WHERE credentials.discord_id = ?`).get(discordId) || null;
}

async function deletePanelCredentials(discordId, id) {
  if (id !== undefined) {
    await db().prepare('DELETE FROM panel_credentials WHERE discord_id = ? AND id = ?').run(discordId, id);
  } else {
    await db().prepare('DELETE FROM panel_credentials WHERE discord_id = ?').run(discordId);
  }
}

async function updateUserLanguage(discordId, language) {
  await db()
    .prepare('UPDATE users SET language = ?, updated_at = ? WHERE discord_id = ?')
    .run(language, nowIso(), discordId);
}

// The new value does not depend on what was read, so no transaction is needed.
async function updateUserAdmin(discordId, admin) {
  const result = await db()
    .prepare('UPDATE users SET admin = ?, updated_at = ? WHERE discord_id = ?')
    .run(admin ? 1 : 0, nowIso(), discordId);
  return result.changes ? await getUser(discordId) || null : null;
}

async function listAdministrators() {
  return await db().prepare('SELECT discord_id, discord_name FROM users WHERE admin = 1 ORDER BY discord_name, discord_id').all();
}

async function getAdminUserByIdentity(identity) {
  const value = String(identity || '').trim();
  if (!value) return null;
  if (value.startsWith('discord-')) {
    return await getUser(value.slice('discord-'.length));
  }
  const panelId = toInt(value, NaN);
  if (Number.isFinite(panelId) && String(panelId) === value) {
    const byPanel = await db().prepare('SELECT * FROM users WHERE panel_id = ?').get(panelId);
    if (byPanel) return byPanel;
  }
  return await getUser(value);
}

async function getUserByPanelId(panelId) {
  const id = toInt(panelId, NaN);
  if (!Number.isFinite(id)) return null;
  return await db().prepare('SELECT * FROM users WHERE panel_id = ?').get(id) || null;
}

async function getUserByDiscordName(name) {
  const value = String(name || '').trim();
  if (!value) return null;
  return await db().prepare('SELECT * FROM users WHERE discord_name = ? COLLATE NOCASE ORDER BY updated_at DESC LIMIT 1').get(value) || null;
}

async function deleteSessionsForUser(discordId) {
  await db().prepare("UPDATE sessions SET discord_id = NULL, oauth_state = '', updated_at = ? WHERE discord_id = ?").run(nowIso(), discordId);
}

async function updateUserResources(discordId, values) {
  return await transaction(db(), async () => {
    const user = await getUser(discordId, true);
    if (!user) return null;
    const next = {
      coin: Math.max(toInt(values.coin, user.coin), 0),
      cpu: Math.max(toInt(values.cpu, user.cpu), 0),
      ram: Math.max(toInt(values.ram, user.ram), 0),
      disk: Math.max(toInt(values.disk, user.disk), 0),
      databases: Math.max(toInt(values.databases, user.databases), 0),
      backup: Math.max(toInt(values.backup, user.backup), 0),
      additional_port: Math.max(toInt(values.additional_port, user.additional_port), 0),
      max_server: Math.max(toInt(values.max_server, user.max_server), 0),
    };
    await db()
      .prepare(
        `UPDATE users SET
          coin = ?, cpu = ?, ram = ?, disk = ?, databases = ?, backup = ?,
          additional_port = ?, max_server = ?, updated_at = ?
         WHERE discord_id = ?`
      )
      .run(
        next.coin,
        next.cpu,
        next.ram,
        next.disk,
        next.databases,
        next.backup,
        next.additional_port,
        next.max_server,
        nowIso(),
        discordId
      );
    return await getUser(discordId);
  });
}

async function setUserBan(discordId, values) {
  return await transaction(db(), async () => {
    const user = await getUser(discordId);
    if (!user) return null;
    const banned = values.ban ? 1 : 0;
    await db()
      .prepare('UPDATE users SET ban = ?, ban_reason = ?, ban_expiry = ?, updated_at = ? WHERE discord_id = ?')
      .run(
        banned,
        banned ? String(values.ban_reason || '未提供') : '',
        banned ? String(values.ban_expiry || 'never') : '',
        nowIso(),
        discordId
      );
    if (banned) await deleteSessionsForUser(discordId);
    return await getUser(discordId);
  });
}

async function deleteUserAccount(discordId) {
  return await transaction(db(), async () => {
    const user = await getUser(discordId);
    if (!user) return false;
    await deleteSessionsForUser(discordId);
    const result = await db().prepare('DELETE FROM users WHERE discord_id = ?').run(discordId);
    return result.changes > 0;
  });
}

function isBanActive(user) {
  if (!user || user.ban !== 1) return false;
  if (!user.ban_expiry || user.ban_expiry === 'never') return true;
  return new Date(user.ban_expiry).getTime() > Date.now();
}

async function listEggs() {
  return await db().prepare('SELECT * FROM egg WHERE is_active = 1 ORDER BY egg_nests ASC, egg_name ASC, egg_id ASC').all();
}

async function listAdminEggs() {
  return await db()
    .prepare(
      `SELECT e.*,
        (SELECT COUNT(*) FROM server_records sr WHERE sr.egg_id = e.egg_id AND sr.status != 'deleted') AS server_count
       FROM egg e
       ORDER BY e.egg_nests ASC, e.egg_name ASC`
    )
    .all();
}

async function upsertEggFromPanel(eggItem) {
  const payload = {
    egg_id: toInt(eggItem.egg_id ?? eggItem.id),
    egg_name: String(eggItem.egg_name || eggItem.name || ''),
    egg_nests: String(eggItem.egg_nests || eggItem.nest_name || eggItem.nest || ''),
    egg_description: String(eggItem.egg_description || eggItem.description || ''),
    docker_images: typeof eggItem.docker_images === 'string' ? eggItem.docker_images : JSON.stringify(eggItem.docker_images || {}),
    startup_command: String(eggItem.startup_command || eggItem.startup || ''),
    environment: typeof eggItem.environment === 'string' ? eggItem.environment : JSON.stringify(eggItem.environment || {}),
    min_cpu: toInt(eggItem.min_cpu),
    min_ram: toInt(eggItem.min_ram),
    min_disk: toInt(eggItem.min_disk),
  };
  await db()
    .prepare(
      `INSERT INTO egg (
        egg_id, egg_name, egg_nests, egg_description, docker_images, startup_command,
        environment, min_cpu, min_ram, min_disk, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(egg_id) DO UPDATE SET
        egg_name = excluded.egg_name,
        egg_nests = excluded.egg_nests,
        egg_description = excluded.egg_description,
        docker_images = excluded.docker_images,
        startup_command = excluded.startup_command,
        environment = excluded.environment,
        updated_at = excluded.updated_at`
    )
    .run(
      payload.egg_id,
      payload.egg_name,
      payload.egg_nests,
      payload.egg_description,
      payload.docker_images,
      payload.startup_command,
      payload.environment,
      payload.min_cpu,
      payload.min_ram,
      payload.min_disk,
      nowIso()
    );
  return await db().prepare('SELECT * FROM egg WHERE egg_id = ?').get(payload.egg_id);
}

async function updateAdminEgg(eggId, values) {
  return await transaction(db(), async () => {
    const existing = await db().prepare('SELECT * FROM egg WHERE egg_id = ?').get(toInt(eggId));
    if (!existing) return null;
    await db()
      .prepare('UPDATE egg SET is_active = ?, min_cpu = ?, min_ram = ?, min_disk = ?, updated_at = ? WHERE egg_id = ?')
      .run(
        values.is_active ? 1 : 0,
        Math.max(toInt(values.min_cpu, existing.min_cpu), 0),
        Math.max(toInt(values.min_ram, existing.min_ram), 0),
        Math.max(toInt(values.min_disk, existing.min_disk), 0),
        nowIso(),
        existing.egg_id
      );
    return await db().prepare('SELECT * FROM egg WHERE egg_id = ?').get(existing.egg_id);
  });
}

async function deleteAdminEgg(eggId) {
  return await transaction(db(), async () => {
    const id = toInt(eggId);
    const usage = await db()
      .prepare("SELECT COUNT(*) AS count FROM server_records WHERE egg_id = ? AND status != 'deleted'")
      .get(id);
    if (toInt(usage?.count) > 0) {
      const error = new Error('EGG_IN_USE');
      error.statusCode = 409;
      throw error;
    }
    const result = await db().prepare('DELETE FROM egg WHERE egg_id = ?').run(id);
    return result.changes > 0;
  });
}

async function listNodes() {
  return await db().prepare('SELECT * FROM nodes WHERE is_active = 1 ORDER BY priority DESC, ptero_node_id ASC').all();
}

async function getEgg(eggId) {
  return await db().prepare('SELECT * FROM egg WHERE egg_id = ? AND is_active = 1').get(toInt(eggId));
}

async function getNode(nodeId) {
  return await db().prepare('SELECT * FROM nodes WHERE ptero_node_id = ? AND is_active = 1').get(toInt(nodeId));
}

async function listAdminNodes() {
  return await db()
    .prepare(
      `SELECT n.*,
        (SELECT COUNT(*) FROM server_records sr WHERE sr.node_id = n.ptero_node_id AND sr.status != 'deleted') AS server_count
       FROM nodes n
       ORDER BY n.priority DESC, n.ptero_node_id ASC`
    )
    .all();
}

async function upsertNodeFromPanel(node) {
  const payload = {
    ptero_node_id: toInt(node.ptero_node_id ?? node.id),
    name: String(node.name || ''),
    display_name: String(node.display_name || node.name || ''),
    description: String(node.description || ''),
    location: String(node.location ?? node.location_id ?? ''),
    fqdn: String(node.fqdn || ''),
    scheme: String(node.scheme || 'https') === 'http' ? 'http' : 'https',
    max_ram: toInt(node.max_ram ?? node.memory),
    max_disk: toInt(node.max_disk ?? node.disk),
  };
  await db()
    .prepare(
      `INSERT INTO nodes (
        ptero_node_id, name, display_name, description, location, fqdn, scheme, max_ram, max_disk, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(ptero_node_id) DO UPDATE SET
        name = excluded.name,
        display_name = CASE WHEN nodes.display_name = '' OR nodes.display_name = nodes.name THEN excluded.display_name ELSE nodes.display_name END,
        description = excluded.description,
        location = excluded.location,
        fqdn = excluded.fqdn,
        scheme = excluded.scheme,
        max_ram = excluded.max_ram,
        max_disk = excluded.max_disk,
        updated_at = excluded.updated_at`
    )
    .run(
      payload.ptero_node_id,
      payload.name,
      payload.display_name,
      payload.description,
      payload.location,
      payload.fqdn,
      payload.scheme,
      payload.max_ram,
      payload.max_disk,
      nowIso()
    );
  return await db().prepare('SELECT * FROM nodes WHERE ptero_node_id = ?').get(payload.ptero_node_id);
}

async function updateAdminNode(nodeId, values) {
  return await transaction(db(), async () => {
    const existing = await db().prepare('SELECT * FROM nodes WHERE ptero_node_id = ?').get(toInt(nodeId));
    if (!existing) return null;
    await db()
      .prepare('UPDATE nodes SET display_name = ?, is_active = ?, priority = ?, updated_at = ? WHERE ptero_node_id = ?')
      .run(
        String(values.display_name || existing.display_name || existing.name).trim(),
        values.is_active ? 1 : 0,
        toInt(values.priority),
        nowIso(),
        existing.ptero_node_id
      );
    return await db().prepare('SELECT * FROM nodes WHERE ptero_node_id = ?').get(existing.ptero_node_id);
  });
}

async function deleteAdminNode(nodeId) {
  return await transaction(db(), async () => {
    const id = toInt(nodeId);
    const usage = await db()
      .prepare("SELECT COUNT(*) AS count FROM server_records WHERE node_id = ? AND status != 'deleted'")
      .get(id);
    if (toInt(usage?.count) > 0) {
      const error = new Error('NODE_IN_USE');
      error.statusCode = 409;
      throw error;
    }
    const result = await db().prepare('DELETE FROM nodes WHERE ptero_node_id = ?').run(id);
    return result.changes > 0;
  });
}

async function listServersForUser(discordId) {
  return await db()
    .prepare(
      `SELECT sr.*, e.egg_name, e.egg_nests,
        COALESCE(NULLIF(n.display_name, ''), n.name) AS node_name
       FROM server_records sr
       LEFT JOIN egg e ON e.egg_id = sr.egg_id
       LEFT JOIN nodes n ON n.ptero_node_id = sr.node_id
       WHERE sr.discord_id = ? AND sr.status != 'deleted'
       ORDER BY sr.created_at DESC`
    )
    .all(discordId);
}

async function listAdminServers() {
  return await db()
    .prepare(
      `SELECT sr.*, e.egg_name, n.name AS node_name,
        u.discord_name AS owner_name, u.email AS owner_email, u.panel_id AS owner_panel_id,
        u.avatar_url AS owner_avatar_url
       FROM server_records sr
       LEFT JOIN egg e ON e.egg_id = sr.egg_id
       LEFT JOIN nodes n ON n.ptero_node_id = sr.node_id
       LEFT JOIN users u ON u.discord_id = sr.discord_id
       WHERE sr.status != 'deleted'
       ORDER BY sr.created_at DESC`
    )
    .all();
}

async function getServerForUser(discordId, serverId) {
  return await db()
    .prepare("SELECT * FROM server_records WHERE id = ? AND discord_id = ? AND status != 'deleted'")
    .get(toInt(serverId), discordId);
}

async function getServerByIdentityForUser(discordId, identity) {
  const value = String(identity || '').trim();
  if (!value) return null;
  const id = toInt(value, NaN);
  const params = [discordId, value, value, `${value}%`];
  let idClause = '';
  if (Number.isFinite(id)) {
    idClause = ' OR sr.id = ?';
    params.push(id);
  }
  return await db()
    .prepare(
      `SELECT sr.*, e.egg_name, e.egg_nests,
        COALESCE(NULLIF(n.display_name, ''), n.name) AS node_name
       FROM server_records sr
       LEFT JOIN egg e ON e.egg_id = sr.egg_id
       LEFT JOIN nodes n ON n.ptero_node_id = sr.node_id
       WHERE sr.discord_id = ? AND sr.status != 'deleted'
         AND (sr.identifier = ? OR sr.uuid = ? OR sr.uuid LIKE ?${idClause})
       LIMIT 1`
    )
    .get(...params);
}

async function getAdminServer(serverId) {
  return await db()
    .prepare("SELECT * FROM server_records WHERE id = ? AND status != 'deleted'")
    .get(toInt(serverId));
}

async function getActiveServerByPteroId(pteroServerId) {
  const id = toInt(pteroServerId, NaN);
  if (!Number.isFinite(id)) return null;
  return await db()
    .prepare("SELECT * FROM server_records WHERE ptero_server_id = ? AND status != 'deleted'")
    .get(id);
}

async function listActivePteroServerIds() {
  return new Set(
    (await db()
      .prepare("SELECT ptero_server_id FROM server_records WHERE ptero_server_id IS NOT NULL AND status != 'deleted'")
      .all())
      .map((row) => toInt(row.ptero_server_id))
      .filter((id) => id > 0)
  );
}

async function createServerRecord(record) {
  return await transaction(db(), async () => {
    const result = await db()
      .prepare(
        `INSERT INTO server_records (
          discord_id, ptero_server_id, uuid, identifier, name, egg_id, node_id,
          cpu, ram, disk, databases, backup, additional_port, status, suspended
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.discord_id,
        record.ptero_server_id || null,
        record.uuid || '',
        record.identifier || '',
        record.name,
        record.egg_id,
        record.node_id,
        toInt(record.cpu),
        toInt(record.ram),
        toInt(record.disk),
        toInt(record.databases),
        toInt(record.backup),
        toInt(record.additional_port),
        record.status || 'running',
        record.suspended ? 1 : 0
      );
    if (record.suspend_reason || record.suspend_expiry) {
      await db()
        .prepare('UPDATE server_records SET suspend_reason = ?, suspend_expiry = ?, updated_at = ? WHERE id = ?')
        .run(String(record.suspend_reason || '').trim(), String(record.suspend_expiry || '').trim(), nowIso(), result.lastInsertRowid);
    }
    return await db().prepare('SELECT * FROM server_records WHERE id = ?').get(result.lastInsertRowid);
  });
}

async function updateServerStatus(serverId, status, suspended = 0, suspendReason = '', suspendExpiry = '') {
  await db()
    .prepare('UPDATE server_records SET status = ?, suspended = ?, suspend_reason = ?, suspend_expiry = ?, updated_at = ? WHERE id = ?')
    .run(status, suspended ? 1 : 0, String(suspendReason || '').trim(), String(suspendExpiry || '').trim(), nowIso(), toInt(serverId));
}

async function updateServerName(serverId, name) {
  await db()
    .prepare('UPDATE server_records SET name = ?, updated_at = ? WHERE id = ?')
    .run(String(name || '').trim(), nowIso(), toInt(serverId));
  return await db().prepare('SELECT * FROM server_records WHERE id = ?').get(toInt(serverId));
}

async function updateServerEgg(serverId, eggId) {
  await db()
    .prepare('UPDATE server_records SET egg_id = ?, updated_at = ? WHERE id = ?')
    .run(toInt(eggId), nowIso(), toInt(serverId));
  return await db().prepare('SELECT * FROM server_records WHERE id = ?').get(toInt(serverId));
}

async function replaceServerPanelIdentity(serverId, record) {
  await db()
    .prepare(
      `UPDATE server_records
       SET ptero_server_id = ?, uuid = ?, identifier = ?, name = ?, egg_id = ?, node_id = ?,
           cpu = ?, ram = ?, disk = ?, databases = ?, backup = ?, additional_port = ?,
           status = ?, suspended = ?, suspend_reason = '', suspend_expiry = '', updated_at = ?
       WHERE id = ?`
    )
    .run(
      record.ptero_server_id || null,
      record.uuid || '',
      record.identifier || '',
      String(record.name || '').trim(),
      toInt(record.egg_id),
      toInt(record.node_id),
      toInt(record.cpu),
      toInt(record.ram),
      toInt(record.disk),
      toInt(record.databases),
      toInt(record.backup),
      toInt(record.additional_port),
      record.status || 'installing',
      record.suspended ? 1 : 0,
      nowIso(),
      toInt(serverId)
    );
  return await db().prepare('SELECT * FROM server_records WHERE id = ?').get(toInt(serverId));
}

async function updateServerResources(serverId, values) {
  await db()
    .prepare(
      `UPDATE server_records
       SET cpu = ?, ram = ?, disk = ?, databases = ?, backup = ?, additional_port = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      toInt(values.cpu),
      toInt(values.ram),
      toInt(values.disk),
      toInt(values.databases),
      toInt(values.backup),
      toInt(values.additional_port),
      nowIso(),
      toInt(serverId)
    );
  return await db().prepare('SELECT * FROM server_records WHERE id = ?').get(toInt(serverId));
}

async function deleteServerRecord(serverId) {
  return (await db()
    .prepare('DELETE FROM server_records WHERE id = ?')
    .run(toInt(serverId))).changes || 0;
}

async function pruneDeletedServerRecords() {
  return (await db().prepare("DELETE FROM server_records WHERE status = 'deleted'").run()).changes || 0;
}

async function markServerDeleted(serverId) {
  return await deleteServerRecord(serverId);
}

async function acceptPendingServer(serverId, status = 'running', suspended = 0) {
  await db()
    .prepare(
      `UPDATE server_records
       SET status = ?, suspended = ?, suspend_reason = '', suspend_expiry = '', updated_at = ?
       WHERE id = ? AND status = 'pending_claim'`
    )
    .run(status, suspended ? 1 : 0, nowIso(), toInt(serverId));
  return await db().prepare('SELECT * FROM server_records WHERE id = ?').get(toInt(serverId));
}

async function getResourceUsage(discordId) {
  const user = await getUser(discordId);
  const used =
    await db()
      .prepare(
        `SELECT
          COUNT(*) AS server_count,
          COALESCE(SUM(cpu), 0) AS cpu,
          COALESCE(SUM(ram), 0) AS ram,
          COALESCE(SUM(disk), 0) AS disk,
          COALESCE(SUM(databases), 0) AS databases,
          COALESCE(SUM(backup), 0) AS backup,
          COALESCE(SUM(additional_port), 0) AS additional_port
        FROM server_records
        WHERE discord_id = ? AND status NOT IN ('deleted', 'pending_claim')`
      )
      .get(discordId) || {};

  const total = {
    coin: toInt(user?.coin),
    cpu: toInt(user?.cpu),
    ram: toInt(user?.ram),
    disk: toInt(user?.disk),
    databases: toInt(user?.databases),
    backup: toInt(user?.backup),
    additional_port: toInt(user?.additional_port),
    max_server: toInt(user?.max_server),
  };

  const normalizedUsed = {
    server_count: toInt(used.server_count),
    cpu: toInt(used.cpu),
    ram: toInt(used.ram),
    disk: toInt(used.disk),
    databases: toInt(used.databases),
    backup: toInt(used.backup),
    additional_port: toInt(used.additional_port),
  };

  return {
    used: normalizedUsed,
    total,
    remaining: {
      cpu: Math.max(total.cpu - normalizedUsed.cpu, 0),
      ram: Math.max(total.ram - normalizedUsed.ram, 0),
      disk: Math.max(total.disk - normalizedUsed.disk, 0),
      databases: Math.max(total.databases - normalizedUsed.databases, 0),
      backup: Math.max(total.backup - normalizedUsed.backup, 0),
      additional_port: Math.max(total.additional_port - normalizedUsed.additional_port, 0),
      max_server: Math.max(total.max_server - normalizedUsed.server_count, 0),
    },
  };
}

async function logUserAction(discordId, operateType, detailed) {
  await db()
    .prepare('INSERT INTO user_log (discord_id, operate_type, detailed, operate_at) VALUES (?, ?, ?, ?)')
    .run(discordId, operateType, detailed, nowIso());
  await pruneLogs();
}

async function pruneLogs(retentionDays) {
  const days = toInt(retentionDays === undefined ? toInt((await getConfig())?.log_retention_days, 90) : retentionDays, 90);
  if (days <= 0) return 0;
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  return (await db().prepare('DELETE FROM user_log WHERE operate_at < ?').run(cutoff)).changes || 0;
}

async function pruneOrphanRedeemLogs() {
  return (await db()
    .prepare('DELETE FROM redeem_log WHERE redeem_code NOT IN (SELECT code FROM redeem_code)')
    .run()).changes || 0;
}

function logFilters(options = {}, { admin = false } = {}) {
  const where = [];
  const params = [];
  const search = String(options.q || '').trim();
  const type = String(options.type || '').trim();
  const user = String(options.user || '').trim();
  const from = String(options.from || '').trim();
  const until = String(options.until || '').trim();

  if (search) {
    where.push(admin
      ? '(l.operate_type LIKE ? OR l.detailed LIKE ? OR u.discord_name LIKE ? OR u.email LIKE ? OR l.discord_id LIKE ?)'
      : '(operate_type LIKE ? OR detailed LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(...(admin ? [like, like, like, like, like] : [like, like]));
  }
  if (type) {
    // A type also selects its suffixed variants (server_egg_update_failed) but
    // never a longer name that merely contains it (admin_server_delete).
    const column = admin ? 'l.operate_type' : 'operate_type';
    where.push(`(${column} = ? OR ${column} LIKE ? ESCAPE '!')`);
    params.push(type, `${type.replace(/[!%_]/g, '!$&')}!_%`);
  }
  if (admin && user) {
    where.push('(l.discord_id LIKE ? OR u.discord_name LIKE ? OR u.email LIKE ?)');
    const like = `%${user}%`;
    params.push(like, like, like);
  }
  if (from) {
    const date = new Date(from);
    if (!Number.isNaN(date.getTime())) {
      where.push(admin ? 'l.operate_at >= ?' : 'operate_at >= ?');
      params.push(date.toISOString());
    }
  }
  if (until) {
    const date = new Date(until);
    if (!Number.isNaN(date.getTime())) {
      where.push(admin ? 'l.operate_at <= ?' : 'operate_at <= ?');
      params.push(date.toISOString());
    }
  }

  return {
    sql: where.length ? ` AND ${where.join(' AND ')}` : '',
    params,
    limit: Math.min(Math.max(toInt(options.limit, admin ? 180 : 100), 1), admin ? 500 : 200),
  };
}

async function listUserLogs(discordId, options = {}) {
  const filters = logFilters(options);
  return await db()
    .prepare(
      `SELECT operate_type, detailed, operate_at
       FROM user_log
       WHERE discord_id = ? AND operate_type NOT LIKE 'admin_%'${filters.sql}
       ORDER BY operate_at DESC
       LIMIT ?`
    )
    .all(discordId, ...filters.params, filters.limit);
}

// Admin lists are searched, filtered and paged in SQL so every record is
// reachable, not only the newest ones the page happened to load.
function likeContains(text) {
  return `%${String(text).toLowerCase().replace(/[!%_]/g, (match) => `!${match}`)}%`;
}

async function adminPage(options, countSql, rowsSql, params) {
  const size = Math.min(Math.max(toInt(options.size, 10), 1), 100);
  const total = Number((await db().prepare(countSql).get(...params)).total || 0);
  const page = Math.min(Math.max(toInt(options.page, 1), 1), Math.max(1, Math.ceil(total / size)));
  // Both numbers are clamped integers. Inlining them avoids MySQL rejecting
  // LIMIT placeholders that mysql2 sends as DOUBLE.
  const items = await db().prepare(`${rowsSql} LIMIT ${size} OFFSET ${(page - 1) * size}`).all(...params);
  return { items, total, page, size };
}

async function listAdminUserPage(options = {}, now = nowIso()) {
  const where = [];
  const params = [];
  const query = String(options.q || '').trim();
  if (query) {
    const like = likeContains(query);
    where.push("(LOWER(discord_name) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!' OR discord_id LIKE ? ESCAPE '!' OR CAST(panel_id AS CHAR) LIKE ? ESCAPE '!')");
    params.push(like, like, like, like);
  }
  // Mirrors isBanActive and accountState in services/loginRules.js: a ban without an expiry, or one that ends later, is active.
  const banned = "(ban = 1 AND (ban_expiry IN ('', 'never') OR ban_expiry > ?))";
  if (options.status === 'banned') { where.push(banned); params.push(now); }
  if (options.status === 'incomplete') { where.push(`NOT ${banned} AND (in_dc_server <> 1 OR agree_terms <> 1)`); params.push(now); }
  if (options.status === 'normal') { where.push(`NOT ${banned} AND in_dc_server = 1 AND agree_terms = 1`); params.push(now); }
  for (const [name, column] of [['role', 'admin'], ['guild', 'in_dc_server'], ['terms', 'agree_terms']]) {
    if (options[name] === 'yes') where.push(`${column} = 1`);
    if (options[name] === 'no') where.push(`${column} <> 1`);
  }
  const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const order = { name: 'LOWER(discord_name) ASC, ', coins: 'coin DESC, ' }[options.order] || '';
  return await adminPage(options, `SELECT COUNT(*) AS total FROM users${filter}`,
    `SELECT discord_id, discord_name, email, avatar_url, panel_id, admin, in_dc_server, agree_terms,
        ban, ban_reason, ban_expiry, coin, created_at, updated_at
       FROM users${filter}
       ORDER BY ${order}created_at DESC, discord_id ASC`, params);
}

async function createRedeemCode(values) {
  const code = String(values.code || '').trim().toUpperCase();
  if (!code) {
    const error = new Error('REDEEM_CODE_REQUIRED');
    error.statusCode = 400;
    throw error;
  }

  const payload = {
    code,
    max_uses: Math.max(toInt(values.max_uses, 1), 0),
    type: values.type === 'reusable' ? 'reusable' : 'single',
    valid_from: values.valid_from || null,
    valid_until: values.valid_until || null,
    prize_coin: Math.max(toInt(values.prize_coin), 0),
    prize_cpu: Math.max(toInt(values.prize_cpu), 0),
    prize_ram: Math.max(toInt(values.prize_ram), 0),
    prize_disk: Math.max(toInt(values.prize_disk), 0),
    prize_databases: Math.max(toInt(values.prize_databases), 0),
    prize_backup: Math.max(toInt(values.prize_backup), 0),
    prize_port: Math.max(toInt(values.prize_port), 0),
    prize_server: Math.max(toInt(values.prize_server), 0),
    is_active: values.is_active === false ? 0 : 1,
  };

  try {
    await db()
      .prepare(
        `INSERT INTO redeem_code (
          code, max_uses, used_count, type, valid_from, valid_until,
          prize_coin, prize_cpu, prize_ram, prize_disk, prize_databases,
          prize_backup, prize_port, prize_server, created_at, is_active
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        payload.code,
        payload.max_uses,
        payload.type,
        payload.valid_from,
        payload.valid_until,
        payload.prize_coin,
        payload.prize_cpu,
        payload.prize_ram,
        payload.prize_disk,
        payload.prize_databases,
        payload.prize_backup,
        payload.prize_port,
        payload.prize_server,
        nowIso(),
        payload.is_active
      );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY' || String(error.message || '').includes('UNIQUE')) {
      error.statusCode = 409;
      error.message = '這個兌換代碼已存在。';
    }
    throw error;
  }
  return await db().prepare('SELECT * FROM redeem_code WHERE code = ?').get(payload.code);
}

async function setRedeemCodeActive(code, active) {
  const normalized = String(code || '').trim().toUpperCase();
  const result = await db().prepare('UPDATE redeem_code SET is_active = ? WHERE code = ?').run(active ? 1 : 0, normalized);
  if (!result.changes) return null;
  return await db().prepare('SELECT * FROM redeem_code WHERE code = ?').get(normalized) || null;
}

/** 更新兌換碼的類型、上限、期間與獎勵；代碼、已兌換次數與啟用狀態不變。找不到時回傳 null。 */
async function updateRedeemCode(code, values) {
  const normalized = String(code || '').trim().toUpperCase();
  const type = values.type === 'reusable' ? 'reusable' : 'single';
  const maxUses = type === 'reusable' ? Math.max(toInt(values.max_uses, 1), 0) : 1;
  return await transaction(db(), async () => {
    const existing = await db().prepare('SELECT used_count FROM redeem_code WHERE code = ?').get(normalized);
    if (existing && maxUses > 0 && maxUses < toInt(existing.used_count)) {
      const error = new Error('REDEEM_CODE_LIMIT_BELOW_USED');
      error.statusCode = 400;
      throw error;
    }
    if (existing) {
      await db()
        .prepare(
          `UPDATE redeem_code SET
            max_uses = ?, type = ?, valid_from = ?, valid_until = ?,
            prize_coin = ?, prize_cpu = ?, prize_ram = ?, prize_disk = ?,
            prize_databases = ?, prize_backup = ?, prize_port = ?, prize_server = ?
           WHERE code = ?`
        )
        .run(
          maxUses,
          type,
          values.valid_from || null,
          values.valid_until || null,
          ...['coin', 'cpu', 'ram', 'disk', 'databases', 'backup', 'port', 'server'].map((name) => Math.max(toInt(values[`prize_${name}`]), 0)),
          normalized
        );
    }
    return existing ? await db().prepare('SELECT * FROM redeem_code WHERE code = ?').get(normalized) : null;
  });
}

async function deleteRedeemCode(code) {
  const normalized = String(code || '').trim().toUpperCase();
  return await transaction(db(), async () => {
    const result = await db().prepare('DELETE FROM redeem_code WHERE code = ?').run(normalized);
    if (result.changes > 0) {
      await db().prepare('DELETE FROM redeem_log WHERE redeem_code = ?').run(normalized);
    }
    return result.changes > 0;
  });
}

async function listAdminRedeemCodePage(options = {}, now = nowIso()) {
  const where = [];
  const params = [];
  const query = String(options.q || '').trim();
  if (query) {
    where.push("LOWER(code) LIKE ? ESCAPE '!'");
    params.push(likeContains(query));
  }
  if (['single', 'reusable'].includes(options.type)) {
    where.push('type = ?');
    params.push(options.type);
  }
  // The same order of checks as the status badge: disabled, not started,
  // ended, used up, otherwise active.
  const pending = "(valid_from IS NOT NULL AND valid_from <> '' AND valid_from > ?)";
  const expired = "(valid_until IS NOT NULL AND valid_until <> '' AND valid_until < ?)";
  const exhausted = '(max_uses > 0 AND used_count >= max_uses)';
  const statuses = {
    inactive: ['is_active <> 1', []],
    pending: [`is_active = 1 AND ${pending}`, [now]],
    expired: [`is_active = 1 AND NOT ${pending} AND ${expired}`, [now, now]],
    exhausted: [`is_active = 1 AND NOT ${pending} AND NOT ${expired} AND ${exhausted}`, [now, now]],
    good: [`is_active = 1 AND NOT ${pending} AND NOT ${expired} AND NOT ${exhausted}`, [now, now]],
  };
  if (statuses[options.status]) {
    where.push(statuses[options.status][0]);
    params.push(...statuses[options.status][1]);
  }
  const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  return await adminPage(options, `SELECT COUNT(*) AS total FROM redeem_code${filter}`,
    `SELECT * FROM redeem_code${filter} ORDER BY created_at DESC, code ASC`, params);
}

async function listAdminLogs(options = {}) {
  const filters = logFilters(options, { admin: true });
  return await db()
    .prepare(
      `SELECT l.*, u.discord_name, u.email, u.panel_id
       FROM user_log l
       LEFT JOIN users u ON u.discord_id = l.discord_id
       WHERE 1 = 1${filters.sql}
       ORDER BY l.operate_at DESC
       LIMIT ?`
    )
    .all(...filters.params, filters.limit);
}

async function redeemCodeForUser(discordId, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    const error = new Error('REDEEM_CODE_REQUIRED');
    error.statusCode = 400;
    throw error;
  }

  return await transaction(db(), async () => {
    const item = await db().prepare('SELECT * FROM redeem_code WHERE code = ? AND is_active = 1').get(code);
    if (!item) {
      const error = new Error('REDEEM_CODE_NOT_FOUND');
      error.statusCode = 404;
      throw error;
    }

    const now = Date.now();
    if (item.valid_from && new Date(item.valid_from).getTime() > now) {
      const error = new Error('REDEEM_CODE_NOT_STARTED');
      error.statusCode = 400;
      throw error;
    }
    if (item.valid_until && new Date(item.valid_until).getTime() < now) {
      const error = new Error('REDEEM_CODE_EXPIRED');
      error.statusCode = 400;
      throw error;
    }

    const alreadyUsed = await db()
      .prepare('SELECT id FROM redeem_log WHERE discord_id = ? AND redeem_code = ?')
      .get(discordId, code);
    if (alreadyUsed) {
      const error = new Error('REDEEM_CODE_ALREADY_USED');
      error.statusCode = 409;
      throw error;
    }

    if (item.type === 'single' && item.used_count >= 1) {
      const error = new Error('REDEEM_CODE_ALREADY_USED');
      error.statusCode = 409;
      throw error;
    }
    if (item.max_uses > 0 && item.used_count >= item.max_uses) {
      const error = new Error('REDEEM_CODE_EXHAUSTED');
      error.statusCode = 409;
      throw error;
    }

    await db().prepare('INSERT INTO redeem_log (discord_id, redeem_code, redeem_at) VALUES (?, ?, ?)').run(discordId, code, nowIso());
    await db().prepare('UPDATE redeem_code SET used_count = used_count + 1 WHERE code = ?').run(code);
    await db()
      .prepare(
        `UPDATE users SET
          coin = coin + ?,
          cpu = cpu + ?,
          ram = ram + ?,
          disk = disk + ?,
          databases = databases + ?,
          backup = backup + ?,
          additional_port = additional_port + ?,
          max_server = max_server + ?,
          updated_at = ?
         WHERE discord_id = ?`
      )
      .run(
        toInt(item.prize_coin),
        toInt(item.prize_cpu),
        toInt(item.prize_ram),
        toInt(item.prize_disk),
        toInt(item.prize_databases),
        toInt(item.prize_backup),
        toInt(item.prize_port),
        toInt(item.prize_server),
        nowIso(),
        discordId
      );
    await logUserAction(discordId, 'redeem', `使用兌換碼 ${code}`);
    return {
      code,
      prizes: {
        coin: toInt(item.prize_coin),
        cpu: toInt(item.prize_cpu),
        ram: toInt(item.prize_ram),
        disk: toInt(item.prize_disk),
        databases: toInt(item.prize_databases),
        backup: toInt(item.prize_backup),
        additional_port: toInt(item.prize_port),
        max_server: toInt(item.prize_server),
      },
    };
  });
}

const RESOURCE_COLUMNS = new Set([
  'cpu',
  'ram',
  'disk',
  'databases',
  'backup',
  'additional_port',
  'max_server',
]);

async function upgradeResource(discordId, column, amount, price) {
  if (!RESOURCE_COLUMNS.has(column)) {
    const error = new Error('RESOURCE_UNSUPPORTED');
    error.statusCode = 400;
    throw error;
  }
  return await transaction(db(), async () => {
    const user = await getUser(discordId, true);
    if (!user || user.coin < price) {
      const error = new Error('NOT_ENOUGH_COINS');
      error.statusCode = 409;
      throw error;
    }
    await db()
      .prepare(`UPDATE users SET coin = coin - ?, ${column} = ${column} + ?, updated_at = ? WHERE discord_id = ?`)
      .run(price, amount, nowIso(), discordId);
    await logUserAction(discordId, 'resource_upgrade', `花費 ${price} 代幣擴充 ${column} +${amount}`);
    return await getUser(discordId);
  });
}

async function upgradeResources(discordId, changes, price) {
  const entries = Object.entries(changes || {})
    .map(([column, amount]) => [column, toInt(amount)])
    .filter(([, amount]) => amount > 0);
  if (!entries.length) {
    const error = new Error('RESOURCES_NOTHING_SELECTED');
    error.statusCode = 400;
    throw error;
  }
  for (const [column] of entries) {
    if (!RESOURCE_COLUMNS.has(column)) {
      const error = new Error('RESOURCE_UNSUPPORTED');
      error.statusCode = 400;
      throw error;
    }
  }

  return await transaction(db(), async () => {
    const user = await getUser(discordId, true);
    if (!user || user.coin < price) {
      const error = new Error('NOT_ENOUGH_COINS');
      error.statusCode = 409;
      throw error;
    }
    const assignments = entries.map(([column]) => `${column} = ${column} + ?`).join(', ');
    const values = entries.map(([, amount]) => amount);
    await db()
      .prepare(`UPDATE users SET coin = coin - ?, ${assignments}, updated_at = ? WHERE discord_id = ?`)
      .run(price, ...values, nowIso(), discordId);
    const detail = entries.map(([column, amount]) => `${column} +${amount}`).join('、');
    await logUserAction(discordId, 'resource_upgrade', `花費 ${price} 代幣擴充 ${detail}`);
    return await getUser(discordId);
  });
}

async function chargeUserCoins(discordId, price) {
  const amount = Math.max(toInt(price), 0);
  if (!amount) return await getUser(discordId);
  return await transaction(db(), async () => {
    const user = await getUser(discordId, true);
    if (!user || toInt(user.coin) < amount) {
      const error = new Error('NOT_ENOUGH_COINS');
      error.statusCode = 409;
      throw error;
    }
    await db()
      .prepare('UPDATE users SET coin = coin - ?, updated_at = ? WHERE discord_id = ?')
      .run(amount, nowIso(), discordId);
    return await getUser(discordId);
  });
}

async function refundUserCoins(discordId, price) {
  const amount = Math.max(toInt(price), 0);
  if (!amount) return await getUser(discordId);
  await db()
    .prepare('UPDATE users SET coin = coin + ?, updated_at = ? WHERE discord_id = ?')
    .run(amount, nowIso(), discordId);
  return await getUser(discordId);
}

async function adjustUserCoins(discordId, amount, reason = 'Dash API') {
  const delta = amount;
  if (!Number.isSafeInteger(delta) || delta === 0) {
    const error = new Error('COIN_AMOUNT_REQUIRED');
    error.statusCode = 400;
    throw error;
  }
  return await transaction(db(), async () => {
    const user = await getUser(discordId, true);
    if (!user) {
      const error = new Error('USER_NOT_FOUND');
      error.statusCode = 404;
      throw error;
    }
    const nextCoin = toInt(user.coin) + delta;
    if (!Number.isSafeInteger(nextCoin)) {
      throw Object.assign(new Error('COIN_BALANCE_TOO_LARGE'), { statusCode: 409 });
    }
    if (nextCoin < 0) {
      const error = new Error('NOT_ENOUGH_COINS');
      error.statusCode = 409;
      throw error;
    }
    await db()
      .prepare('UPDATE users SET coin = ?, updated_at = ? WHERE discord_id = ?')
      .run(nextCoin, nowIso(), discordId);
    const signedAmount = delta > 0 ? `+${delta}` : String(delta);
    await logUserAction(discordId, 'api_coin_adjust', `API 調整代幣 ${signedAmount}：${String(reason || 'Dash API').slice(0, 180)}`);
    return await getUser(discordId);
  });
}

async function dashboardStats() {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayDate = todayStart.toISOString().slice(0, 10);
  return {
    users: toInt((await db().prepare('SELECT COUNT(*) AS count FROM users').get()).count),
    usersToday: toInt((await db().prepare('SELECT COUNT(*) AS count FROM users WHERE created_at >= ?').get(todayDate)).count),
    servers: toInt((await db().prepare("SELECT COUNT(*) AS count FROM server_records WHERE status != 'deleted'").get()).count),
    serversToday: toInt(
      (await db()
        .prepare("SELECT COUNT(*) AS count FROM server_records WHERE status != 'deleted' AND created_at >= ?")
        .get(todayDate)).count
    ),
    activeRedeemCodes: toInt((await db().prepare('SELECT COUNT(*) AS count FROM redeem_code WHERE is_active = 1').get()).count),
    logs: toInt((await db().prepare('SELECT COUNT(*) AS count FROM user_log').get()).count),
    activeNodes: toInt((await db().prepare('SELECT COUNT(*) AS count FROM nodes WHERE is_active = 1').get()).count),
    activeEggs: toInt((await db().prepare('SELECT COUNT(*) AS count FROM egg WHERE is_active = 1').get()).count),
  };
}

module.exports = {
  atomic,
  close,
  acceptPendingServer,
  adjustUserCoins,
  attachSessionUser,
  chargeUserCoins,
  clearSessionUser,
  createRedeemCode,
  createServerRecord,
  createSession,
  dashboardStats,
  deleteRedeemCode,
  deleteServerRecord,
  deleteSessionByTokenHash,
  deleteAdminEgg,
  deleteAdminNode,
  deleteSessionsForUser,
  deleteUserAccount,
  deletePanelCredentials,
  findSessionByTokenHash,
  getActiveServerByPteroId,
  getAdminUserByIdentity,
  getAdminServer,
  getConfig,
  getLoginRules,
  getPanelCredentials,
  getEgg,
  getNode,
  getResourceUsage,
  getResourcePrices,
  getServerForUser,
  getServerByIdentityForUser,
  getUser,
  getUserByDiscordName,
  getUserByPanelId,
  init,
  isBanActive,
  listAdminEggs,
  listAdministrators,
  listAdminLogs,
  listAdminNodes,
  listAdminRedeemCodePage,
  listAdminServers,
  listAdminUserPage,
  listActivePteroServerIds,
  listEggs,
  listNodes,
  listServersForUser,
  listUserLogs,
  logUserAction,
  markServerDeleted,
  pruneDeletedServerRecords,
  pruneExpiredSessions,
  pruneLogs,
  pruneOrphanRedeemLogs,
  redeemCodeForUser,
  refundUserCoins,
  saveLoginRules,
  setRedeemCodeActive,
  setUserBan,
  setSessionOAuthState,
  savePanelCredentials,
  touchSession,
  replaceServerPanelIdentity,
  rotateSession,
  updateServerStatus,
  updateServerName,
  updateServerEgg,
  updateServerResources,
  updateAdminEgg,
  updateAdminNode,
  updateConfig,
  updateRedeemCode,
  updateResourcePrices,
  updateUserAdmin,
  updateUserLanguage,
  updateUserPanelId,
  updateUserPanelAccount,
  updateUserResources,
  upsertEggFromPanel,
  upsertNodeFromPanel,
  upgradeResource,
  upgradeResources,
  upsertUserFromDiscord,
};
