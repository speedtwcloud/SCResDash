// Ed25519 release signatures. The signed message binds the archive's name,
// version and SHA-256, so a valid signature cannot be reused for another file
// or presented as a different version.
const crypto = require('node:crypto');

const FORMAT = 'scresdash-release-signature-v1';
const MAX_SIGNATURE_FILE_BYTES = 4096;
// DER prefix of an Ed25519 SubjectPublicKeyInfo; the raw 32-byte key follows it.
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

function fail(code) {
  throw Object.assign(new Error(code), { code });
}

function releaseMessage({ version, file, sha256 }) {
  if (!VERSION.test(String(version)) || !/^[0-9a-f]{64}$/.test(String(sha256)) || !/^[\w.-]{1,128}$/.test(String(file))) {
    fail('UPDATE_SIGNATURE_INPUT_INVALID');
  }
  return Buffer.from(`${FORMAT}\nversion: ${version}\nfile: ${file}\nsha256: ${sha256}\n`, 'utf8');
}

function publicKeyFromText(text) {
  const value = String(text || '').trim();
  let key;
  try {
    if (value.includes('BEGIN PUBLIC KEY')) key = crypto.createPublicKey(value);
    else {
      const raw = Buffer.from(value, 'base64');
      if (raw.length !== 32 || raw.toString('base64') !== value) fail('UPDATE_PUBLIC_KEY_INVALID');
      key = crypto.createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });
    }
  } catch (error) {
    if (error.code === 'UPDATE_PUBLIC_KEY_INVALID') throw error;
    fail('UPDATE_PUBLIC_KEY_INVALID');
  }
  if (key.asymmetricKeyType !== 'ed25519') fail('UPDATE_PUBLIC_KEY_INVALID');
  return key;
}

function rawPublicKey(key) {
  return key.export({ format: 'der', type: 'spki' }).subarray(ED25519_SPKI_PREFIX.length).toString('base64');
}

function keyId(key) {
  return crypto.createHash('sha256').update(key.export({ format: 'der', type: 'spki' })).digest('hex').slice(0, 16);
}

// Entries are key texts or { publisher, key } objects from trust.json.
function trustedKeys(entries) {
  const keys = new Map();
  for (const entry of entries) {
    const key = publicKeyFromText(typeof entry === 'string' ? entry : entry?.key);
    keys.set(keyId(key), key);
  }
  return keys;
}

function parseSignatureFile(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_SIGNATURE_FILE_BYTES) fail('UPDATE_SIGNATURE_INVALID');
  let data;
  try {
    data = JSON.parse(buffer.toString('utf8'));
  } catch {
    fail('UPDATE_SIGNATURE_INVALID');
  }
  const signature = typeof data?.signature === 'string' ? Buffer.from(data.signature, 'base64') : null;
  if (data?.format !== FORMAT || !/^[0-9a-f]{16}$/.test(String(data.keyId)) || signature?.length !== 64) {
    fail('UPDATE_SIGNATURE_INVALID');
  }
  return { keyId: data.keyId, signature };
}

// Throws unless one of the trusted keys signed exactly this version, file and hash.
function verifyRelease({ version, file, sha256, signatureFile, keys }) {
  const { keyId: id, signature } = parseSignatureFile(signatureFile);
  const key = keys.get(id);
  if (!key) fail('UPDATE_SIGNATURE_UNTRUSTED_KEY');
  if (!crypto.verify(null, releaseMessage({ version, file, sha256 }), key, signature)) fail('UPDATE_SIGNATURE_MISMATCH');
  return id;
}

function signRelease({ version, file, sha256, privateKey }) {
  const key = privateKey instanceof crypto.KeyObject ? privateKey : crypto.createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'ed25519') fail('UPDATE_PRIVATE_KEY_INVALID');
  const publicKey = crypto.createPublicKey(key);
  const signature = crypto.sign(null, releaseMessage({ version, file, sha256 }), key);
  // version, file and sha256 are informational; verification rebuilds the message from expected values.
  return { format: FORMAT, keyId: keyId(publicKey), version, file, sha256, signature: signature.toString('base64') };
}

module.exports = {
  isReleaseVersion: (value) => typeof value === 'string' && VERSION.test(value),
  FORMAT, MAX_SIGNATURE_FILE_BYTES, releaseMessage, publicKeyFromText, rawPublicKey, keyId, trustedKeys,
  parseSignatureFile, verifyRelease, signRelease,
};
