#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

function usage(exitCode = 0) {
  const out = exitCode === 0 ? console.log : console.error;
  out(`Usage:
  node scripts/setup-env.js [--force]

NPM:
  npm run setup:env
  npm run setup:env -- --force

Options:
  --force   Overwrite existing .env with .env.example.
  --help    Show this help message.`);
  process.exit(exitCode);
}

function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has('--help') || args.has('-h')) usage(0);

  const unknown = [...args].filter((arg) => arg !== '--force');
  if (unknown.length > 0) {
    console.error(`Unknown option: ${unknown.join(', ')}`);
    usage(1);
  }

  const root = path.resolve(__dirname, '..');
  const examplePath = path.join(root, '.env.example');
  const envPath = path.join(root, '.env');

  if (!fs.existsSync(examplePath)) {
    console.error(`Missing example file: ${examplePath}`);
    process.exit(1);
  }

  if (fs.existsSync(envPath) && !args.has('--force')) {
    console.log('[setup:env] .env already exists. Nothing changed.');
    console.log('[setup:env] Use `npm run setup:env -- --force` if you really want to overwrite it.');
    return;
  }

  fs.copyFileSync(examplePath, envPath);
  console.log(`[setup:env] Created ${envPath} from .env.example.`);
  console.log('[setup:env] Fill in Discord, APP_URL, SESSION_SECRET, and DATABASE_PATH. Run npm run panel:setup to configure your panel.');
}

main();
