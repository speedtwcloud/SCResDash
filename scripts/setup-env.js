#!/usr/bin/env node
if (require.main === module) require('./service-account')();
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { parseEnv } = require('../src/envFile');
const { databaseConfig } = require('../src/database/config');
const { readOptionalEnvFile, replaceEnvFile, updateEnv, withEnvLock } = require('./env-file');
const { categories, databaseDriver, databaseFields } = require('./env-settings');
const { createPrompts } = require('./panel-prompts');

const exampleFile = path.join(__dirname, '..', '.env.example');
const cancelled = 'Setup cancelled.';
const legacyPlaceholder = 'change-me-to-a-long-random-string';
const newSecret = () => randomBytes(32).toString('hex');

function usage() {
  console.log(`Usage: npm run setup                            Set up a new site from start to finish
       npm run environment:setup                Open the settings menu
       npm run environment:init                 Create .env with defaults if missing
       npm run environment:init -- --force      Replace .env with fresh defaults

Run a category directly with npm run environment:<category>:
${Object.entries(categories).map(([key, item]) => `  ${key.padEnd(10)} ${item.title}`).join('\n')}`);
}

async function chooseCategory(prompts) {
  const choices = Object.entries(categories);
  console.log('Dash settings');
  choices.forEach(([, item], index) => console.log(`  ${index + 1}. ${item.title}`));
  console.log('  0. Exit');
  for (;;) {
    const answer = String(await prompts.ask('Select a category: ')).trim();
    if (answer === '0') return null;
    const choice = /^\d+$/.test(answer) && choices[Number(answer) - 1];
    if (choice) return choice[0];
    console.log('Choose a listed number.');
  }
}

async function askSetting(prompts, field, values, defaults, t = (text) => text) {
  const { key, label, secret, clear, fallback, validate, required, preserveWhitespace } = field;
  const value = values[key];
  const session = key === 'SESSION_SECRET';
  const hasSavedSecret = Boolean(value && (!session || value !== legacyPlaceholder));
  const hint = secret ? t(hasSavedSecret ? 'saved' : 'hidden') : value || fallback?.(values) || defaults[key];
  const question = `${t(label)}${hint ? ` (${hint})` : ''}: `;
  for (;;) {
    const raw = String(await (secret ? prompts.secret(question) : prompts.ask(question)));
    const answer = preserveWhitespace ? raw : raw.trim();
    if (!answer) {
      if (required && !value) { console.log(t('A value is required.')); continue; }
      return session && !hasSavedSecret ? newSecret() : undefined;
    }
    if (answer === '-' && session) return newSecret();
    if (answer === '-' && clear) return '';
    try {
      if (/[\r\n\0]/.test(answer)) throw new Error('Enter a single-line value.');
      return validate ? await validate(answer) : answer;
    } catch (error) {
      prompts.assertActive?.();
      console.log(t(error.message));
    }
  }
}

async function databaseSettings(prompts, values, defaults) {
  const answer = await askSetting(prompts, databaseDriver, values, defaults);
  const previous = answer ?? (values.DATABASE_DRIVER || defaults.DATABASE_DRIVER);
  const driver = String(previous).trim().toLowerCase();
  if (!Object.hasOwn(databaseFields, driver)) throw new Error('Choose sqlite or mysql.');
  const settings = { DATABASE_DRIVER: driver, DATABASE_AUTO_INIT: 'false' };
  for (const field of databaseFields[driver]) {
    if (field.key === 'MYSQL_TLS_CA' && settings.MYSQL_TLS !== 'true' && !/^(1|yes|on)$/i.test(settings.MYSQL_TLS)) continue;
    settings[field.key] = await askSetting(prompts, field, values, defaults) ?? values[field.key] ?? defaults[field.key];
  }
  databaseConfig(settings);
  return settings;
}

