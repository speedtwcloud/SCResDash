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

test('guild member lookup returns the roles the bot API reports', async () => {
  const requests = discordAnswers(200, { roles: ['222', '999'] });
  assert.deepEqual(await discord.fetchGuildMember('333'), { roles: ['222', '999'] });
  assert.equal(requests[0].url, 'https://discord.com/api/v10/guilds/111/members/333');
  assert.equal(requests[0].authorization, 'Bot bot-token');
  discordAnswers(200, {});
  assert.deepEqual(await discord.fetchGuildMember('333'), { roles: [] });
});

test('guild member lookup treats Unknown Member as someone outside the guild', async () => {
  discordAnswers(404, { message: 'Unknown Member', code: 10007 });
  assert.equal(await discord.fetchGuildMember('333'), null);
  discordAnswers(404);
  assert.equal(await discord.fetchGuildMember('333'), null);
});

test('guild member lookup fails when the bot cannot see the guild or its token is rejected', async () => {
  // Without the bot in the guild, Discord answers 404 Unknown Guild for every member.
  // Reporting that as a non-member would send the user into a failing auto-join.
  discordAnswers(404, { message: 'Unknown Guild', code: 10004 });
  await assert.rejects(discord.fetchGuildMember('333'), /bot is not in the configured guild/);
  discordAnswers(401, { message: '401: Unauthorized', code: 0 });
  await assert.rejects(discord.fetchGuildMember('333'), /HTTP 401/);
});

test('bot request failures name their kind and never repeat the token', async () => {
  const failure = async () => discord.fetchGuild().then(() => assert.fail('expected a failure'), (error) => error);
  for (const [status, kind] of [[400, 'rejected'], [401, 'unauthorized'], [403, 'forbidden'], [404, 'not_found'], [500, 'unavailable'], [503, 'unavailable']]) {
    discordAnswers(status, { message: 'Nope', code: 1 });
    assert.equal((await failure()).kind, kind, String(status));
  }
  discordAnswers(429, { message: 'You are being rate limited.', retry_after: 1.2, global: false });
  const limited = await failure();
  assert.deepEqual([limited.kind, limited.retryAfter], ['rate_limited', 2]);
  globalThis.fetch = async () => new Response('', { status: 429, headers: { 'Retry-After': '7' } });
  assert.equal((await failure()).retryAfter, 7);
  globalThis.fetch = async () => { throw new DOMException('aborted', 'TimeoutError'); };
  assert.equal((await failure()).kind, 'timeout');
  // A header error quotes the value it refused, which is the bot token.
  globalThis.fetch = async (_url, options) => { throw new TypeError(`Headers.append: "${options.headers.Authorization}" is an invalid header value.`); };
  const quoted = await failure();
  assert.equal(quoted.kind, 'network');
  assert.ok(!`${quoted.stack}${JSON.stringify(quoted)}${quoted.cause}`.includes('bot-token'));
});

test('sign-in asks to join servers only when Dash will add the user', () => {
  const scope = (rules) => new URL(discord.authorizationUrl('state', rules)).searchParams.get('scope');
  assert.equal(scope({ autoJoin: true }), 'identify email guilds.join');
  assert.equal(scope({ autoJoin: false }), 'identify email');
  assert.equal(scope(), 'identify email');
});
