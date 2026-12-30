#!/usr/bin/env node
// Looks at or opens up the sign-in rules from the host, for when nobody can sign in.
if (require.main === module) require('./service-account')();
const db = require('../src/db');
const loginSettings = require('../src/services/loginSettings');

const OFF = { requireGuild: false, autoJoin: false, requireRole: false };
const changes = { open: OFF, env: loginSettings.FOLLOW_ENV };

function usage() {
  console.log(`Usage:
  npm run login:rules         Show the sign-in rules and where they come from
  npm run login:rules:open    Switch off every sign-in check. Any Discord account can then sign in
  npm run login:rules:env     Forget the rules saved in the admin console and follow .env again

Changes apply to the next sign-in. A running Dash does not need a restart, but it keeps
using the .env values from when it started.`);
}

async function main(args = process.argv.slice(2)) {
  const [action = 'status', ...extra] = args;
  if (['--help', '-h'].includes(action)) return usage();
  if (extra.length || (action !== 'status' && !Object.hasOwn(changes, action))) throw new Error('Invalid command. Use --help to see the available commands.');
  try {
    await db.init({ initialize: false });
    await loginSettings.logRules();
    if (action === 'status') return;
    await db.saveLoginRules(changes[action]);
    console.log('Saved. From the next sign-in:');
    await loginSettings.logRules();
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { main };
