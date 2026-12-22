const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', DISCORD_GUILD_ID: '111', DISCORD_TERMS_ROLE_ID: '222', DISCORD_BOT_TOKEN: 'bot-token',
});
const discord = require('../src/services/discord');
const nativeFetch = globalThis.fetch;

afterEach(() => { globalThis.fetch = nativeFetch; });

// Answers the guild member lookup with one Discord response and records the request.
function discordAnswers(status, body) {
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url: String(url), authorization: options.headers?.Authorization });
    return new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return requests;
}

test('guild member check reads membership and the terms role from the bot API', async () => {
  const requests = discordAnswers(200, { roles: ['222'] });
  assert.deepEqual(await discord.fetchGuildMember('333'), { checked: true, inDiscord: true, agreeTerms: true });
  assert.equal(requests[0].url, 'https://discord.com/api/v10/guilds/111/members/333');
  assert.equal(requests[0].authorization, 'Bot bot-token');

  discordAnswers(200, { roles: ['999'] });
  assert.deepEqual(await discord.fetchGuildMember('333'), { checked: true, inDiscord: true, agreeTerms: false });
});

test('guild member check treats Unknown Member as someone outside the guild', async () => {
  discordAnswers(404, { message: 'Unknown Member', code: 10007 });
  assert.deepEqual(await discord.fetchGuildMember('333'), { checked: true, inDiscord: false, agreeTerms: false });
  discordAnswers(404);
  assert.deepEqual(await discord.fetchGuildMember('333'), { checked: true, inDiscord: false, agreeTerms: false });
});

test('guild member check fails when the bot cannot see the guild or its token is rejected', async () => {
  // Without the bot in the guild, Discord answers 404 Unknown Guild for every member.
  // Reporting that as a non-member would send the user into a failing auto-join.
  discordAnswers(404, { message: 'Unknown Guild', code: 10004 });
  await assert.rejects(discord.fetchGuildMember('333'), /bot is not in the configured guild/);
  discordAnswers(401, { message: '401: Unauthorized', code: 0 });
  await assert.rejects(discord.fetchGuildMember('333'), /HTTP 401/);
});
