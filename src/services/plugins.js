const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { crc32 } = require('node:zlib');
const yauzl = require('yauzl');
const { send, sendJson } = require('../lib/http');

const DASH_VERSION = require('../../package.json').version;
const bundledThemeDir = path.join(__dirname, '../themes/speedcloud');
const DEFAULT = Object.freeze({ ...require('../themes/speedcloud/plugin.json'), id: 'default', builtin: true });
const RECOVERY = Object.freeze({ id: '_recovery', styles: [] });
const ID = /^[a-z][a-z0-9-]{0,62}$/;
const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const LOCALE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){1,2}$/;
const ASSET = /^(?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*$/i;
const CATEGORIES = ['plugin', 'theme', 'language'];
const MIME = {
  '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
};
const root = path.resolve(process.env.DASH_PLUGINS_DIR || 'data/plugins');
const packages = path.join(root, 'packages');
const stateFile = path.join(root, 'state.json');
const MAX_MANIFEST_BYTES = 1024 * 1024;
const MAX_ARCHIVE_BYTES = 4 * 1024 * 1024;

function fail(code, statusCode = 400) {
  throw Object.assign(new Error(code), { statusCode });
}

function object(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function text(value, max, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('PLUGIN_MANIFEST_INVALID');
  return value.trim();
}

function directories(directory) {
  try {
    return fs.readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => entry.name);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function packageDir(id, version) {
  if (typeof id !== 'string' || !ID.test(id) || id === DEFAULT.id ||
      typeof version !== 'string' || !VERSION.test(version)) fail('PLUGIN_MANIFEST_INVALID');
  return path.join(packages, id, version);
}

function assetFile(directory, name) {
  if (typeof name !== 'string' || !ASSET.test(name) || !Object.hasOwn(MIME, path.extname(name).toLowerCase())) {
    fail('PLUGIN_ASSET_INVALID');
  }
  const base = fs.realpathSync(directory);
  const file = fs.realpathSync(path.join(base, name));
  const relative = path.relative(base, file);
  const stat = fs.statSync(file);
  if (relative.startsWith('..') || path.isAbsolute(relative) || !stat.isFile() || stat.size > 16 * 1024 * 1024) {
    fail('PLUGIN_ASSET_INVALID');
  }
  return file;
}

function compareVersions(a, b) {
  const lhs = a.split('.').map(Number);
  const rhs = b.split('.').map(Number);
  return lhs[0] - rhs[0] || lhs[1] - rhs[1] || lhs[2] - rhs[2];
}

function normalize(input, directory) {
  if (!object(input) || !CATEGORIES.includes(input.category)) fail('PLUGIN_MANIFEST_INVALID');
  packageDir(input.id, input.version);
  if (input.apiVersion !== 1 || (input.minDashVersion !== undefined &&
      (typeof input.minDashVersion !== 'string' || !VERSION.test(input.minDashVersion)))) fail('PLUGIN_INCOMPATIBLE');
  const result = {
    id: input.id, version: input.version, category: input.category, apiVersion: 1,
    name: text(input.name, 100, true), description: text(input.description ?? '', 500),
  };
  if (input.author != null) result.author = text(input.author, 100);
  if (input.minDashVersion) result.minDashVersion = input.minDashVersion;
  if (result.category === 'theme') {
    if (!directory) fail('PLUGIN_THEME_HOST_INSTALL');
    const styles = input.styles ?? [];
    if (!Array.isArray(styles) || styles.length > 12) fail('PLUGIN_MANIFEST_INVALID');
    result.styles = [...new Set(styles)].map(name => {
      if (typeof name !== 'string' || !name.endsWith('.css')) fail('PLUGIN_ASSET_INVALID');
      assetFile(directory, name);
      return name;
    });
    if (input.script !== undefined) {
      if (typeof input.script !== 'string' || !input.script.endsWith('.js')) fail('PLUGIN_ASSET_INVALID');
      const script = assetFile(directory, input.script);
      new vm.Script(fs.readFileSync(script, 'utf8'), { filename: input.script });
      result.script = input.script;
    }
    if (!result.styles.length && !result.script) fail('PLUGIN_MANIFEST_INVALID');
  } else if (result.category === 'plugin') {
    const card = input.dashboardCard;
    if (!object(card)) fail('PLUGIN_MANIFEST_INVALID');
    result.dashboardCard = { title: text(card.title, 100, true), body: text(card.body, 1200, true) };
    if (card.url !== undefined) {
      let url;
      try { url = new URL(text(card.url, 1000, true)); } catch { fail('PLUGIN_MANIFEST_INVALID'); }
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) fail('PLUGIN_MANIFEST_INVALID');
      result.dashboardCard.url = url.href;
      result.dashboardCard.linkLabel = text(card.linkLabel, 80, true);
    }
  } else {
    const locale = input.locale;
    if (!object(locale) || typeof locale.code !== 'string' || !LOCALE.test(locale.code) ||
        ['zh-tw', 'en-us'].includes(locale.code.toLowerCase()) ||
        !['ltr', 'rtl'].includes(locale.direction) || !object(locale.messages)) fail('PLUGIN_MANIFEST_INVALID');
    const entries = Object.entries(locale.messages);
    if (!entries.length || entries.length > 2200 || entries.some(([key, value]) =>
      !/^[\w.-]{1,120}$/.test(key) || typeof value !== 'string' || value.length > 3000)) fail('PLUGIN_MANIFEST_INVALID');
    result.locale = {
      code: locale.code, name: text(locale.name, 80, true), direction: locale.direction,
      messages: Object.fromEntries(entries),
    };
  }
  return result;
}

function compatible(item) {
  return !item.minDashVersion || compareVersions(DASH_VERSION, item.minDashVersion) >= 0;
}

function readPackage(id, version) {
  try {
    const directory = packageDir(id, version);
    const base = fs.realpathSync(packages);
    const relative = path.relative(base, fs.realpathSync(directory));
    if (relative !== path.join(id, version)) return null;
    const manifest = path.join(directory, 'plugin.json');
    const stat = fs.lstatSync(manifest);
    if (!stat.isFile() || stat.size > MAX_MANIFEST_BYTES) return null;
    const candidate = normalize(JSON.parse(fs.readFileSync(manifest, 'utf8')), directory);
    return candidate.id === id && candidate.version === version ? candidate : null;
  } catch {
    return null;
  }
}

function readState() {
  try {
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (object(state) && object(state.installed)) return {
      activeTheme: state.activeTheme || DEFAULT.id,
      installed: Object.assign(Object.create(null), state.installed),
    };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { activeTheme: DEFAULT.id, installed: Object.create(null) };
  }
  fail('PLUGIN_STATE_INVALID', 500);
}

function writeJson(file, payload, replace = true) {
  const temporary = path.join(path.dirname(file), '.dash-' + crypto.randomUUID());
  try {
    fs.writeFileSync(temporary, JSON.stringify(payload) + '\n', { flag: 'wx', mode: 0o600 });
    if (replace) fs.renameSync(temporary, file);
    else fs.linkSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function locked(operation) {
  fs.mkdirSync(root, { recursive: true });
  const lock = path.join(root, 'write.lock');
  let fd;
  try { fd = fs.openSync(lock, 'wx', 0o600); } catch (error) {
    if (error.code === 'EEXIST') fail('PLUGIN_BUSY', 409);
    throw error;
  }
  try { return operation(); } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

function importPackage(input) {
  const candidate = normalize(input);
  if (Buffer.byteLength(JSON.stringify(candidate)) >= MAX_MANIFEST_BYTES) fail('PLUGIN_MANIFEST_INVALID');
  return locked(() => {
    const directory = packageDir(candidate.id, candidate.version);
    fs.mkdirSync(directory, { recursive: true });
    if (path.relative(fs.realpathSync(packages), fs.realpathSync(directory)) !== path.join(candidate.id, candidate.version)) {
      fail('PLUGIN_MANIFEST_INVALID');
    }
    try { writeJson(path.join(directory, 'plugin.json'), candidate, false); } catch (error) {
      if (error.code === 'EEXIST') fail('PLUGIN_VERSION_EXISTS', 409);
      throw error;
    }
    return { id: candidate.id, version: candidate.version, category: candidate.category, action: 'import' };
  });
}

async function readArchiveManifest(bytes) {
  try {
    const archive = await yauzl.fromBufferPromise(bytes, { lazyEntries: true });
    if (archive.entryCount > 256) fail('PLUGIN_ARCHIVE_INVALID');
    let manifest;
    for await (const entry of archive.eachEntry()) {
      if (!/^(?:[^/]+\/)?plugin\.json$/.test(entry.fileName)) continue;
      if (manifest || entry.uncompressedSize > MAX_MANIFEST_BYTES) fail('PLUGIN_ARCHIVE_INVALID');
      const stream = await archive.openReadStreamPromise(entry);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      manifest = Buffer.concat(chunks);
      if (crc32(manifest) !== entry.crc32) fail('PLUGIN_ARCHIVE_INVALID');
    }
    if (!manifest) fail('PLUGIN_ARCHIVE_INVALID');
    return JSON.parse(manifest.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    fail('PLUGIN_ARCHIVE_INVALID');
  }
}

async function importArchive(bytes) {
  return importPackage(await readArchiveManifest(bytes));
}

const manifestCache = new Map();

function readSelectedPackage(id, version) {
  const directory = packageDir(id, version);
  const stat = fs.lstatSync(path.join(directory, 'plugin.json'));
  const stamp = [stat.mtimeMs, stat.ctimeMs, stat.size].join(':');
  const key = id + '/' + version;
  const cached = manifestCache.get(key);
  if (cached?.stamp === stamp) return cached.manifest;
  const manifest = readPackage(id, version);
  if (manifest) manifestCache.set(key, { stamp, manifest });
  else manifestCache.delete(key);
  return manifest;
}

function selectedTheme(state, verifyAssets = true) {
  if (process.env.DASH_FORCE_DEFAULT_THEME === '1') return RECOVERY;
  if (state.activeTheme === DEFAULT.id) return DEFAULT;
  const id = state.activeTheme;
  const installed = state.installed[id];
  if (!installed?.enabled || installed.category !== 'theme') return DEFAULT;
  try {
    const theme = readSelectedPackage(id, installed.version);
    if (!theme || theme.category !== 'theme' || !compatible(theme)) return DEFAULT;
    if (verifyAssets) {
      const directory = packageDir(id, installed.version);
      for (const name of [...theme.styles, theme.script].filter(Boolean)) assetFile(directory, name);
    }
    return theme;
  } catch { return DEFAULT; }
}

function catalog() {
  const state = readState();
  const theme = selectedTheme(state);
  const items = [{ ...DEFAULT, installed: DEFAULT.version, enabled: true, active: theme.id === DEFAULT.id, versions: [] }];
  const ids = new Set([...directories(packages), ...Object.keys(state.installed)]);
  for (const id of [...ids].sort()) {
    if (!ID.test(id) || id === DEFAULT.id) continue;
    const installed = state.installed[id];
    const candidates = directories(path.join(packages, id)).filter(version => VERSION.test(version))
      .sort((a, b) => compareVersions(b, a)).map(version => readPackage(id, version)).filter(Boolean);
    const current = candidates.find(item => item.version === installed?.version && item.category === installed.category);
    const item = current || candidates.find(candidate => !installed || candidate.category === installed.category);
    if (!item && !installed) continue;
    items.push({
      id, name: item?.name || id, description: item?.description || '', author: item?.author || null,
      category: installed?.category || item.category, installed: installed?.version || null, enabled: installed?.enabled === true,
      active: theme.id === id, inUse: packageInUse(state, id),
      unavailable: Boolean(installed && (!current || !compatible(current))),
      versions: candidates.filter(candidate => candidate.category === (installed?.category || item.category))
        .map(candidate => ({ version: candidate.version, compatible: compatible(candidate) })),
    });
  }
  return { items, activeTheme: theme.id, configuredTheme: state.activeTheme, forcedDefault: process.env.DASH_FORCE_DEFAULT_THEME === '1' };
}

function activePackages(state, category) {
  return Object.entries(state.installed)
    .filter(([, installed]) => installed?.enabled && installed.category === category)
    .map(([id, installed]) => {
      try { return readSelectedPackage(id, installed.version); } catch { return null; }
    })
    .filter(item => item?.category === category && compatible(item));
}

function requireAvailable(state, item, enabling) {
  if (!item || !compatible(item)) fail('PLUGIN_PACKAGE_UNAVAILABLE', 409);
  if (enabling && item.category === 'language' && activePackages(state, 'language').some(other =>
    other.id !== item.id && other.locale.code.toLowerCase() === item.locale.code.toLowerCase())) fail('PLUGIN_LANGUAGE_CONFLICT', 409);
  return item;
}

function packageInUse(state, id) {
  const installed = state.installed[id];
  return state.activeTheme === id || Boolean(installed?.enabled && installed.category !== 'theme');
}

function removePackage(state, id) {
  const directory = path.join(packages, id);
  const pending = path.join(root, '.removed-' + crypto.randomUUID());
  let moved = false;
  try {
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || path.relative(fs.realpathSync(packages), fs.realpathSync(directory)) !== id) {
      fail('PLUGIN_PACKAGE_UNAVAILABLE', 409);
    }
    fs.renameSync(directory, pending);
    moved = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (!state.installed[id]) fail('PLUGIN_PACKAGE_UNAVAILABLE', 409);
  }
  delete state.installed[id];
  try {
    writeJson(stateFile, state);
  } catch (error) {
    if (moved) fs.renameSync(pending, directory);
    throw error;
  }
  if (moved) {
    try { fs.rmSync(pending, { recursive: true }); }
    catch (error) { console.warn('Could not clean up removed plugin files:', error.message); }
  }
}

function applyAction({ id, action, version } = {}) {
  if (typeof id !== 'string' || !ID.test(id)) fail('PLUGIN_MANIFEST_INVALID');
  return locked(() => {
    const state = readState();
    const installed = state.installed[id];
    if (id !== DEFAULT.id && (action === 'remove' || action === 'uninstall') && packageInUse(state, id)) {
      fail('PLUGIN_IN_USE', 409);
    }
    if (action === 'remove' && id !== DEFAULT.id) {
      removePackage(state, id);
      manifestCache.clear();
      return { id, action };
    }
    if (id === DEFAULT.id) {
      if (action !== 'activate') fail('PLUGIN_ACTION_INVALID');
      state.activeTheme = id;
    } else if (action === 'install' || action === 'update') {
      if ((action === 'install') === Boolean(installed)) fail('PLUGIN_ACTION_INVALID', 409);
      const candidate = requireAvailable(state, readPackage(id, version), installed?.enabled);
      if (installed && candidate.category !== installed.category) fail('PLUGIN_ACTION_INVALID', 409);
      state.installed[id] = { version, enabled: installed?.enabled ?? false, category: candidate.category };
    } else {
      if (!installed) fail('PLUGIN_ACTION_INVALID', 409);
      if (action === 'disable' || action === 'uninstall') {
        if (state.activeTheme === id) state.activeTheme = DEFAULT.id;
        if (action === 'uninstall') delete state.installed[id];
        else installed.enabled = false;
      } else if (action === 'activate' || action === 'enable') {
        const candidate = requireAvailable(state, readPackage(id, installed.version), true);
        if ((action === 'activate') !== (candidate.category === 'theme')) fail('PLUGIN_ACTION_INVALID');
        if (action === 'activate') {
          if (process.env.DASH_FORCE_DEFAULT_THEME === '1') fail('PLUGIN_DEFAULT_FORCED', 409);
          state.activeTheme = id;
        }
        installed.enabled = true;
      } else fail('PLUGIN_ACTION_INVALID');
    }
    writeJson(stateFile, state);
    manifestCache.clear();
    return { id, action };
  });
}

function publicTheme(recovery = false, verifyAssets = true) {
  if (recovery) return RECOVERY;
  try { return selectedTheme(readState(), verifyAssets); } catch { return RECOVERY; }
}

function publicExtensions() {
  try {
    const state = readState();
    return {
      languages: activePackages(state, 'language').map(({ locale, version, id }) => ({
        code: locale.code, name: locale.name, nativeName: locale.name, direction: locale.direction,
        extension: id + '/' + version,
      })),
      cards: activePackages(state, 'plugin').map(({ dashboardCard }) => dashboardCard),
    };
  } catch { return { languages: [], cards: [] }; }
}

function assetUrl(theme, name) {
  return '/_dash-theme/' + theme.id + '/' + theme.version + '/' + name;
}

function serveAsset(res, pathname) {
  const match = /^\/_dash-theme\/([^/]+)\/([^/]+)\/(.+)$/.exec(pathname);
  if (!match) return sendJson(res, 404, { error: 'NOT_FOUND' });
  const theme = match[1] === DEFAULT.id ? DEFAULT : publicTheme(false, false);
  if (theme.id === match[1] && theme.version === match[2]) {
    const name = match[3];
    const extension = path.extname(name).toLowerCase();
    try {
      if (!theme.styles.includes(name) && theme.script !== name &&
          !(name.startsWith('assets/') && extension !== '.js' && extension !== '.css')) fail('PLUGIN_ASSET_INVALID');
      const directory = theme.builtin ? bundledThemeDir : packageDir(theme.id, theme.version);
      const file = assetFile(directory, name);
      send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[extension], 'Cache-Control': 'public, max-age=3600' });
      return;
    } catch { /* Invalid or unavailable asset. */ }
  }
  sendJson(res, 404, { error: 'NOT_FOUND' });
}

function serveLanguage(res, pathname) {
  const match = /^\/_dash-language\/([^/]+)\/([^/]+)\/([^/]+)\.json$/.exec(pathname);
  if (match) {
    try {
      const item = activePackages(readState(), 'language').find(candidate =>
        candidate.id === match[1] && candidate.version === match[2] && candidate.locale.code === match[3]);
      if (item) {
        sendJson(res, 200, { name: item.locale.name, direction: item.locale.direction, messages: item.locale.messages });
        return;
      }
    } catch { /* Invalid or unavailable language. */ }
  }
  sendJson(res, 404, { error: 'NOT_FOUND' });
}

module.exports = { MAX_ARCHIVE_BYTES, applyAction, assetUrl, catalog, importArchive, publicExtensions, publicTheme, serveAsset, serveLanguage };
