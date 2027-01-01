const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-admin-list-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');

const id = (number) => `5000000000000000${String(number).padStart(2, '0')}`;
const day = 24 * 60 * 60 * 1000;
const iso = (offset) => new Date(Date.now() + offset).toISOString();

before(async () => {
  await fixture.setup();
  await db.init();
  // 30 members: 1–3 have not finished sign-up, 4 is banned, 5 had a ban that ended.
  for (let number = 1; number <= 30; number += 1) {
    await db.upsertUserFromDiscord(
      { discord_id: id(number), discord_name: `Player ${String(number).padStart(2, '0')}`, email: `p${number}@example.test`, avatar_url: '' },
      { inDiscord: number !== 1 && number !== 3, agreeTerms: number !== 2 && number !== 3 },
    );
    await db.updateUserResources(id(number), { coin: number * 10 });
  }
  await db.updateUserAdmin(id(30), true);
  await db.setUserBan(id(4), { ban: true, ban_reason: 'spam', ban_expiry: 'never' });
  await db.setUserBan(id(5), { ban: true, ban_reason: 'spam', ban_expiry: iso(-day) });
  await db.updateUserPanelId(id(7), 9137);

  const code = async (values) => await db.createRedeemCode({ type: 'reusable', max_uses: 0, ...values });
  for (let number = 1; number <= 12; number += 1) await code({ code: `BULK-${String(number).padStart(2, '0')}` });
  await code({ code: 'LATER', valid_from: iso(day) });
  await code({ code: 'ENDED', valid_until: iso(-day) });
  await code({ code: 'FULL', type: 'single', max_uses: 1 });
  await code({ code: 'OFF' });
  await code({ code: '100%_OFF' });
  await db.setRedeemCodeActive('OFF', false);
  await db.redeemCodeForUser(id(6), 'FULL');
});

after(async () => {
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-admin-list-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

test('admin users page in SQL and report the full total', async () => {
  const first = await db.listAdminUserPage({ size: 10 });
  assert.equal(first.total, 30);
  assert.equal(first.items.length, 10);
  assert.equal(first.page, 1);
  const last = await db.listAdminUserPage({ size: 10, page: 3 });
  assert.equal(last.items.length, 10);
  const seen = new Set([...first.items, ...(await db.listAdminUserPage({ size: 10, page: 2 })).items, ...last.items].map((user) => user.discord_id));
  assert.equal(seen.size, 30);
  // A page past the end shows the last page instead of an empty table.
  assert.equal((await db.listAdminUserPage({ size: 10, page: 99 })).page, 3);
  assert.equal((await db.listAdminUserPage({ size: 5000 })).size, 100);
});

test('admin user search covers name, email, Discord id and panel id', async () => {
  assert.deepEqual((await db.listAdminUserPage({ q: 'player 12' })).items.map((user) => user.discord_id), [id(12)]);
  assert.deepEqual((await db.listAdminUserPage({ q: 'P13@EXAMPLE' })).items.map((user) => user.discord_id), [id(13)]);
  assert.deepEqual((await db.listAdminUserPage({ q: id(14) })).items.map((user) => user.discord_id), [id(14)]);
  assert.deepEqual((await db.listAdminUserPage({ q: '9137' })).items.map((user) => user.discord_id), [id(7)]);
  assert.equal((await db.listAdminUserPage({ q: '%' })).total, 0);
});

test('admin user filters match the status shown in the table', async () => {
  const ids = async (options) => (await db.listAdminUserPage({ size: 100, ...options })).items.map((user) => user.discord_id).sort();
  assert.deepEqual(await ids({ status: 'banned' }), [id(4)]);
  assert.deepEqual(await ids({ status: 'incomplete' }), [id(1), id(2), id(3)]);
  assert.equal((await ids({ status: 'normal' })).length, 26);
  assert.ok((await ids({ status: 'normal' })).includes(id(5)));
  assert.deepEqual(await ids({ role: 'yes' }), [id(30)]);
  assert.deepEqual(await ids({ guild: 'no' }), [id(1), id(3)]);
  assert.deepEqual(await ids({ terms: 'no', guild: 'yes' }), [id(2)]);
  assert.deepEqual((await db.listAdminUserPage({ order: 'coins', size: 2 })).items.map((user) => user.coin), [300, 290]);
  assert.equal((await db.listAdminUserPage({ order: 'name', size: 1 })).items[0].discord_id, id(1));
});

test('admin redeem codes are searched, filtered and paged in SQL', async () => {
  const page = await db.listAdminRedeemCodePage({ size: 10 });
  assert.equal(page.total, 17);
  assert.equal(page.items.length, 10);
  assert.deepEqual((await db.listAdminRedeemCodePage({ q: 'bulk-1' })).items.map((code) => code.code).sort(), ['BULK-10', 'BULK-11', 'BULK-12']);
  assert.deepEqual((await db.listAdminRedeemCodePage({ q: '100%' })).items.map((code) => code.code), ['100%_OFF']);
  assert.deepEqual((await db.listAdminRedeemCodePage({ q: '_' })).items.map((code) => code.code), ['100%_OFF']);
  const status = async (value) => (await db.listAdminRedeemCodePage({ status: value, size: 100 })).items.map((code) => code.code).sort();
  assert.deepEqual(await status('pending'), ['LATER']);
  assert.deepEqual(await status('expired'), ['ENDED']);
  assert.deepEqual(await status('inactive'), ['OFF']);
  assert.deepEqual(await status('exhausted'), ['FULL']);
  assert.equal((await status('good')).length, 13);
  assert.deepEqual((await db.listAdminRedeemCodePage({ type: 'single', size: 100 })).items.map((code) => code.code), ['FULL']);
});

test('a node renamed on the panel keeps only a display name that an administrator chose', async () => {
  const node = { id: 41, name: 'node-a', fqdn: 'a.example.test', memory: 1024, disk: 1024 };
  await db.upsertNodeFromPanel(node);
  assert.equal((await db.upsertNodeFromPanel({ ...node, name: 'node-b' })).display_name, 'node-b');
  await db.updateAdminNode(41, { display_name: 'Taipei' });
  const renamed = await db.upsertNodeFromPanel({ ...node, name: 'node-c' });
  assert.equal(renamed.name, 'node-c');
  assert.equal(renamed.display_name, 'Taipei');
});
