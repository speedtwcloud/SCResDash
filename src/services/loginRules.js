// Decides who may sign in. This module only judges: it is given the settings and what
// Discord answered, and never reads the environment, the database or the network.

const SWITCHES = Object.freeze(['requireGuild', 'autoJoin', 'requireRole']);
const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['0', 'false', 'no', 'off']);

// Empty means "work it out from the other settings". Anything else must be readable:
// a typo must not quietly turn a check off.
function parseSwitch(raw) {
  const text = String(raw ?? '').trim().toLowerCase();
  if (!text) return { value: null, invalid: false };
  if (ON.has(text)) return { value: true, invalid: false };
  if (OFF.has(text)) return { value: false, invalid: false };
  return { value: null, invalid: true };
}

// `saved` holds what an administrator stored for each switch: true or false, which wins over
// the environment, or null to follow it.
function resolveRules({ guildId = '', botToken = '', termsRoleId = '', saved = {}, ...raw } = {}) {
  const read = (name) => (typeof saved[name] === 'boolean' ? { value: saved[name], invalid: false, saved: true } : parseSwitch(raw[name]));
  const guild = read('requireGuild');
  const join = read('autoJoin');
  const role = read('requireRole');
  const ready = Boolean(guildId && botToken);
  const errors = [];
  const warnings = [];

  for (const [setting, { invalid }] of [['requireGuild', guild], ['autoJoin', join], ['requireRole', role]]) {
    if (invalid) errors.push({ code: 'SWITCH_INVALID', setting });
  }

  // Requiring the role means requiring the server that grants it. An unreadable switch
  // counts as on, so nothing reports the check as switched off while sign-in is blocked.
  const requireGuild = guild.invalid || (guild.value ?? (role.value === true || ready));
  const requireRole = role.invalid || (role.value ?? (requireGuild && ready && Boolean(termsRoleId)));
  const autoJoin = requireGuild && !join.invalid && (join.value ?? true);

  if (guild.value === false && role.value === true) errors.push({ code: 'ROLE_NEEDS_GUILD' });
  if (guild.value === true || (role.value === true && guild.value !== false)) {
    if (!guildId) errors.push({ code: 'GUILD_ID_MISSING' });
    if (!botToken) errors.push({ code: 'BOT_TOKEN_MISSING' });
  }
  if (role.value === true && !termsRoleId) errors.push({ code: 'ROLE_ID_MISSING' });

  if (join.value === true && !requireGuild) warnings.push({ code: 'AUTO_JOIN_IGNORED' });
  if (!requireGuild && guild.value === null && (guildId || botToken || termsRoleId)) warnings.push({ code: 'SETTINGS_INCOMPLETE' });

  const source = ({ value, invalid, saved: stored }) => (stored ? 'saved' : value !== null || invalid ? 'env' : 'auto');
  return {
    requireGuild, autoJoin, requireRole,
    guildId, roleId: termsRoleId,
    sources: {
      requireGuild: source(guild) === 'auto' && role.value === true ? 'role' : source(guild),
      autoJoin: source(join),
      requireRole: source(role),
    },
    errors, warnings,
    // Someone asked for a check that cannot run. Nobody signs in until that is fixed.
    blocked: errors.length > 0,
  };
}

// `member` is Discord's answer: null for someone outside the server, otherwise their roles.
// A check that is not required is recorded as passed, as it always has been.
function memberFlags(rules, member) {
  if (!rules.requireGuild) return { inDiscord: true, agreeTerms: true };
  if (!member) return { inDiscord: false, agreeTerms: false };
  return { inDiscord: true, agreeTerms: !rules.requireRole || member.roles.includes(rules.roleId) };
}

// Returns whether the sign-in may continue, the reason when it may not (also the code the
// sign-in page explains) and the flags to store with the user.
function decide(rules, { member = null, banned = false } = {}) {
  if (rules.blocked) return { allowed: false, reason: 'login_rules_invalid', flags: null };
  const flags = memberFlags(rules, member);
  let reason = '';
  if (banned) reason = 'banned';
  else if (!flags.inDiscord) reason = rules.autoJoin ? 'not_in_discord' : 'guild_required';
  else if (!flags.agreeTerms) reason = 'terms';
  return { allowed: !reason, reason, flags };
}

// The state of a stored account, from its last sign-in. db.listAdminUserPage repeats this in SQL.
function accountState(user, banned) {
  const missingGuild = user.in_dc_server !== 1;
  const missingTerms = user.agree_terms !== 1;
  return { key: banned ? 'banned' : missingGuild || missingTerms ? 'incomplete' : 'normal', missingGuild, missingTerms };
}

module.exports = { SWITCHES, accountState, decide, resolveRules };
