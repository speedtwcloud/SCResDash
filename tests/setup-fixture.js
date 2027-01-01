// Preloaded into the setup commands by setup.test.js: made-up Discord and panel servers, and no
// other network. What they answer is read from a file, so a test can change it between questions.
const fs = require('node:fs');

// Discord refuses to list the servers of a bot twice within about a second. The commands ask from separate
// processes, so the time of the last list is kept in a file.
function listedJustNow() {
  const file = `${process.env.SETUP_TEST_STATE}.listed`;
  if (fs.existsSync(file) && Date.now() - Number(fs.readFileSync(file, 'utf8')) < 1000) return true;
  fs.writeFileSync(file, String(Date.now()));
  return false;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function discord(state, url, options) {
  const endpoint = url.pathname.replace('/api/v10', '');
  const authorization = options.headers.Authorization;
  if (endpoint === '/oauth2/token') {
    const expected = `Basic ${Buffer.from(`${state.clientId}:${state.clientSecret}`).toString('base64')}`;
    return authorization === expected ? json({ access_token: 'unused' }) : json({ error: 'invalid_client' }, 401);
  }
  if (authorization !== `Bot ${state.botToken}`) return json({ message: '401: Unauthorized' }, 401);
  if (endpoint === '/applications/@me') return json({ id: state.clientId, bot: { id: '900000000000000009' }, redirect_uris: state.redirects });
  if (state.discordWait) return json({ message: 'You are being rate limited.', retry_after: state.discordWait, global: false }, 429);
  if (endpoint === '/users/@me/guilds' && listedJustNow()) return json({ message: 'You are being rate limited.', retry_after: 0.6, global: false }, 429);
  if (endpoint === '/users/@me/guilds') return json(state.guilds.map((id) => ({ id, name: `測試社群 ${id}` })));
  if (endpoint === `/guilds/${state.guildId}`) {
    return json({ id: state.guildId, name: '測試社群', owner_id: '1', roles: [{ id: state.guildId, name: '@everyone', permissions: state.permissions }, { id: '700000000000000007', name: '同意條款', permissions: '0' }, ...(state.roles || [])] });
  }
  if (endpoint === `/guilds/${state.guildId}/members/900000000000000009`) return json({ roles: [] });
  return json({ message: 'Unknown Guild', code: 10004 }, 404);
}

function panel(state, url, options) {
  if (options.headers.Authorization !== `Bearer ${state.panelKey}`) return json({ errors: [{ detail: 'Unauthenticated.' }] }, 401);
  const endpoint = url.pathname.replace('/api/application', '');
  if (state.loginPage) return new Response('<html>Sign in</html>');
  if (state.denied.includes(endpoint)) return json({ errors: [{ detail: 'This action is unauthorized.' }] }, 403);
  const lists = {
    '/users': [], '/servers': [], '/nodes': [{ id: 4 }], '/nodes/4/allocations': [{ id: 1 }],
    [state.provider === 'pelican' || state.panelVersion === 2 ? '/eggs' : '/nests']: [],
    ...(state.provider === 'pelican' ? {} : { '/locations': state.locations.map((id) => ({ id, short: `loc${id}` })) }),
  };
  return lists[endpoint] ? json({ data: lists[endpoint].map((attributes) => ({ attributes })) }) : json({}, 404);
}

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  const state = JSON.parse(fs.readFileSync(process.env.SETUP_TEST_STATE, 'utf8'));
  if (url.hostname === 'discord.com') return discord(state, url, options);
  if (url.origin === state.panelUrl) return panel(state, url, options);
  if (state.running && ['127.0.0.1', 'dash.example.test'].includes(url.hostname)) return new Response(null, { status: 302, headers: { Location: '/dashboard' } });
  throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('unreachable'), { code: 'ECONNREFUSED' }) });
};
