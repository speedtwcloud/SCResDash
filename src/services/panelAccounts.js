const crypto = require('node:crypto');
const env = require('../env');
const db = require('../db');
const pterodactyl = require('./pterodactyl');

const CREDENTIAL_TTL_MS = 24 * 60 * 60 * 1000;

function encryptionKey() {
  return crypto.createHmac('sha256', env.sessionSecret).update('panel-initial-credentials-v1').digest();
}

function credentialContext(discordId, panelId, id) {
  return Buffer.from(`${discordId}:${panelId}:${id}`);
}

async function ensurePanelUser(user) {
  const { initialPassword, ...panelUser } = await pterodactyl.ensurePanelUser(user);
  await db.updateUserPanelAccount(user.discord_id, panelUser);
  if (initialPassword) {
    const id = crypto.randomUUID();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
    cipher.setAAD(credentialContext(user.discord_id, panelUser.id, id));
    const credentials = JSON.stringify({
      username: panelUser.username,
      email: panelUser.email,
      password: initialPassword,
    });
    const encrypted = Buffer.concat([cipher.update(credentials, 'utf8'), cipher.final()]);
    await db.savePanelCredentials(user.discord_id, {
      id,
      panelId: panelUser.id,
      encrypted: Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url'),
      expiresAt: new Date(Date.now() + CREDENTIAL_TTL_MS).toISOString(),
    });
  }
  return panelUser;
}

async function getInitialCredentials(user) {
  const saved = await db.getPanelCredentials(user.discord_id);
  if (!saved) return null;
  try {
    const encrypted = Buffer.from(saved.encrypted_credentials, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), encrypted.subarray(0, 12));
    decipher.setAAD(credentialContext(user.discord_id, saved.panel_id, saved.id));
    decipher.setAuthTag(encrypted.subarray(12, 28));
    const credentials = JSON.parse(Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]).toString('utf8'));
    return { id: saved.id, ...credentials, username: (await db.getUser(user.discord_id))?.panel_username || credentials.username };
  } catch {
    // A changed session secret or corrupt record must not prevent signing in.
    await db.deletePanelCredentials(user.discord_id, saved.id);
    return null;
  }
}

module.exports = { ensurePanelUser, getInitialCredentials };
