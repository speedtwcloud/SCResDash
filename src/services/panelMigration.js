const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { openDatabase, tableNames, columnNames, ensureColumns } = require('../database');
const { writeMysqlBackup } = require('../database/mysqlBackup');
const { panelRequest } = require('./panelRequest');
const { canonical, samePanelIdentity, isRootAdmin, usernameOptions, userPayload, needsUserUpdate } = require('./panelIdentity');

const attrs = (item) => item?.attributes || item;

// A panel counts requests per minute, and a large site needs more of them than one minute allows. What
// is over the limit was refused before it did anything, so every request may be repeated.
// `config.wait` lets the caller say that it waits, and `config.assertActive` stop between two requests.
async function request(config, ...call) {
  for (let attempt = 1; ; attempt += 1) {
    config.assertActive?.();
    try {
      return await panelRequest(config, ...call);
    } catch (error) {
      const seconds = error.retryAfter || 30;
      if (error.statusCode !== 429 || seconds > 120 || attempt === 3) throw error;
      await (config.wait ? config.wait(seconds) : sleep(seconds * 1000));
    }
  }
}

async function listAll(config, endpoint) {
  const result = [];
  let page = 1;
  let pages;
  do {
    const payload = await request(config, 'GET', endpoint, null, { per_page: 100, page });
    if (!Array.isArray(payload?.data)) throw new Error(`Invalid panel list response: ${endpoint}`);
    result.push(...payload.data.map(attrs));
    pages = Number(payload.meta?.pagination?.total_pages || payload.meta?.last_page || 1);
    if (!Number.isSafeInteger(pages) || pages < 1 || pages > 100000) throw new Error('Invalid panel pagination.');
    page += 1;
  } while (page <= pages);
  return result;
}

async function detectPanel(config) {
  // Use API capabilities and user schema, never a login page title or the configured provider.
  const probeConfig = { ...config, provider: 'pelican' };
  const users = await request(probeConfig, 'GET', '/users', null, { per_page: 1 });
  if (!Array.isArray(users?.data)) throw new Error('Panel did not return an Application API user list.');
  const probe = async (endpoint) => {
    try {
      const response = await request(probeConfig, 'GET', endpoint, null, { per_page: 1 });
      if (!Array.isArray(response?.data)) throw new Error(`Invalid panel list response: ${endpoint}`);
      return true;
    } catch (error) {
      // Only a 404 of the panel itself says that it does not have this part of the API.
      if (error.statusCode === 404 && !error.details?.raw) return false;
      throw error; // Permission and network failures are not evidence of another provider.
    }
  };
  const eggs = await probe('/eggs');
  if (eggs && users.data.some((item) => Object.hasOwn(attrs(item), 'is_managed_externally'))) return 'pelican';
  const nests = await probe('/nests');
  if (nests && !eggs) return 'pterodactyl';
  // Pterodactyl 2.0 also lists Eggs without Nests, but only Pterodactyl has Locations.
  if (eggs && !nests) return await probe('/locations') ? 'pterodactyl' : 'pelican';
  throw new Error('Panel detection is ambiguous. No changes were made; check API permissions and panel version.');
}

async function inspectPanelSetup(config) {
  const provider = await detectPanel(config);
  const locations = provider === 'pterodactyl' ? await listAll({ ...config, provider }, '/locations') : [];
  if (provider === 'pterodactyl' && !locations.length) throw new Error('Pterodactyl has no available Locations. Create one in the panel first.');
  return { provider, locations };
}

async function snapshot(database) {
  const tables = await tableNames(database);
  if (!tables.has('users') || !tables.has('server_records')) throw new Error('Initialize Dash with npm run db:init first.');
  const rows = async (table, order) => tables.has(table) ? await database.prepare(`SELECT * FROM ${table} ORDER BY ${order}`).all() : [];
  return {
    users: await rows('users', 'discord_id'), servers: await rows('server_records', 'id'),
    binding: await rows('panel_binding', 'id'), nodes: await rows('nodes', 'ptero_node_id'), eggs: await rows('egg', 'egg_id'),
    credentials: await rows('panel_credentials', 'discord_id'),
  };
}

const fingerprint = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function openMigrationDatabase(target, options) {
  const config = typeof target === 'string' ? { driver: 'sqlite', path: target } : target;
  return await openDatabase(config, options);
}

async function readSnapshot(target) {
  const database = await openMigrationDatabase(target, { readOnly: true });
  try { return await snapshot(database); } finally { await database.close(); }
}

function uniqueMatch(items, predicate, label) {
  const matches = items.filter(predicate);
  if (matches.length > 1) throw new Error(`Ambiguous ${label}.`);
  return matches[0];
}

