#!/usr/bin/env node
const db = require('../src/db');

const ACTIONS = new Set(['promote', 'demote', 'status']);

function usage(exitCode = 0) {
  const out = exitCode === 0 ? console.log : console.error;
  out(`Usage:
  node scripts/user-admin.js promote <discord_id>
  node scripts/user-admin.js demote <discord_id>
  node scripts/user-admin.js status <discord_id>

NPM:
  npm run admin:promote -- <discord_id>
  npm run admin:demote -- <discord_id>
  npm run admin:status -- <discord_id>`);
  process.exit(exitCode);
}

function assertDiscordId(value) {
  const discordId = String(value || '').trim();
  if (!/^\d{16,22}$/.test(discordId)) {
    console.error('Invalid discord_id. It should be a numeric Discord user ID.');
    usage(1);
  }
  return discordId;
}

function printUser(user, action) {
  const adminText = user.admin === 1 ? 'admin' : 'normal user';
  console.log(`[${action}] ${user.discord_name} (${user.discord_id}) is now ${adminText}.`);
}

async function main() {
  const [, , action, rawDiscordId] = process.argv;
  if (!action || action === '-h' || action === '--help') usage(0);
  if (!ACTIONS.has(action)) {
    console.error(`Unknown action: ${action}`);
    usage(1);
  }

  const discordId = assertDiscordId(rawDiscordId);
  db.init();

  const existing = db.getUser(discordId);
  if (!existing) {
    console.error(`User ${discordId} was not found. Ask the user to sign in once before promoting them.`);
    process.exit(1);
  }

  if (action === 'status') {
    printUser(existing, 'status');
    return;
  }

  const promote = action === 'promote';
  if (existing.admin === (promote ? 1 : 0)) {
    printUser(existing, `${action}:unchanged`);
    return;
  }

  const updated = db.updateUserAdmin(discordId, promote);
  db.logUserAction(discordId, promote ? 'admin_promote' : 'admin_demote', promote ? '設為管理員' : '取消管理員');
  printUser(updated, action);
}

main().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});
