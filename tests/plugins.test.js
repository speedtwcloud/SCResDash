const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-plugins-test-'));
Object.assign(process.env, { DASH_PLUGINS_DIR: path.join(directory, 'plugins'), DASH_FORCE_DEFAULT_THEME: '0' });
const manifest = require('../src/services/pluginManifest');
const plugins = require('../src/services/plugins');

const examples = path.join(__dirname, '../examples/plugins');
const packages = path.join(process.env.DASH_PLUGINS_DIR, 'packages');
const notice = require('../examples/plugins/dashboard-notice/plugin.json');

after(() => {
  assert.ok(path.basename(directory).startsWith('dash-plugins-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

function writePackage(id, version, files) {
  const target = path.join(packages, id, version);
  fs.mkdirSync(target, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(target, name)), { recursive: true });
    fs.writeFileSync(path.join(target, name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return target;
}

function rejection(callback) {
  try { callback(); } catch (error) { return { code: error.message, field: error.field, detail: error.detail }; }
  assert.fail('Expected the manifest to be rejected.');
}

test('every bundled example package passes the same validation Dash uses', () => {
  for (const name of fs.readdirSync(examples)) {
    const item = manifest.readManifestFile(path.join(examples, name));
    assert.equal(item.id, name);
    assert.ok(manifest.compatible(item), name);
  }
});

test('a theme loads after SpeedCloud, which also replaces it when it cannot be used', async () => {
  const builtin = await plugins.themeAssets(plugins.publicTheme());
  assert.equal(builtin.scripts.length, 1);
  assert.ok(builtin.styles.length);
  for (const file of [...builtin.styles, ...builtin.scripts]) {
    assert.equal(file.base, true);
    assert.match(file.url, /^\/_dash-theme\/default\//);
  }

  const theme = { id: 'layered', version: '1.0.0', styles: ['theme.css'], script: 'theme.js' };
  writePackage(theme.id, theme.version, { 'theme.css': '', 'theme.js': '' });
  const layered = await plugins.themeAssets(theme);
  for (const [key, name] of [['styles', 'theme.css'], ['scripts', 'theme.js']]) {
    assert.deepEqual(layered[key].slice(0, -1), builtin[key]);
    assert.equal(layered[key].at(-1).base, false);
    assert.ok(layered[key].at(-1).url.startsWith(`/_dash-theme/layered/1.0.0/${name}?v=`));
  }
  fs.rmSync(path.join(packages, theme.id), { recursive: true });

  assert.equal(plugins.publicTheme(true).id, 'default');
  process.env.DASH_FORCE_DEFAULT_THEME = '1';
  try { assert.equal(plugins.publicTheme().id, 'default'); } finally { process.env.DASH_FORCE_DEFAULT_THEME = '0'; }
});

test('manifest errors name the field that needs fixing', () => {
  const cases = [
    [{ ...notice, id: 'Bad id' }, 'PLUGIN_MANIFEST_INVALID', 'id'],
    [{ ...notice, id: 'default' }, 'PLUGIN_MANIFEST_INVALID', 'id'],
    [{ ...notice, version: '1.0' }, 'PLUGIN_MANIFEST_INVALID', 'version'],
    [{ ...notice, category: 'widget' }, 'PLUGIN_MANIFEST_INVALID', 'category'],
    [{ ...notice, apiVersion: 2 }, 'PLUGIN_INCOMPATIBLE', 'apiVersion'],
    [{ ...notice, name: ' ' }, 'PLUGIN_MANIFEST_INVALID', 'name'],
    [{ ...notice, author: 'x'.repeat(101) }, 'PLUGIN_MANIFEST_INVALID', 'author'],
    [{ ...notice, dashboardCard: { title: 'Title' } }, 'PLUGIN_MANIFEST_INVALID', 'dashboardCard.body'],
    [{ ...notice, dashboardCard: { ...notice.dashboardCard, url: 'javascript:alert(1)', linkLabel: 'Open' } }, 'PLUGIN_MANIFEST_INVALID', 'dashboardCard.url'],
    [{ ...notice, dashboardCard: { ...notice.dashboardCard, url: 'https://example.com' } }, 'PLUGIN_MANIFEST_INVALID', 'dashboardCard.linkLabel'],
    [{ ...notice, category: 'language', locale: { code: 'en-US', name: 'English', direction: 'ltr', messages: { a: 'b' } } }, 'PLUGIN_MANIFEST_INVALID', 'locale.code'],
    [{ ...notice, category: 'language', locale: { code: 'ja-JP', name: '日本語', direction: 'down', messages: { a: 'b' } } }, 'PLUGIN_MANIFEST_INVALID', 'locale.direction'],
    [{ ...notice, category: 'language', locale: { code: 'ja-JP', name: '日本語', direction: 'ltr', messages: { 'nav.home': 3 } } }, 'PLUGIN_MANIFEST_INVALID', 'locale.messages.nav.home'],
    [{ ...notice, category: 'theme', styles: ['theme.css'] }, 'PLUGIN_THEME_HOST_INSTALL', undefined],
  ];
  for (const [input, code, field] of cases) {
    assert.deepEqual(rejection(() => manifest.normalize(input)), { code, field, detail: undefined }, JSON.stringify(input));
  }
  const theme = writePackage('validate-theme', '1.0.0', { 'plugin.json': {}, 'theme.css': 'body {}', 'broken.js': 'window.x = ;' });
  const base = { id: 'validate-theme', version: '1.0.0', apiVersion: 1, category: 'theme', name: 'Theme' };
  assert.deepEqual(rejection(() => manifest.normalize({ ...base, styles: ['theme.css', 'missing.css'] }, theme)),
    { code: 'PLUGIN_ASSET_INVALID', field: 'styles[1]', detail: 'ENOENT' });
  assert.equal(rejection(() => manifest.normalize({ ...base, styles: ['../outside.css'] }, theme)).field, 'styles[0]');
  const syntax = rejection(() => manifest.normalize({ ...base, script: 'broken.js' }, theme));
  assert.equal(syntax.field, 'script');
  assert.match(syntax.detail, /Unexpected token/);
  assert.equal(rejection(() => manifest.normalize({ ...base, styles: ['theme.css'], baseStyles: 'yes' }, theme)).field, 'baseStyles');
  assert.equal(manifest.normalize({ ...base, styles: ['theme.css'], baseStyles: false }, theme).baseStyles, false);
  const credit = (value) => manifest.normalize({ ...base, styles: ['theme.css'], credit: value }, theme).credit;
  assert.deepEqual(credit({ text: ' Made by Moon ', link: 'ignored' }), { text: 'Made by Moon' });
  assert.deepEqual(credit({ text: 'Moon', url: 'https://example.com' }), { text: 'Moon', url: 'https://example.com/' });
  for (const [value, field] of [
    ['Moon', 'credit'], [{}, 'credit.text'], [{ text: ' ' }, 'credit.text'], [{ text: 'x'.repeat(101) }, 'credit.text'],
    [{ text: 'Moon', url: 'javascript:alert(1)' }, 'credit.url'], [{ text: 'Moon', url: 'https://me:pw@example.com' }, 'credit.url'],
  ]) assert.equal(rejection(() => credit(value)).field, field, JSON.stringify(value));
  fs.rmSync(path.join(packages, 'validate-theme'), { recursive: true });
});

test('the catalog explains unreadable host packages and reports available updates', () => {
  writePackage('dashboard-notice', '1.0.0', { 'plugin.json': notice });
  writePackage('dashboard-notice', '1.2.0', { 'plugin.json': { ...notice, version: '1.2.0' } });
  writePackage('dashboard-notice', '9.0.0', { 'plugin.json': { ...notice, version: '9.0.0', minDashVersion: '99.0.0' } });
  writePackage('copied-notice', '2.0.0', { 'plugin.json': { ...notice, id: 'copied-notice', version: '1.0.0' } });
  writePackage('broken-json', '1.0.0', { 'plugin.json': '{ "id": ' });
  writePackage('missing-style', '1.0.0', { 'plugin.json': { ...notice, id: 'missing-style', category: 'theme', styles: ['theme.css'] } });
  writePackage('notice-draft', 'latest', { 'plugin.json': notice });
  fs.mkdirSync(path.join(packages, 'My Theme'), { recursive: true });

  assert.equal(plugins.applyAction({ id: notice.id, action: 'install', version: '1.0.0' }).version, '1.0.0');
  const { items, issues, dashVersion } = plugins.catalog();
  assert.equal(dashVersion, manifest.DASH_VERSION);
  const item = items.find(entry => entry.id === notice.id);
  assert.equal(item.installed, '1.0.0');
  assert.equal(item.latest, '1.2.0');
  assert.equal(item.updateAvailable, true);
  assert.deepEqual(item.versions.map(option => option.compatible), [false, true, true]);
  assert.equal(item.versions[0].minDashVersion, '99.0.0');
  assert.deepEqual(issues.map(({ id, version, error, field }) => [id, version, error, field]), [
    ['broken-json', '1.0.0', 'PLUGIN_MANIFEST_INVALID', 'plugin.json'],
    ['copied-notice', '2.0.0', 'PLUGIN_PATH_INVALID', 'version'],
    ['missing-style', '1.0.0', 'PLUGIN_ASSET_INVALID', 'styles[0]'],
    ['My Theme', null, 'PLUGIN_PATH_INVALID', 'id'],
    ['notice-draft', 'latest', 'PLUGIN_PATH_INVALID', 'version'],
  ].sort((a, b) => a[0].localeCompare(b[0]) || String(a[1]).localeCompare(String(b[1]))));
  assert.ok(!items.some(entry => ['broken-json', 'copied-notice', 'missing-style'].includes(entry.id)));

  assert.equal(plugins.applyAction({ id: notice.id, action: 'update', version: '1.2.0' }).version, '1.2.0');
  const updated = plugins.catalog().items.find(entry => entry.id === notice.id);
  assert.equal(updated.updateAvailable, false);
  assert.deepEqual(plugins.applyAction({ id: notice.id, action: 'uninstall' }), { id: notice.id, action: 'uninstall', version: '1.2.0' });
  for (const id of ['dashboard-notice', 'copied-notice', 'broken-json', 'missing-style', 'notice-draft', 'My Theme']) {
    fs.rmSync(path.join(packages, id), { recursive: true });
  }
});

test('a stale write lock left by a crash is replaced while a recent one still blocks', () => {
  writePackage('lock-notice', '1.0.0', { 'plugin.json': { ...notice, id: 'lock-notice' } });
  const lock = path.join(process.env.DASH_PLUGINS_DIR, 'write.lock');
  fs.writeFileSync(lock, '');
  assert.equal(rejection(() => plugins.applyAction({ id: 'lock-notice', action: 'install', version: '1.0.0' })).code, 'PLUGIN_BUSY');
  const old = new Date(Date.now() - 11 * 60 * 1000);
  fs.utimesSync(lock, old, old);
  assert.equal(plugins.applyAction({ id: 'lock-notice', action: 'install', version: '1.0.0' }).version, '1.0.0');
  assert.ok(!fs.existsSync(lock));
  plugins.applyAction({ id: 'lock-notice', action: 'remove' });
});

test('plugin:check validates directories and ZIPs and points to the failing field', () => {
  const script = path.join(__dirname, '../scripts/plugin-check.js');
  const run = (...args) => spawnSync(process.execPath, [script, '--json', ...args], { encoding: 'utf8', windowsHide: true });
  const valid = run(...fs.readdirSync(examples).map(name => path.join(examples, name)));
  assert.equal(valid.status, 0, valid.stderr);
  assert.ok(JSON.parse(valid.stdout).results.every(result => result.ok));

  const broken = writePackage('broken-card', '1.0.0', { 'plugin.json': { ...notice, id: 'broken-card', dashboardCard: { title: 'Missing body' } } });
  const result = run(broken);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout).results[0].errors.map(({ code, field }) => [code, field]),
    [['PLUGIN_MANIFEST_INVALID', 'dashboardCard.body']]);
  const misplaced = writePackage('right-name', '1.0.0', { 'plugin.json': { ...notice, id: 'wrong-name' } });
  assert.deepEqual(JSON.parse(run(misplaced).stdout).results[0].errors.map(({ code, field }) => [code, field]),
    [['PLUGIN_PATH_INVALID', 'id']]);
  const notZip = path.join(directory, 'package.zip');
  fs.writeFileSync(notZip, 'not a zip');
  assert.equal(JSON.parse(run(notZip).stdout).results[0].errors[0].code, 'PLUGIN_ARCHIVE_INVALID');
  fs.rmSync(path.join(packages, 'broken-card'), { recursive: true });
  fs.rmSync(path.join(packages, 'right-name'), { recursive: true });
});
