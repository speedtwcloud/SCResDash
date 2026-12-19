const env = require('../env');

const DISCORD_API = 'https://discord.com/api/v10';

function isConfigured() {
  return Boolean(env.discord.clientId && env.discord.clientSecret && env.discord.redirectUri);
}

function authorizationUrl(state) {
  const params = new URLSearchParams({
    client_id: env.discord.clientId,
    redirect_uri: env.discord.redirectUri,
    response_type: 'code',
    scope: 'identify email guilds.join',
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
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    throw new Error('Discord OAuth token exchange failed.');
  }
  return response.json();
}

async function fetchCurrentUser(accessToken) {
  const response = await fetch(`${DISCORD_API}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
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

async function fetchGuildMember(discordId) {
  if (!env.discord.guildId || !env.discord.botToken) {
    return { checked: false, inDiscord: true, agreeTerms: true };
  }
  const response = await fetch(`${DISCORD_API}/guilds/${env.discord.guildId}/members/${discordId}`, {
    headers: { Authorization: `Bot ${env.discord.botToken}` },
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 404) {
    return { checked: true, inDiscord: false, agreeTerms: false };
  }
  if (!response.ok) {
    throw new Error('Unable to check Discord guild membership.');
  }
  const member = await response.json();
  const roles = Array.isArray(member.roles) ? member.roles : [];
  return {
    checked: true,
    inDiscord: true,
    agreeTerms: env.discord.termsRoleId ? roles.includes(env.discord.termsRoleId) : true,
  };
}

async function addGuildMember(discordId, accessToken) {
  if (!env.discord.guildId || !env.discord.botToken) {
    return { checked: false, joined: false };
  }

  const response = await fetch(`${DISCORD_API}/guilds/${env.discord.guildId}/members/${discordId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${env.discord.botToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ access_token: accessToken }),
    signal: AbortSignal.timeout(12000),
  });

  if (response.status === 201 || response.status === 204) {
    return { checked: true, joined: true };
  }

  let message = 'Unable to add Discord guild member.';
  try {
    const payload = await response.json();
    if (payload?.message) message = `Unable to add Discord guild member: ${payload.message}`;
  } catch (error) {
    // Discord may return an empty body for some failed responses.
  }

  const error = new Error(message);
  error.statusCode = response.status;
  throw error;
}

module.exports = {
  addGuildMember,
  authorizationUrl,
  exchangeCode,
  fetchCurrentUser,
  fetchGuildMember,
  isConfigured,
};
