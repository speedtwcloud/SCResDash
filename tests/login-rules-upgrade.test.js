// A database from before the sign-in rules could be saved keeps working after an upgrade.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { databaseFixture } = require('./database-fixture');

test('an older database gets empty rule columns from db:init and must not start without them', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-login-rules-upgrade-'));
  const fixture = databaseFixture(path.join(directory, 'old.sqlite'));
  Object.assign(process.env, { PANEL_PROVIDER: 'pterodactyl', PANEL_URL: '', PANEL_APPLICATION_API_KEY: '' });
  const db = require('../src/db');
  const env = require('../src/env');
  const { openDatabase } = require('../src/database');
  const names = ['login_require_guild', 'login_auto_join', 'login_require_role'];
  const none = { requireGuild: null, autoJoin: null, requireRole: null };
  try {
    await fixture.setup();
    await db.init({ initialize: true });
    assert.deepEqual(await db.getLoginRules(), none, 'A new site follows .env');
    await db.updateConfig({ name: 'Old site', default_coin: 7 });
    await db.close();

    const old = await openDatabase(env.database);
    for (const name of names) await old.exec(`ALTER TABLE config DROP COLUMN ${name}`);
    old.close();

    // MySQL sites, and SQLite sites that turned automatic setup off, start this way.
    await assert.rejects(async () => await db.init({ initialize: false }), /schema is outdated\. Run npm run db:init/);
    await db.init({ initialize: true });
    assert.deepEqual(await db.getLoginRules(), none);
    assert.deepEqual([(await db.getConfig()).name, (await db.getConfig()).default_coin], ['Old site', 7]);
    await db.saveLoginRules({ requireGuild: true, autoJoin: false, requireRole: true });
    await db.close();
    await db.init({ initialize: false });
    assert.deepEqual(await db.getLoginRules(), { requireGuild: true, autoJoin: false, requireRole: true });
    await db.init({ initialize: true });
    assert.deepEqual(await db.getLoginRules(), { requireGuild: true, autoJoin: false, requireRole: true }, 'Running it again keeps the saved rules');
  } finally {
    await db.close();
    await fixture.cleanup();
    assert.ok(path.basename(directory).startsWith('dash-login-rules-upgrade-'));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
