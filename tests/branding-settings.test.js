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
  assert.equal((await db.getConfig()).banner, '');
  assert.equal((await db.getConfig()).sidebar_banner, '');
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
  assert.equal((await db.getConfig()).banner, '');
  assert.equal((await db.getConfig()).sidebar_banner, '');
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

test('images that no longer ship are replaced once by the matching default', async () => {
  await db.close();
  const raw = new DatabaseSync(process.env.DATABASE_PATH);
  raw.exec("DELETE FROM app_migration WHERE name = 'removed-bundled-images'");
  raw.exec(`UPDATE config SET ico = '/assets/brand/speedcloud-favicon.svg', banner = '/assets/brand/speedcloud-header-light.svg',
    sidebar_banner = '/assets/custom/header.svg', background = '/assets/brand/speedcloud-logo.png' WHERE id = 1`);
  raw.close();
  await db.init();
  const config = await db.getConfig();
  assert.equal(config.ico, '/assets/brand/speedcloud-avatar.svg');
  assert.equal(config.banner, '');
  assert.equal(config.sidebar_banner, '/assets/custom/header.svg');
  assert.equal(config.background, '/assets/brand/speedcloud-logo.svg');
});

test('only the default cloud icons ship', () => {
  const images = ['public', 'src'].flatMap((folder) => fs.readdirSync(path.join(__dirname, '..', folder), { recursive: true })
    .map((name) => `${folder}/${String(name).replaceAll('\\', '/')}`))
    .filter((name) => /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(name));
  assert.deepEqual(images.sort(), ['avatar', 'logo', 'mark'].map((name) => `public/assets/brand/speedcloud-${name}.svg`));
});

test('the brand resolver respects saved icon and header paths', () => {
  global.window = global;
  require('../public/assets/brand.js');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/brand/speedcloud-logo.png', 'icon'), '/assets/brand/speedcloud-logo.png');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/brand/speedcloud-lockup-dark.png', 'lockup'), '/assets/brand/speedcloud-lockup-dark.png');
  assert.equal(global.SpeedCloudBrand.resolve('/assets/custom/icon.svg', 'favicon'), '/assets/custom/icon.svg');
  for (const [role, image] of [['icon', 'avatar'], ['favicon', 'avatar'], ['mascot', 'logo'], ['lockup', 'mark']]) {
    assert.equal(global.SpeedCloudBrand.resolve('', role), `/assets/brand/speedcloud-${image}.svg`);
  }
});

test('a site logo saved as -light switches to its -dark version on dark surfaces only', () => {
  const { resolve } = global.SpeedCloudBrand;
  const logo = '/images/speedcloud-header-light.svg';
  assert.equal(resolve(logo, 'lockup', '#f3f7ff'), logo);
  assert.equal(resolve(logo, 'lockup', '#20243c'), '/images/speedcloud-header-dark.svg');
  assert.equal(resolve(logo, 'lockup'), logo);
  assert.equal(resolve(logo, 'icon', '#20243c'), logo);
  assert.equal(resolve('/images/logo.svg', 'lockup', '#20243c'), '/images/logo.svg');
  assert.equal(resolve('https://example.com/logo-light.svg', 'lockup', '#20243c'), 'https://example.com/logo-light.svg');
  assert.equal(resolve('', 'lockup', '#20243c'), '/assets/brand/speedcloud-mark.svg');
});

test('a site without its own logo shows its icon and name, whatever it is called', () => {
  const { resolve, usesSiteName, markRole } = global.SpeedCloudBrand;
  assert.equal(usesSiteName(''), true);
  assert.equal(usesSiteName(null), true);
  assert.equal(usesSiteName('/assets/brand/speedcloud-header-light.svg'), true);
  assert.equal(usesSiteName('/images/speedcloud-header-light.svg'), false);
  assert.equal(usesSiteName('/assets/custom/header.svg'), false);
  assert.equal(markRole(''), 'mark');
  assert.equal(markRole('/assets/brand/speedcloud-avatar.svg'), 'mark');
  assert.equal(markRole('/assets/custom/icon.svg'), 'icon');
  assert.equal(resolve('/assets/brand/speedcloud-avatar.svg', 'mark'), '/assets/brand/speedcloud-mark.svg');
});
