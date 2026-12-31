// Preload for scripts/check-upgrade.js: answers the updater's GitHub requests from a local folder,
// so an unpublished package can go through the update button of an unchanged Dash. It replaces the
// network only, and only for the addresses the released version would really ask for. Version, size, SHA-256 and signature are still checked by the running release.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const directory = process.env.DASH_CHECK_RELEASE_DIR;
const original = globalThis.fetch;

globalThis.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.host !== 'api.github.com') return original(input, options);
  const version = fs.readFileSync(path.join(directory, 'version'), 'utf8');
  const releases = `/repos/${process.env.DASH_CHECK_REPOSITORY}/releases`;
  const files = ['dash.tar.gz', 'dash.tar.gz.sig'].map((name, index) => ({ id: index + 1, name, body: fs.readFileSync(path.join(directory, name)) }));
  const asset = files.find((file) => url.pathname === `${releases}/assets/${file.id}`);
  // GitHub sends the file only when asked for it this way, and its description otherwise.
  if (asset && new Headers(options?.headers).get('accept') === 'application/octet-stream') return new Response(asset.body);
  if (![`${releases}/latest`, `${releases}/tags/v${version}`].includes(url.pathname)) return new Response('{}', { status: 404 });
  return Response.json({
    tag_name: `v${version}`, name: `v${version}`, body: '', draft: false, prerelease: false, published_at: new Date().toISOString(),
    assets: files.map(({ id, name, body }) => ({ id, name, size: body.length, digest: `sha256:${createHash('sha256').update(body).digest('hex')}` })),
  });
};
