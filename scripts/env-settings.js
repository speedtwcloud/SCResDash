const { isIP } = require('node:net');
const { REPOSITORY } = require('../src/services/update/github');
const { publicKeyFromText } = require('../src/services/update/signature');
const trust = require('../src/services/update/trust.json');

function choice(...choices) {
  return (value) => {
    const answer = value.toLowerCase();
    if (!choices.includes(answer)) throw new Error(`Choose ${choices.join(' or ')}.`);
    return answer;
  };
}

function yesNo(value) {
  const answer = value.toLowerCase();
  if (['y', 'yes', 'true', 'on', '1'].includes(answer)) return 'true';
  if (['n', 'no', 'false', 'off', '0'].includes(answer)) return 'false';
  throw new Error('Enter yes or no.');
}

function integer(min, max = Number.MAX_SAFE_INTEGER) {
  return (value) => {
    const number = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < min || number > max) {
      throw new Error(max === Number.MAX_SAFE_INTEGER ? `Enter a whole number of at least ${min}.` : `Enter a whole number from ${min} to ${max}.`);
    }
    return String(number);
  };
}

function httpUrl(value) {
  let url;
  try { url = new URL(value); } catch { /* Handled below. */ }
  if (!url || !/^https?:\/\//i.test(value) || url.username || url.password) {
    throw new Error('Enter an HTTP(S) URL without credentials.');
  }
  return url;
}

function origin(value) {
  const url = httpUrl(value);
  if (url.pathname !== '/' || url.search || url.hash || url.hostname.includes('*')) {
    throw new Error('Enter an HTTP(S) origin without a path, query, fragment or wildcard.');
  }
  return url.origin;
}

function listenHost(value) {
  if (!isIP(value) && value.toLowerCase() !== 'localhost') throw new Error('Enter an IP address such as 127.0.0.1 or 0.0.0.0.');
  return value.toLowerCase();
}

function link(value) {
  if (value !== '#') httpUrl(value);
  return value;
}

function discordId(value) {
  if (!/^\d+$/.test(value)) throw new Error('Enter a numeric Discord ID.');
  return value;
}

function hexColor(value) {
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error('Enter a hex color such as #eef7f8.');
  return value;
}

function field(key, label, options = {}) {
  return { key, label, ...options };
}

const signInRule = { validate: yesNo, clear: true, fallback: () => 'automatic' };

function appUrl(values) {
  return (values.APP_URL || `http://localhost:${values.PORT || 3000}`).replace(/\/+$/, '');
}

