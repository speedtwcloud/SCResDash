// The sign-in rules this site runs with, how the server log describes them, and what the
// admin page shows about them.
const env = require('../env');
const { SWITCHES, resolveRules } = require('./loginRules');

const ENV_NAMES = { requireGuild: 'DISCORD_REQUIRE_GUILD', autoJoin: 'DISCORD_AUTO_JOIN', requireRole: 'DISCORD_REQUIRE_ROLE' };

function current() {
  return resolveRules(env.discord);
}

const PROBLEMS = {
  SWITCH_INVALID: ({ setting }) => `${ENV_NAMES[setting]} must be true, false or empty`,
  ROLE_NEEDS_GUILD: () => 'DISCORD_REQUIRE_ROLE is on while DISCORD_REQUIRE_GUILD is off; the role can only be checked for server members',
  GUILD_ID_MISSING: () => 'server membership is required but DISCORD_GUILD_ID is empty',
  BOT_TOKEN_MISSING: () => 'server membership is required but DISCORD_BOT_TOKEN is empty',
  ROLE_ID_MISSING: () => 'the role is required but DISCORD_TERMS_ROLE_ID is empty',
  AUTO_JOIN_IGNORED: () => 'DISCORD_AUTO_JOIN is on but server membership is not required, so nobody is added automatically',
  SETTINGS_INCOMPLETE: () => 'the Discord server settings are only partly filled in, so membership and role are not checked; DISCORD_GUILD_ID and DISCORD_BOT_TOKEN are both needed',
};

const describe = (problems) => problems.map((problem) => PROBLEMS[problem.code](problem)).join('; ');

function logRules(rules = current()) {
  const label = { requireGuild: 'server membership', autoJoin: 'automatic join', requireRole: 'terms role' };
  const source = { env: 'set in .env', auto: 'automatic', role: 'needed by the role check' };
  console.log(`[Dash] Sign-in rules: ${SWITCHES.map((name) => `${label[name]} ${rules[name] ? 'on' : 'off'} (${source[rules.sources[name]]})`).join(', ')}`);
  if (rules.blocked) console.warn(`[Dash] WARNING: Nobody can sign in until the Discord sign-in settings are fixed: ${describe(rules.errors)}.`);
  if (rules.warnings.length) console.warn(`[Dash] WARNING: Discord sign-in settings: ${describe(rules.warnings)}.`);
  if (!rules.blocked && !rules.requireGuild) console.warn('[Dash] WARNING: Server membership is not required; any Discord account can sign in and receive the default resources.');
}

// Every refused visitor would repeat the same line, so it is written at most once a minute.
let nextBlockedLogAt = 0;
function logBlocked(rules, now = Date.now()) {
  if (now < nextBlockedLogAt) return;
  nextBlockedLogAt = now + 60000;
  console.error(`Sign-in refused because the Discord sign-in settings are invalid: ${describe(rules.errors)}.`);
}

function adminRules(rules = current()) {
  return {
    ...Object.fromEntries(SWITCHES.map((name) => [name, { enabled: rules[name], source: rules.sources[name], variable: ENV_NAMES[name] }])),
    blocked: rules.blocked, errors: rules.errors, warnings: rules.warnings,
  };
}

// Whether the stored membership and terms flags stand for a real check on this site.
function requirements(rules = current()) {
  return { in_dc_server: rules.requireGuild, agree_terms: rules.requireRole };
}

module.exports = { adminRules, current, logBlocked, logRules, requirements };
