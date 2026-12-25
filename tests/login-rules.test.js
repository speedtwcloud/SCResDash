const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { decide, resolveRules } = require('../src/services/loginRules');

const FULL = { guildId: '111', botToken: 'token', termsRoleId: '222' };
const codes = (items) => items.map(({ code, setting }) => (setting ? `${code}:${setting}` : code));
function rules(settings) {
  const { requireGuild, autoJoin, requireRole, sources, errors, warnings, blocked } = resolveRules(settings);
  assert.equal(blocked, errors.length > 0);
  return { on: [requireGuild, autoJoin, requireRole].map(Number).join(''), from: Object.values(sources).join(' '), errors: codes(errors), warnings: codes(warnings) };
}

test('sites without the new switches keep the rules their settings always implied', () => {
  const { guildId, botToken, termsRoleId } = FULL;
  for (const [settings, on, warnings] of [
    [{}, '000', []],
    [FULL, '111', []],
    [{ guildId, botToken }, '110', []],
    [{ guildId }, '000', ['SETTINGS_INCOMPLETE']],
    [{ botToken }, '000', ['SETTINGS_INCOMPLETE']],
    [{ termsRoleId }, '000', ['SETTINGS_INCOMPLETE']],
    [{ guildId, termsRoleId }, '000', ['SETTINGS_INCOMPLETE']],
    [{ botToken, termsRoleId }, '000', ['SETTINGS_INCOMPLETE']],
  ]) {
    assert.deepEqual(rules(settings), { on, from: 'auto auto auto', errors: [], warnings }, JSON.stringify(settings));
    assert.deepEqual(rules({ ...settings, requireGuild: '', autoJoin: ' ', requireRole: undefined }), rules(settings));
  }
});

test('explicit switches override the automatic rules, and an impossible request blocks sign-in', () => {
  const without = (...names) => Object.fromEntries(Object.entries(FULL).filter(([name]) => !names.includes(name)));
  for (const [settings, on, from, errors = [], warnings = []] of [
    [{ ...FULL, requireGuild: 'false' }, '000', 'env auto auto'],
    [{ ...FULL, autoJoin: 'false' }, '101', 'auto env auto'],
    [{ ...FULL, requireRole: 'false' }, '110', 'auto auto env'],
    [{ ...FULL, requireRole: 'true' }, '111', 'role auto env'],
    [{ ...FULL, requireGuild: 'true', autoJoin: 'true', requireRole: 'true' }, '111', 'env env env'],
    [{ ...without('termsRoleId'), requireGuild: 'true' }, '110', 'env auto auto'],
    // Switching the check off is a complete answer, whatever else is filled in.
    [{ guildId: '111', requireGuild: 'false' }, '000', 'env auto auto'],
    [{ requireGuild: 'false', requireRole: 'false' }, '000', 'env auto env'],
    // Automatic join alone never refuses anyone.
    [{ autoJoin: 'true' }, '000', 'auto env auto', [], ['AUTO_JOIN_IGNORED']],
    [{ ...FULL, requireGuild: 'false', autoJoin: 'true' }, '000', 'env env auto', [], ['AUTO_JOIN_IGNORED']],
    [{ requireGuild: 'true' }, '110', 'env auto auto', ['GUILD_ID_MISSING', 'BOT_TOKEN_MISSING']],
    [{ ...without('guildId'), requireGuild: 'true' }, '110', 'env auto auto', ['GUILD_ID_MISSING']],
    [{ ...without('botToken'), requireGuild: 'true' }, '110', 'env auto auto', ['BOT_TOKEN_MISSING']],
    [{ requireRole: 'true' }, '111', 'role auto env', ['GUILD_ID_MISSING', 'BOT_TOKEN_MISSING', 'ROLE_ID_MISSING']],
    [{ ...without('termsRoleId'), requireRole: 'true' }, '111', 'role auto env', ['ROLE_ID_MISSING']],
    [{ ...FULL, requireGuild: 'false', requireRole: 'true' }, '001', 'env auto env', ['ROLE_NEEDS_GUILD']],
    [{ requireGuild: 'enabled' }, '110', 'env auto auto', ['SWITCH_INVALID:requireGuild']],
    [{ ...FULL, autoJoin: '2' }, '101', 'auto env auto', ['SWITCH_INVALID:autoJoin']],
    [{ ...FULL, requireRole: 'ture' }, '111', 'auto auto env', ['SWITCH_INVALID:requireRole']],
  ]) assert.deepEqual(rules(settings), { on, from, errors, warnings }, JSON.stringify(settings));
  for (const [text, on] of [['1', '110'], ['TRUE', '110'], ['Yes', '110'], [' on ', '110'], ['0', '000'], ['False', '000'], ['no', '000'], ['OFF', '000']]) {
    assert.deepEqual([rules({ guildId: '111', botToken: 'token', requireGuild: text }).on, text], [on, text]);
  }
});