const categories = {
  app: {
    title: 'Website and server',
    fields: [
      field('NODE_ENV', 'Runtime mode (development/production)', { validate: choice('development', 'production') }),
      field('PORT', 'HTTP port', { validate: integer(1, 65535) }),
      field('LISTEN_HOST', 'Listen address (127.0.0.1 unless the web server is in a container or on another computer)', {
        validate: listenHost, clear: true, fallback: () => 'every interface',
      }),
      field('APP_URL', 'Public Dash URL', { validate: origin, clear: true, fallback: appUrl }),
      field('ALLOW_DEV_LOGIN', 'Enable development login? [y/n]', { validate: yesNo }),
      field('SESSION_SECRET', 'Session signing secret (- to generate)', { secret: true }),
    ],
  },
  discord: {
    title: 'Discord OAuth and bot',
    note: 'The last three answers decide who may sign in. Automatic requires membership, joins people and checks the role once their IDs and the bot token are set. Without required membership any Discord account can sign in and claim the default resources.',
    fields: [
      field('DISCORD_CLIENT_ID', 'OAuth client ID', { validate: discordId, clear: true }),
      field('DISCORD_CLIENT_SECRET', 'OAuth client secret', { secret: true, clear: true }),
      field('DISCORD_REDIRECT_URI', 'OAuth redirect URI', {
        validate: (value) => { httpUrl(value); return value; },
        clear: true,
        fallback: (values) => `${appUrl(values)}/auth/discord/callback`,
      }),
      field('DISCORD_GUILD_ID', 'Discord server ID', { validate: discordId, clear: true }),
      field('DISCORD_TERMS_ROLE_ID', 'Terms role ID', { validate: discordId, clear: true }),
      field('DISCORD_BOT_TOKEN', 'Bot token', { secret: true, clear: true }),
      field('DISCORD_REQUIRE_GUILD', 'Require server membership? [y/n, - for automatic]', signInRule),
      field('DISCORD_AUTO_JOIN', 'Add people to the server when they sign in? [y/n, - for automatic]', signInRule),
      field('DISCORD_REQUIRE_ROLE', 'Require the terms role? [y/n, - for automatic]', signInRule),
    ],
  },
  links: {
    title: 'Website links',
    fields: [
      field('OFFICIAL_SITE_URL', 'Official website'),
      field('DISCORD_INVITE_URL', 'Discord invite'),
      field('DOCS_URL', 'Documentation'),
      field('TERMS_URL', 'Terms of service'),
      field('PRIVACY_URL', 'Privacy policy'),
      field('DISCORD_TERMS_CHANNEL_URL', 'Discord terms channel'),
    ].map((item) => ({ ...item, validate: link, clear: true })),
  },
  api: {
    title: 'Dash API',
    fields: [
      field('DASH_API_ENABLED', 'Enable API? [y/n]', { validate: yesNo }),
      field('DASH_API_RATE_LIMIT', 'Default requests per minute for new keys', { validate: integer(1, 6000) }),
      field('DASH_API_MAX_COIN_ADJUSTMENT', 'Max absolute coin adjustment per call', { validate: integer(1, 1000000000) }),
      field('DASH_API_CORS_ORIGINS', 'Allowed browser origins (comma-separated)', {
        validate: (value) => value.split(',').map((item) => origin(item.trim())).join(','), clear: true,
      }),
    ],
  },
  update: {
    title: 'One-click updates',
    note: 'Releases come from the repository below and must match their SHA-256 and, when keys are trusted, a signature.',
    fields: [
      field('DASH_UPDATE_MODE', 'Updates (install/check/off)', { validate: choice('install', 'check', 'off') }),
      field('DASH_UPDATE_GITHUB_TOKEN', 'GitHub token for a private repository (Contents: Read)', { secret: true, clear: true }),
      field('DASH_UPDATE_REPOSITORY', 'Release repository (owner/name)', {
        validate: (value) => { if (!REPOSITORY.test(value)) throw new Error('Enter owner/name.'); return value; },
        clear: true, fallback: () => trust.repository,
      }),
      field('DASH_UPDATE_PUBLIC_KEYS', 'Extra trusted release public keys (comma-separated)', {
        validate: (value) => value.split(',').map((item) => item.trim()).filter(Boolean).map((key) => {
          try { publicKeyFromText(key); } catch { throw new Error('Enter Ed25519 public keys from npm run release:keygen.'); }
          return key;
        }).join(','),
        clear: true,
      }),
      field('DASH_UPDATE_REQUIRE_SIGNATURE', 'Require signed releases? [y/n]', { validate: yesNo, clear: true }),
      field('DASH_UPDATE_RESTART', 'Restart by exiting when no systemd/pm2 is detected (exit, - to clear)', { validate: choice('exit'), clear: true }),
    ],
  },
  database: {
    title: 'SQLite or MySQL database',
  },
  defaults: {
    title: 'Initial database defaults',
    note: 'Set defaults before initializing SQLite. Edit existing site settings in the Admin Console.',
    fields: [
      field('DASH_NAME', 'Site name', { clear: true }),
      field('DASH_DEFAULT_LANGUAGE', 'Language (zh-TW/en-US)', {
        validate: (value) => ({ 'zh-tw': 'zh-TW', 'en-us': 'en-US' })[choice('zh-tw', 'en-us')(value)], clear: true,
      }),
      field('DASH_LIGHT_HEX', 'Light hex color', { validate: hexColor, clear: true }),
      field('DASH_DARK_HEX', 'Dark hex color', { validate: hexColor, clear: true }),
      ...[
        ['COIN', 'Coins'], ['CPU', 'CPU (%)'], ['RAM', 'RAM (MB)'], ['DISK', 'Disk (MB)'],
        ['DATABASES', 'Databases'], ['BACKUP', 'Backups'], ['ADDITIONAL_PORT', 'Additional ports'], ['MAX_SERVER', 'Servers'],
      ].map(([name, label]) => field(`DASH_DEFAULT_${name}`, label, { validate: integer(0), clear: true })),
    ],
  },
  panel: { title: 'Pterodactyl or Pelican panel' },
};

const databaseDriver = field('DATABASE_DRIVER', 'Database type (sqlite/mysql)', { validate: choice('sqlite', 'mysql') });

const databaseFields = {
  sqlite: [field('DATABASE_PATH', 'SQLite database file')],
  mysql: [
    field('MYSQL_HOST', 'MySQL host'),
    field('MYSQL_PORT', 'MySQL port', { validate: integer(1, 65535) }),
    field('MYSQL_DATABASE', 'Database name', { required: true }),
    field('MYSQL_USER', 'Database user', { required: true }),
    field('MYSQL_PASSWORD', 'Database password', { secret: true, clear: true, preserveWhitespace: true }),
    field('MYSQL_TLS', 'Use verified TLS? [y/n]', { validate: yesNo }),
    field('MYSQL_TLS_CA', 'TLS CA file (optional)', { clear: true }),
    field('MYSQL_POOL_SIZE', 'Connections (1-100)', { validate: integer(1, 100), clear: true, fallback: () => '10' }),
  ],
};

module.exports = { categories, databaseDriver, databaseFields };
