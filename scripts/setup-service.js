#!/usr/bin/env node
// Writes the systemd unit for this installation: its folder, its account and the running Node.js.
// The account that runs Dash may not change system files, so an administrator copies it from data/.
if (require.main === module) require('./service-account')({ write: true });
const fs = require('node:fs');
const path = require('node:path');
const env = require('../src/env');
const { isLoopbackHost } = require('../src/database/mysqlOptions');
const { translator } = require('./setup-text');

function accountName(file, id) {
  const entry = fs.readFileSync(file, 'utf8').split('\n').map((line) => line.split(':')).find((fields) => Number(fields[2]) === id);
  if (!entry) throw new Error(`${file} has no entry for ID ${id}.`);
  return entry[0];
}

function unit({ directory, node, user, group, database }) {
  // systemd splits commands at spaces and expands % and $, so such a path would need escaping nobody would check.
  for (const value of [directory, node]) if (!/^\/[\w./+@:-]+$/.test(value)) throw new Error(`Move Dash and Node.js to a path without spaces or special characters: ${value}`);
  // Wants, not Requires: a MySQL package update stops MySQL for a moment and would stop Dash for good.
  const mysql = database.driver === 'mysql' && isLoopbackHost(database.host) ? ' mysql.service' : '';
  return `[Unit]
Description=SCResDash
Wants=network-online.target${mysql}
After=network-online.target${mysql}

[Service]
Type=simple
User=${user}
Group=${group}
WorkingDirectory=${directory}
ExecStart=${node} ${path.posix.join(directory, 'src/server.js')}
Restart=on-failure
RestartSec=5s
UMask=0077

[Install]
WantedBy=multi-user.target
`;
}

function main(args = process.argv.slice(2)) {
  if (args.length) {
    console.log(`Usage: npm run setup:service

Write the systemd service for this installation to data/dash.service and show how to start it.`);
    if (!['--help', '-h'].includes(args[0])) process.exitCode = 1;
    return;
  }
  if (process.platform !== 'linux') throw new Error('systemd services are only available on Linux.');
  const directory = process.cwd();
  const { uid, gid } = fs.statSync(directory);
  if (uid === 0) throw new Error(`${directory} belongs to root. Give it to the account that runs Dash first, for example: chown -R dash:dash ${directory}`);
  const text = unit({
    directory, node: process.execPath, user: accountName('/etc/passwd', uid), group: accountName('/etc/group', gid), database: env.database,
  });
  const file = path.join(directory, 'data', 'dash.service');
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, text);
  const t = translator(env.branding.defaultLanguage);
  console.log(`${text}\n${t('Saved as {file}. Start Dash with these commands:', { file })}
  cp ${file} /etc/systemd/system/
  systemctl enable --now dash`);
}

if (require.main === module) {
  try { main(); } catch (error) {
    console.error(`[setup:service] ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { main, unit };