test('rules saved in the admin console win over the environment, one by one', () => {
  for (const [settings, saved, on, from, errors = []] of [
    [FULL, { requireGuild: false, autoJoin: false, requireRole: false }, '000', 'saved saved saved'],
    [{ ...FULL, requireGuild: 'false' }, { requireGuild: true, autoJoin: false, requireRole: true }, '101', 'saved saved saved'],
    // A typo in .env no longer matters once the switch is saved.
    [{ ...FULL, requireGuild: '?', requireRole: '?' }, { requireGuild: true, autoJoin: true, requireRole: false }, '110', 'saved saved saved'],
    [{ ...FULL, requireRole: 'false' }, { requireGuild: null, autoJoin: false, requireRole: null }, '100', 'auto saved env'],
    [FULL, { requireGuild: null, autoJoin: null, requireRole: null }, '111', 'auto auto auto'],
    // The values these rules rely on still come from .env.
    [{ guildId: '111' }, { requireGuild: true, autoJoin: true, requireRole: false }, '110', 'saved saved saved', ['BOT_TOKEN_MISSING']],
  ]) assert.deepEqual(rules({ ...settings, saved }), { on, from, errors, warnings: [] }, JSON.stringify([settings, saved]));
});

test('the decision gives one reason and the flags to store', () => {
  const inside = { roles: ['222'] };
  const outside = null;
  const noRole = { roles: ['999'] };
  for (const [settings, options, reason, flags] of [
    [{}, {}, '', [true, true]],
    [FULL, { member: inside }, '', [true, true]],
    [FULL, { member: noRole }, 'terms', [true, false]],
    [FULL, { member: outside }, 'not_in_discord', [false, false]],
    [{ ...FULL, autoJoin: 'no' }, { member: outside }, 'guild_required', [false, false]],
    [{ ...FULL, requireRole: 'no' }, { member: noRole }, '', [true, true]],
    [{ ...FULL, requireRole: 'no' }, { member: outside }, 'not_in_discord', [false, false]],
    [FULL, { member: outside, banned: true }, 'banned', [false, false]],
    [{}, { banned: true }, 'banned', [true, true]],
  ]) {
    const decision = decide(resolveRules(settings), options);
    assert.deepEqual([decision.reason, decision.allowed, Object.values(decision.flags)], [reason, !reason, flags], JSON.stringify([settings, options]));
  }
  // Blocked rules refuse even a member who would pass.
  assert.deepEqual(decide(resolveRules({ ...FULL, requireGuild: '?' }), { member: inside }), { allowed: false, reason: 'login_rules_invalid', flags: null });
});

test('example Discord links from older .env files count as not set', () => {
  const read = (values) => {
    const result = spawnSync(process.execPath, ['-e', "const { links } = require('./src/env'); console.log(JSON.stringify([links.discord, links.discordTermsChannel]))"], {
      cwd: path.join(__dirname, '..'), encoding: 'utf8', windowsHide: true,
      env: { ...process.env, DISCORD_INVITE_URL: '', DISCORD_TERMS_CHANNEL_URL: '', ...values },
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.deepEqual(read({}), ['#', '#']);
  assert.deepEqual(read({ DISCORD_INVITE_URL: 'https://discord.gg/example', DISCORD_TERMS_CHANNEL_URL: 'https://discord.com/channels/000000000000000000/000000000000000000' }), ['#', '#']);
  const real = ['https://discord.gg/examples', 'https://discord.com/channels/100000000000000000/200000000000000000'];
  assert.deepEqual(read({ DISCORD_INVITE_URL: real[0], DISCORD_TERMS_CHANNEL_URL: real[1] }), real);
});
