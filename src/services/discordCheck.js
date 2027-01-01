// Asks Discord whether the current sign-in rules can work: is the bot token valid, is the bot
// in the server, does the role exist and may the bot add people. Only what the rules need is
// checked. Each result says whether something is set up wrong ("fail") or could not be
// checked right now ("unknown"), and neither ever contains a secret.
const env = require('../env');
const discord = require('./discord');

const REQUEST_TIMEOUT_MS = 5000;
const CACHE_MS = 60000;
// Outages are looked at again sooner than settled answers.
const RETRY_MS = 15000;
const CREATE_INSTANT_INVITE = 1n << 0n;
const ADMINISTRATOR = 1n << 3n;

let cached = null;
const pending = new Map();

const options = { timeoutMs: REQUEST_TIMEOUT_MS };
const settle = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));

// `refused` names what a 400, 403 or 404 means for the thing being checked.
function failure(error, refused = {}) {
  if (error.kind === 'unauthorized') return { status: 'fail', reason: 'token_invalid' };
  if (refused[error.kind]) return { status: 'fail', reason: refused[error.kind] };
  const reason = ['timeout', 'network', 'rate_limited'].includes(error.kind) ? error.kind : 'unavailable';
  return { status: 'unknown', reason, ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}) };
}

// Nobody else can have the role of a bot, and Discord leaves @everyone, whose ID is that of the
// server, out of a member's roles. Requiring either of them would refuse everyone.
const canBeRequired = (role, guildId) => role.id !== guildId && !role.tags?.bot_id;

function permissionBits(value) {
  try { return BigInt(value ?? 0); } catch { return 0n; }
}

// Server-level permissions: the owner has all of them, everyone else has those of @everyone
// (whose role ID is the server ID) combined with their own roles.
// https://docs.discord.com/developers/topics/permissions#permission-hierarchy
async function invitePermission(application, guild) {
  const bot = application.value.bot?.id ? { value: application.value.bot } : await settle(discord.fetchBotUser(options));
  if (bot.error) return failure(bot.error);
  if (guild.value.owner_id === bot.value.id) return { status: 'ok' };
  const member = await settle(discord.fetchGuildMember(bot.value.id, options));
  if (member.error) return failure(member.error);
  const roles = new Set([guild.value.id, ...(member.value?.roles || [])]);
  const bits = (guild.value.roles || []).filter((role) => roles.has(role.id)).reduce((all, role) => all | permissionBits(role.permissions), 0n);
  return bits & (CREATE_INSTANT_INVITE | ADMINISTRATOR) ? { status: 'ok' } : { status: 'fail', reason: 'invite_permission_missing' };
}

async function inspect(rules) {
  const [application, guild] = await Promise.all([settle(discord.fetchApplication(options)), settle(discord.fetchGuild(options))]);
  const items = [];
  const add = (key, result) => { items.push({ key, ...result }); return result; };
  // Something that depends on an earlier answer is left out when that answer was a problem, and
  // is as unknown as that answer when it never came.
  const after = (earlier) => (earlier.status === 'unknown' ? earlier : { status: 'skipped' });

  const token = add('token', application.error ? failure(application.error) : { status: 'ok' });
  if (rules.autoJoin && env.discord.clientId) {
    add('application', application.error ? after(token)
      : application.value.id === env.discord.clientId ? { status: 'ok' } : { status: 'fail', reason: 'application_mismatch' });
  }
  const server = add('guild', !guild.error ? { status: 'ok', name: String(guild.value.name || '') }
    : guild.error.kind === 'unauthorized' && token.status === 'fail' ? { status: 'skipped' }
      : failure(guild.error, { not_found: 'bot_not_in_guild', forbidden: 'bot_not_in_guild', rejected: 'guild_id_invalid' }));
  if (rules.requireRole) {
    const role = guild.value?.roles?.find((item) => item.id === rules.roleId);
    add('role', guild.error ? after(server) : !role ? { status: 'fail', reason: 'role_missing' }
      : canBeRequired(role, rules.guildId) ? { status: 'ok', name: String(role.name || '') } : { status: 'fail', reason: 'role_unusable' });
  }
  if (rules.autoJoin) {
    add('invite', guild.error ? after(server) : application.error ? after(token) : await invitePermission(application, guild));
  }
  return items;
}

