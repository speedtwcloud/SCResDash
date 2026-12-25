const fs = require('node:fs');
const path = require('node:path');
const { sendJson, serveStatic } = require('./http');

// Images a site adds itself live in data/images and are shown as /images/<file>. An update
// replaces public/ and leaves data/ alone, so they stay apart from the bundled brand images.
const SITE_IMAGES = path.resolve(process.cwd(), 'data', 'images');
const PREFIX = '/images/';
const IMAGE_NAME = /^(?!.*\/\.)[^\\:\0]+\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i;

// Answers every /images/ request. Anything that is not an image in the folder is a 404.
async function serveSiteImage(req, res, urlPath, directory = SITE_IMAGES) {
  if (!urlPath.startsWith(PREFIX)) return false;
  let name = '';
  try {
    name = decodeURIComponent(urlPath.slice(PREFIX.length - 1));
  } catch { /* A malformed address is not an image. */ }
  if (!IMAGE_NAME.test(name) || !await serveStatic(req, res, directory, urlPath.slice(PREFIX.length - 1))) {
    sendJson(res, 404, { error: 'NOT_FOUND' });
  }
  return true;
}

// Creates the folder so the site owner can see where images go. The site works without it.
function prepareSiteImages(directory = SITE_IMAGES) {
  try {
    fs.mkdirSync(directory, { recursive: true });
  } catch (error) {
    console.warn(`[Dash] Could not create ${directory} (${error.code}). Create it to use your own images.`);
  }
}

module.exports = { prepareSiteImages, serveSiteImage };
