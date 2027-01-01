const env = require('../env');

const DISCORD_API = 'https://discord.com/api/v10';
// Discord error code for a guild the bot cannot see, e.g. after the bot was removed.
const UNKNOWN_GUILD = 10004;

function isConfigured() {
  return Boolean(env.discord.clientId && env.discord.clientSecret && env.discord.redirectUri);
}

// guilds.join lets Dash add the user to the server, so it is only asked for when Dash will do that.
function authorizationUrl(state, { autoJoin = false } = {}) {
  const params = new URLSearchParams({
    client_id: env.discord.clientId,
    redirect_uri: env.discord.redirectUri,
    response_type: 'code',
    scope: `identify email${autoJoin ? ' guilds.join' : ''}`,
    state,
  });
  return `${DISCORD_API}/oauth2/authorize?${params.toString()}`;
}

async function exchangeCode(code) {
  const params = new URLSearchParams({
    client_id: env.discord.clientId,
    client_secret: env.discord.clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: env.discord.redirectUri,
  });
  const response = await fetch(`${DISCORD_API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
    redirect: 'error', // The secret must not follow a redirect to another address.
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    throw new Error('Discord OAuth token exchange failed.');
  }
  return response.json();
}

// Asks Discord for a token of the application itself, which needs nothing but the client ID and
// secret. The token is not used. Returns "ok", "rejected" or "unknown" when Discord did not say.
async function checkClient() {
  try {
    const response = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${env.discord.clientId}:${env.discord.clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'identify' }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    const answer = await response.json().catch(() => null);
    if (response.ok && answer?.access_token) return 'ok';
    return answer?.error === 'invalid_client' ? 'rejected' : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function fetchCurrentUser(accessToken) {
  const response = await fetch(`${DISCORD_API}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    throw new Error('Unable to fetch Discord user.');
  }
  const user = await response.json();
  const displayName = user.global_name || user.username || user.id;
  const avatarUrl = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
    : '';
  return {
    discord_id: user.id,
    discord_name: displayName,
    // The unique Discord username names panel accounts; the display name stays for the UI.
    discord_username: String(user.username || '').trim().toLowerCase(),
    email: user.email || `${user.id}@discord.local`,
    avatar_url: avatarUrl,
  };
}

function discordError(kind, message, details = {}) {
  return Object.assign(new Error(message), { kind, ...details });
}

const KIND_BY_STATUS = { 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 429: 'rate_limited' };

// Every request made with the bot token. Failures carry a `kind` so callers can tell a setup
// problem from Discord being unreachable. fetch errors can quote the request headers, so
// only their type is passed on and the token never reaches a log.
async function botRequest(endpoint, { method = 'GET', body, timeoutMs = 12000 } = {}) {
  let response;
  let payload = null;
  // fetch refuses such a header before anything is sent, which would look like a network problem.
  if (/[^\x20-\x7e]/.test(env.discord.botToken)) throw discordError('unauthorized', 'The bot token contains characters that no token has.');
  try {
    response = await fetch(`${DISCORD_API}${endpoint}`, {
      method,
      headers: { Authorization: `Bot ${env.discord.botToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok && method !== 'GET') return null;
    payload = await response.json().catch((error) => {
      if (error?.name === 'TimeoutError' || response.ok) throw error;
      return null; // Discord may send an empty body with an error.
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') throw discordError('timeout', 'Discord did not answer in time.');
    const code = /^[A-Z][A-Z0-9_]+$/.test(error?.cause?.code) ? ` (${error.cause.code})` : '';
    throw discordError('network', `Discord could not be reached${code}.`);
  }
  if (response.ok) return payload;
  const { status } = response;
  const retryAfter = Math.ceil(Number(payload?.retry_after ?? response.headers.get('retry-after')));
  // Discord explains every refusal in JSON. Anything else came from something in between, such as
  // Cloudflare, and says nothing about the token, the server or the member.
  const own = status === 429 || (payload && typeof payload === 'object');
  throw discordError(!own || status >= 500 ? 'unavailable' : KIND_BY_STATUS[status] || 'rejected',
    `Discord answered HTTP ${status}${payload?.message ? `: ${payload.message}` : ''}`,
    { status, code: payload?.code, ...(status === 429 ? { retryAfter: retryAfter > 0 ? retryAfter : 1 } : {}) });
}

// Asks for something and makes sure that the answer has the parts that are read from it.
async function ask(endpoint, options, complete) {
  const answer = await botRequest(endpoint, options);
  if (!complete(answer)) throw discordError('unavailable', 'Discord returned an unexpected answer.');
  return answer;
}

const guildPath = () => `/guilds/${encodeURIComponent(env.discord.guildId)}`;

// The member's roles, or null for someone outside the server.
async function fetchGuildMember(discordId, options) {
  try {
    const { roles } = await ask(`${guildPath()}/members/${discordId}`, options, (member) => Array.isArray(member?.roles));
    return { roles };
  } catch (error) {
    if (error.kind === 'not_found' && error.code !== UNKNOWN_GUILD) return null;
    // 404 Unknown Guild means the bot is not in the configured server: a setup problem, not a missing member.
    error.message = error.code === UNKNOWN_GUILD
      ? 'Unable to check Discord guild membership: the bot is not in the configured guild.'
      : `Unable to check Discord guild membership: ${error.message}`;
    throw error;
  }
}

async function addGuildMember(discordId, accessToken) {
  try {
    await botRequest(`${guildPath()}/members/${discordId}`, { method: 'PUT', body: { access_token: accessToken } });
  } catch (error) {
    error.message = `Unable to add Discord guild member: ${error.message}`;
    throw error;
  }
}

const fetchApplication = (options) => ask('/applications/@me', options, (application) => application?.id);
const fetchBotUser = (options) => ask('/users/@me', options, (user) => user?.id);
const fetchGuild = (options) => ask(guildPath(), options, (guild) => guild?.id && Array.isArray(guild.roles) && guild.roles.every((role) => role?.id));
const fetchBotGuilds = (options) => ask('/users/@me/guilds', options, (guilds) => Array.isArray(guilds) && guilds.every((guild) => guild?.id));

module.exports = {
  addGuildMember,
  authorizationUrl,
  checkClient,
  exchangeCode,
  fetchApplication,
  fetchBotGuilds,
  fetchBotUser,
  fetchCurrentUser,
  fetchGuild,
  fetchGuildMember,
  isConfigured,
};
