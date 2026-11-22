const fs = require('node:fs');
const { randomUUID } = require('node:crypto');

function readOptionalEnvFile(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

function updateEnv(text, values, removeKeys = []) {
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const pending = new Map(Object.entries(values));
  const removed = new Set(removeKeys);
  function assignment(key, value) {
    const raw = String(value);
    if (/[\r\n\0]/.test(raw)) throw new Error(`Invalid value for ${key}.`);
    const encoded = raw.trim() !== raw || /^["']|["']$/.test(raw) ? `"${raw}"` : raw;
    return `${key}=${encoded}`;
  }
  const lines = text.split(/\r?\n/).flatMap((line) => {
    const key = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1];
    if (removed.has(key)) return [];
    if (!Object.hasOwn(values, key)) return [line];
    if (!pending.has(key)) return [];
    pending.delete(key);
    return [assignment(key, values[key])];
  });
  while (lines.at(-1) === '') lines.pop();
  for (const [key, value] of pending) lines.push(assignment(key, value));
  return lines.join(newline) + newline;
}

async function withEnvLock(file, action) {
  const lock = `${file}.lock`;
  let fd;
  try { fd = fs.openSync(lock, 'wx', 0o600); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error('.env is locked. Close other setup scripts before retrying. If one stopped unexpectedly, remove the stale .env.lock.');
  }
  try {
    return await action();
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

function replaceEnvFile(file, original, updated) {
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, updated, { flag: 'wx', mode: 0o600 });
    if (readOptionalEnvFile(file) !== original) throw new Error('.env changed during setup. Run the wizard again.');
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

module.exports = { readOptionalEnvFile, updateEnv, withEnvLock, replaceEnvFile };
