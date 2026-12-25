const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-branding-test-'));
for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) {
  process.env[name] = '';
}
process.env.DATABASE_PATH = path.join(directory, 'dash.sqlite');
const db = require('../src/db');

after(async () => {
  await db.close();
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
  fs.rmSync(directory, { recursive: true, force: true });
});

test('bundled old branding paths migrate once and later choices stay literal', async () => {
  await db.init();
  assert.equal((await db.getConfig()).ico, '/assets/brand/speedcloud-avatar.svg');
  assert.equal((await db.getConfig()).sidebar_banner, '/assets/brand/speedcloud-header-light.svg');
  assert.equal((await db.getConfig()).light_hex_color, '#f3f7ff');
  await db.close();
  const raw = new DatabaseSync(process.env.DATABASE_PATH);
  raw.exec(`DELETE FROM app_migration WHERE name = 'current-branding-settings'`);
  raw.exec(`UPDATE config SET
    ico = '/assets/brand/speedcloud-logo.png',
    banner = '/assets/brand/login-banner.png',
    sidebar_banner = '/assets/brand/speedcloud-lockup-dark.png',
    light_hex_color = '#eef7f8', deep_hex_color = '#071316'
    WHERE id = 1`);
  raw.close();

  await db.init();
  assert.equal((await db.getConfig()).ico, '/assets/brand/speedcloud-avatar.svg');
  assert.equal((await db.getConfig()).banner, '/assets/brand/speedcloud-header-light.svg');
  assert.equal((await db.getConfig()).sidebar_banner, '/assets/brand/speedcloud-header-light.svg');
  assert.equal((await db.getConfig()).light_hex_color, '#f3f7ff');
  assert.equal((await db.getConfig()).deep_hex_color, '#20243c');
  await db.close();

  const custom = new DatabaseSync(process.env.DATABASE_PATH);
  custom.exec(`DELETE FROM app_migration WHERE name = 'current-branding-settings'`);
  custom.exec(`UPDATE config SET ico = '/assets/custom/icon.svg', sidebar_banner = '/assets/custom/header.svg', light_hex_color = '#123456' WHERE id = 1`);
  custom.close();
  await db.init();
  assert.equal((await db.getConfig()).ico, '/assets/custom/icon.svg');
  assert.equal((await db.getConfig()).sidebar_banner, '/assets/custom/header.svg');
  assert.equal((await db.getConfig()).light_hex_color, '#123456');
  await db.updateConfig({ ico: '/assets/brand/speedcloud-logo.png', light_hex_color: '#eef7f8' });
  await db.close();
  await db.init();
  assert.equal((await db.getConfig()).ico, '/assets/brand/speedcloud-logo.png');
  assert.equal((await db.getConfig()).sidebar_banner, '/assets/custom/header.svg');
  assert.equal((await db.getConfig()).light_hex_color, '#eef7f8');
});

test('images that no longer ship are replaced once by the closest default', async () => {
  await db.close();
  const raw = new DatabaseSync(process.env.DATABASE_PATH);
  raw.exec("DELETE FROM app_migration WHERE name = 'removed-bundled-images'");
  raw.exec(`UPDATE config SET ico = '/assets/brand/favicon.png', banner = '/assets/brand/speedcloud-lockup.svg',
    sidebar_banner = '/assets/custom/header.svg', background = '/assets/brand/speedcloud-logo.png' WHERE id = 1`);
  raw.close();
  await db.init();
  const config = await db.getConfig();
  assert.equal(config.ico, '/assets/brand/speedcloud-avatar.svg');
  assert.equal(config.banner, '/assets/brand/speedcloud-header-light.svg');
  assert.equal(config.sidebar_banner, '/assets/custom/header.svg');
  assert.equal(config.background, '/assets/brand/speedcloud-logo.svg');
});

test('only the default brand images ship', () => {
  const assets = path.join(__dirname, '../public/assets');
  const images = fs.readdirSync(assets, { recursive: true }).map(String).filter((name) => /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(name));
  assert.deepEqual(images.map((name) => name.replaceAll('\\', '/')).sort(), [
    'brand/speedcloud-avatar.svg', 'brand/speedcloud-favicon.svg',
    'brand/speedcloud-header-dark.svg', 'brand/speedcloud-header-light.svg',
    'brand/speedcloud-logo.svg', 'brand/speedcloud-mark.svg',
    'brand/speedcloud-stacked-dark.svg', 'brand/speedcloud-stacked-light.svg',
  ]);
});

test('the brand resolver respects saved icon and header paths', () => {
  global.window = global;
  require('../public/assets/brand.js');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/brand/speedcloud-logo.png', 'icon', '#ffffff'), '/assets/brand/speedcloud-logo.png');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/brand/speedcloud-lockup-dark.png', 'lockup', '#ffffff'), '/assets/brand/speedcloud-lockup-dark.png');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/custom/icon.svg', 'favicon', '#ffffff'), '/assets/custom/icon.svg');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/brand/speedcloud-header-light.svg', 'lockup', '#10141f'), '/assets/brand/speedcloud-header-dark.svg');
});

test('the bundled wordmark is kept for SpeedCloud and chosen images are kept for every site', () => {
  const { resolve, usesSiteName, markRole } = global.SpeedCloudBrand;
  const wordmark = '/assets/brand/speedcloud-header-light.svg';
  assert.equal(usesSiteName(wordmark, 'ExampleHost'), true);
  assert.equal(usesSiteName('', 'SCResDash'), true);
  assert.equal(usesSiteName(wordmark, ' speedcloud '), false);
  assert.equal(usesSiteName('/assets/custom/header.svg', 'ExampleHost'), false);
  assert.equal(usesSiteName('/assets/brand/speedcloud-lockup.svg', 'ExampleHost'), false);
  assert.equal(markRole(''), 'mark');
  assert.equal(markRole('/assets/brand/speedcloud-avatar.svg'), 'mark');
  assert.equal(markRole('/assets/custom/icon.svg'), 'icon');
  assert.equal(resolve('/assets/brand/speedcloud-avatar.svg', 'mark', '#ffffff'), '/assets/brand/speedcloud-mark.svg');
});
