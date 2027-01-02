const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { parseEnv } = require('../src/envFile');
const { categories, databaseFields } = require('../scripts/env-settings');
const { unit } = require('../scripts/setup-service');
const { unsupportedVersion } = require('../scripts/setup-check');
const { chinese, panelProblem, translator } = require('../scripts/setup-text');

const root = path.join(__dirname, '..');
const example = parseEnv(fs.readFileSync(path.join(root, '.env.example'), 'utf8'));
const ids = { client: '500000000000000005', guild: '600000000000000006', role: '700000000000000007' };

function site(t, state = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-setup-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const stateFile = path.join(directory, 'state.json');
  fs.writeFileSync(stateFile, JSON.stringify({
    clientId: ids.client, clientSecret: 'good-secret', botToken: 'good-bot', guilds: [ids.guild], guildId: ids.guild, permissions: '1',
    redirects: ['https://dash.example.test/auth/discord/callback'],
    panelUrl: 'https://panel.example.test', panelKey: 'good-key', provider: 'pterodactyl', locations: [9], denied: [], ...state,
  }));
  // Settings of the computer running the tests must not reach the site.
  const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !Object.hasOwn(example, name)));
  const run = (script, args = [], extra = {}) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(root, script), ...args], {
      cwd: directory, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...environment, NODE_OPTIONS: `--require "${path.join(__dirname, 'setup-fixture.js').replaceAll('\\', '/')}"`, SETUP_TEST_STATE: stateFile, ...extra },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { output += data; });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, output, questions: output.split('\n').filter((line) => /^\?\*? /.test(line)) }));
  });
  return {
    file: (name) => path.join(directory, name),
    env: () => parseEnv(fs.readFileSync(path.join(directory, '.env'), 'utf8')),
    setup: (answers, extra) => run('tests/setup-driver.js', [], { SETUP_TEST_ANSWERS: JSON.stringify([...answers, ['3000', '3999']]), ...extra }),
    check: (extra) => run('scripts/setup-check.js', [], extra),
    init: () => run('scripts/setup-env.js', ['--init']),
  };
}

const website = [['(1):', ''], ['https://dash.example.com', 'https://dash.example.test']];
const signIn = [['Client ID', ids.client], ['Client Secret', 'good-secret'], ['請選擇 (1)', ''], ['Bot Token', 'good-bot'], ['身分組', '']];
const storage = [['請選擇 (1)', '']];
const hosting = [['面板網址', 'https://panel.example.test'], ['Application API Key', 'good-key']];
const everything = [...website, ...signIn, ...storage, ...hosting];

test('ten answers set up a production site that only lacks its service and web server', async (t) => {
  const dash = site(t);
  const { code, output, questions } = await dash.setup(everything);
  assert.equal(code, 0, output);
  assert.equal(questions.filter((line) => !line.includes('3000')).length, 10);
  assert.doesNotMatch(output, /✗/);
  assert.match(output, /scope=bot&permissions=1\n/);
  assert.match(output, /設定已完成，還有 \d 項待辦/);
  for (const secret of ['good-secret', 'good-bot', 'good-key']) assert.equal(output.includes(secret), false);

  const saved = dash.env();
  assert.deepEqual(
    ['NODE_ENV', 'ALLOW_DEV_LOGIN', 'LISTEN_HOST', 'APP_URL', 'DASH_DEFAULT_LANGUAGE', 'DISCORD_GUILD_ID', 'DISCORD_REQUIRE_GUILD', 'DISCORD_AUTO_JOIN', 'DISCORD_REQUIRE_ROLE', 'DATABASE_DRIVER', 'PANEL_PROVIDER', 'PANEL_DEFAULT_LOCATION_ID'].map((name) => saved[name]),
    ['production', 'false', '127.0.0.1', 'https://dash.example.test', 'zh-TW', ids.guild, 'true', 'true', 'false', 'sqlite', 'pterodactyl', '9'],
  );
  assert.match(saved.SESSION_SECRET, /^[0-9a-f]{64}$/);

  const database = new DatabaseSync(dash.file('data/dash.sqlite'), { readOnly: true });
  const count = (table) => database.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total;
  assert.deepEqual(['egg', 'nodes', 'users'].map(count), [0, 0, 0], 'a production site starts without made-up Eggs and nodes');
  database.close();

  // Nothing is asked or changed when everything is set.
  const before = fs.readFileSync(dash.file('.env'), 'utf8');
  const again = await dash.setup([]);
  assert.equal(again.code, 0, again.output);
  assert.deepEqual(again.questions, []);
  assert.equal(fs.readFileSync(dash.file('.env'), 'utf8'), before);
});

