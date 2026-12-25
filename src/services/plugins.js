// 套件目錄、安裝狀態與資產服務。套件格式的驗證規則集中在 pluginManifest.js。
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fileHash, sendFile, sendJson } = require('../lib/http');
const manifest = require('./pluginManifest');

const { ID, LIMITS, MIME, VERSION, assetFile, compareVersions, compatible, fail, object } = manifest;
const bundledThemeDir = path.join(__dirname, '../themes/speedcloud');
const DEFAULT = Object.freeze({ ...require('../themes/speedcloud/plugin.json'), id: 'default', builtin: true });
// 救援介面：主題無法使用時的簡易畫面，樣式與程式在 public/assets/default-theme.*。
const RECOVERY = Object.freeze({ id: '_recovery', styles: [] });
const root = path.resolve(process.env.DASH_PLUGINS_DIR || 'data/plugins');
const packages = path.join(root, 'packages');
const stateFile = path.join(root, 'state.json');
const lockFile = path.join(root, 'write.lock');
const MAX_MANIFEST_BYTES = LIMITS.manifestBytes;
const MAX_ARCHIVE_BYTES = LIMITS.archiveBytes;
// 套件寫入都在毫秒內完成。異常終止留下的鎖超過此時間即視為過期，避免後台永久停在「忙碌中」。
const LOCK_STALE_MS = 10 * 60 * 1000;

function directories(directory) {
  try {
    return fs.readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !entry.name.startsWith('.')).map(entry => entry.name);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function packageDir(id, version) {
  if (!manifest.validIdentity(id, version)) fail('PLUGIN_MANIFEST_INVALID');
  return path.join(packages, id, version);
}

/** 讀取主機上的套件版本，失敗時拋出含 field 的錯誤，供目錄列出無法使用的原因。 */
function loadPackage(id, version) {
  const directory = packageDir(id, version);
  const base = fs.realpathSync(packages);
  if (path.relative(base, fs.realpathSync(directory)) !== path.join(id, version)) fail('PLUGIN_PATH_INVALID');
  const candidate = manifest.readManifestFile(directory);
  if (candidate.id !== id) fail('PLUGIN_PATH_INVALID', 400, 'id');
  if (candidate.version !== version) fail('PLUGIN_PATH_INVALID', 400, 'version');
  return candidate;
}

function readPackage(id, version) {
  try {
    return loadPackage(id, version);
  } catch {
    return null;
  }
}

function packageIssue(id, version, error) {
  const known = /^PLUGIN_[A-Z_]+$/.test(error.message);
  const issue = { id, version, error: known ? error.message : 'PLUGIN_PACKAGE_UNAVAILABLE' };
  if (error.field) issue.field = error.field;
  if (error.detail || !known) issue.detail = error.detail || error.code || error.message;
  return issue;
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

function acquireLock() {
  const owner = JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockFile, 'wx', 0o600);
      try { fs.writeSync(fd, owner); } catch (error) {
        fs.closeSync(fd);
        fs.unlinkSync(lockFile);
        throw error;
      }
      return fd;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let stale = false;
      try { stale = Date.now() - fs.statSync(lockFile).mtimeMs > LOCK_STALE_MS; } catch (statError) {
        if (statError.code !== 'ENOENT') throw statError;
        continue;
      }
      if (!stale || attempt) fail('PLUGIN_BUSY', 409);
      console.warn('Removing a stale plugin write lock:', lockFile);
      try { fs.unlinkSync(lockFile); } catch (unlinkError) {
        if (unlinkError.code !== 'ENOENT') throw unlinkError;
      }
    }
  }
  return fail('PLUGIN_BUSY', 409);
}

