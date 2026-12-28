const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { parseEnv } = require('./envFile');
const { databaseConfig } = require('./database/config');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const values = parseEnv(fs.readFileSync(filePath, 'utf8'));
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(process.env, key)) process.env[key] = value;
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

// Installs made from an older .env.example still carry its made-up links. They lead nowhere,
// so they count as not set.
function siteLink(value) {
  const url = String(value || '').trim();
  const example = /^https?:\/\/(?:(?:discord\.gg\/example|(?:\w+\.)?discord(?:app)?\.com\/(?:invite\/example|channels\/0+\/0+))\/?$|(?:docs\.)?example\.com(?:[/?#]|$))/i;
  return url && !example.test(url) ? url : '#';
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
    // Undefined means nobody chose one yet, which the panel wizard must not mistake for a saved choice.
    defaultLocationId: number(commonPanelSettings ? process.env.PANEL_DEFAULT_LOCATION_ID : legacyPanel.defaultLocationId, undefined),
  } : {}),
};

const env = {
  panelProvider,
  nodeEnv: process.env.NODE_ENV || 'development',
  port,
  // Empty listens on every interface, as Dash always did. New sites get 127.0.0.1 from .env.example.
  listenHost: String(process.env.LISTEN_HOST || '').trim(),
  appUrl: cleanUrl(process.env.APP_URL || `http://localhost:${port}`),
  sessionSecret: process.env.SESSION_SECRET || generatedSecret,
  allowDevLogin: bool(process.env.ALLOW_DEV_LOGIN, false),
  database: databaseConfig(process.env),
  links: {
    official: siteLink(process.env.OFFICIAL_SITE_URL),
    panel: activePanel.panelUrl || '#',
    discord: siteLink(process.env.DISCORD_INVITE_URL),
    docs: siteLink(process.env.DOCS_URL),
    terms: siteLink(process.env.TERMS_URL),
    privacy: siteLink(process.env.PRIVACY_URL),
    discordTermsChannel: siteLink(process.env.DISCORD_TERMS_CHANNEL_URL),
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
    // Sign-in rules as written; services/loginRules.js reads them. Empty means automatic.
    requireGuild: process.env.DISCORD_REQUIRE_GUILD || '',
    autoJoin: process.env.DISCORD_AUTO_JOIN || '',
    requireRole: process.env.DISCORD_REQUIRE_ROLE || '',
  },
  api: {
    enabled: bool(process.env.DASH_API_ENABLED, true),
    defaultRateLimit: Math.min(Math.max(Math.trunc(number(process.env.DASH_API_RATE_LIMIT, 60)), 1), 6000),
    maxCoinAdjustment: Math.min(Math.max(Math.trunc(number(process.env.DASH_API_MAX_COIN_ADJUSTMENT, 10000)), 1), 1000000000),
    corsOrigins: String(process.env.DASH_API_CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean),
  },
  activePanel,
  // One-click updates. The release source is fixed here and in code, never in the admin UI.
  update: {
    mode: String(process.env.DASH_UPDATE_MODE || 'install').trim().toLowerCase(),
    repository: String(process.env.DASH_UPDATE_REPOSITORY || '').trim(),
    token: String(process.env.DASH_UPDATE_GITHUB_TOKEN || '').trim(),
    publicKeys: String(process.env.DASH_UPDATE_PUBLIC_KEYS || '').split(',').map((key) => key.trim()).filter(Boolean),
    requireSignature: process.env.DASH_UPDATE_REQUIRE_SIGNATURE === undefined || process.env.DASH_UPDATE_REQUIRE_SIGNATURE === ''
      ? undefined : bool(process.env.DASH_UPDATE_REQUIRE_SIGNATURE),
    restart: String(process.env.DASH_UPDATE_RESTART || '').trim().toLowerCase(),
  },
  branding: {
    name: process.env.DASH_NAME || 'SCResDash',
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