test('wrong answers are explained and asked again, and only working ones are saved', async (t) => {
  const dash = site(t, { guilds: [], permissions: '0' });
  const { code, output } = await dash.setup([
    ['(1):', '9'], ['(1):', '1'],
    ['https://dash.example.com', 'http://dash.example.test'], ['https://dash.example.com', 'https://dash.example.test/path'], ['https://dash.example.com', 'https://dash.example.test'],
    ['Client ID', 'abc'], ['Client ID', ids.client], ['Client Secret', 'old-secret'], [`Client ID (${ids.client})`, ''], ['Client Secret', 'good-secret'],
    ['請選擇 (1)', ''], ['Bot Token', 'old-bot'], ['Bot Token', 'good-bot'], ['Bot Token (已儲存)', '', { guilds: ['1', ids.guild] }], ['請選擇 (1)', '2'], ['身分組', '不存在'], ['身分組', '同意條款'],
    ['請選擇 (1)', ''], ['Bot Token (已儲存)', '', { permissions: '1' }], ['請選擇 (2)', ''], [`身分組名稱或 ID，例如同意條款的身分組（可留空） (${ids.role})`, ''],
    ...storage,
    ['面板網址', 'https://nowhere.example.test'], ['Application API Key', 'good-key'],
    ['面板網址 (https://nowhere.example.test)', 'https://panel.example.test'], ['Application API Key (****', 'old-key'],
    ['面板網址 (https://panel.example.test)', ''], ['Application API Key (輸入時不顯示)', 'good-key'],
  ]);
  assert.equal(code, 0, output);
  for (const text of ['沒有 HTTPS 時無法用 Discord 登入', '後面不加路徑', '請輸入純數字的 Discord ID', 'Discord 不接受這組 Client ID', '不接受這個 Bot Token', '還沒加入任何 Discord 社群',
    '沒有這個身分組', '缺少「建立邀請」權限', '連不上面板（ECONNREFUSED）', '面板不接受這把金鑰']) assert(output.includes(text), text);
  const saved = dash.env();
  assert.equal(saved.DISCORD_CLIENT_SECRET, 'good-secret');
  assert.equal(saved.DISCORD_TERMS_ROLE_ID, ids.role);
  assert.equal(saved.DISCORD_REQUIRE_ROLE, 'true');
  assert.equal(saved.PANEL_APPLICATION_API_KEY, 'good-key');
});

test('a required role is found right after the servers of the bot were listed', async (t) => {
  for (const role of ['同意條款', ids.role]) {
    const dash = site(t);
    const { code, output } = await dash.setup([...website, ...signIn.slice(0, -1), ['身分組', role], ...storage, ...hosting]);
    assert.equal(code, 0, output);
    assert.match(output, /使用 Discord 社群「測試社群 600000000000000006」[^]*\? 必須擁有的身分組/, 'the server is named before its role is asked for');
    assert.deepEqual([dash.env().DISCORD_TERMS_ROLE_ID, dash.env().DISCORD_REQUIRE_ROLE], [ids.role, 'true']);
  }
});

test('every role answer is looked up again, and the reason it does not work is named', async (t) => {
  const roles = [
    { id: '700000000000000011', name: 'Server Booster', managed: true, tags: { premium_subscriber: null } },
    { id: '700000000000000012', name: 'Dash', managed: true, tags: { bot_id: '900000000000000009' } },
    { id: '700000000000000013', name: '@Café'.normalize('NFD') },
    { id: '700000000000000014', name: 'VIP' }, { id: '700000000000000015', name: 'vip' },
  ];
  const choose = async (...answers) => {
    const dash = site(t);
    const { output } = await dash.setup([...website, ...signIn.slice(0, -1), ...answers, ['請選擇 (1)', null]]);
    return { role: dash.env().DISCORD_TERMS_ROLE_ID, output };
  };
  const created = await choose(['身分組', 'Server Booster'], ['身分組', 'Server Booster', { roles }]);
  assert.match(created.output, /社群「測試社群 600000000000000006」裡沒有這個身分組/);
  assert.equal(created.role, roles[0].id, 'a role members get from an integration can be required');

  const named = await choose(['身分組', 'Dash', { roles }], ['身分組', '@everyone'], ['身分組', 'VIP'], ['身分組', 'café'.normalize('NFC')]);
  assert.equal(named.output.match(/屬於 Bot 或社群的所有人/g).length, 2);
  assert.match(named.output, /有多個同名的身分組/);
  assert.equal(named.role, roles[2].id);

  const limited = await choose(['身分組', '同意條款', { discordWait: 60 }], ['身分組', '同意條款', { discordWait: 0 }]);
  assert.match(limited.output, /讀不到社群的身分組：Discord 暫時限制了請求次數。請再輸入一次。/);
  assert.doesNotMatch(limited.output, /沒有這個身分組/);
  assert.equal(limited.role, ids.role);

  const page = await choose(['身分組', '同意條款', { discordPage: true }], ['身分組', '同意條款', { discordPage: false }]);
  assert.match(page.output, /讀不到社群的身分組：Discord 的回應無法辨識/);
  assert.doesNotMatch(page.output, /Bot 不在這個社群/);
  assert.equal(page.role, ids.role);

  const reset = await choose(['身分組', '同意條款', { botToken: 'new-bot' }], ['身分組', ''], ['請選擇 (1)', ''], ['Bot Token (已儲存)', 'new-bot'], ['身分組', '同意條款']);
  assert.match(reset.output, /Bot Token 已經失效。這一題請直接按 Enter/);
  assert.equal(reset.role, ids.role);
});

