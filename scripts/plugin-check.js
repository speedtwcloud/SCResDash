#!/usr/bin/env node
// 以 Dash 實際使用的規則檢查套件目錄或 ZIP，並指出 plugin.json 中需要修正的欄位。
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const manifest = require('../src/services/pluginManifest');

const { LIMITS } = manifest;
const ERRORS = {
  PLUGIN_MANIFEST_INVALID: '欄位缺少、型別錯誤或超過長度上限。',
  PLUGIN_ASSET_INVALID: '資產路徑無效、檔案不存在、副檔名不支援、超過 16 MB，或腳本有語法錯誤。',
  PLUGIN_INCOMPATIBLE: 'apiVersion 須為 1；minDashVersion 須為「主版.次版.修補版」。',
  PLUGIN_THEME_HOST_INSTALL: '主題含 CSS／JS 資產，需由維運者放入主機套件目錄，無法以 ZIP 上傳。',
  PLUGIN_ARCHIVE_INVALID: 'ZIP 無法讀取、超過 256 個項目，或根目錄／第一層資料夾不是恰好一份 plugin.json。',
  PLUGIN_PATH_INVALID: '資料夾需依 packages/<id>/<version>/ 放置，名稱與 plugin.json 一致。',
};
const FIELDS = {
  'plugin.json': '須為 UTF-8 JSON 物件，大小不超過 1 MB。',
  id: '小寫英文字母開頭，可含數字與連字號，最多 63 字元；default 保留給 Dash。',
  version: '使用「主版.次版.修補版」，例如 1.0.0。',
  category: 'plugin、theme 或 language。',
  apiVersion: '目前為 1。',
  minDashVersion: '選填，例如 0.4.5。',
  name: `必填，最多 ${LIMITS.name} 字元。`,
  description: `選填，最多 ${LIMITS.description} 字元。`,
  author: `選填，最多 ${LIMITS.author} 字元。`,
  dashboardCard: '功能外掛必填的物件，包含 title 與 body。',
  'dashboardCard.title': `必填，最多 ${LIMITS.cardTitle} 字元。`,
  'dashboardCard.body': `必填，最多 ${LIMITS.cardBody} 字元。`,
  'dashboardCard.url': '選填，http 或 https 網址，不含帳號密碼。',
  'dashboardCard.linkLabel': `提供 url 時必填，最多 ${LIMITS.linkLabel} 字元。`,
  locale: '語言包必填的物件。',
  'locale.code': '例如 ja-JP；不可使用內建的 zh-TW、en-US。',
  'locale.name': `必填，最多 ${LIMITS.localeName} 字元。`,
  'locale.direction': 'ltr 或 rtl。',
  'locale.messages': `至少 1 筆、最多 ${LIMITS.messages} 筆翻譯；鍵為英數、底線、點或連字號，值為最多 ${LIMITS.messageValue} 字元的文字。`,
  styles: `主題的 CSS 清單，最多 ${LIMITS.styles} 個；沒有 script 時至少一個。`,
  script: '選填的 .js 主題入口，需能通過 JavaScript 語法檢查。',
  baseStyles: '選填的布林值，預設 true，先載入基本版面 SpeedCloud 的 CSS；整套樣式自己寫時設為 false。',
  credit: '選填的物件，包含 text 與選填的 url。',
  'credit.text': `必填，最多 ${LIMITS.credit} 字元。`,
  'credit.url': '選填，http 或 https 網址，不含帳號密碼；省略時只顯示文字。',
};

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });

if (values.help || !positionals.length) {
  console.log([
    'npm run plugin:check -- <套件目錄或 .zip> [...]',
    '依 Dash 的套件格式 v1 檢查 plugin.json、主題資產與 ZIP 結構。有錯誤時結束代碼為 1。',
    '--json  以 JSON 輸出結果，方便在 CI 使用。',
  ].join('\n'));
  process.exit(values.help ? 0 : 1);
}

function fieldHint(field) {
  if (!field) return '';
  if (FIELDS[field]) return FIELDS[field];
  if (field.startsWith('styles[')) return 'CSS 檔需位於套件目錄內，以 .css 結尾。';
  if (field.startsWith('locale.messages.')) return FIELDS['locale.messages'];
  return '';
}

