// 套件格式 v1 的唯一驗證來源。後台上傳、主機套件目錄、預覽與 plugin:check 都經由這裡判斷套件是否有效。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { crc32 } = require('node:zlib');
const yauzl = require('yauzl');

const DASH_VERSION = require('../../package.json').version;
const ID = /^[a-z][a-z0-9-]{0,62}$/;
const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const LOCALE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){1,2}$/;
const ASSET = /^(?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*$/i;
const MESSAGE_KEY = /^[\w.-]{1,120}$/;
const CATEGORIES = ['plugin', 'theme', 'language'];
const RESERVED_IDS = ['default'];
const BUILTIN_LOCALES = ['zh-tw', 'en-us'];
const MIME = {
  '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
};
const LIMITS = Object.freeze({
  name: 100, description: 500, author: 100, credit: 100, cardTitle: 100, cardBody: 1200, url: 1000, linkLabel: 80,
  localeName: 80, messages: 2200, messageValue: 3000, styles: 12,
  manifestBytes: 1024 * 1024, assetBytes: 16 * 1024 * 1024, archiveBytes: 4 * 1024 * 1024, archiveEntries: 256,
});

/** 以錯誤代碼拋出，field 指向 plugin.json 中出問題的欄位，detail 補充解析器訊息。 */
function fail(code, statusCode = 400, field, detail) {
  const error = Object.assign(new Error(code), { statusCode });
  if (field) error.field = field;
  if (detail) error.detail = detail;
  throw error;
}

function invalid(field, detail) {
  fail('PLUGIN_MANIFEST_INVALID', 400, field, detail);
}

function object(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value, max, field, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) invalid(field);
  return value.trim();
}

function webUrl(value, field) {
  let url;
  try { url = new URL(text(value, LIMITS.url, field, true)); } catch (error) {
    if (error.field) throw error;
    invalid(field);
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) invalid(field);
  return url.href;
}

function compareVersions(a, b) {
  const lhs = a.split('.').map(Number);
  const rhs = b.split('.').map(Number);
  return lhs[0] - rhs[0] || lhs[1] - rhs[1] || lhs[2] - rhs[2];
}

function compatible(item) {
  return !item.minDashVersion || compareVersions(DASH_VERSION, item.minDashVersion) >= 0;
}

function validIdentity(id, version) {
  return typeof id === 'string' && ID.test(id) && !RESERVED_IDS.includes(id) &&
    typeof version === 'string' && VERSION.test(version);
}

/** 解析套件目錄內的資產；拒絕目錄外、未列入 MIME 或過大的檔案。 */
function assetFile(directory, name, field = 'asset') {
  if (typeof name !== 'string' || !ASSET.test(name) || !Object.hasOwn(MIME, path.extname(name).toLowerCase())) {
    fail('PLUGIN_ASSET_INVALID', 400, field);
  }
  let file;
  let stat;
  try {
    const base = fs.realpathSync(directory);
    file = fs.realpathSync(path.join(base, name));
    stat = fs.statSync(file);
    const relative = path.relative(base, file);
    if (relative.startsWith('..') || path.isAbsolute(relative)) fail('PLUGIN_ASSET_INVALID', 400, field);
  } catch (error) {
    if (error.field) throw error;
    fail('PLUGIN_ASSET_INVALID', 400, field, error.code);
  }
  if (!stat.isFile() || stat.size > LIMITS.assetBytes) fail('PLUGIN_ASSET_INVALID', 400, field);
  return file;
}

function normalizeTheme(input, directory, result) {
  if (!directory) fail('PLUGIN_THEME_HOST_INSTALL');
  const styles = input.styles ?? [];
  if (!Array.isArray(styles) || styles.length > LIMITS.styles) invalid('styles');
  result.styles = [...new Set(styles)].map((name, index) => {
    const field = `styles[${index}]`;
    if (typeof name !== 'string' || !name.endsWith('.css')) fail('PLUGIN_ASSET_INVALID', 400, field);
    assetFile(directory, name, field);
    return name;
  });
  if (input.script !== undefined) {
    if (typeof input.script !== 'string' || !input.script.endsWith('.js')) fail('PLUGIN_ASSET_INVALID', 400, 'script');
    const script = assetFile(directory, input.script, 'script');
    try {
      new vm.Script(fs.readFileSync(script, 'utf8'), { filename: input.script });
    } catch (error) {
      fail('PLUGIN_ASSET_INVALID', 400, 'script', error.message);
    }
    result.script = input.script;
  }
  if (!result.styles.length && !result.script) invalid('styles');
  // 主題以 SpeedCloud 為基本版面，預設先載入它的 CSS；整套樣式自己寫的主題可設為 false。
  if (input.baseStyles !== undefined) {
    if (typeof input.baseStyles !== 'boolean') invalid('baseStyles');
    result.baseStyles = input.baseStyles;
  }
  if (input.credit !== undefined) {
    if (!object(input.credit)) invalid('credit');
    result.credit = { text: text(input.credit.text, LIMITS.credit, 'credit.text', true) };
    if (input.credit.url !== undefined) result.credit.url = webUrl(input.credit.url, 'credit.url');
  }
}