test('stopping keeps the finished parts and the next run continues with the open one', async (t) => {
  const dash = site(t);
  const first = await dash.setup([...website, ['Client ID', ids.client], ['Client Secret', 'good-secret'], ['請選擇 (1)', null]]);
  assert.equal(first.code, 1);
  assert.match(first.output, /Setup stopped\./);
  const { SESSION_SECRET: secret } = dash.env();
  const second = await dash.setup([['請選擇 (1)', '2'], ['Bot Token', 'good-bot'], ['身分組', ''], ['邀請連結', 'https://discord.gg/test-invite'], ...storage, ...hosting]);
  assert.equal(second.code, 0, second.output);
  assert.match(second.output, /已設定：https:\/\/dash\.example\.test/);
  const saved = dash.env();
  assert.equal(saved.SESSION_SECRET, secret, 'a new key would sign everyone out');
  assert.deepEqual([saved.DISCORD_REQUIRE_GUILD, saved.DISCORD_AUTO_JOIN, saved.DISCORD_INVITE_URL], ['true', 'false', 'https://discord.gg/test-invite']);
});

test('an open Pelican site in English needs no bot and no Location', async (t) => {
  const dash = site(t, { provider: 'pelican' });
  const { code, output, questions } = await dash.setup([
    ['(1):', '2'], ['https://dash.example.com', 'https://dash.example.test'], ['OAuth client ID', ids.client], ['OAuth client secret', 'good-secret'],
    ['Your choice (1)', '3'], ['Your choice (1)', ''], ['Panel address', 'https://panel.example.test'], ['Application API Key', 'good-key'],
  ]);
  assert.equal(code, 0, output);
  assert.equal(questions.filter((line) => !line.includes('3000')).length, 8);
  assert.doesNotMatch(output.replace('語言', '').replace('繁體中文', ''), /[\u4e00-\u9fff]/, 'English output has no Chinese left');
  const saved = dash.env();
  assert.equal(saved.PANEL_PROVIDER, 'pelican');
  assert.equal(saved.DISCORD_REQUIRE_GUILD, 'false');
  assert.equal(saved.DASH_DEFAULT_LANGUAGE, 'en-US');
});

test('setup finishes a site that was started with environment:init and keeps its settings', async (t) => {
  const dash = site(t);
  await dash.init();
  const text = fs.readFileSync(dash.file('.env'), 'utf8').replace('NODE_ENV=production', 'NODE_ENV=development').replace('LISTEN_HOST=127.0.0.1', '').replace('ALLOW_DEV_LOGIN=false', 'ALLOW_DEV_LOGIN=true');
  fs.writeFileSync(dash.file('.env'), `${text}\nCUSTOM_SETTING=kept\n`);
  const { SESSION_SECRET: secret } = dash.env();
  const busy = net.createServer();
  await new Promise((resolve) => busy.listen(0, '127.0.0.1', resolve));
  const { port } = busy.address();
  fs.writeFileSync(dash.file('.env'), fs.readFileSync(dash.file('.env'), 'utf8').replace('PORT=3000', `PORT=${port}`));
  // A variable left over in the terminal is not what the service will use.
  const { code, output } = await dash.setup([...everything, [`(${port})`, '3998']], { APP_URL: 'https://terminal.example.test', DISCORD_CLIENT_ID: '1' });
  await new Promise((resolve) => busy.close(resolve));
  assert.equal(code, 0, output);
  const saved = dash.env();
  assert.equal(saved.SESSION_SECRET, secret);
  assert.equal(saved.CUSTOM_SETTING, 'kept');
  assert.equal(saved.PORT, '3998');
  assert.equal(saved.APP_URL, 'https://dash.example.test');
  assert.equal(saved.NODE_ENV, 'production');
  assert.equal(saved.ALLOW_DEV_LOGIN, 'false');
  assert.equal(saved.LISTEN_HOST, undefined, 'an existing site keeps listening where it did');
});