async function initializeDatabase(settings, output = 'inherit') {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(__dirname, 'init-db.js')], {
    env: { ...process.env, ...settings }, stdio: ['ignore', output, 'inherit'], windowsHide: true,
  });
  const [status] = await once(child, 'close');
  if (status !== 0) throw Object.assign(new Error('Initialization failed. Check the database and retry. Settings were not saved.'), { code: 'DATABASE_NOT_CREATED' });
}

async function main(args = process.argv.slice(2), options = {}) {
  if (args.includes('--help') || args.includes('-h')) return usage();
  const [command, option] = args;
  const fromCategory = Object.hasOwn(categories, command);
  const initialize = command === '--init';
  const force = initialize && option === '--force';
  if ((args.length > 1 && !(args.length === 2 && force)) || (args.length && !initialize && !fromCategory)) {
    throw new Error('Use --help to see available options.');
  }
  const interactive = Boolean(options.prompts || (process.stdin.isTTY && process.stdout.isTTY));
  const envFile = path.resolve('.env');
  if (initialize) {
    await withEnvLock(envFile, () => {
      const original = readOptionalEnvFile(envFile);
      if (original !== null && !force) return console.log('[environment] .env already exists.');
      const template = fs.readFileSync(exampleFile, 'utf8');
      replaceEnvFile(envFile, original, updateEnv(template, { SESSION_SECRET: newSecret() }));
      console.log(`[environment] ${original === null ? 'Created' : 'Reset'} .env.`);
    });
    return;
  }
  if (!interactive) throw new Error('Open the settings wizard in a terminal, or run npm run environment:init to create .env with defaults.');

  const prompts = options.prompts || createPrompts(process.stdin, process.stdout, cancelled);
  try {
    const selected = command || await chooseCategory(prompts);
    if (!selected) return;
    if (selected === 'panel') {
      await require('./migrate-panel').main([], { prompts });
      return;
    }
    const category = categories[selected];
    const original = readOptionalEnvFile(envFile);
    const template = fs.readFileSync(exampleFile, 'utf8');
    const base = original ?? template;
    const values = parseEnv(base);
    const defaults = parseEnv(template);
    const isDatabase = selected === 'database';
    let changes = {};
    console.log(category.title);
    if (category.note) console.log(category.note);
    console.log('Enter keeps the current value. Use - to clear optional settings.');
    if (isDatabase) {
      changes = await databaseSettings(prompts, values, defaults);
    } else {
      for (const field of category.fields) {
        const answer = await askSetting(prompts, field, values, defaults);
        if (answer !== undefined && answer !== values[field.key]) {
          changes[field.key] = answer;
          values[field.key] = answer;
        }
      }
    }
    if (original !== null && !Object.keys(changes).length) return console.log('[environment] No changes.');
    if (original === null) changes.SESSION_SECRET ??= newSecret();
    const confirm = String(await prompts.ask('Save settings? [y/N]: ')).trim().toLowerCase();
    if (!['y', 'yes'].includes(confirm)) return console.log('[environment] Setup cancelled.');
    const init = isDatabase && /^y(es)?$/i.test(String(await prompts.ask('Initialize the database now? [y/N]: ')).trim());
    prompts.assertActive?.();
    prompts.close();
    const updated = updateEnv(base, changes);
    await withEnvLock(envFile, async () => {
      if (readOptionalEnvFile(envFile) !== original) throw new Error('.env changed during setup. Run the wizard again.');
      if (init) await initializeDatabase(changes);
      replaceEnvFile(envFile, original, updated);
    });
    if (isDatabase && !init) console.log('[environment] Database initialization skipped.');
    console.log('[environment] Saved .env. Restart Dash to load the changes.');
  } finally {
    prompts.close();
  }
}

if (require.main === module) main().catch((error) => {
  console.error(`[environment] ${error.message}`);
  process.exitCode = 1;
});

module.exports = { askSetting, initializeDatabase, legacyPlaceholder, main, newSecret };
