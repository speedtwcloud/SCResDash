const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { main } = require('../scripts/user-admin');

test('admin menu lists, grants, checks, and removes roles in an existing database', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-admin-menu-'));
  Object.assign(process.env, {
    DATABASE_DRIVER: 'sqlite', DATABASE_PATH: path.join(directory, 'dash.sqlite'), DATABASE_AUTO_INIT: 'false',
    PANEL_PROVIDER: 'pterodactyl', PANEL_URL: '', PANEL_APPLICATION_API_KEY: '',
  });
  const db = require('../src/db');
  t.after(async () => {
    await db.close();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  });

  await db.init({ initialize: true });
  const userId = '100000000000000001';
  await db.upsertUserFromDiscord({ discord_id: userId, discord_name: 'Example member', email: 'member@example.test' });
  await db.close();

  const output = [];
  const errors = [];
  t.mock.method(console, 'log', (line) => output.push(line));
  t.mock.method(console, 'error', (line) => errors.push(line));
  const answers = ['9', '3', '1', 'bad-id', '7', '', '1', '1', '1', userId, '3', '4', userId, '2', userId, '3', '0'];
  const prompts = [];
  let closed = false;
  await main([], { prompts: {
    ask: async (label) => {
      prompts.push(label);
      assert(answers.length, 'Unexpected prompt');
      return answers.shift();
    },
    close: () => { closed = true; },
  } });
  assert(closed);
  assert.equal(answers.length, 0);
  assert.equal(output[0], 'Dash Admin');
  assert(output.includes('  1. Add admin'));
  assert(output.includes('  3. Admin list'));
  assert(output.includes('Choose a listed number.'));
  assert.equal(output.filter((line) => line === 'No admins found.').length, 2);
  assert(output.includes(`${userId}  Example member`));
  assert(output.includes(`Example member (${userId}): admin`));
  assert(output.includes(`Example member (${userId}) already has this role (admin).`));
  assert.deepEqual(prompts.slice(3, 6), Array(3).fill('Number or Discord ID (Enter to go back): '));
  assert(output.some((line) => line.startsWith(`  1. Example member (${userId}), first sign-in 20`)));
  assert(output.includes('Nobody can be added yet. Sign in to Dash with Discord first.'), 'administrators are not offered again');
  assert.equal(errors.length, 2);
  assert.match(errors[0], /numeric Discord user ID/);
  await db.init();
  assert.equal((await db.getUser(userId)).admin, 0);
  assert.deepEqual((await db.listAdminLogs()).map((entry) => entry.operate_type).sort(), ['admin_demote', 'admin_promote']);
});
