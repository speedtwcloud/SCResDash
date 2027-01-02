const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { fileHash } = require('./http');

// Asset URLs in the page carry ?v=<content hash>, written when the page is served, so a
// release never needs hand-edited version strings and browsers can keep files for a year.
const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'public, max-age=3600';
// app/i18n.js builds locale URLs from its own ?v=, so its version also covers the locale files.
const COVERS = { '/assets/app/i18n.js': ['locales'] };
const MODULE_DIRECTORY = path.join(PUBLIC_ROOT, 'assets', 'app');
// GSAP's licence allows its use on a site but says nothing about passing it on, so Dash does not ship it.
// npm installs it beside Dash, and the page gets only these files, in the order they load.
const MOTION_URL = '/vendor/gsap/';
const MOTION_DIRECTORY = path.resolve(__dirname, '..', '..', 'node_modules', 'gsap', 'dist');
const MOTION_FILES = ['gsap', 'CustomEase', 'CustomWiggle', 'DrawSVGPlugin', 'MorphSVGPlugin', 'MotionPathPlugin',
  'Physics2DPlugin', 'ScrambleTextPlugin', 'SplitText'].map((name) => `${name}.min.js`);
const VERSIONED_URL = /((?:href|src)=")(\/(?:assets|vendor)\/[^"?#]+)(?:\?v=[^"#]*)?(")/g;

let template = { key: '', html: '' };

// The file behind a GSAP address, or '' for any other address.
function motionFile(urlPath) {
  const name = urlPath.startsWith(MOTION_URL) ? urlPath.slice(MOTION_URL.length) : '';
  return MOTION_FILES.includes(name) ? path.join(MOTION_DIRECTORY, name) : '';
}

function publicFile(urlPath) {
  if (urlPath.startsWith(MOTION_URL)) return motionFile(urlPath);
  const filePath = path.resolve(PUBLIC_ROOT, urlPath.replace(/^\/+/, ''));
  return filePath.startsWith(PUBLIC_ROOT + path.sep) ? filePath : '';
}

async function treeFiles(directory) {
  try {
    const entries = await fs.promises.readdir(directory, { recursive: true, withFileTypes: true });
    return entries.filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort();
  } catch {
    return [];
  }
}

async function assetVersion(urlPath) {
  const filePath = publicFile(urlPath);
  const own = filePath && await fileHash(filePath);
  if (!own) return '';
  const covered = COVERS[urlPath];
  if (!covered) return own.slice(0, 12);
  const hash = crypto.createHash('sha256').update(own);
  for (const directory of covered) {
    for (const file of await treeFiles(path.join(PUBLIC_ROOT, directory))) {
      hash.update(`\0${path.relative(PUBLIC_ROOT, file)}\0${await fileHash(file)}`);
    }
  }
  return hash.digest('base64url').slice(0, 12);
}

// A URL whose ?v= is the file's current version never changes; any other URL is revalidated.
async function cacheControl(urlPath, version) {
  if (version && version === await assetVersion(urlPath)) return IMMUTABLE;
  return REVALIDATE;
}

async function withAssetVersions(html) {
  const versions = new Map();
  for (const [, , urlPath] of html.matchAll(VERSIONED_URL)) {
    if (!versions.has(urlPath)) versions.set(urlPath, await assetVersion(urlPath));
  }
  return html.replace(VERSIONED_URL, (match, prefix, urlPath, suffix) => {
    const version = versions.get(urlPath);
    return version ? `${prefix}${urlPath}?v=${version}${suffix}` : match;
  });
}

// GSAP waits in an inert <template>, like SweetAlert2, and app/motion.js loads it. Without every file the page
// gets no template and keeps its CSS animations.
async function motionAssets() {
  const urls = MOTION_FILES.map((name) => MOTION_URL + name);
  const versions = await Promise.all(urls.map(assetVersion));
  if (versions.includes('')) return '';
  return `<template id="dash-motion-assets">${urls.map((url) => `<script src="${url}"></script>`).join('')}</template>`;
}

// The Content-Security-Policy source that allows one inline script.
const scriptHash = (code) => `sha256-${crypto.createHash('sha256').update(code).digest('base64')}`;

// The app's modules import each other by plain relative URLs. The import map points each
// one at its content-hash URL, so modules are cached for a year like other assets and one
// page never mixes modules from two releases; modulepreload fetches them all at once.
async function appModules() {
  const imports = {};
  for (const file of await treeFiles(MODULE_DIRECTORY)) {
    if (!file.endsWith('.js')) continue;
    const urlPath = `/${path.relative(PUBLIC_ROOT, file).split(path.sep).join('/')}`;
    imports[urlPath] = `${urlPath}?v=${await assetVersion(urlPath)}`;
  }
  const map = JSON.stringify({ imports });
  const preloads = Object.values(imports).map((url) => `<link rel="modulepreload" href="${url}" />`);
  return {
    html: [`<script type="importmap">${map}</script>`, ...preloads].join('\n    '),
    scriptHash: scriptHash(map),
  };
}

// The page is light until the app starts, so a visitor who chose dark would see a bright flash on every load.
// This sets the mode as soon as <body> exists. It stands before the stylesheets, because a script after them
// waits until they have loaded, and the browser may paint first. core.js reads the same setting.
const COLOR_MODE_SCRIPT = `if (localStorage.getItem('dash.theme') === 'dark') {
      new MutationObserver((changes, observer) => {
        if (!document.body) return;
        document.body.dataset.theme = 'dark';
        observer.disconnect();
      }).observe(document.documentElement, { childList: true });
    }`;
const colorMode = { html: `<script>${COLOR_MODE_SCRIPT}</script>`, scriptHash: scriptHash(COLOR_MODE_SCRIPT) };

// The page template, read again only when the file changes.
async function indexTemplate(filePath = path.join(PUBLIC_ROOT, 'index.html')) {
  const stat = await fs.promises.stat(filePath);
  const key = `${filePath}:${stat.size}:${stat.mtimeMs}`;
  if (template.key !== key) template = { key, html: await fs.promises.readFile(filePath, 'utf8') };
  return template.html;
}

module.exports = { appModules, assetVersion, cacheControl, colorMode, indexTemplate, motionAssets, motionFile, withAssetVersions };