test('a database that is already there is kept, and one of another program is refused', async (t) => {
  const dash = site(t);
  assert.equal((await dash.setup(everything)).code, 0);
  const database = new DatabaseSync(dash.file('data/dash.sqlite'));
  database.exec("UPDATE config SET name = 'Kept'");
  database.close();
  const other = new DatabaseSync(dash.file('data/other.sqlite'));
  other.exec('CREATE TABLE invoices (id INTEGER)');
  other.close();

  const saved = fs.readFileSync(dash.file('.env'), 'utf8');
  fs.writeFileSync(dash.file('.env'), saved.replace(/^DATABASE_PATH=.*$/m, 'DATABASE_PATH=data/other.sqlite'));
  const refused = await dash.setup([['請選擇 (1)', ''], ['請選擇 (1)', null]]);
  assert.match(refused.output, /不是完整的 Dash 資料庫/);
  fs.writeFileSync(dash.file('.env'), saved);
  const kept = await dash.setup([]);
  assert.equal(kept.code, 0, kept.output);
  const after = new DatabaseSync(dash.file('data/dash.sqlite'), { readOnly: true });
  assert.equal(after.prepare('SELECT name FROM config').get().name, 'Kept');
  after.close();
});

test('setup:check explains a public address that Nginx Proxy Manager forwards to itself', async (t) => {
  const dash = site(t);
  assert.equal((await dash.setup(everything)).code, 0);
  const saved = JSON.parse(fs.readFileSync(dash.file('state.json'), 'utf8'));
  // The lines about the public address, which come between the running service and the administrators.
  const launch = async (state, settings) => {
    fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...saved, running: true, ...state }));
    const { output } = await dash.check(settings);
    return output.match(/上線\n([^]*?)\n {2}○ 還沒有管理員/)[1].split('\n').slice(1).map((line) => line.trim());
  };
  const own = { proxyManager: ['dash.example.test'] };
  const docker = '172.17.0.1';
  const guide = /^(?:→ )?https:\/\/.*\/v[\d.]+\/docs\/setup\/webserver\.md$/;

  // Dash and the proxy both have to change, with the address to enter.
  const both = await launch({ ...own, docker, firewall: true });
  assert.match(both[0], /^○ https:\/\/dash\.example\.test 連到的是 Nginx Proxy Manager 自己，不是 Dash。.*兩邊都要改：$/);
  assert.deepEqual(both.slice(1, -1), [
    '→ npm run environment:app', 'Listen address 填 172.17.0.1，其他題直接按 Enter，最後輸入 y 儲存。', '→ systemctl restart dash',
    '→ ufw allow from 172.16.0.0/12 to 172.17.0.1 port 3000 proto tcp',
    '→ Nginx Proxy Manager 的 Forward Hostname / IP 填 172.17.0.1，Forward Port 填 3000。',
    '→ Nginx Proxy Manager 在其他主機時，改填這台主機的內部網路位址：',
  ]);
  assert.match(both.at(-1), guide);
  assert.doesNotMatch((await launch({ ...own, docker })).join('\n'), /ufw/);
  // Without Docker here the proxy is somewhere else, and only the guide can say how to protect the port.
  const elsewhere = await launch(own);
  assert.match(elsewhere.join('\n'), /Listen address 填 這台主機的內部網路位址/);
  assert.match(elsewhere.at(-1), guide);
  // Dash already listens where the proxy reaches it.
  const rule = '→ ufw allow from 172.16.0.0/12 to 172.17.0.1 port 3000 proto tcp';
  for (const [LISTEN_HOST, address, before, after] of [['10.0.0.5', '10.0.0.5', [], 0], [docker, docker, [rule], 0], ['0.0.0.0', docker, [rule], 2]]) {
    const proxy = await launch({ ...own, docker, firewall: true }, { LISTEN_HOST });
    assert.match(proxy[0], /請修改它的轉送位址/);
    assert.deepEqual(proxy.slice(1, proxy.length - after), [...before, `→ Nginx Proxy Manager 的 Forward Hostname / IP 填 ${address}，Forward Port 填 3000。`]);
  }
  // A proxy without a network of its own holds the port that Dash wants.
  const taken = { ...own, proxyManager: ['127.0.0.1', 'dash.example.test'], docker };
  assert.deepEqual(await launch(taken), ['→ npm run environment:app', '○ https://dash.example.test 連到的是 Nginx Proxy Manager 自己，不是 Dash。']);
  assert.match((await dash.check()).output, /✗ 這台主機的連接埠 3000 由 Nginx Proxy Manager 使用/);
  assert.equal((await launch({ ...own, running: false, otherProgram: true, docker })).at(-1), '○ https://dash.example.test 連到的是 Nginx Proxy Manager 自己，不是 Dash。');

  // A bad gateway has several causes, so the address is only named for a container.
  const gateway = await launch({ publicStatus: 502, docker });
  assert.match(gateway[0], /連不到 Dash（HTTP 502）.*要轉送到 http:\/\/127\.0\.0\.1:3000。.*請先修改 Dash 的 Listen address/);
  assert.match(gateway[1], /^→ 網頁伺服器在這台主機的容器裡時，Listen address 和轉送位址都填 172\.17\.0\.1。$/);
  assert.equal((await launch({ publicStatus: 502 })).length, 2);
  assert.equal((await launch({ publicStatus: 502, docker, firewall: true }))[2], rule);
  assert.match((await launch({ publicStatus: 502 }, { LISTEN_HOST: '::1' }))[0], /要轉送到 http:\/\/\[::1\]:3000。/);
  for (const other of [await launch({ publicStatus: 502, docker }, { LISTEN_HOST: '10.0.0.5' }), await launch({ publicStatus: 404, docker })]) assert.match(other[0], /還到不了 Dash（HTTP (?:502|404)）/);

  // Following the steps ends the warning about the port as well.
  fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...saved, running: true, docker }));
  const { output } = await dash.check({ LISTEN_HOST: docker });
  assert.match(output, /✓ 連接埠 3000 只接受這台主機和它的容器連線/);
  assert.match(output, /✓ https:\/\/dash\.example\.test 可以連到 Dash/);
});

