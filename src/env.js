const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (Object.prototype.hasOwnProperty.call(process.env, key)) continue;
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function number(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function cleanUrl(value) {
  return String(value || '').replace(/\/+$/, '');
}

loadDotEnv(path.resolve(process.cwd(), '.env'));

const configuredPort = number(process.env.PORT, 3000);
const port = configuredPort > 0 ? configuredPort : 3000;
const generatedSecret = crypto.randomBytes(32).toString('hex');
const panelProvider = String(process.env.PANEL_PROVIDER || 'pterodactyl').trim().toLowerCase();
if (!['pterodactyl', 'pelican'].includes(panelProvider)) {
  throw new Error('PANEL_PROVIDER must be pterodactyl or pelican.');
}

// Read old installations as one selected group until the setup wizard converts .env.
// An explicitly present common key (even empty) selects the new schema, so a partial
// new configuration cannot silently borrow another installation's legacy key.
const legacyPanels = {
  pterodactyl: {
    panelUrl: process.env.PTERODACTYL_PANEL_URL || process.env.PANEL_URL || '',
    apiKey: process.env.PTERODACTYL_APPLICATION_API_KEY || '',
    defaultLocationId: process.env.PTERODACTYL_DEFAULT_LOCATION_ID,
    startOnCompletion: process.env.PTERODACTYL_SERVER_START_ON_COMPLETION,
  },
  pelican: {
    panelUrl: process.env.PELICAN_PANEL_URL || '',
    apiKey: process.env.PELICAN_APPLICATION_API_KEY || '',
    startOnCompletion: process.env.PELICAN_SERVER_START_ON_COMPLETION,
  },
};
const legacyPanel = legacyPanels[panelProvider];
const commonPanelSettings = Object.hasOwn(process.env, 'PANEL_APPLICATION_API_KEY');
const activePanel = {
  panelUrl: cleanUrl(commonPanelSettings ? process.env.PANEL_URL : legacyPanel.panelUrl),
  apiKey: (commonPanelSettings ? process.env.PANEL_APPLICATION_API_KEY : legacyPanel.apiKey) || '',
  startOnCompletion: bool(commonPanelSettings ? process.env.PANEL_SERVER_START_ON_COMPLETION : legacyPanel.startOnCompletion, true),
  ...(panelProvider === 'pterodactyl' ? {
    defaultLocationId: number(commonPanelSettings ? process.env.PANEL_DEFAULT_LOCATION_ID : legacyPanel.defaultLocationId, 1),
  } : {}),
};

const env = {
  panelProvider,
  nodeEnv: process.env.NODE_ENV || 'development',
  port,
  appUrl: cleanUrl(process.env.APP_URL || `http://localhost:${port}`),
  sessionSecret: process.env.SESSION_SECRET || generatedSecret,
  allowDevLogin: bool(process.env.ALLOW_DEV_LOGIN, true),
  databasePath: path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/dash.sqlite'),
  links: {
    official: process.env.OFFICIAL_SITE_URL || '#',
    panel: activePanel.panelUrl || '#',
    discord: process.env.DISCORD_INVITE_URL || '#',
    docs: process.env.DOCS_URL || '#',
    terms: process.env.TERMS_URL || '#',
    privacy: process.env.PRIVACY_URL || '#',
    discordTermsChannel: process.env.DISCORD_TERMS_CHANNEL_URL || '#',
  },
  discord: {
    clientId: process.env.DISCORD_CLIENT_ID || '',
    clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
    redirectUri:
      process.env.DISCORD_REDIRECT_URI ||
      `${cleanUrl(process.env.APP_URL || `http://localhost:${port}`)}/auth/discord/callback`,
    guildId: process.env.DISCORD_GUILD_ID || '',
    termsRoleId: process.env.DISCORD_TERMS_ROLE_ID || '',
    botToken: process.env.DISCORD_BOT_TOKEN || '',
  },
  api: {
    enabled: bool(process.env.DASH_API_ENABLED, true),
    defaultRateLimit: Math.min(Math.max(Math.trunc(number(process.env.DASH_API_RATE_LIMIT, 60)), 1), 6000),
    maxCoinAdjustment: Math.min(Math.max(Math.trunc(number(process.env.DASH_API_MAX_COIN_ADJUSTMENT, 10000)), 1), 1000000000),
    corsOrigins: String(process.env.DASH_API_CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean),
  },
  activePanel,
  branding: {
    name: process.env.DASH_NAME || 'SpeedCloud',
    defaultLanguage: process.env.DASH_DEFAULT_LANGUAGE || 'zh-TW',
    lightHexColor: process.env.DASH_LIGHT_HEX || '#eef7f8',
    darkHexColor: process.env.DASH_DARK_HEX || '#071316',
    defaultCoin: number(process.env.DASH_DEFAULT_COIN, 100),
    defaultCpu: number(process.env.DASH_DEFAULT_CPU, 100),
    defaultRam: number(process.env.DASH_DEFAULT_RAM, 1024),
    defaultDisk: number(process.env.DASH_DEFAULT_DISK, 4096),
    defaultDatabases: number(process.env.DASH_DEFAULT_DATABASES, 1),
    defaultBackup: number(process.env.DASH_DEFAULT_BACKUP, 1),
    defaultAdditionalPort: number(process.env.DASH_DEFAULT_ADDITIONAL_PORT, 0),
    defaultMaxServer: number(process.env.DASH_DEFAULT_MAX_SERVER, 1),
  },
};

env.isProduction = env.nodeEnv === 'production';

module.exports = env;