function locked(operation) {
  fs.mkdirSync(root, { recursive: true });
  const fd = acquireLock();
  try { return operation(); } finally {
    fs.closeSync(fd);
    try { fs.unlinkSync(lockFile); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}

function importPackage(input) {
  const candidate = manifest.normalize(input);
  if (Buffer.byteLength(JSON.stringify(candidate)) >= MAX_MANIFEST_BYTES) fail('PLUGIN_MANIFEST_INVALID', 400, 'plugin.json');
  return locked(() => {
    const directory = packageDir(candidate.id, candidate.version);
    fs.mkdirSync(directory, { recursive: true });
    if (path.relative(fs.realpathSync(packages), fs.realpathSync(directory)) !== path.join(candidate.id, candidate.version)) {
      fail('PLUGIN_PATH_INVALID');
    }
    try { writeJson(path.join(directory, 'plugin.json'), candidate, false); } catch (error) {
      if (error.code === 'EEXIST') fail('PLUGIN_VERSION_EXISTS', 409);
      throw error;
    }
    return { id: candidate.id, version: candidate.version, category: candidate.category, action: 'import' };
  });
}

async function importArchive(bytes) {
  return importPackage(await manifest.readArchiveManifest(bytes));
}

const manifestCache = new Map();

function readSelectedPackage(id, version) {
  const directory = packageDir(id, version);
  const stat = fs.lstatSync(path.join(directory, 'plugin.json'));
  const stamp = [stat.mtimeMs, stat.ctimeMs, stat.size].join(':');
  const key = id + '/' + version;
  const cached = manifestCache.get(key);
  if (cached?.stamp === stamp) return cached.manifest;
  const result = readPackage(id, version);
  if (result) manifestCache.set(key, { stamp, manifest: result });
  else manifestCache.delete(key);
  return result;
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

/** 掃描套件目錄。可讀取的版本進入 items，無法讀取的版本列入 issues 並附上原因。 */
function scanPackages(state) {
  const found = new Map();
  const issues = [];
  for (const id of directories(packages)) {
    if (!ID.test(id) || id === DEFAULT.id) {
      issues.push({ id, version: null, error: 'PLUGIN_PATH_INVALID', field: 'id' });
      continue;
    }
    const versions = [];
    for (const version of directories(path.join(packages, id))) {
      if (!VERSION.test(version)) {
        issues.push({ id, version, error: 'PLUGIN_PATH_INVALID', field: 'version' });
        continue;
      }
      try { versions.push(loadPackage(id, version)); } catch (error) { issues.push(packageIssue(id, version, error)); }
    }
    found.set(id, versions.sort((a, b) => compareVersions(b.version, a.version)));
  }
  for (const id of Object.keys(state.installed)) if (!found.has(id) && ID.test(id)) found.set(id, []);
  issues.sort((a, b) => a.id.localeCompare(b.id) || String(a.version).localeCompare(String(b.version)));
  return { found, issues };
}

function catalog() {
  const state = readState();
  const theme = selectedTheme(state);
  const items = [{ ...DEFAULT, installed: DEFAULT.version, enabled: true, active: theme.id === DEFAULT.id, versions: [] }];
  const { found, issues } = scanPackages(state);
  for (const id of [...found.keys()].sort()) {
    if (id === DEFAULT.id) continue;
    const installed = state.installed[id];
    const candidates = found.get(id);
    const current = candidates.find(item => item.version === installed?.version && item.category === installed.category);
    const item = current || candidates.find(candidate => !installed || candidate.category === installed.category);
    if (!item && !installed) continue;
    const category = installed?.category || item.category;
    const versions = candidates.filter(candidate => candidate.category === category)
      .map(candidate => ({ version: candidate.version, compatible: compatible(candidate),
        ...(candidate.minDashVersion ? { minDashVersion: candidate.minDashVersion } : {}) }));
    const latest = versions.find(option => option.compatible)?.version || null;
    items.push({
      id, name: item?.name || id, description: item?.description || '', author: item?.author || null,
      category, installed: installed?.version || null, enabled: installed?.enabled === true,
      active: theme.id === id, inUse: packageInUse(state, id),
      unavailable: Boolean(installed && (!current || !compatible(current))),
      latest,
      updateAvailable: Boolean(installed && latest && compareVersions(latest, installed.version) > 0),
      versions,
    });
  }
  return {
    items, issues, dashVersion: manifest.DASH_VERSION,
    activeTheme: theme.id, configuredTheme: state.activeTheme, forcedDefault: process.env.DASH_FORCE_DEFAULT_THEME === '1',
  };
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

/** 執行後台操作。回傳的 version 是操作涉及的版本，供管理日誌追查。 */
function applyAction({ id, action, version } = {}) {
  if (typeof id !== 'string' || !ID.test(id)) fail('PLUGIN_MANIFEST_INVALID');
  return locked(() => {
    const state = readState();
    const installed = state.installed[id];
    const previous = installed?.version ?? null;
    if (id !== DEFAULT.id && (action === 'remove' || action === 'uninstall') && packageInUse(state, id)) {
      fail('PLUGIN_IN_USE', 409);
    }
    if (action === 'remove' && id !== DEFAULT.id) {
      removePackage(state, id);
      manifestCache.clear();
      return { id, action, version: previous };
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
    return { id, action, version: id === DEFAULT.id ? DEFAULT.version : state.installed[id]?.version ?? previous };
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

function themeDirectory(theme) {
  return theme.builtin ? bundledThemeDir : packageDir(theme.id, theme.version);
}

// The built-in theme can change without a version bump. The page links each file with its
// content hash, so a browser never pairs a kept copy of the theme with a newer Dash.
async function versionedAssetUrl(theme, name) {
  const hash = await fileHash(path.join(themeDirectory(theme), name));
  return assetUrl(theme, name) + (hash ? '?v=' + hash.slice(0, 12) : '');
}

/** 頁面依序載入的主題檔案。SpeedCloud 是基本版面，其他主題疊在它上面；救援介面不載入任何主題。 */
async function themeAssets(theme) {
  if (theme === RECOVERY) return { styles: [], scripts: [] };
  const layers = theme.builtin ? [DEFAULT] : [DEFAULT, theme];
  const styles = layers.flatMap(layer => layer.builtin && theme.baseStyles === false ? [] :
    layer.styles.map(name => versionedAssetUrl(layer, name)));
  const scripts = layers.filter(layer => layer.script).map(async layer =>
    ({ base: layer.builtin === true, url: await versionedAssetUrl(layer, layer.script) }));
  return { styles: await Promise.all(styles), scripts: await Promise.all(scripts) };
}

async function serveAsset(res, pathname, req) {
  const match = /^\/_dash-theme\/([^/]+)\/([^/]+)\/(.+)$/.exec(pathname);
  if (!match) return sendJson(res, 404, { error: 'NOT_FOUND' });
  const theme = match[1] === DEFAULT.id ? DEFAULT : publicTheme(false, false);
  if (theme.id === match[1] && theme.version === match[2]) {
    const name = match[3];
    const extension = path.extname(name).toLowerCase();
    let file;
    try {
      if (!theme.styles.includes(name) && theme.script !== name &&
          !(name.startsWith('assets/') && extension !== '.js' && extension !== '.css')) fail('PLUGIN_ASSET_INVALID');
      file = assetFile(themeDirectory(theme), name);
    } catch { /* Invalid or unavailable asset. */ }
    if (file) {
      try {
        await sendFile(req, res, file, { contentType: MIME[extension], cacheControl: 'public, max-age=3600' });
        return;
      } catch { /* The file disappeared after it was resolved. */ }
    }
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

module.exports = { MAX_ARCHIVE_BYTES, applyAction, assetUrl, catalog, importArchive, publicExtensions, publicTheme, serveAsset, serveLanguage, themeAssets };
