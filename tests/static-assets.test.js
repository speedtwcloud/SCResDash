const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { contentSecurityPolicy, serveStatic, fileHash } = require('../src/lib/http');
const assets = require('../src/lib/assets');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-static-test-'));
const script = `console.log(${JSON.stringify('x'.repeat(4000))});\n`;
let server;
let port;

before(async () => {
  fs.mkdirSync(path.join(root, 'assets'));
  fs.writeFileSync(path.join(root, 'assets', 'app.js'), script);
  fs.writeFileSync(path.join(root, 'assets', 'tiny.css'), 'body{margin:0}');
  fs.writeFileSync(path.join(root, 'assets', 'image.png'), Buffer.alloc(4096, 7));
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const served = await serveStatic(req, res, root, url.pathname, {
      cacheControl: async () => (url.searchParams.get('v') === 'pinned' ? 'public, max-age=31536000, immutable' : undefined),
    });
    if (!served) { res.writeHead(404); res.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  assert.ok(path.basename(root).startsWith('dash-static-test-'));
  fs.rmSync(root, { recursive: true, force: true });
});

// node:http keeps the raw bytes and headers, unlike fetch, which decompresses.
function get(urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: urlPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

test('text assets are compressed with the best encoding the browser accepts', async () => {
  const br = await get('/assets/app.js', { 'Accept-Encoding': 'gzip, deflate, br' });
  assert.equal(br.headers['content-encoding'], 'br');
  assert.equal(br.headers.vary, 'Accept-Encoding');
  assert.equal(zlib.brotliDecompressSync(br.body).toString(), script);
  assert.ok(br.body.length < script.length / 10);

  const gzip = await get('/assets/app.js', { 'Accept-Encoding': 'gzip;q=1, br;q=0' });
  assert.equal(gzip.headers['content-encoding'], 'gzip');
  assert.equal(zlib.gunzipSync(gzip.body).toString(), script);

  const plain = await get('/assets/app.js');
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.equal(plain.body.toString(), script);
  assert.equal(plain.headers['content-type'], 'application/javascript; charset=utf-8');
});

test('images and very small files are sent as they are', async () => {
  for (const file of ['/assets/image.png', '/assets/tiny.css']) {
    const response = await get(file, { 'Accept-Encoding': 'br, gzip' });
    assert.equal(response.status, 200);
    assert.equal(response.headers['content-encoding'], undefined, file);
  }
});

test('a matching ETag answers 304 without a body, and changed content gets a new ETag', async () => {
  const first = await get('/assets/app.js', { 'Accept-Encoding': 'br' });
  const etag = first.headers.etag;
  assert.match(etag, /^W\/"[A-Za-z0-9_-]{27}"$/);
  assert.equal(first.headers['cache-control'], 'public, max-age=3600');

  const cached = await get('/assets/app.js', { 'If-None-Match': etag, 'Accept-Encoding': 'br' });
  assert.equal(cached.status, 304);
  assert.equal(cached.body.length, 0);
  assert.equal(cached.headers.etag, etag);

  const later = new Date(Date.now() + 5000);
  fs.writeFileSync(path.join(root, 'assets', 'app.js'), `${script}// changed\n`);
  fs.utimesSync(path.join(root, 'assets', 'app.js'), later, later);
  const changed = await get('/assets/app.js', { 'If-None-Match': etag });
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.etag, etag);
  fs.writeFileSync(path.join(root, 'assets', 'app.js'), script);
});

test('the caller chooses the cache policy, and paths outside the root stay forbidden', async () => {
  const pinned = await get('/assets/tiny.css?v=pinned');
  assert.equal(pinned.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal((await get('/assets/..%2F..%2F..%2Fpackage.json')).status, 403);
  assert.equal((await get('/assets/missing.js')).status, 404);
});

test('the page gets content-hash asset versions and only matching versions are immutable', async () => {
  const html = await assets.withAssetVersions(await assets.indexTemplate());
  const appVersion = html.match(/\/assets\/app\.js\?v=([A-Za-z0-9_-]+)"/)?.[1];
  const styleVersion = html.match(/\/assets\/styles\.css\?v=([A-Za-z0-9_-]+)"/)?.[1];
  assert.match(appVersion, /^[A-Za-z0-9_-]{12}$/);
  assert.equal(styleVersion, (await fileHash(path.resolve('public/assets/styles.css'))).slice(0, 12));
  // SweetAlert2 waits in an inert template, so it never holds up the first paint.
  const dialogAssets = html.match(/<template id="dash-dialog-assets">([\s\S]*?)<\/template>/)?.[1] || '';
  assert.match(dialogAssets, /\/vendor\/sweetalert2\/sweetalert2\.min\.js\?v=[A-Za-z0-9_-]{12}"/);
  assert.match(dialogAssets, /\/vendor\/sweetalert2\/sweetalert2\.min\.css\?v=[A-Za-z0-9_-]{12}"/);
  assert.doesNotMatch(html.replace(dialogAssets, ''), /sweetalert2/);
  assert.doesNotMatch(html, /\?v=20\d{6}/, 'hand-written dates are replaced');
  const urls = [...html.matchAll(/(?:href|src)="(\/(?:assets|vendor)\/[^"]+)"/g)].map((match) => match[1]);
  assert.ok(urls.length >= 6);
  for (const url of urls) assert.match(url, /\?v=[A-Za-z0-9_-]{12}$/, url);
  for (const file of ['public/index.html', 'src/server.js']) {
    assert.doesNotMatch(fs.readFileSync(path.resolve(file), 'utf8'), /\?v=/, `${file} leaves asset versions to the server`);
  }
  assert.equal(await assets.assetVersion('/assets/app.js'), appVersion);

  assert.equal(await assets.cacheControl('/assets/styles.css', styleVersion), 'public, max-age=31536000, immutable');
  assert.equal(await assets.cacheControl('/assets/styles.css', '20261217-feedback-art'), 'public, max-age=3600');
  assert.equal(await assets.cacheControl('/locales/zh-TW/common.json', styleVersion), 'public, max-age=3600');
  assert.equal(await assets.cacheControl('/assets/brand/speedcloud-logo.png', ''), 'public, max-age=3600');
  assert.equal(await assets.assetVersion('/../package.json'), '');
});

test('GSAP comes from its npm package, and only the files the page uses are public', async (t) => {
  const html = await assets.withAssetVersions(await assets.motionAssets());
  const urls = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((match) => match[1]);
  assert.match(html, /^<template id="dash-motion-assets">/);
  assert.match(urls[0], /^\/vendor\/gsap\/gsap\.min\.js\?/, 'the core loads before its plugins');
  for (const url of urls) {
    const [urlPath, version] = url.split('?v=');
    assert.ok(fs.existsSync(assets.motionFile(urlPath)), urlPath);
    assert.equal(await assets.cacheControl(urlPath, version), 'public, max-age=31536000, immutable');
  }
  // app/motion.js registers every plugin by name, so both lists have to agree.
  const plugins = fs.readFileSync(path.resolve('public/assets/app/motion.js'), 'utf8').match(/const PLUGINS = \[([^\]]+)\]/)[1];
  assert.deepEqual(urls.slice(1).map((url) => path.basename(url.split('?')[0], '.min.js')), plugins.match(/\w+/g));

  for (const urlPath of ['/vendor/gsap/', '/vendor/gsap/all.js', '/vendor/gsap/../package.json', '/vendor/gsap/gsap.js', '/vendor/sweetalert2/sweetalert2.min.js']) {
    assert.equal(assets.motionFile(urlPath), '', urlPath);
  }
  assert.equal(fs.existsSync(path.resolve('public/vendor/gsap')), false, 'its licence does not cover passing it on');

  // One missing file is enough to leave the page with its CSS animations.
  const { stat } = fs.promises;
  t.mock.method(fs.promises, 'stat', (file, ...rest) => (String(file).endsWith('SplitText.min.js') ? Promise.reject(new Error('ENOENT')) : stat(file, ...rest)));
  assert.equal(await assets.motionAssets(), '');
});

test('the import map gives every app module a content-hash URL that the page preloads and the CSP allows', async () => {
  const { html, scriptHash } = await assets.appModules();
  const map = html.match(/<script type="importmap">(.*?)<\/script>/)?.[1];
  const { imports } = JSON.parse(map);
  const modules = fs.readdirSync(path.resolve('public/assets/app')).filter((name) => name.endsWith('.js'));
  assert.ok(modules.length > 10);
  assert.deepEqual(Object.keys(imports).sort(), modules.map((name) => `/assets/app/${name}`).sort());
  for (const [urlPath, url] of Object.entries(imports)) {
    const version = url.match(/\?v=([A-Za-z0-9_-]{12})$/)?.[1];
    assert.equal(version, await assets.assetVersion(urlPath), urlPath);
    assert.equal(await assets.cacheControl(urlPath, version), 'public, max-age=31536000, immutable');
  }
  const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)" \/>/g)].map((match) => match[1]);
  assert.deepEqual(preloads, Object.values(imports));
  assert.equal(scriptHash, `sha256-${crypto.createHash('sha256').update(map).digest('base64')}`);
  assert.match(contentSecurityPolicy({ scriptHashes: [scriptHash] }), new RegExp(`script-src 'self' '${scriptHash.replace(/[+/]/g, '\\$&')}';`));
  assert.match(contentSecurityPolicy(), /script-src 'self';/);

  // app/i18n.js builds locale URLs from its own version, so that version also covers the locale files.
  const i18nVersion = imports['/assets/app/i18n.js'].split('?v=')[1];
  assert.notEqual(i18nVersion, (await fileHash(path.resolve('public/assets/app/i18n.js'))).slice(0, 12));
  assert.equal(await assets.cacheControl('/locales/zh-TW/common.json', i18nVersion), 'public, max-age=3600');
});
