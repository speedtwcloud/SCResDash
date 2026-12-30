#!/usr/bin/env node
if (require.main === module) require('./service-account')();
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Usage: npm run db:init

Initialize the configured SQLite or MySQL database, update its schema and seed
default data. Use npm run environment:database to configure the connection and
choose whether to initialize it.`);
} else main();

async function main() {
  const db = require('../src/db');
  const { database } = require('../src/env');
  try {
    await db.init({ initialize: true });
    const config = await db.getConfig();
    const stats = await db.dashboardStats();
    const location = database.driver === 'mysql'
      ? `MySQL ${database.host}:${database.port}/${database.database}` : `SQLite ${database.path}`;
    console.log(`[db:init] Initialized ${location}`);
    console.log(`[db:init] Dashboard: ${config?.name || 'SCResDash'}`);
    console.log(`[db:init] Users: ${stats.users}, Servers: ${stats.servers}, Active redeem codes: ${stats.activeRedeemCodes}`);
  } catch (error) {
    console.error(`[db:init] ${error.message}`);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}
