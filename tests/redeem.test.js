const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { registerHooks } = require('node:module');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-redeem-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');

const memberId = '700000000000000001';
const columns = ['coin', 'cpu', 'ram', 'disk', 'databases', 'backup', 'additional_port', 'max_server'];
const everything = { prize_coin: 12500, prize_cpu: 150, prize_ram: 4096, prize_disk: 10240, prize_databases: 2, prize_backup: 3, prize_port: 1, prize_server: 1 };
let messages;
let core;

before(async () => {
  await fixture.setup();
  await db.init();
  await db.upsertUserFromDiscord({ discord_id: memberId, discord_name: 'Member', email: 'member@example.test', avatar_url: '' }, { inDiscord: true, agreeTerms: true });

  // The browser modules are ES modules inside a CommonJS package. Without a theme, the text modules need no page.
  const app = pathToFileURL(path.join(__dirname, '../public/assets/app/')).href;
  registerHooks({ load: (url, context, next) => url.startsWith(app) ? {
    format: 'module', shortCircuit: true,
    source: url === `${app}theme.js` ? 'export const theme = null;' : fs.readFileSync(fileURLToPath(url), 'utf8'),
  } : next(url, context) });
  globalThis.document ??= { getElementById: () => null };
  globalThis.localStorage ??= { getItem: () => null };
  messages = await import(`${app}messages.js`);
  core = await import(`${app}core.js`);
});

after(async () => {
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-redeem-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

const balance = async () => {
  const user = await db.getUser(memberId);
  return Object.fromEntries(columns.map((name) => [name, Number(user[name])]));
};
const lastLog = async () => (await db.listUserLogs(memberId, { type: 'redeem', limit: 1 }))[0];

function show(lang, detailed) {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales', lang, 'dash', file), 'utf8'));
  core.state.lang = lang;
  core.state.locale = { 'common.coin': lang === 'zh-TW' ? '代幣' : 'Coins', ...read('logs.json'), ...read('resources.json') };
  return messages.formatLogDetail({ operate_type: 'redeem', detailed }).replaceAll('\u00a0', ' ');
}

test('the log and the response state exactly what was added to the account', async () => {
  await db.createRedeemCode({ code: 'EVERYTHING', type: 'reusable', max_uses: 0, ...everything });
  const earlier = await balance();
  const { code, prizes } = await db.redeemCodeForUser(memberId, 'everything');
  const later = await balance();
  assert.equal(code, 'EVERYTHING');
  assert.deepEqual(prizes, Object.fromEntries(columns.map((name) => [name, later[name] - earlier[name]])));

  const log = await lastLog();
  assert.equal(log.detailed,
    '使用兌換碼 EVERYTHING，獲得 coin +12500、cpu +150、ram +4096、disk +10240、databases +2、backup +3、additional_port +1、max_server +1');
  assert.deepEqual(Object.keys(log).sort(), ['detailed', 'operate_at', 'operate_type'], 'themes read these fields');
  assert.equal((await db.listAdminLogs({ type: 'redeem', limit: 1 }))[0].detailed, log.detailed, 'both log pages show one record');
  assert.equal(show('zh-TW', log.detailed),
    '使用兌換碼 EVERYTHING，獲得 代幣 +12,500、CPU +150%、記憶體 +4,096 MiB、硬碟 +10,240 MiB、資料庫 +2 個、備份 +3 個、額外端口 +1 個、伺服器 +1 台');
  assert.equal(show('en-US', log.detailed),
    'Redeemed code EVERYTHING and received Coins +12,500, CPU +150%, Memory +4,096 MiB, Disk +10,240 MiB, Databases +2, Backups +3, Extra ports +1, Servers +1');
});

test('only entries with recorded amounts open to a list of rewards', () => {
  show('zh-TW', '');
  assert.deepEqual(messages.redeemLogRewards({ detailed: '使用兌換碼 GIFT_1，獲得 coin +1500、additional_port +2' }), {
    code: 'GIFT_1',
    rewards: [{ name: 'coin', label: '代幣', amount: '+1,500' }, { name: 'additional_port', label: '額外端口', amount: '+2 個' }],
  });
  for (const detailed of ['使用兌換碼 GIFT_1', '使用兌換碼 GIFT_1，沒有獲得資源', '花費 5 代幣擴充 cpu +100', '']) {
    assert.equal(messages.redeemLogRewards({ detailed }), null, detailed);
  }
});

test('the receipt lists only what the code gave', () => {
  show('zh-TW', '');
  const prizes = { coin: 100, cpu: 0, ram: 2048, disk: 0, databases: 0, backup: 0, additional_port: 0, max_server: 1 };
  assert.deepEqual(messages.redeemRewards({ code: 'GIFT', prizes }), {
    code: 'GIFT',
    rewards: [
      { name: 'coin', label: '代幣', amount: '+100' },
      { name: 'ram', label: '記憶體', amount: '+2,048 MiB' },
      { name: 'max_server', label: '伺服器', amount: '+1 台' },
    ],
  });
  assert.deepEqual(messages.redeemRewards({ code: 'EMPTY', prizes: { coin: 0 } }).rewards, []);
});

test('changing a code later leaves the recorded amounts alone', async () => {
  await db.createRedeemCode({ code: 'EDITED', type: 'reusable', max_uses: 0, prize_coin: 100, prize_cpu: 50 });
  await db.redeemCodeForUser(memberId, 'EDITED');
  await db.updateRedeemCode('EDITED', { type: 'reusable', max_uses: 0, prize_coin: 999 });
  assert.equal((await lastLog()).detailed, '使用兌換碼 EDITED，獲得 coin +100、cpu +50');
});

test('a code without rewards and a refused code add no amounts', async () => {
  await db.createRedeemCode({ code: 'NOTHING', type: 'reusable', max_uses: 0 });
  const earlier = await balance();
  await db.redeemCodeForUser(memberId, 'NOTHING');
  const log = await lastLog();
  assert.equal(log.detailed, '使用兌換碼 NOTHING，沒有獲得資源');
  assert.equal(show('zh-TW', log.detailed), '使用兌換碼 NOTHING，沒有獲得代幣或資源');

  await assert.rejects(db.redeemCodeForUser(memberId, 'NOTHING'), { message: 'REDEEM_CODE_ALREADY_USED' });
  assert.deepEqual(await balance(), earlier);
  assert.equal((await db.listUserLogs(memberId, { type: 'redeem', q: 'NOTHING' })).length, 1);
});

test('entries from before amounts were recorded say so and show no numbers', () => {
  assert.equal(show('zh-TW', '使用兌換碼 SUMMER-2026'), '使用兌換碼 SUMMER-2026（當時未記錄獲得內容）');
  assert.equal(show('en-US', '使用兌換碼 SUMMER-2026'), 'Redeemed code SUMMER-2026 (rewards were not recorded at the time)');
});