function buildPlan(source, panelUsers, panelServers, config, brandingName) {
  const userMappings = [];
  const claimedIds = new Set();
  const desiredNames = new Set();
  for (const user of source.users) {
    // Numeric IDs and display names alone cannot prove that an account survived a migration.
    const external = uniqueMatch(panelUsers, (item) => String(item.external_id || '') === user.discord_id, `external ID for ${user.discord_id}`);
    const legacy = external || uniqueMatch(panelUsers, (item) => samePanelIdentity(item, user), `account for ${user.discord_id}`);
    if (!legacy) {
      if (user.panel_id != null) throw new Error(`No verified target account for Discord ID ${user.discord_id}. Migrate panel accounts first.`);
      continue; // Unprovisioned users are created by the normal login flow, never by this tool.
    }
    if (!Number.isSafeInteger(Number(legacy.id)) || Number(legacy.id) <= 0) throw new Error('Invalid target user ID.');
    if (claimedIds.has(Number(legacy.id))) throw new Error('Multiple Dash users would share one panel account.');
    claimedIds.add(Number(legacy.id));
    const rootAdmin = isRootAdmin(legacy);
    let desired = null;
    if (!rootAdmin) {
      // Same rule as login: keep an acceptable current name, else the Discord username, then its fallback.
      const heldByOther = (name) => panelUsers.find((item) => Number(item.id) !== Number(legacy.id) && canonical(item.username) === canonical(name));
      const options = usernameOptions(user, config.provider, legacy);
      const username = options.find((name) => !desiredNames.has(canonical(name)) && !heldByOther(name)) || options[0];
      desired = userPayload(user, config.provider, brandingName, legacy, username);
      const desiredName = canonical(desired.username);
      if (desiredNames.has(desiredName)) throw new Error(`Duplicate target username for Discord ID ${user.discord_id}. Resolve the duplicate panel usernames first.`);
      desiredNames.add(desiredName);
      const collision = heldByOther(desiredName);
      if (collision) throw new Error(`Target username is already used by panel user ${collision.id}.`);
      const emailCollision = panelUsers.find((item) => Number(item.id) !== Number(legacy.id) && canonical(item.email) === canonical(desired.email));
      if (emailCollision) throw new Error(`Target email is already used by panel user ${emailCollision.id}.`);
    }
    userMappings.push({ discordId: user.discord_id, panelId: Number(legacy.id),
      rootAdmin, desired, update: needsUserUpdate(legacy, user, config.provider, brandingName) });
  }

  const byDiscord = new Map(userMappings.map((item) => [item.discordId, item]));
  const serverMappings = [];
  const serverIds = new Set();
  for (const server of source.servers.filter((item) => item.status !== 'deleted' && item.ptero_server_id != null)) {
    if (!server.uuid) throw new Error(`Server ${server.id} has no UUID. Reconcile it before migration.`);
    const target = uniqueMatch(panelServers, (item) => canonical(item.uuid) === canonical(server.uuid), `server UUID ${server.uuid}`);
    if (!target) throw new Error(`Server ${server.id} was not found by UUID on the target panel.`);
    const ownerId = Number(target.owner_id || target.user || attrs(target.relationships?.user?.data)?.id);
    if (!ownerId || ownerId !== byDiscord.get(server.discord_id)?.panelId) throw new Error(`Owner mismatch for server ${server.id}.`);
    const nodeId = Number(target.node_id || target.node);
    const eggId = Number(target.egg_id || target.egg);
    if (![Number(target.id), nodeId, eggId].every((value) => Number.isSafeInteger(value) && value > 0)) throw new Error(`Invalid target IDs for server ${server.id}.`);
    if (serverIds.has(Number(target.id))) throw new Error('Multiple Dash records would share one panel server.');
    serverIds.add(Number(target.id));
    serverMappings.push({ id: server.id, panelId: Number(target.id), uuid: target.uuid,
      identifier: target.identifier || target.uuid.slice(0, 8), nodeId, eggId });
  }
  const binding = source.binding[0];
  const catalogChanged = binding
    ? binding.provider !== config.provider || binding.panel_url.replace(/\/+$/, '') !== config.panelUrl.replace(/\/+$/, '')
    : config.provider !== 'pterodactyl';
  return { config, sourceFingerprint: fingerprint(source), users: userMappings, servers: serverMappings, catalogChanged };
}

async function prepareMigration(sourceDatabase, config, brandingName) {
  const provider = await detectPanel(config);
  const target = { ...config, provider };
  const source = await readSnapshot(sourceDatabase);
  // Without members or servers there is nothing to match, so a large panel is not read for nothing.
  const empty = !source.users.length && !source.servers.length;
  const panelUsers = empty ? [] : await listAll(target, '/users');
  const panelServers = empty ? [] : await listAll(target, '/servers');
  const plan = buildPlan(source, panelUsers, panelServers, target, brandingName);
  return { ...plan, empty, clearsCatalog: plan.catalogChanged && Boolean(source.nodes.length || source.eggs.length) };
}

