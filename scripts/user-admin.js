#!/usr/bin/env node
if (require.main === module) require('./service-account')();
const { createPrompts } = require('./panel-prompts');

const actions = new Map([
  ['promote', 'Add admin'],
  ['demote', 'Remove admin'],
  ['list', 'Admin list'],
  ['status', 'Check role'],
]);
const cancelled = 'Admin menu cancelled.';
const discordIdPattern = /^\d{16,22}$/;
const invalidDiscordId = 'Enter a numeric Discord user ID.';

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
  if (!discordIdPattern.test(discordId)) {
    throw new Error(invalidDiscordId);
  }
  return discordId;
}

function displayName(user) {
  return String(user.discord_name || '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim() || '(unnamed)';
}

function printUser(user, action, interactive) {
  const adminText = user.admin === 1 ? 'admin' : 'normal user';
  const label = `${displayName(user)} (${user.discord_id})`;
  if (!interactive) console.log(`[${action}] ${label} is now ${adminText}.`);
  else if (action === 'status') console.log(`${label}: ${adminText}`);
  else if (action.endsWith(':unchanged')) console.log(`${label} already has this role (${adminText}).`);
  else console.log(`${label} is now ${adminText}.`);
}

async function runAction(action, discordId, interactive = false) {
  const db = require('../src/db');
  try {
    await db.init(interactive || action === 'list' ? { initialize: false } : undefined);
    if (action === 'list') {
      const users = await db.listAdministrators();
      if (!users.length) console.log('No admins found.');
      else for (const user of users) console.log(`${user.discord_id}  ${displayName(user)}`);
      return;
    }

    const requireUser = async (lock) => {
      const user = await db.getUser(discordId, lock);
      if (!user) throw new Error(`User ${discordId} was not found. They need to sign in to Dash first.`);
      return user;
    };
    if (action === 'status') {
      printUser(await requireUser(false), 'status', interactive);
      return;
    }

    const promote = action === 'promote';
    const result = await require('../src/apiStore').transaction(async () => {
      const existing = await requireUser(true);
      if (existing.admin === (promote ? 1 : 0)) return { user: existing, action: `${action}:unchanged` };
      const user = await db.updateUserAdmin(discordId, promote);
      await db.logUserAction(discordId, promote ? 'admin_promote' : 'admin_demote', promote ? '設為管理員' : '取消管理員');
      return { user, action };
    });
    printUser(result.user, result.action, interactive);
  } finally {
    await db.close();
  }
}

async function chooseAction(prompts) {
  const choices = [...actions];
  console.log('Dash Admin');
  choices.forEach(([, label], index) => console.log(`  ${index + 1}. ${label}`));
  console.log('  0. Exit');
  for (;;) {
    const choice = (await prompts.ask('Select an action: ')).trim();
    if (choice === '0') return null;
    const action = /^\d+$/.test(choice) ? choices[Number(choice) - 1]?.[0] : undefined;
    if (action) return action;
    console.log('Choose a listed number.');
  }
}

// The person to add has usually just signed in, so the newest members can be picked by number.
async function newestMembers() {
  const db = require('../src/db');
  try {
    await db.init({ initialize: false });
    return (await db.listAdminUserPage({ role: 'no', size: 9 })).items;
  } finally {
    await db.close();
  }
}

async function askDiscordId(prompts, action) {
  const members = action === 'promote' ? await newestMembers() : [];
  if (members.length) console.log('Newest members:');
  else if (action === 'promote') console.log('Nobody can be added yet. Sign in to Dash with Discord first.');
  members.forEach((user, index) => console.log(`  ${index + 1}. ${displayName(user)} (${user.discord_id}), first sign-in ${user.created_at}`));
  for (;;) {
    const answer = (await prompts.ask(`${members.length ? 'Number or Discord ID' : 'Discord ID'} (Enter to go back): `)).trim();
    const discordId = /^\d$/.test(answer) && members[Number(answer) - 1]?.discord_id || answer;
    if (!discordId || discordIdPattern.test(discordId)) return discordId;
    console.error(invalidDiscordId);
  }
}

async function menu(prompts) {
  try {
    for (;;) {
      const action = await chooseAction(prompts);
      if (!action) return;
      let discordId = null;
      if (action !== 'list') {
        try { discordId = await askDiscordId(prompts, action); } catch (error) {
          if (error.message === cancelled) throw error;
          console.error(error.message);
          continue;
        }
        if (!discordId) continue;
      }
      prompts.assertActive?.();
      try { await runAction(action, discordId, true); } catch (error) { console.error(error.message); }
    }
  } catch (error) {
    if (error.message !== cancelled) throw error;
  } finally {
    prompts.close();
  }
}

async function main(args = process.argv.slice(2), options = {}) {
  const [action, rawDiscordId] = args;
  if (action === '--help' || action === '-h') return usage();
  if (action) {
    if (!actions.has(action)) throw new Error(`Unknown action: ${action}. Use --help to see available commands.`);
    return await runAction(action, action === 'list' ? null : assertDiscordId(rawDiscordId));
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
