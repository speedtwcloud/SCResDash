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
  db.init();
  // 30 members: 1–3 have not finished sign-up, 4 is banned, 5 had a ban that ended.
  for (let number = 1; number <= 30; number += 1) {
    db.upsertUserFromDiscord(
      { discord_id: id(number), discord_name: `Player ${String(number).padStart(2, '0')}`, email: `p${number}@example.test`, avatar_url: '' },
      { inDiscord: number !== 1 && number !== 3, agreeTerms: number !== 2 && number !== 3 },
    );
    db.updateUserResources(id(number), { coin: number * 10 });
  }
  db.updateUserAdmin(id(30), true);
  db.setUserBan(id(4), { ban: true, ban_reason: 'spam', ban_expiry: 'never' });
  db.setUserBan(id(5), { ban: true, ban_reason: 'spam', ban_expiry: iso(-day) });
  db.updateUserPanelId(id(7), 9137);

  const code = (values) => db.createRedeemCode({ type: 'reusable', max_uses: 0, ...values });
  for (let number = 1; number <= 12; number += 1) code({ code: `BULK-${String(number).padStart(2, '0')}` });
  code({ code: 'LATER', valid_from: iso(day) });
  code({ code: 'ENDED', valid_until: iso(-day) });
  code({ code: 'FULL', type: 'single', max_uses: 1 });
  code({ code: 'OFF' });
  code({ code: '100%_OFF' });
  db.setRedeemCodeActive('OFF', false);
  db.redeemCodeForUser(id(6), 'FULL');
});

after(async () => {
  db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-admin-list-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

test('admin users page in SQL and report the full total', () => {
  const first = db.listAdminUserPage({ size: 10 });
  assert.equal(first.total, 30);
  assert.equal(first.items.length, 10);
  assert.equal(first.page, 1);
  const last = db.listAdminUserPage({ size: 10, page: 3 });
  assert.equal(last.items.length, 10);
  const seen = new Set([...first.items, ...db.listAdminUserPage({ size: 10, page: 2 }).items, ...last.items].map((user) => user.discord_id));
  assert.equal(seen.size, 30);
  // A page past the end shows the last page instead of an empty table.
  assert.equal(db.listAdminUserPage({ size: 10, page: 99 }).page, 3);
  assert.equal(db.listAdminUserPage({ size: 5000 }).size, 100);
});

test('admin user search covers name, email, Discord id and panel id', () => {
  assert.deepEqual(db.listAdminUserPage({ q: 'player 12' }).items.map((user) => user.discord_id), [id(12)]);
  assert.deepEqual(db.listAdminUserPage({ q: 'P13@EXAMPLE' }).items.map((user) => user.discord_id), [id(13)]);
  assert.deepEqual(db.listAdminUserPage({ q: id(14) }).items.map((user) => user.discord_id), [id(14)]);
  assert.deepEqual(db.listAdminUserPage({ q: '9137' }).items.map((user) => user.discord_id), [id(7)]);
  assert.equal(db.listAdminUserPage({ q: '%' }).total, 0);
});

test('admin user filters match the status shown in the table', () => {
  const ids = (options) => db.listAdminUserPage({ size: 100, ...options }).items.map((user) => user.discord_id).sort();
  assert.deepEqual(ids({ status: 'banned' }), [id(4)]);
  assert.deepEqual(ids({ status: 'incomplete' }), [id(1), id(2), id(3)]);
  assert.equal(ids({ status: 'normal' }).length, 26);
  assert.ok(ids({ status: 'normal' }).includes(id(5)));
  assert.deepEqual(ids({ role: 'yes' }), [id(30)]);
  assert.deepEqual(ids({ guild: 'no' }), [id(1), id(3)]);
  assert.deepEqual(ids({ terms: 'no', guild: 'yes' }), [id(2)]);
  assert.deepEqual(db.listAdminUserPage({ order: 'coins', size: 2 }).items.map((user) => user.coin), [300, 290]);
  assert.equal(db.listAdminUserPage({ order: 'name', size: 1 }).items[0].discord_id, id(1));
});

test('admin redeem codes are searched, filtered and paged in SQL', () => {
  const page = db.listAdminRedeemCodePage({ size: 10 });
  assert.equal(page.total, 18); // 17 here plus the seeded WELCOME code
  assert.equal(page.items.length, 10);
  assert.deepEqual(db.listAdminRedeemCodePage({ q: 'bulk-1' }).items.map((code) => code.code).sort(), ['BULK-10', 'BULK-11', 'BULK-12']);
  assert.deepEqual(db.listAdminRedeemCodePage({ q: '100%' }).items.map((code) => code.code), ['100%_OFF']);
  assert.deepEqual(db.listAdminRedeemCodePage({ q: '_' }).items.map((code) => code.code), ['100%_OFF']);
  const status = (value) => db.listAdminRedeemCodePage({ status: value, size: 100 }).items.map((code) => code.code).sort();
  assert.deepEqual(status('pending'), ['LATER']);
  assert.deepEqual(status('expired'), ['ENDED']);
  assert.deepEqual(status('inactive'), ['OFF']);
  assert.deepEqual(status('exhausted'), ['FULL']);
  assert.equal(status('good').length, 14);
  assert.deepEqual(db.listAdminRedeemCodePage({ type: 'single', size: 100 }).items.map((code) => code.code), ['FULL']);
});
