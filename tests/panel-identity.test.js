const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name] = '';
const identity = require('../src/services/panelIdentity');
const discord = require('../src/services/discord');

const discordId = '123456789012345678';
const member = (discordUsername, extra = {}) => ({ discord_id: discordId, discord_name: 'Display Name', discord_username: discordUsername, email: 'member@example.test', ...extra });

test('Discord profiles keep the display name and store the lowercase unique username separately', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    assert.equal(new URL(input).pathname, '/api/v10/users/@me');
    assert.equal(options.redirect, 'error'); // The token of the member must not go anywhere else.
    return new Response(JSON.stringify({ id: discordId, username: ' Member.Name ', global_name: 'Shown Name', email: 'member@example.test' }));
  });
  const profile = await discord.fetchCurrentUser('test-token');
  assert.equal(profile.discord_name, 'Shown Name');
  assert.equal(profile.discord_username, 'member.name');
});

test('both panels prefer the Discord username and fall back to a Discord ID suffix', () => {
  assert.deepEqual(identity.usernameCandidates(member('Member.Name'), 'pelican'), ['member.name', 'member.name-5678']);
  assert.deepEqual(identity.usernameCandidates(member('member.name'), 'pterodactyl'), ['member.name', 'member.name-5678']);
  // Pelican accepts any non-empty name; Pterodactyl needs 3+ characters starting and ending with a letter or digit.
  assert.deepEqual(identity.usernameCandidates(member('_ab_'), 'pelican'), ['_ab_', '_ab_-5678']);
  assert.deepEqual(identity.usernameCandidates(member('.member_'), 'pterodactyl'), ['member', 'member-5678']);
  assert.deepEqual(identity.usernameCandidates(member('_ab_'), 'pterodactyl'), ['ab-5678']);
  assert.deepEqual(identity.usernameCandidates(member('ab'), 'pterodactyl'), ['ab-5678']);
  assert.deepEqual(identity.usernameCandidates(member('__'), 'pterodactyl'), [discordId]);
  for (const provider of ['pelican', 'pterodactyl']) {
    assert.deepEqual(identity.usernameCandidates(member(''), provider), []);
    assert.deepEqual(identity.usernameCandidates(member(undefined), provider), []);
  }
});

test('current fallback names and names of users without a known Discord username are kept', () => {
  for (const provider of ['pelican', 'pterodactyl']) {
    assert.deepEqual(identity.usernameOptions(member('member'), provider, { username: 'member-5678' }), ['member-5678']);
    assert.deepEqual(identity.usernameOptions(member('member'), provider, { username: discordId }), ['member', 'member-5678']);
    assert.deepEqual(identity.usernameOptions(member(''), provider, { username: 'old display name' }), ['old display name']);
    assert.deepEqual(identity.usernameOptions(member(''), provider), [discordId]);
    assert.equal(identity.userPayload(member(''), provider, 'Brand', { username: 'kept-name' }).username, 'kept-name');
  }
});

test('display name changes and fallback names do not trigger panel updates', () => {
  const pelican = { id: 2, email: 'member@example.test', username: 'member-5678', external_id: discordId, is_managed_externally: true };
  assert.equal(identity.needsUserUpdate(pelican, member('member', { discord_name: 'New display' }), 'pelican', 'Brand'), false);
  assert.equal(identity.needsUserUpdate({ ...pelican, username: 'member' }, member('member'), 'pelican', 'Brand'), false);
  assert.equal(identity.needsUserUpdate({ ...pelican, username: 'someone' }, member('member'), 'pelican', 'Brand'), true);
  assert.equal(identity.needsUserUpdate({ ...pelican, username: 'someone' }, member(''), 'pelican', 'Brand'), false);
  // Pterodactyl stores the Discord ID, not the display name, in last_name.
  const pterodactyl = { id: 3, email: 'member@example.test', username: 'ab-5678', external_id: discordId, first_name: 'Brand', last_name: discordId };
  assert.equal(identity.needsUserUpdate(pterodactyl, member('_ab_'), 'pterodactyl', 'Brand'), false);
  assert.equal(identity.needsUserUpdate(pterodactyl, member('_ab_', { discord_name: 'New display' }), 'pterodactyl', 'Brand'), false);
  assert.equal(identity.needsUserUpdate({ ...pterodactyl, last_name: 'Display Name' }, member('_ab_'), 'pterodactyl', 'Brand'), true);
  const payload = identity.userPayload(member('_ab_', { discord_name: 'New display' }), 'pterodactyl', 'Brand', { ...pterodactyl, last_name: 'Display Name' });
  assert.deepEqual([payload.username, payload.first_name, payload.last_name], ['ab-5678', 'Brand', discordId]);
});

test('root admins are never updated and only get suggestions for names Dash would use', () => {
  const admin = { id: 1, username: 'panel-admin', email: 'member@example.test', root_admin: true };
  assert.equal(identity.needsUserUpdate(admin, member('member'), 'pelican', 'Brand'), false);
  assert.deepEqual(identity.rootAdminProfileSuggestions(admin, member('_ab_'), 'pterodactyl'), { externalId: discordId, username: 'ab-5678' });
  assert.deepEqual(identity.rootAdminProfileSuggestions(admin, member('_ab_'), 'pelican'), { externalId: discordId, username: '_ab_' });
  assert.deepEqual(identity.rootAdminProfileSuggestions(admin, member(''), 'pelican'), { externalId: discordId });
  assert.equal(identity.rootAdminProfileSuggestions({ ...admin, external_id: discordId, username: '_ab_-5678' }, member('_ab_'), 'pelican'), null);
});
