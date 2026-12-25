const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sources = ['src/api.js', 'src/db.js', 'src/lib/http.js', 'src/services/loginSettings.js'];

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
    for (const match of source.matchAll(/new Error\('([A-Z][A-Z0-9_]+)'\)|error: '([A-Z][A-Z0-9_]+)'|'(LOGIN_RULES_[A-Z_]+)'/g)) codes.add(match[1] || match[2] || match[3]);
  }
  assert.ok(codes.size > 40);
  for (const lang of ['zh-TW', 'en-US']) {
    const bundle = messages(lang);
    const missing = [...codes].filter(code => !notShown.has(code) && !code.startsWith('PLUGIN_')
      && !bundle[keys[code]] && !bundle[`errors.api.${code}`]);
    assert.deepEqual(missing, [], `${lang} has no message for these codes`);
  }
});

test('every sign-in rule problem, check result and refusal is explained in each language', () => {
  const codes = (file, pattern) => [...new Set([...read(file).matchAll(pattern)].map(match => match[1]))];
  const rules = read('src/services/loginRules.js');
  const pushed = kind => [...new Set([...rules.matchAll(new RegExp(`${kind}\\.push\\(\\{ code: '([A-Z_]+)'`, 'g'))].map(match => match[1]))];
  const check = read('src/services/discordCheck.js');
  const reasons = [...check.slice(check.indexOf('const LOG_REASONS'), check.indexOf('};', check.indexOf('const LOG_REASONS'))).matchAll(/^ {2}(\w+):/gm)].map(match => match[1]);
  const refusals = codes('src/services/loginRules.js', /reason(?: =|:) [^;]*?'([a-z_]+)'/g);
  const keys = [
    ...pushed('errors').map(code => `admin.discord.rules.error.${code}`),
    ...pushed('warnings').map(code => `admin.discord.rules.warning.${code}`),
    ...reasons.map(reason => `admin.discord.check.reason.${reason}`),
    ...codes('src/services/discordCheck.js', /add\('(\w+)'/g).map(item => `admin.discord.check.item.${item}`),
    ...['guild_required', ...refusals].map(reason => `login.error.${reason}.title`),
    ...codes('src/services/loginSettings.js', /'(open|self_[a-z]+)'/g).map(item => `admin.discord.rules.confirm.${item}`),
  ];
  assert.ok(pushed('errors').length === 5 && pushed('warnings').length === 2 && reasons.length === 10 && refusals.includes('login_rules_invalid'));
  for (const lang of ['zh-TW', 'en-US']) {
    const bundle = messages(lang);
    assert.deepEqual(keys.filter(key => !bundle[key]), [], lang);
  }
});
