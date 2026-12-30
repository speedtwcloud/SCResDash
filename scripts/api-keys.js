#!/usr/bin/env node
if (require.main === module) require('./service-account')();
const db = require('../src/db');
const store = require('../src/apiStore');
const keys = require('../src/services/apiKeys');

function usage() {
  console.log(`Usage:
  node scripts/api-keys.js list
  node scripts/api-keys.js create <admin_discord_id> <name> <comma-separated-scopes> [expiry-days|never] [requests-per-minute]
  node scripts/api-keys.js revoke <admin_discord_id> <key_id>
  node scripts/api-keys.js rotate <admin_discord_id> <key_id>

Scopes: ${keys.SCOPES.join(', ')}
New keys are printed once as JSON. Store the token securely; list never returns it.
Default expiry: 90 days. Rate limit defaults to DASH_API_RATE_LIMIT.`);
}

async function main() {
  const [action, owner, name, scopes, days = '90', rate, ...extra] = process.argv.slice(2);
  if (!action || ['--help', '-h'].includes(action)) return usage();
  if (!['list', 'create', 'revoke', 'rotate'].includes(action) || extra.length) throw new Error('Invalid command. Use --help.');
  if (action === 'list' && owner !== undefined) throw new Error('list does not accept arguments.');
  if (['revoke', 'rotate'].includes(action) && (scopes !== undefined || !/^[a-f0-9]{16}$/.test(name || ''))) throw new Error('Provide an admin ID and a valid key ID.');
  if (action !== 'list' && !/^\d{16,22}$/.test(owner || '')) throw new Error('Provide a valid admin Discord ID.');
  if (action === 'create' && days !== 'never' && (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 3650)) throw new Error('Expiry must be 1–3650 days or never.');
  await db.init();
  try {
    let result;
    if (action === 'list') result = { keys: await Promise.all((await store.listKeys()).map(keys.publicKey)) };
    if (action === 'create') result = await keys.createKey({ name, scopes: (scopes || '').split(','),
      expires_at: days === 'never' ? null : new Date(Date.now() + Number(days) * 86400000).toISOString(),
      ...(rate !== undefined ? { rate_limit: Number(rate) } : {}),
    }, owner);
    if (action === 'revoke') result = { key: await keys.revokeKey(name, owner) };
    if (action === 'rotate') result = await keys.rotateKey(name, owner);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    // An open MySQL connection would keep the command running.
    await db.close();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