function describeError(error) {
  const code = /^PLUGIN_[A-Z_]+$/.test(error.message) ? error.message : 'PLUGIN_CHECK_FAILED';
  return {
    code,
    field: error.field || null,
    message: ERRORS[code] || error.message,
    hint: fieldHint(error.field),
    detail: error.detail || (code === 'PLUGIN_CHECK_FAILED' ? error.message : null),
  };
}

function summary(item) {
  const result = { id: item.id, version: item.version, category: item.category, name: item.name };
  if (item.minDashVersion) result.minDashVersion = item.minDashVersion;
  if (item.styles) result.styles = item.styles;
  if (item.script) result.script = item.script;
  if (item.locale) result.locale = { code: item.locale.code, messages: Object.keys(item.locale.messages).length };
  return result;
}

function notes(item, source) {
  const list = [];
  if (!manifest.compatible(item)) {
    list.push(`需要 Dash ${item.minDashVersion} 以上，目前為 ${manifest.DASH_VERSION}；可上傳但無法安裝。`);
  }
  if (item.category === 'theme') {
    list.push(`放到主機的 <外掛目錄>/packages/${item.id}/${item.version}/，再到後台安裝並套用主題。`);
  } else if (source === 'directory') {
    list.push(`可將此目錄壓縮成 ZIP 後在後台上傳，或放到 <外掛目錄>/packages/${item.id}/${item.version}/。`);
  }
  return list;
}

async function checkPath(input) {
  const target = path.resolve(input);
  const stat = fs.statSync(target, { throwIfNoEntry: false });
  if (!stat) return { path: input, ok: false, errors: [{ code: 'PLUGIN_CHECK_FAILED', field: null, message: '找不到此路徑。', hint: '', detail: null }] };
  try {
    if (stat.isDirectory()) {
      const item = manifest.readManifestFile(target);
      const errors = [];
      const parent = path.basename(path.dirname(target));
      // 已在 packages/<id>/<version>/ 結構內時，確認資料夾名稱與 plugin.json 一致。
      if (path.basename(path.dirname(path.dirname(target))) === 'packages' &&
          (parent !== item.id || path.basename(target) !== item.version)) {
        errors.push(describeError(Object.assign(new Error('PLUGIN_PATH_INVALID'), { field: parent !== item.id ? 'id' : 'version' })));
      }
      return { path: input, ok: !errors.length, package: summary(item), errors, notes: notes(item, 'directory') };
    }
    if (!/\.zip$/i.test(target)) throw Object.assign(new Error('PLUGIN_ARCHIVE_INVALID'), { detail: '請提供套件目錄或 .zip 檔。' });
    if (stat.size > LIMITS.archiveBytes) throw Object.assign(new Error('PLUGIN_ARCHIVE_INVALID'), { detail: 'ZIP 超過 4 MB。' });
    const item = manifest.normalize(await manifest.readArchiveManifest(fs.readFileSync(target)));
    return { path: input, ok: true, package: summary(item), errors: [], notes: notes(item, 'archive') };
  } catch (error) {
    return { path: input, ok: false, errors: [describeError(error)] };
  }
}

function print(result) {
  console.log(`${result.ok ? '✓' : '✗'} ${result.path}`);
  if (result.package) {
    const { name, id, version, category } = result.package;
    console.log(`  ${name}（${id}@${version}，${category}）`);
  }
  for (const error of result.errors) {
    console.log(`  ${error.code}${error.field ? `：${error.field}` : ''}`);
    console.log(`    ${error.message}${error.hint ? ' ' + error.hint : ''}`);
    if (error.detail) console.log(`    ${error.detail === 'ENOENT' ? '找不到檔案。' : error.detail}`);
  }
  for (const note of result.notes || []) console.log(`  · ${note}`);
}

(async () => {
  const results = [];
  for (const input of positionals) results.push(await checkPath(input));
  if (values.json) console.log(JSON.stringify({ dashVersion: manifest.DASH_VERSION, results }, null, 2));
  else results.forEach(print);
  if (results.some(result => !result.ok)) process.exitCode = 1;
})();