test('setup:check names what is wrong, where to fix it, and changes nothing', async (t) => {
  const dash = site(t);
  const empty = await dash.check();
  assert.equal(empty.code, 1);
  assert.match(empty.output, /^Dash 還沒設定，請先執行：\n  npm run setup\n$/);
  const half = await dash.check({ SESSION_SECRET: 'x'.repeat(32) });
  assert.match(half.output, /NODE_ENV 是 development/);
  assert.match(half.output, /還沒建立/);
  assert.equal(fs.existsSync(dash.file('data')), false);
  assert.equal(fs.existsSync(dash.file('.env')), false);

  assert.equal((await dash.setup(everything)).code, 0);
  const running = JSON.parse(fs.readFileSync(dash.file('state.json'), 'utf8'));
  fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...running, running: true, redirects: ['https://old.example.test/callback'], denied: ['/locations', '/nodes/4/allocations'] }));
  const before = fs.readFileSync(dash.file('.env'), 'utf8');
  const { code, output } = await dash.check({ LISTEN_HOST: '0.0.0.0' });
  assert.equal(code, 1);
  assert.match(output, /Redirects 裡沒有這個網址[^\n]*https:\/\/dash\.example\.test\/auth\/discord\/callback/);
  assert.match(output, /不能讀取 locations, allocations/);
  assert.match(output, /其他電腦可以直接連到連接埠/);
  assert.match(output, /https:\/\/dash\.example\.test 可以連到 Dash/);
  assert.match(output, /還沒有管理員/);
  assert.match(output, /需要修正：2 項/);
  assert.equal(fs.readFileSync(dash.file('.env'), 'utf8'), before);
  for (const secret of ['good-secret', 'good-bot', 'good-key']) assert.equal(output.includes(secret), false);

  // Pterodactyl 2.0 has no Nests. Older Dash versions saved such a panel as Pelican.
  fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...running, panelVersion: 2 }));
  assert.match((await dash.check()).output, /Pterodactyl 有回應/);
  assert.match((await dash.check({ PANEL_PROVIDER: 'pelican' })).output, /這個面板是 Pterodactyl[^]*npm run environment:panel/);

  fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...running, loginPage: true }));
  assert.match((await dash.check()).output, /不像 Pterodactyl 或 Pelican/);
  // A server that does not answer is not a wrong setting, but not a passed check either.
  fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...running, panelUrl: 'https://elsewhere.example.test' }));
  const away = await dash.check();
  assert.equal(away.code, 0, away.output);
  assert.match(away.output, /\? Pterodactyl[^\n]*ECONNREFUSED/);
});

