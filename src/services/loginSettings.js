// The sign-in rules this site runs with, how the server log describes them, what the admin
// page shows about them and how an administrator changes them.
const env = require('../env');
const db = require('../db');
const discord = require('./discord');
const discordCheck = require('./discordCheck');
const { SWITCHES, decide, resolveRules } = require('./loginRules');

const ENV_NAMES = { requireGuild: 'DISCORD_REQUIRE_GUILD', autoJoin: 'DISCORD_AUTO_JOIN', requireRole: 'DISCORD_REQUIRE_ROLE' };
const FOLLOW_ENV = Object.freeze({ requireGuild: null, autoJoin: null, requireRole: null });

// Read for every sign-in, so a saved change (also one made by `npm run login:rules:open` in
// another process) counts from the next one, without a restart.
async function current(saved) {
  if (saved === undefined) saved = await db.getLoginRules();
  return resolveRules({ ...env.discord, saved });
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

const describe = (problems, translate = (text) => text) => problems.map((problem) => translate(PROBLEMS[problem.code](problem))).join('; ');

async function logRules(rules) {
  if (rules === undefined) rules = await current();
  const label = { requireGuild: 'server membership', autoJoin: 'automatic join', requireRole: 'terms role' };
  const source = { saved: 'saved in the admin console', env: 'set in .env', auto: 'automatic', role: 'needed by the role check' };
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

// Names the environment variable behind a problem, so the page can say which one to fix.
const withVariables = (problems) => problems.map((item) => (item.setting ? { ...item, variable: ENV_NAMES[item.setting] } : item));

// `stored` goes back with a change, so a change made by someone else in between is noticed.
async function adminRules(stored) {
  if (stored === undefined) stored = await db.getLoginRules();
  const rules = await current(stored);
  const fallback = await current(FOLLOW_ENV);
  return {
    stored,
    // What going back to the environment would give.
    fallback: Object.fromEntries(SWITCHES.map((name) => [name, fallback[name]])),
    ...Object.fromEntries(SWITCHES.map((name) => [name, { enabled: rules[name], source: rules.sources[name], variable: ENV_NAMES[name] }])),
    blocked: rules.blocked, errors: withVariables(rules.errors), warnings: rules.warnings,
  };
}

// Whether the stored membership and terms flags stand for a real check on this site.
async function requirements(rules) {
  if (rules === undefined) rules = await current();
  return { in_dc_server: rules.requireGuild, agree_terms: rules.requireRole };
}

const AUDIT_NAMES = { requireGuild: '必須加入社群', autoJoin: '自動加入社群', requireRole: '必須有條款身分組' };
const AUDIT_SOURCES = { saved: '後台設定', env: '.env 設定', auto: '自動推算', role: '身分組要求' };

function auditDetail(before, after) {
  const value = (rules, name) => `${rules[name] ? '開啟' : '關閉'}（${AUDIT_SOURCES[rules.sources[name]]}）`;
  return `更新登入規則：${SWITCHES.filter((name) => value(before, name) !== value(after, name))
    .map((name) => `${AUDIT_NAMES[name]} ${value(before, name)} → ${value(after, name)}`).join('；')}`;
}

function fail(code, statusCode, params) {
  return Object.assign(new Error(code), { statusCode, ...(params ? { params } : {}) });
}

function readRules(input, allowed) {
  if (!input || typeof input !== 'object' || !SWITCHES.every((name) => allowed.includes(input[name]))) throw fail('LOGIN_RULES_INVALID', 400);
  return Object.fromEntries(SWITCHES.map((name) => [name, input[name]]));
}

// Automatic join means the administrator would be added, but joining never grants the role.
function ownRefusal(rules, member) {
  const { allowed, reason } = decide(rules, { member: member || (rules.autoJoin ? { roles: [] } : null) });
  return allowed ? '' : reason === 'terms' ? 'self_role' : 'self_guild';
}

// Saves what an administrator chose, or with `rules: null` goes back to the environment.
//
// Rules that would refuse everyone are never saved. Switching a check on also needs Discord to
// confirm, right now, that the check can work. Switching checks off never depends on Discord,
// so a broken bot cannot keep a site locked. Consequences the administrator has to know about
// are sent back first and only accepted once they are listed in `confirmed`.
async function save({ rules: wanted, stored: seen, confirmed } = {}, admin) {
  const next = wanted === null ? FOLLOW_ENV : readRules(wanted, [true, false]);
  if (next.requireGuild === false && (next.requireRole || next.autoJoin)) throw fail('LOGIN_RULES_INVALID', 400);
  const expected = readRules(seen, [true, false, null]);
  const stored = await db.getLoginRules();
  if (SWITCHES.some((name) => stored[name] !== expected[name])) throw fail('LOGIN_RULES_CHANGED', 409);
  const before = await current(stored);
  const after = await current(next);
  if (after.blocked) throw fail('LOGIN_RULES_INCOMPLETE', 409, { errors: withVariables(after.errors) });
  if (SWITCHES.every((name) => stored[name] === next[name])) return;

  // A switch nobody could read refused everyone, so turning it on properly is new as well.
  const unreadable = before.errors.filter(({ code }) => code === 'SWITCH_INVALID').map(({ setting }) => setting);
  const stricter = SWITCHES.some((name) => after[name] && (!before[name] || unreadable.includes(name)));
  if (stricter) {
    const check = await discordCheck.check(after, { fresh: true });
    if (check.state !== 'ok') throw fail(check.state === 'unavailable' ? 'LOGIN_RULES_CHECK_UNAVAILABLE' : 'LOGIN_RULES_CHECK_FAILED', 409, { check });
  }

  const consequences = [];
  if (before.requireGuild && !after.requireGuild) consequences.push('open');
  if (after.requireGuild) {
    try {
      const refusal = ownRefusal(after, await discord.fetchGuildMember(admin.discord_id, { timeoutMs: 5000 }));
      if (refusal) consequences.push(refusal);
    } catch {
      if (stricter) throw fail('LOGIN_RULES_CHECK_UNAVAILABLE', 409);
      // Without automatic join an administrator outside the server is refused next time.
      if (before.autoJoin && !after.autoJoin) consequences.push('self_unknown');
    }
  }
  if (consequences.some((item) => !Array.isArray(confirmed) || !confirmed.includes(item))) {
    throw fail('LOGIN_RULES_CONFIRM_REQUIRED', 409, { confirm: consequences });
  }

  await db.saveLoginRules(next, { expected, actor: admin.discord_id, detail: auditDetail(before, after) });
  await logRules(after);
}

module.exports = { FOLLOW_ENV, adminRules, current, describe, logBlocked, logRules, requirements, save };
