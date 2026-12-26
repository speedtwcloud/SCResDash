const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const { prepareSiteImages, serveSiteImage } = require('../src/lib/siteImages');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-site-images-test-'));
const images = path.join(root, 'data', 'images');
let server;

before(async () => {
  prepareSiteImages(images);
  fs.mkdirSync(path.join(images, 'event'));
  fs.writeFileSync(path.join(images, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  fs.writeFileSync(path.join(images, '背景 1.png'), 'png');
  fs.writeFileSync(path.join(images, 'event', 'a.webp'), 'webp');
  fs.writeFileSync(path.join(images, 'notes.txt'), 'private');
  fs.writeFileSync(path.join(images, '.hidden.png'), 'private');
  fs.writeFileSync(path.join(root, 'data', 'dash.sqlite'), 'private');
  fs.writeFileSync(path.join(root, 'data', 'outside.png'), 'private');
  server = http.createServer(async (req, res) => {
    if (await serveSiteImage(req, res, new URL(req.url, 'http://localhost').pathname, images)) return;
    res.writeHead(418);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  assert.ok(path.basename(root).startsWith('dash-site-images-test-'));
  fs.rmSync(root, { recursive: true, force: true });
});

// Release packages leave out .gitattributes and .gitignore, so this only runs in a checkout.
test('Git keeps the empty image folder, ignores site data and leaves both out of release packages', { skip: !fs.existsSync(path.join(__dirname, '../.git')) }, () => {
  const git = (...args) => spawnSync('git', args, { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).stdout.trim();
  assert.equal(git('ls-files', 'data'), 'data/images/.gitkeep');
  const siteFiles = ['data/dash.sqlite', 'data/images/logo.svg', 'data/images/event/a.webp', 'data/backups/x/dash.sql'];
  assert.deepEqual(git('check-ignore', '--no-index', ...siteFiles).split(/\r?\n/), siteFiles);
  assert.match(git('check-attr', 'export-ignore', 'data'), /export-ignore: set$/);
});

// node:http sends the path as written, unlike fetch, which removes "..".
function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: server.address().port, path: urlPath }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], policy: res.headers['content-security-policy'], body }));
    }).on('error', reject);
  });
}

test('images in the site folder are served with their type', async () => {
  const logo = await get('/images/logo.svg');
  assert.equal(logo.status, 200);
  assert.equal(logo.type, 'image/svg+xml');
  assert.match(logo.policy, /script-src 'self'/);
  assert.equal((await get('/images/%E8%83%8C%E6%99%AF%201.png')).type, 'image/png');
  assert.equal((await get('/images/event/a.webp')).status, 200);
});

test('nothing else in data can be read through /images/', async () => {
  for (const urlPath of [
    '/images/', '/images/event', '/images/missing.png', '/images/notes.txt', '/images/.hidden.png',
    '/images/%2e%2e/outside.png', '/images/..%2foutside.png', '/images/..%5coutside.png', '/images/../dash.sqlite',
    '/images/%2e%2e%2fdash.sqlite', '/images/..%2fdash.sqlite%00.png', '/images/notes.txt:x.png', '/images/%zz.png',
  ]) {
    const response = await get(urlPath);
    assert.ok([404, 418].includes(response.status), `${urlPath} answered ${response.status}`);
    assert.doesNotMatch(response.body, /private/, urlPath);
  }
});

test('other addresses are left to the site', async () => {
  assert.equal((await get('/assets/brand/speedcloud-mark.svg')).status, 418);
});