async function applyMigration(sourceDatabase, plan, backupDirectory) {
  // The caller must stop Dash first. The write lock also prevents concurrent local mutations.
  fs.mkdirSync(backupDirectory, { recursive: true, mode: 0o700 });
  const database = await openMigrationDatabase(sourceDatabase);
  const mysql = database.dialect === 'mysql';
  try {
    if (mysql) {
      const columns = await columnNames(database, 'users');
      if (!columns.has('panel_username') || !columns.has('panel_managed_externally') || !(await tableNames(database)).has('panel_binding')) {
        throw new Error('Initialize the MySQL schema with npm run db:init before migrating the panel.');
      }
    } else {
      await database.driver.backup(path.join(backupDirectory, 'dash.sqlite'));
    }
    // The write lock is held from the snapshot to the last update, so nothing local changes in between.
    await database.transaction(async () => {
      const source = await snapshot(database);
      if (fingerprint(source) !== plan.sourceFingerprint) throw new Error('Dash data changed after preflight. Stop Dash and run migration again.');
      if (mysql) await writeMysqlBackup(database, path.join(backupDirectory, 'dash.sql'));
      // Remote updates are idempotent and never include passwords or administrative roles.
      // If a later request fails, local IDs remain unchanged and rerunning safely resumes the updates.
      const usersByDiscord = new Map(source.users.map((user) => [user.discord_id, user]));
      for (const mapping of plan.users) {
        const endpoint = `/users/${mapping.panelId}`;
        let actual = attrs(await request(plan.config, 'GET', endpoint));
        if (!samePanelIdentity(actual, usersByDiscord.get(mapping.discordId))) {
          throw new Error(`Panel account ${mapping.panelId} changed identity after preflight.`);
        }
        if (isRootAdmin(actual) !== mapping.rootAdmin) {
          throw new Error(`Panel account ${mapping.panelId} changed root admin status after preflight. Run migration again.`);
        }
        if (mapping.update) {
          await request(plan.config, 'PATCH', endpoint, mapping.desired);
          actual = attrs(await request(plan.config, 'GET', endpoint));
        }
        if (mapping.desired && (String(actual?.external_id) !== mapping.discordId || canonical(actual?.username) !== canonical(mapping.desired.username) ||
            canonical(actual?.email) !== canonical(mapping.desired.email) ||
            (plan.config.provider === 'pelican' && actual?.is_managed_externally !== true))) {
          throw new Error(`Panel did not retain the required identity fields for user ${mapping.panelId}. Local migration was rolled back.`);
        }
        mapping.actualUsername = actual.username;
        mapping.actualManagedExternally = actual.is_managed_externally === true ? 1 : 0;
      }
      // Verify ownership and UUID again before committing IDs from the read-only preflight.
      for (const mapping of plan.servers) {
        const actual = attrs(await request(plan.config, 'GET', `/servers/${mapping.panelId}`));
        const local = source.servers.find((server) => server.id === mapping.id);
        const owner = plan.users.find((user) => user.discordId === local.discord_id);
        if (canonical(actual?.uuid) !== canonical(mapping.uuid) || Number(actual?.owner_id || actual?.user) !== owner?.panelId ||
            Number(actual?.node_id || actual?.node) !== mapping.nodeId || Number(actual?.egg_id || actual?.egg) !== mapping.eggId) {
          throw new Error(`Panel server ${mapping.panelId} changed after preflight.`);
        }
      }
      if (!mysql) {
        await ensureColumns(database, 'users', {
          panel_username: "TEXT NOT NULL DEFAULT ''",
          panel_managed_externally: 'INTEGER NOT NULL DEFAULT 0 CHECK (panel_managed_externally IN (0, 1))',
        });
        await database.exec("CREATE TABLE IF NOT EXISTS panel_binding (id INTEGER PRIMARY KEY CHECK (id = 1), provider TEXT NOT NULL CHECK (provider IN ('pterodactyl', 'pelican')), panel_url TEXT NOT NULL)");
      }
      for (const mapping of plan.users) {
        await database.prepare('UPDATE users SET panel_id = ?, panel_username = ?, panel_managed_externally = ? WHERE discord_id = ?')
          .run(mapping.panelId, mapping.actualUsername, mapping.actualManagedExternally, mapping.discordId);
      }
      for (const mapping of plan.servers) {
        await database.prepare('UPDATE server_records SET ptero_server_id = ?, uuid = ?, identifier = ?, node_id = ?, egg_id = ? WHERE id = ?')
          .run(mapping.panelId, mapping.uuid, mapping.identifier, mapping.nodeId, mapping.eggId, mapping.id);
      }
      await database.prepare('INSERT INTO panel_binding (id, provider, panel_url) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET provider = excluded.provider, panel_url = excluded.panel_url')
        .run(plan.config.provider, plan.config.panelUrl);
      if (plan.catalogChanged) {
        // Old numeric catalog IDs may mean something else on the new panel.
        await database.exec('DELETE FROM nodes; DELETE FROM egg;');
        const present = await tableNames(database);
        if (present.has('panel_credentials')) await database.exec('DELETE FROM panel_credentials');
        if (present.has('sessions')) await database.exec('DELETE FROM sessions');
      }
    });
  } finally { await database.close(); }
}

module.exports = { detectPanel, inspectPanelSetup, readSnapshot, buildPlan, prepareMigration, applyMigration };
