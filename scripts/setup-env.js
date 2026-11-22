#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { parseEnv } = require('../src/envFile');
const { readOptionalEnvFile, replaceEnvFile, updateEnv, withEnvLock } = require('./env-file');
const { categories } = require('./env-settings');
const { createPrompts } = require('./panel-prompts');

const exampleFile = path.join(__dirname, '..', '.env.example');
const cancelled = 'Setup cancelled.';
const legacyPlaceholder = 'change-me-to-a-long-random-string';
const newSecret = () => randomBytes(32).toString('hex');

function usage() {
  console.log(`Usage: npm --silent run environment:setup       Open the settings menu
       npm run environment:init                 Create .env with defaults if missing
       npm run environment:init -- --force      Replace .env with fresh defaults

Run a category directly with npm --silent run environment:<category>:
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

async function askSetting(prompts, field, values, defaults) {
  const { key, label, secret, clear, fallback, validate } = field;
  const value = values[key];
  const session = key === 'SESSION_SECRET';
  const hasSavedSecret = Boolean(value && (!session || value !== legacyPlaceholder));
  const hint = secret ? (hasSavedSecret ? 'saved' : 'hidden') : value || fallback?.(values) || defaults[key];
  const question = `${label}${hint ? ` (${hint})` : ''}: `;
  for (;;) {
    const answer = String(await (secret ? prompts.secret(question) : prompts.ask(question))).trim();
    if (!answer) return session && !hasSavedSecret ? newSecret() : undefined;
    if (answer === '-' && session) return newSecret();
    if (answer === '-' && clear) return '';
    try {
      if (/[\r\n\0]/.test(answer)) throw new Error('Enter a single-line value.');
      return validate ? validate(answer) : answer;
    } catch (error) {
      console.log(error.message);
    }
  }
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
    const changes = {};
    console.log(category.title);
    if (category.note) console.log(category.note);
    console.log('Enter keeps the current value. Use - to clear optional settings.');
    for (const field of category.fields) {
      const answer = await askSetting(prompts, field, values, defaults);
      if (answer !== undefined && answer !== values[field.key]) {
        changes[field.key] = answer;
        values[field.key] = answer;
      }
    }
    if (original !== null && !Object.keys(changes).length) return console.log('[environment] No changes.');
    if (original === null) changes.SESSION_SECRET ??= newSecret();
    const confirm = String(await prompts.ask('Save settings? [y/N]: ')).trim().toLowerCase();
    if (!['y', 'yes'].includes(confirm)) return console.log('[environment] Setup cancelled.');
    prompts.assertActive?.();
    prompts.close();
    await withEnvLock(envFile, () => replaceEnvFile(envFile, original, updateEnv(base, changes)));
    console.log('[environment] Saved .env. Restart Dash to load the changes.');
  } finally {
    prompts.close();
  }
}

if (require.main === module) main().catch((error) => {
  console.error(`[environment] ${error.message}`);
  process.exitCode = 1;
});

module.exports = { main };
