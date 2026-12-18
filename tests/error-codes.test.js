const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sources = ['src/api.js', 'src/db.js', 'src/lib/http.js'];

// Codes the browser UI never shows as a message: sign-in redirects, routes that do not
// exist, values the UI always sends, codes only the external API reaches, and plugin
// codes, which the plugin page translates itself.
const notShown = new Set(['AUTH_REQUIRED', 'API_NOT_FOUND', 'ADMIN_API_NOT_FOUND', 'API_VERSION_NOT_FOUND',
  'CREDENTIAL_ID_REQUIRED', 'COIN_AMOUNT_REQUIRED', 'COIN_BALANCE_TOO_LARGE']);

function messages(lang) {
  const directory = path.join('public/locales', lang);
  return Object.assign({}, ...JSON.parse(read(path.join(directory, 'manifest.json'))).files
    .map(file => JSON.parse(read(path.join(directory, file)))));
}

test('browser API errors are codes, and every code the UI can show has a message in each language', () => {
  const app = read('public/assets/app/messages.js');
  const start = app.indexOf('const apiErrorKeys = {');
  const keys = vm.runInNewContext(`(${app.slice(app.indexOf('{', start), app.indexOf('};', start) + 1)})`);
  const codes = new Set();
  for (const file of sources) {
    const source = read(file);
    assert.doesNotMatch(source, /new Error\(['`][^'`]*[\u4e00-\u9fff]/u, `${file} throws a sentence instead of a code`);
    for (const match of source.matchAll(/new Error\('([A-Z][A-Z0-9_]+)'\)|error: '([A-Z][A-Z0-9_]+)'/g)) codes.add(match[1] || match[2]);
  }
  assert.ok(codes.size > 40);
  for (const lang of ['zh-TW', 'en-US']) {
    const bundle = messages(lang);
    const missing = [...codes].filter(code => !notShown.has(code) && !code.startsWith('PLUGIN_')
      && !bundle[keys[code]] && !bundle[`errors.api.${code}`]);
    assert.deepEqual(missing, [], `${lang} has no message for these codes`);
  }
});
