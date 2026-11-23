#!/usr/bin/env node
const { createPrompts } = require('./panel-prompts');

const actions = new Map([
  ['promote', 'Add administrator'],
  ['demote', 'Remove administrator'],
  ['list', 'List administrators'],
  ['status', 'Check user status'],
]);
const cancelled = 'Admin menu cancelled.';

function usage() {
  console.log(`Usage:
  npm run admin                         Open the interactive menu
  npm run admin:promote -- <discord_id>
  npm run admin:demote -- <discord_id>
  npm run admin:list
  npm run admin:status -- <discord_id>`);
}

function assertDiscordId(value) {
  const discordId = String(value || '').trim();
  if (!/^\d{16,22}$/.test(discordId)) {
    throw new Error('Invalid discord_id. It should be a numeric Discord user ID.');
  }
  return discordId;
}

function displayName(user) {
  return String(user.discord_name || '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim() || '(unnamed)';
}

function printUser(user, action) {
  const adminText = user.admin === 1 ? 'admin' : 'normal user';
  console.log(`[${action}] ${displayName(user)} (${user.discord_id}) is now ${adminText}.`);
}

function runAction(action, rawDiscordId, interactive = false) {
  const discordId = action === 'list' ? null : assertDiscordId(rawDiscordId);
  const db = require('../src/db');
  try {
    db.init(interactive || action === 'list' ? { initialize: false } : undefined);
    if (action === 'list') {
      const users = db.listAdministrators();
      if (!users.length) console.log('No administrators found.');
      else for (const user of users) console.log(`${user.discord_id}  ${displayName(user)}`);
      return;
    }

    const requireUser = (lock) => {
      const user = db.getUser(discordId, lock);
      if (!user) throw new Error(`User ${discordId} was not found. Ask the user to sign in once before promoting them.`);
      return user;
    };
    if (action === 'status') {
      printUser(requireUser(false), 'status');
      return;
    }

    const promote = action === 'promote';
    const result = require('../src/apiStore').transaction(() => {
      const existing = requireUser(true);
      if (existing.admin === (promote ? 1 : 0)) return { user: existing, action: `${action}:unchanged` };
      const user = db.updateUserAdmin(discordId, promote);
      db.logUserAction(discordId, promote ? 'admin_promote' : 'admin_demote', promote ? '設為管理員' : '取消管理員');
      return { user, action };
    });
    printUser(result.user, result.action);
  } finally {
    db.close();
  }
}

async function menu(prompts) {
  const choices = [...actions];
  try {
    for (;;) {
      console.log('Dash administrators');
      choices.forEach(([, label], index) => console.log(`  ${index + 1}. ${label}`));
      console.log('  0. Exit');
      const choice = (await prompts.ask('Select an action: ')).trim();
      if (choice === '0') return;
      const action = /^\d+$/.test(choice) ? choices[Number(choice) - 1]?.[0] : undefined;
      if (!action) {
        console.log('Choose a listed number.');
        continue;
      }
      const discordId = action === 'list' ? null : (await prompts.ask('Discord user ID (blank to go back): ')).trim();
      if (discordId === '') continue;
      prompts.assertActive?.();
      try { runAction(action, discordId, true); } catch (error) { console.error(error.message); }
    }
  } catch (error) {
    if (error.message !== cancelled) throw error;
  } finally {
    prompts.close();
  }
}

async function main(args = process.argv.slice(2), options = {}) {
  const [action, discordId] = args;
  if (action === '--help' || action === '-h') return usage();
  if (action) {
    if (!actions.has(action)) throw new Error(`Unknown action: ${action}. Use --help to see available commands.`);
    return runAction(action, discordId);
  }
  if (!options.prompts && !(process.stdin.isTTY && process.stdout.isTTY)) {
    throw new Error('Open the admin menu in a terminal, or use a direct command. Run npm run admin -- --help for details.');
  }
  await menu(options.prompts || createPrompts(process.stdin, process.stdout, cancelled));
}

if (require.main === module) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { main };
