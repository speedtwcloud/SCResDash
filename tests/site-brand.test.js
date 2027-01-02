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

test('the page names the GSAP files of the installed package and the server sends them', async () => {
  const urls = [...(await page()).matchAll(/src="(\/vendor\/gsap\/[^"]+)"/g)].map((match) => match[1]);
  assert.ok(urls.length > 1);
  const response = await fetch(base + urls[0]);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.match(response.headers.get('content-type'), /^application\/javascript/);
  assert.match(await response.text(), /GSAP/);
  for (const hidden of ['/vendor/gsap/gsap.js', '/vendor/gsap/all.js', '/vendor/gsap/%2e%2e%2fpackage.json']) {
    assert.doesNotMatch((await fetch(base + hidden)).headers.get('content-type'), /javascript/, hidden);
  }
});

test('the page title, icon and loading screen follow the site settings', async () => {
  const initial = await page();
  assert.match(initial, /<title>SCResDash<\/title>/);
  assert.match(initial, /class="boot-mark" src="\/assets\/brand\/speedcloud-mark\.svg\?v=[\w-]+"/);
  assert.match(initial, /<strong class="boot-name">SCResDash<\/strong>/);

  await db.updateConfig({ name: 'ExampleHost', ico: '/assets/custom/icon.png' });
  const renamed = await page();
  assert.match(renamed, /<title>ExampleHost<\/title>/);
  assert.match(renamed, /<link rel="icon" href="\/assets\/custom\/icon\.png" \/>/);
  assert.match(renamed, /class="boot-mark" src="\/assets\/custom\/icon\.png"/);

  await db.updateConfig({ name: 'SpeedCloud', ico: '/assets/brand/speedcloud-avatar.svg' });
  const original = await page();
  assert.match(original, /<title>SpeedCloud<\/title>/);
  assert.match(original, /class="boot-mark" src="\/assets\/brand\/speedcloud-mark\.svg\?v=[\w-]+"/);
  assert.match(original, /<strong class="boot-name">SpeedCloud<\/strong>/);
});

test('a site name is inserted as text, including replacement patterns', async () => {
  await db.updateConfig({ name: '</title><script>x</script> $& "A"', ico: '/assets/brand/speedcloud-avatar.svg' });
  const html = await page();
  assert.ok(html.includes('<title>&#60;/title&#62;&#60;script&#62;x&#60;/script&#62; $&#38; &#34;A&#34;</title>'));
  assert.ok(!html.includes('<script>x'));
});

test('the page applies the dark mode before its stylesheets load, and its policy allows each inline script', async () => {
  const response = await fetch(`${base}/auth/login`);
  const html = await response.text();
  const colorMode = html.indexOf("<script>if (localStorage.getItem('dash.theme') === 'dark')");
  assert.ok(colorMode > 0 && colorMode < html.indexOf('<link rel="stylesheet"'));
  const inline = [...html.matchAll(/<script(?: type="importmap")?>([^]*?)<\/script>/g)].map((match) => match[1]);
  assert.equal(inline.length, 2);
  const policy = response.headers.get('content-security-policy');
  for (const code of inline) {
    assert.ok(policy.includes(`'sha256-${crypto.createHash('sha256').update(code).digest('base64')}'`), code.slice(0, 60));
  }
});

test('the page still opens with the configured name when the settings cannot be read', async (t) => {
  t.mock.method(db, 'getConfig', async () => { throw new Error('database down'); });
  assert.match(await page(), /<title>SCResDash<\/title>/);
  t.mock.method(db, 'getConfig', () => new Promise(() => {}));
  assert.match(await page(), /<title>SCResDash<\/title>/);
});

test('the page links every theme file with its content hash, so an updated theme is fetched at once', async () => {
  const urls = [...(await page()).matchAll(/(?:href|src)="(\/_dash-theme\/[^"]+)"/g)].map((match) => match[1]);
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

test('a selected theme loads on top of SpeedCloud, and ?theme=default leaves it out', async () => {
  const plugins = require('../src/services/plugins');
  const install = async (theme) => {
    const target = path.join(process.env.DASH_PLUGINS_DIR, 'packages', theme.id, theme.version);
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, 'plugin.json'), JSON.stringify({ apiVersion: 1, category: 'theme', name: theme.id, ...theme }));
    fs.writeFileSync(path.join(target, 'own.css'), '');
    fs.writeFileSync(path.join(target, 'own.js'), '');
    await plugins.applyAction({ id: theme.id, action: 'install', version: theme.version });
    await plugins.applyAction({ id: theme.id, action: 'activate' });
  };

  await install({ id: 'layered', version: '1.0.0', styles: ['own.css'], script: 'own.js', credit: { text: '<b>Moon</b> $& "A"', url: 'https://example.com/?a=1&b=2' } });
  const layered = await page();
  assert.match(layered, /data-site-theme="layered"/);
  assert.match(layered, /<link rel="stylesheet" data-theme-base href="[^"]+community\.css[^]*<link rel="stylesheet" data-theme-asset href="[^"]+own\.css/);
  // Marked as part of the theme, so it leaves the page together with a theme that fails.
  assert.ok(layered.includes('<meta name="dash-credit" data-theme-asset content="&#60;b&#62;Moon&#60;/b&#62; $&#38; &#34;A&#34;" data-url="https://example.com/?a=1&#38;b=2" />'));
  assert.match(layered, /<script src="\/_dash-theme\/default\/[^]*<script data-theme-entry src="[^"]+own\.js/);

  const plain = await (await fetch(`${base}/auth/login?theme=default`)).text();
  assert.match(plain, /data-site-theme="default"/);
  assert.doesNotMatch(plain, /layered|data-theme-entry|dash-credit/);

  await install({ id: 'redesign', version: '1.0.0', styles: ['own.css'], script: 'own.js', baseStyles: false });
  const redesign = await page();
  assert.match(redesign, /data-theme-base disabled href="[^"]+community\.css/);
  assert.doesNotMatch(redesign, /data-theme-base href|dash-credit/);
});