test('a service that limits requests or is down is not taken for a wrong setting', async (t) => {
  const dash = site(t);
  assert.equal((await dash.setup(everything)).code, 0);
  const working = JSON.parse(fs.readFileSync(dash.file('state.json'), 'utf8'));
  const checkWith = async (change) => {
    fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...working, ...change }));
    return dash.check();
  };
  const limited = await checkWith({ panelStatus: 429 });
  assert.match(limited.output, /\? Pterodactyl[^\n]*面板暫時限制了請求次數/);
  assert.equal(limited.code, 0, limited.output);
  assert.match(limited.output, /有 1 項暫時無法檢查/);
  assert.match((await checkWith({ panelPage: true })).output, /✗ Pterodactyl[^\n]*Cloudflare/);
  const { PORT } = dash.env();
  assert.match((await checkWith({ otherProgram: true })).output, new RegExp(`✗ 連接埠 ${PORT} 有其他程式在回應（HTTP 200）`));
  assert.match((await checkWith({ panelStatus: 502 })).output, /\? Pterodactyl[^\n]*HTTP 502/);
  assert.match((await checkWith({ applicationDown: true, redirects: [] })).output, /\? 還沒檢查 Redirects：Discord 的回應無法辨識/);
});

test('a panel that stops answering during the setup is named, and the next run continues', async (t) => {
  for (const [panelStatus, panelAnswers, reason] of [[429, 5, /面板暫時限制了請求次數，請等 300 秒/], [502, 0, /HTTP 502/]]) {
    const dash = site(t, { panelStatus, panelAnswers, panelWait: 300 });
    const stopped = await dash.setup([...website, ...signIn, ...storage, ...hosting, ['面板網址', null]]);
    assert.equal(stopped.code, 1);
    assert.match(stopped.output, reason);
    assert.doesNotMatch(stopped.output, /pelican API|Too Many Attempts/);
    fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(dash.file('state.json'), 'utf8')), panelStatus: 0 }));
    const second = await dash.setup(hosting);
    assert.equal(second.code, 0, second.output);
  }
});

test('a short limit of the panel is waited out', async (t) => {
  const dash = site(t, { panelLimit: 2 });
  const { code, output } = await dash.setup(everything);
  assert.equal(code, 0, output);
  assert.match(output, /面板暫時限制了請求次數，1 秒後繼續/);
});

test('a database whose creation was interrupted is completed, not taken for another program', async (t) => {
  const dash = site(t);
  fs.mkdirSync(dash.file('data'));
  const database = new DatabaseSync(dash.file('data/dash.sqlite'));
  database.exec("CREATE TABLE panel_binding (id INTEGER PRIMARY KEY CHECK (id = 1), provider TEXT NOT NULL, panel_url TEXT NOT NULL); CREATE TABLE app_migration (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL);");
  database.close();
  const { code, output } = await dash.setup(everything);
  assert.equal(code, 0, output);
  assert.doesNotMatch(output, /不是完整的/);

  // With a single row somewhere it may be a damaged site, whose settings must not be made anew.
  const damaged = new DatabaseSync(dash.file('data/dash.sqlite'));
  damaged.exec("INSERT INTO users (discord_id, discord_name, email) VALUES ('1', 'Member', ''); DROP TABLE config;");
  const tables = () => damaged.prepare("SELECT count(*) AS count FROM sqlite_master WHERE name = 'config'").get().count;
  const again = await dash.setup([...storage, ['請選擇 (1)', null]]);
  assert.match(again.output, /✗ .*不是完整的 Dash 資料庫/);
  assert.equal(tables(), 0);
  damaged.close();
});

test('the keys of the other panel in an old .env do not count as connected', async (t) => {
  const dash = site(t, { provider: 'pelican' });
  assert.equal((await dash.setup(everything)).code, 0);
  const saved = fs.readFileSync(dash.file('.env'), 'utf8').replace(/^PANEL_(?!PROVIDER).*\r?\n/gm, '');
  fs.writeFileSync(dash.file('.env'), `${saved}PTERODACTYL_PANEL_URL=https://old.example.test\nPTERODACTYL_APPLICATION_API_KEY=old-key\n`);
  const moved = await dash.setup(hosting);
  assert.equal(moved.code, 0, moved.output);
  assert.equal(dash.env().PANEL_APPLICATION_API_KEY, 'good-key');

  const state = JSON.parse(fs.readFileSync(dash.file('state.json'), 'utf8'));
  fs.writeFileSync(dash.file('state.json'), JSON.stringify({ ...state, locationsLimited: true }));
  const unsure = await dash.check();
  assert.match(unsure.output, /\? Pelican[^\n]*請等 300 秒再試/);
  assert.equal(unsure.code, 0, unsure.output);
});

