// Preloaded into the setup commands by setup.test.js: made-up Discord and panel servers, and no
// other network. What they answer is read from a file, so a test can change it between questions.
const childProcess = require('node:child_process');
const fs = require('node:fs');
const readState = () => JSON.parse(fs.readFileSync(process.env.SETUP_TEST_STATE, 'utf8'));

// Docker and the firewall of the computer running the tests must not decide what the check says.
const { execFileSync } = childProcess;
childProcess.execFileSync = (file, ...rest) => {
  if (file !== 'ip') return execFileSync(file, ...rest);
  const { docker } = readState();
  if (!docker) throw new Error('Device "docker0" does not exist.');
  return `3: docker0    inet ${docker}/16 brd 172.17.255.255 scope global docker0\\       valid_lft forever preferred_lft forever\n`;
};
const { readFileSync } = fs;
fs.readFileSync = (file, ...rest) => (file === '/etc/ufw/ufw.conf' ? `# comment\nENABLED=${readState().firewall ? 'yes' : 'no'}\n` : readFileSync(file, ...rest));

// Discord refuses to list the servers of a bot twice within about a second. The commands ask from separate
// processes, so the time of the last list is kept in a file.
function listedJustNow() {
  const file = `${process.env.SETUP_TEST_STATE}.listed`;
  if (fs.existsSync(file) && Date.now() - Number(fs.readFileSync(file, 'utf8')) < 1000) return true;
  fs.writeFileSync(file, String(Date.now()));
  return false;
}

// True once this was asked more than `answers` times, counted over all commands of a test.
function countdown(name, answers) {
  const file = `${process.env.SETUP_TEST_STATE}.${name}`;
  const asked = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) + 1 : 1;
  fs.writeFileSync(file, String(asked));
  return asked > answers;
}

// True for about a second from the first time this is asked.
function limitedJustNow() {
  const file = `${process.env.SETUP_TEST_STATE}.limited`;
  if (!fs.existsSync(file)) fs.writeFileSync(file, String(Date.now()));
  return Date.now() - Number(fs.readFileSync(file, 'utf8')) < 900;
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
  if (endpoint === '/applications/@me' && state.applicationDown) return json(null, 503);
  if (endpoint === '/applications/@me') return json({ id: state.clientId, bot: { id: '900000000000000009' }, redirect_uris: state.redirects });
  if (state.discordWait) return json({ message: 'You are being rate limited.', retry_after: state.discordWait, global: false }, 429);
  if (endpoint === '/users/@me/guilds' && listedJustNow()) return json({ message: 'You are being rate limited.', retry_after: 0.6, global: false }, 429);
  if (endpoint === '/users/@me/guilds') return json(state.guilds.map((id) => ({ id, name: `測試社群 ${id}` })));
  if (endpoint === `/guilds/${state.guildId}` && state.discordPage) return new Response('<html>Attention Required! | Cloudflare</html>', { status: 403 });
  if (endpoint === `/guilds/${state.guildId}`) {
    return json({ id: state.guildId, name: '測試社群', owner_id: '1', roles: [{ id: state.guildId, name: '@everyone', permissions: state.permissions }, { id: '700000000000000007', name: '同意條款', permissions: '0' }, ...(state.roles || [])] });
  }
  if (endpoint === `/guilds/${state.guildId}/members/900000000000000009`) return json({ roles: [] });
  return json({ message: 'Unknown Guild', code: 10004 }, 404);
}

const limited = (seconds) => new Response(JSON.stringify({ errors: [{ detail: 'Too Many Attempts.' }] }), { status: 429, headers: { 'Retry-After': String(seconds) } });

function panel(state, url, options) {
  if (options.headers.Authorization !== `Bearer ${state.panelKey}`) return json({ errors: [{ detail: 'Unauthenticated.' }] }, 401);
  const endpoint = url.pathname.replace('/api/application', '');
  if (state.panelLimit && countdown('limit', state.panelLimit) && limitedJustNow()) return limited(1);
  if (state.panelPage) return new Response('<html>Just a moment...</html>', { status: 403 });
  // A limit or outage that starts after some requests, like the limit per minute of a real panel.
  if (state.panelStatus && countdown('panel', state.panelAnswers || 0)) return state.panelStatus === 429 ? limited(state.panelWait) : new Response('<html>Bad gateway</html>', { status: state.panelStatus });
  if (state.loginPage) return new Response('<html>Sign in</html>');
  if (state.locationsLimited && endpoint === '/locations') return limited(300);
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
  const state = readState();
  if (url.hostname === 'discord.com') return discord(state, url, options);
  if (url.origin === state.panelUrl) return panel(state, url, options);
  // What Nginx Proxy Manager 2.17.1 answers on its own port 3000.
  if (state.proxyManager?.includes(url.hostname)) return json({ status: 'OK', setup: true, version: { major: 2, minor: 17, revision: 1 } });
  if (state.publicStatus && url.hostname === 'dash.example.test') return new Response('<html>openresty</html>', { status: state.publicStatus });
  if (state.running && ['127.0.0.1', '[::1]', '172.17.0.1', '10.0.0.5', 'dash.example.test'].includes(url.hostname)) return new Response(null, { status: 302, headers: { Location: '/dashboard' } });
  if (state.otherProgram && url.hostname === '127.0.0.1') return new Response('Grafana');
  throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('unreachable'), { code: 'ECONNREFUSED' }) });
};
