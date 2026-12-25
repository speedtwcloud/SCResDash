const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { once } = require('node:events');
const { databaseFixture } = require('./database-fixture');
const { fileHash } = require('../src/lib/http');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-site-brand-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) {
  if (!/^(DATABASE|MYSQL)_/.test(name)) process.env[name] = '';
}
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
let server;
let base;

before(async () => {
  await fixture.setup();
  // Exercise the production router on an ephemeral loopback port.
  const createServer = http.createServer;
  http.createServer = (...args) => {
    server = createServer(...args);
    const listen = server.listen;
    server.listen = () => listen.call(server, 0, '127.0.0.1');
    return server;
  };
  try { require('../src/server'); } finally { http.createServer = createServer; }
  if (!server.listening) await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  await db.close();
  await fixture.cleanup();
  fs.rmSync(directory, { recursive: true, force: true });
});

const page = async () => (await fetch(`${base}/auth/login`)).text();

test('the page title, icon and loading screen follow the site settings', async () => {
  const initial = await page();
  assert.match(initial, /<title>SCResDash<\/title>/);
  assert.match(initial, /class="boot-mark" src="\/assets\/brand\/speedcloud-mark\.svg\?v=[\w-]+"/);
  assert.match(initial, /<strong class="boot-name">SCResDash<\/strong>/);
  assert.doesNotMatch(initial, /speedcloud-stacked/);

  await db.updateConfig({ name: 'ExampleHost', ico: '/assets/custom/icon.png' });
  const renamed = await page();
  assert.match(renamed, /<title>ExampleHost<\/title>/);
  assert.match(renamed, /<link rel="icon" href="\/assets\/custom\/icon\.png" \/>/);
  assert.match(renamed, /class="boot-mark" src="\/assets\/custom\/icon\.png"/);

  await db.updateConfig({ name: 'SpeedCloud', ico: '/assets/brand/speedcloud-avatar.svg' });
  const original = await page();
  assert.match(original, /<title>SpeedCloud<\/title>/);
  assert.match(original, /speedcloud-stacked-light\.svg/);
  assert.doesNotMatch(original, /boot-name/);
});

test('a site name is inserted as text, including replacement patterns', async () => {
  await db.updateConfig({ name: '</title><script>x</script> $& "A"', ico: '/assets/brand/speedcloud-avatar.svg' });
  const html = await page();
  assert.ok(html.includes('<title>&#60;/title&#62;&#60;script&#62;x&#60;/script&#62; $&#38; &#34;A&#34;</title>'));
  assert.ok(!html.includes('<script>x'));
});

test('the page still opens with the configured name when the settings cannot be read', async (t) => {
  t.mock.method(db, 'getConfig', async () => { throw new Error('database down'); });
  assert.match(await page(), /<title>SCResDash<\/title>/);
  t.mock.method(db, 'getConfig', () => new Promise(() => {}));
  assert.match(await page(), /<title>SCResDash<\/title>/);
});

test('only the rescue page is served without SpeedCloud', async () => {
  const rescue = await (await fetch(`${base}/admin/settings/plugins?theme=default`)).text();
  assert.match(rescue, /data-site-theme="_recovery"/);
  assert.match(rescue, /\/assets\/default-theme\.css/);
  assert.doesNotMatch(rescue, /_dash-theme/);
  assert.doesNotMatch(await page(), /\/assets\/default-theme\.css/);
});

test('the page links every theme file with its content hash, so an updated theme is fetched at once', async () => {
  const urls = [...(await page()).matchAll(/data-theme-(?:asset|base) (?:href|src)="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(urls.some((url) => url.includes('/theme.js?')) && urls.some((url) => url.includes('.css?')));
  for (const url of urls) {
    const [pathname, version] = url.split('?v=');
    const file = path.join(__dirname, '../src/themes/speedcloud', path.basename(pathname));
    assert.equal(version, (await fileHash(file)).slice(0, 12), pathname);
    const response = await fetch(base + url);
    assert.equal(response.status, 200, url);
    assert.equal(await response.text(), fs.readFileSync(file, 'utf8'), url);
  }
});