test('a database that cannot be created is explained and asked for again', async (t) => {
  const dash = site(t);
  fs.writeFileSync(dash.file('data'), 'in the way');
  const { output } = await dash.setup([...website, ...signIn, ...storage, ['請選擇 (1)', null]]);
  assert.match(output, /✗ 無法建立資料庫/);
  assert.match(output, /Setup stopped\./);
  assert.equal(fs.existsSync(dash.file('.env.lock')), false);
});

test('an address missing in the Redirects is named during the setup and at its end', async (t) => {
  const dash = site(t, { redirects: [] });
  const { code, output } = await dash.setup(everything);
  assert.equal(code, 1);
  assert.equal(output.match(/✗ Application 的 Redirects 裡沒有這個網址/g).length, 2);
  assert.match(output, /需要修正：1 項/);
});

test('connecting a panel asks before it clears nodes and Eggs that were set up', async (t) => {
  const dash = site(t, { provider: 'pelican' });
  assert.equal((await dash.setup([...website, ...signIn, ...storage, ['面板網址', null]])).code, 1);
  const database = new DatabaseSync(dash.file('data/dash.sqlite'));
  database.exec("INSERT INTO nodes(ptero_node_id, name) VALUES (4, 'Configured')");
  database.close();
  const before = fs.readFileSync(dash.file('.env'), 'utf8');
  const refused = await dash.setup([...hosting, ['儲存面板設定', 'n']]);
  assert.match(refused.output, /node\/Egg catalog will be cleared/);
  assert.equal(fs.readFileSync(dash.file('.env'), 'utf8'), before);
  assert.equal((await dash.setup([...hosting, ['儲存面板設定', 'y']])).code, 0);
});

test('old MySQL and MariaDB versions are refused before anything is written', () => {
  for (const version of ['8.0.18', '5.7.44-log', '10.5.29-MariaDB', '5.5.5-10.3.39-MariaDB']) assert.equal(unsupportedVersion(version), true, version);
  for (const version of ['8.0.19', '8.0.44-0ubuntu0.24.04.1', '8.4.7', '9.5.0', '10.6.0-MariaDB', '5.5.5-10.11.6-MariaDB', '11.8.10-MariaDB-ubu2404', '']) assert.equal(unsupportedVersion(version), false, version);
});

test('setup:service fills in the folder, account and Node.js of the installation', () => {
  const values = { directory: '/var/www/dash', node: '/usr/bin/node', user: 'dash', group: 'dash', database: { driver: 'sqlite' } };
  const text = unit(values);
  for (const line of ['User=dash', 'Group=dash', 'WorkingDirectory=/var/www/dash', 'ExecStart=/usr/bin/node /var/www/dash/src/server.js', 'Restart=on-failure', 'UMask=0077']) assert(text.split('\n').includes(line), line);
  assert.doesNotMatch(text, /mysql/);
  assert.match(unit({ ...values, database: { driver: 'mysql', host: '127.0.0.1' } }), /^After=network-online\.target mysql\.service$/m);
  assert.doesNotMatch(unit({ ...values, database: { driver: 'mysql', host: 'db.example.test' } }), /mysql/);
  assert.throws(() => unit({ ...values, directory: '/var/www/my dash' }), /without spaces/);
});

