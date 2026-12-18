const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// The browser app is ES modules in .js files. Node guesses a .js file's type and does not report
// syntax errors in one it takes for a module, so those are checked as modules explicitly.
const MODULE_SOURCES = [path.join('public', 'assets', 'app.js'), path.join('public', 'assets', 'app') + path.sep];
const isModuleSource = (file) => MODULE_SOURCES.some((source) => file === source || file.startsWith(source));

function check(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) check(file);
    else if (file.endsWith('.js')) {
      const result = isModuleSource(file)
        ? spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(file), stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true })
        : spawnSync(process.execPath, ['--check', file], { stdio: 'inherit', windowsHide: true });
      if (result.status !== 0 && isModuleSource(file)) console.error(`Syntax check failed: ${file}`);
      if (result.error) throw result.error;
      if (result.status !== 0) process.exit(result.status || 1);
    } else if (file.endsWith('.json')) JSON.parse(fs.readFileSync(file, 'utf8'));
  }
}
for (const directory of ['src', 'scripts', 'tests', 'public/assets', 'public/locales', 'examples/plugins']) check(directory);
const localeRoot = path.join('public', 'locales');
const bundles = Object.fromEntries(['zh-TW', 'en-US'].map((lang) => {
  const directory = path.join(localeRoot, lang);
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  const messages = Object.assign({}, ...manifest.files.map((file) => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'))));
  return [lang, { files: manifest.files, messages }];
}));
const reference = bundles['zh-TW'];
const english = bundles['en-US'];
const compare = (label, left, right) => {
  const missing = left.filter((item) => !right.includes(item));
  if (missing.length) throw new Error(`${label}: ${missing.join(', ')}`);
};
compare('Locale files missing in en-US', reference.files, english.files);
compare('Locale files missing in zh-TW', english.files, reference.files);
const chineseKeys = Object.keys(reference.messages);
const englishKeys = Object.keys(english.messages);
compare('Locale keys missing in en-US', chineseKeys, englishKeys);
compare('Locale keys missing in zh-TW', englishKeys, chineseKeys);
for (const key of chineseKeys) {
  const variables = (value) => [...new Set([...value.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((match) => match[1]))].sort();
  const zhVariables = variables(reference.messages[key]);
  const enVariables = variables(english.messages[key]);
  if (zhVariables.join(',') !== enVariables.join(',')) throw new Error(`Locale variables differ for ${key}`);
}
const appFiles = [path.join('public', 'assets', 'app.js'), ...fs.readdirSync(path.join('public', 'assets', 'app'))
  .filter((name) => name.endsWith('.js')).map((name) => path.join('public', 'assets', 'app', name))];
const appSource = appFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
const directKeys = [...appSource.matchAll(/\bt\(['"]([^'"\r\n]+)['"]/g)].map((match) => match[1]);
compare('Locale keys referenced by the browser app are missing', directKeys, chineseKeys);
console.log('JavaScript syntax and JSON checks passed.');
