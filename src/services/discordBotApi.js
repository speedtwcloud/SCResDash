const env = require('../env');

function isConfigured() {
  return Boolean(env.botApi.serviceUrl && env.botApi.serviceToken);
}

function statusUrl() {
  if (!env.botApi.serviceUrl) return '';
  const path = String(env.botApi.serviceStatusPath || '/api/dash/status').startsWith('/')
    ? env.botApi.serviceStatusPath
    : `/${env.botApi.serviceStatusPath}`;
  try {
    return new URL(path, `${env.botApi.serviceUrl}/`).toString();
  } catch {
    return '';
  }
}

async function requestStatus() {
  if (!isConfigured()) {
    const error = new Error('DISCORD_BOT_API_NOT_CONFIGURED');
    error.statusCode = 409;
    throw error;
  }

  const target = statusUrl();
  if (!target) {
    const error = new Error('DISCORD_BOT_API_URL_INVALID');
    error.statusCode = 400;
    throw error;
  }

  const response = await fetch(target, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.botApi.serviceToken}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });

  let body = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }

  if (!response.ok) {
    const message = body?.error || body?.message || `Discord Bot API returned ${response.status}`;
    const error = new Error(message);
    error.statusCode = response.status;
    throw error;
  }

  return {
    ok: body.ok !== false,
    status: response.status,
    service: body.service || body.name || 'discord-bot',
    version: body.version || '',
    time: body.time || body.timestamp || '',
    uptime: body.uptime || body.uptime_seconds || null,
    guilds: body.guilds ?? body.guild_count ?? null,
    latency: body.latency ?? body.ping ?? null,
  };
}

module.exports = {
  isConfigured,
  requestStatus,
  statusUrl,
};
