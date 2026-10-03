#!/usr/bin/env node
const fs = require('node:fs');
const db = require('../src/db');
const env = require('../src/env');

function usage(exitCode = 0) {
  const out = exitCode === 0 ? console.log : console.error;
  out(`Usage:
  node scripts/init-db.js

NPM:
  npm run db:init

This creates the SQLite file if needed, applies schema migrations, and seeds default config/resource prices.`);
  process.exit(exitCode);
}

function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) usage(0);

  const existed = fs.existsSync(env.databasePath);
  db.init();
  const config = db.getConfig();
  const stats = db.dashboardStats();

  console.log(`[db:init] SQLite database ${existed ? 'checked' : 'created'}: ${env.databasePath}`);
  console.log(`[db:init] Dashboard: ${config?.name || 'SpeedCloud'}`);
  console.log(`[db:init] Users: ${stats.users}, Servers: ${stats.servers}, Active redeem codes: ${stats.activeRedeemCodes}`);
}

main();
