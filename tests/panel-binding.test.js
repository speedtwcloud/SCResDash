const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-panel-binding-test-'));
for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) {
  process.env[name] = '';
}
Object.assign(process.env, {
  DATABASE_PATH: path.join(directory, 'dash.sqlite'),
  PANEL_PROVIDER: 'pterodactyl',
  PANEL_URL: 'https://pterodactyl.example.test',
});
const env = require('../src/env');
const db = require('../src/db');

after(async () => {
  await db.close();
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
  fs.rmSync(directory, { recursive: true, force: true });
});

test('an existing Pterodactyl account cannot silently point at Pelican', async () => {
  await db.init();
  await db.upsertUserFromDiscord({ discord_id: '123', discord_name: 'Member', email: 'member@example.test' });
  await db.updateUserPanelId('123', 7);
  await db.close();

  env.panelProvider = 'pelican';
  env.activePanel = { panelUrl: 'https://pelican.example.test', apiKey: 'test-key' };
  await assert.rejects(async () => await db.init(), /Panel provider or URL changed/);
  await db.close();
});