// 發布封包不含 docs/，在封包內跳過。
test('every guide the check links to exists in both languages', { skip: !fs.existsSync(path.join(root, 'docs')) }, () => {
  const source = fs.readFileSync(path.join(root, 'scripts/setup-check.js'), 'utf8');
  const links = [...source.match(/const GUIDES = \{[\s\S]*?\n\};/)[0].matchAll(/'([^']+\.md)(?:#([^']+))?'/g)];
  assert.equal(links.length, 8);
  for (const [, file, anchor] of links) {
    const headings = fs.readFileSync(path.join(root, 'docs', file), 'utf8').match(/^#+ .+$/gm).map((line) => line.replace(/^#+ /, '').toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-'));
    if (anchor) assert.ok(headings.includes(anchor), `${file}#${anchor}`);
  }
});

test('panel problems say what to do and every setup text is translated', () => {
  const t = translator('zh-TW');
  const failed = (fields) => panelProblem(Object.assign(new Error('fetch failed'), fields), t);
  assert.match(failed({ statusCode: 401 }), /不接受這把金鑰/);
  assert.match(failed({ statusCode: 403 }), /權限不足/);
  assert.match(failed({ statusCode: 403, details: { raw: '<html>' } }), /Cloudflare/);
  assert.match(failed({ name: 'TimeoutError' }), /沒有在時限內回應/);
  assert.match(failed({ cause: { message: 'unexpected redirect' } }), /轉向別處/);
  assert.match(failed({ cause: { code: 'ENOTFOUND' } }), /ENOTFOUND/);
  assert.match(failed({ statusCode: 404 }), /不像 Pterodactyl 或 Pelican/);

  const missing = new Set();
  const need = (text) => { if (!Object.hasOwn(chinese, text)) missing.add(text); };
  // Everything these files say is a sentence in single quotes.
  for (const file of ['setup.js', 'setup-check.js', 'setup-service.js']) {
    for (const [, text] of fs.readFileSync(path.join(root, 'scripts', file), 'utf8').matchAll(/'((?:(?!Use --help|SELECT |Panel did not return)[A-Z{]|1\.)[^'\n]* [^'\n]*)'/g)) need(text.replaceAll('\\n', '\n'));
  }
  for (const [, text] of fs.readFileSync(path.join(root, 'scripts/setup-text.js'), 'utf8').matchAll(/(?:return t\(|\? |: )'([A-Z][^'\n]*\.)'[,);\n]/g)) need(text);
  for (const [, text] of fs.readFileSync(path.join(root, 'scripts/migrate-panel.js'), 'utf8').matchAll(/\bt\([^'\n]*'([^']+)'/g)) need(text);
  for (const text of Object.values(require('../src/services/discordCheck').LOG_REASONS)) need(text);
  for (const item of [...databaseFields.mysql, ...categories.discord.fields.slice(0, 2)]) if (item.key !== 'MYSQL_TLS' && item.key !== 'MYSQL_POOL_SIZE') need(item.label);
  assert.deepEqual([...missing], []);
  for (const [english, text] of Object.entries(chinese)) {
    assert.deepEqual((text.match(/\{\w+\}/g) || []).sort(), (english.match(/\{\w+\}/g) || []).sort(), english);
  }
});

test('commands started by root continue as the owner of the folder', (t) => {
  const useServiceAccount = require('../scripts/service-account');
  const calls = [];
  const names = ['getuid', 'initgroups', 'setgroups', 'setgid', 'setuid'];
  const [own, environment] = [names.map((name) => Object.getOwnPropertyDescriptor(process, name)), { ...process.env }];
  t.after(() => {
    names.forEach((name, index) => (own[index] ? Object.defineProperty(process, name, own[index]) : delete process[name]));
    for (const name of ['HOME', 'USER', 'LOGNAME']) if (environment[name] === undefined) delete process.env[name]; else process.env[name] = environment[name];
  });
  for (const name of names) process[name] = (...args) => { calls.push([name, ...args]); return 0; };
  const owner = { uid: 995, gid: 33 };
  t.mock.method(fs, 'statSync', () => owner);
  t.mock.method(fs, 'readFileSync', () => 'root:x:0:0:root:/root:/bin/bash\ndash:x:995:994::/srv/dash/data:/usr/sbin/nologin\n');
  useServiceAccount();
  assert.deepEqual(calls.splice(0), [['getuid'], ['initgroups', 'dash', 994], ['setgid', 994], ['setuid', 995]]);
  assert.equal(process.env.HOME, '/srv/dash/data');
  owner.uid = 996;
  useServiceAccount();
  assert.deepEqual(calls.splice(0), [['getuid'], ['setgroups', [33]], ['setgid', 33], ['setuid', 996]]);
  owner.uid = 0;
  useServiceAccount();
  assert.deepEqual(calls, [['getuid']]);
});

test('every command for site owners hands over to the service account first', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const files = new Set(Object.entries(scripts).filter(([name]) => /^(?:setup|environment|db|admin|api|login)(?::|$)/.test(name)).map(([, command]) => command.match(/scripts\/[\w-]+\.js/)[0]));
  assert.equal(files.size, 9);
  for (const file of files) {
    const [first] = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/).slice(1).filter((line) => !line.startsWith('//'));
    assert.match(first, /^if \(require\.main === module\) require\('\.\/service-account'\)\(/, file);
  }
});