async function run(rules) {
  const checkedAt = new Date().toISOString();
  if (rules.blocked) return { state: 'blocked', checkedAt, items: [] };
  if (!rules.requireGuild) return { state: 'not_needed', checkedAt, items: [] };
  const found = await inspect(rules);
  const retryAfter = Math.max(0, ...found.map((item) => item.retryAfter || 0));
  const items = found.map(({ retryAfter: _, ...item }) => item);
  const state = items.some((item) => item.status === 'fail') ? 'problem'
    : items.some((item) => item.status === 'unknown') ? 'unavailable' : 'ok';
  return { state, checkedAt, ...(retryAfter ? { retryAfter } : {}), items };
}

// `fresh` skips the stored answer, except while Discord has asked Dash to wait. Requests for
// the same rules made at the same time share one check.
function check(rules, { fresh = false, now = Date.now() } = {}) {
  const key = JSON.stringify([rules.blocked, rules.requireGuild, rules.autoJoin, rules.requireRole, rules.guildId, rules.roleId]);
  if (cached?.key === key && now < (fresh ? cached.waitUntil : cached.expires)) {
    const { retryAfter: _, ...result } = cached.result;
    const wait = Math.ceil((cached.waitUntil - now) / 1000);
    return Promise.resolve(wait > 0 ? { ...result, retryAfter: wait } : result);
  }
  if (pending.has(key)) return pending.get(key);
  const started = Date.now();
  const running = run(rules).then((result) => {
    // Discord counts from its answer, which can take a few seconds.
    const answered = now + Date.now() - started;
    const waitUntil = answered + (result.retryAfter || 0) * 1000;
    cached = { key, result, waitUntil, expires: Math.max(waitUntil, answered + (result.state === 'unavailable' ? RETRY_MS : CACHE_MS)) };
    return result;
  }).finally(() => pending.delete(key));
  pending.set(key, running);
  return running;
}

const LOG_REASONS = {
  token_invalid: 'the bot token is not valid',
  application_mismatch: 'the bot belongs to a different application than DISCORD_CLIENT_ID, so it cannot add users',
  bot_not_in_guild: 'the bot is not in the configured server',
  guild_id_invalid: 'DISCORD_GUILD_ID is not a valid server ID',
  role_missing: 'the role in DISCORD_TERMS_ROLE_ID does not exist in the server',
  role_unusable: 'the role in DISCORD_TERMS_ROLE_ID belongs to a bot or is @everyone, so nobody would pass the check',
  invite_permission_missing: 'the bot lacks the Create Invite permission needed to add users',
  timeout: 'Discord did not answer in time',
  network: 'Discord could not be reached',
  rate_limited: 'Discord is limiting requests',
  unavailable: 'Discord returned an unexpected answer',
};

function logResult(result) {
  const reasons = (status) => [...new Set(result.items.filter((item) => item.status === status).map((item) => LOG_REASONS[item.reason]))].join('; ');
  if (result.state === 'ok') console.log(`[Dash] Discord: sign-in checks passed (${result.items.map((item) => item.key).join(', ')})`);
  if (result.state === 'problem') console.warn(`[Dash] WARNING: Discord sign-in setup problem: ${reasons('fail')}.`);
  if (result.state === 'unavailable') console.warn(`[Dash] WARNING: Discord sign-in checks could not finish (${reasons('unknown')}); sign-in may fail until Discord answers.`);
}

function reset() {
  cached = null;
  pending.clear();
}

module.exports = { LOG_REASONS, canBeRequired, check, failure, logResult, reset };