function normalizePlugin(input, result) {
  const card = input.dashboardCard;
  if (!object(card)) invalid('dashboardCard');
  result.dashboardCard = {
    title: text(card.title, LIMITS.cardTitle, 'dashboardCard.title', true),
    body: text(card.body, LIMITS.cardBody, 'dashboardCard.body', true),
  };
  if (card.url !== undefined) {
    result.dashboardCard.url = webUrl(card.url, 'dashboardCard.url');
    result.dashboardCard.linkLabel = text(card.linkLabel, LIMITS.linkLabel, 'dashboardCard.linkLabel', true);
  }
}

function normalizeLanguage(input, result) {
  const locale = input.locale;
  if (!object(locale)) invalid('locale');
  if (typeof locale.code !== 'string' || !LOCALE.test(locale.code) || BUILTIN_LOCALES.includes(locale.code.toLowerCase())) {
    invalid('locale.code');
  }
  if (!['ltr', 'rtl'].includes(locale.direction)) invalid('locale.direction');
  if (!object(locale.messages)) invalid('locale.messages');
  const entries = Object.entries(locale.messages);
  if (!entries.length || entries.length > LIMITS.messages) invalid('locale.messages');
  for (const [key, value] of entries) {
    if (!MESSAGE_KEY.test(key) || typeof value !== 'string' || value.length > LIMITS.messageValue) {
      invalid(`locale.messages.${MESSAGE_KEY.test(key) ? key : '*'}`);
    }
  }
  result.locale = {
    code: locale.code, name: text(locale.name, LIMITS.localeName, 'locale.name', true), direction: locale.direction,
    messages: Object.fromEntries(entries),
  };
}

/**
 * 將 plugin.json 轉為 Dash 保存的套件定義。directory 是主機上的套件版本目錄；
 * 上傳的資料型套件沒有目錄，因此主題只能由主機目錄安裝。
 */
function normalize(input, directory) {
  if (!object(input)) invalid('plugin.json');
  if (!CATEGORIES.includes(input.category)) invalid('category');
  if (typeof input.id !== 'string' || !ID.test(input.id) || RESERVED_IDS.includes(input.id)) invalid('id');
  if (typeof input.version !== 'string' || !VERSION.test(input.version)) invalid('version');
  if (input.apiVersion !== 1) fail('PLUGIN_INCOMPATIBLE', 400, 'apiVersion');
  if (input.minDashVersion !== undefined && (typeof input.minDashVersion !== 'string' || !VERSION.test(input.minDashVersion))) {
    fail('PLUGIN_INCOMPATIBLE', 400, 'minDashVersion');
  }
  const result = {
    id: input.id, version: input.version, category: input.category, apiVersion: 1,
    name: text(input.name, LIMITS.name, 'name', true), description: text(input.description ?? '', LIMITS.description, 'description'),
  };
  if (input.author != null) result.author = text(input.author, LIMITS.author, 'author');
  if (input.minDashVersion) result.minDashVersion = input.minDashVersion;
  if (result.category === 'theme') normalizeTheme(input, directory, result);
  else if (result.category === 'plugin') normalizePlugin(input, result);
  else normalizeLanguage(input, result);
  return result;
}

function parseManifest(bytes) {
  try {
    return JSON.parse(bytes.toString('utf8').replace(/^﻿/, ''));
  } catch (error) {
    return invalid('plugin.json', error.message);
  }
}

/** 讀取套件目錄的 plugin.json 並完整驗證，包含主題資產與腳本語法。 */
function readManifestFile(directory) {
  const file = path.join(directory, 'plugin.json');
  let stat;
  try { stat = fs.lstatSync(file); } catch (error) {
    if (error.code === 'ENOENT') invalid('plugin.json', 'ENOENT');
    throw error;
  }
  if (!stat.isFile() || stat.size > LIMITS.manifestBytes) invalid('plugin.json');
  return normalize(parseManifest(fs.readFileSync(file)), directory);
}

/** ZIP 只讀取根目錄或第一層資料夾內唯一一份 plugin.json，其餘檔案不會保存。 */
async function readArchiveManifest(bytes) {
  let manifest;
  try {
    const archive = await yauzl.fromBufferPromise(bytes, { lazyEntries: true });
    if (archive.entryCount > LIMITS.archiveEntries) fail('PLUGIN_ARCHIVE_INVALID');
    for await (const entry of archive.eachEntry()) {
      if (!/^(?:[^/]+\/)?plugin\.json$/.test(entry.fileName)) continue;
      if (manifest || entry.uncompressedSize > LIMITS.manifestBytes) fail('PLUGIN_ARCHIVE_INVALID');
      const stream = await archive.openReadStreamPromise(entry);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      manifest = Buffer.concat(chunks);
      if (crc32(manifest) !== entry.crc32) fail('PLUGIN_ARCHIVE_INVALID');
    }
  } catch {
    fail('PLUGIN_ARCHIVE_INVALID');
  }
  if (!manifest) fail('PLUGIN_ARCHIVE_INVALID');
  return parseManifest(manifest);
}

module.exports = {
  ASSET, CATEGORIES, DASH_VERSION, ID, LIMITS, MIME, VERSION,
  assetFile, compareVersions, compatible, fail, normalize, object, readArchiveManifest, readManifestFile, validIdentity,
};
