// Extracts a release .tar.gz without the system tar. Only regular files and
// directories under the expected top-level folder are written; links, devices,
// absolute paths, `..` and duplicate entries reject the whole archive.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const BLOCK = 512;
const LIMITS = Object.freeze({
  unpackedBytes: 256 * 1024 * 1024,
  fileBytes: 64 * 1024 * 1024,
  entries: 20000,
  depth: 32,
});

function fail(code, detail = '') {
  throw Object.assign(new Error(detail ? `${code}: ${detail}` : code), { code });
}

function field(header, offset, length) {
  const value = header.subarray(offset, offset + length);
  const end = value.indexOf(0);
  return value.subarray(0, end === -1 ? length : end).toString('utf8');
}

function octal(header, offset, length) {
  if (header[offset] & 0x80) fail('UPDATE_ARCHIVE_INVALID', 'base-256 size');
  const text = field(header, offset, length).trim();
  if (!text) return 0;
  if (!/^[0-7]+$/.test(text)) fail('UPDATE_ARCHIVE_INVALID', 'numeric field');
  return parseInt(text, 8);
}

function checksumMatches(header) {
  let sum = 0;
  for (let index = 0; index < BLOCK; index += 1) sum += index >= 148 && index < 156 ? 32 : header[index];
  return sum === octal(header, 148, 8);
}

function paxRecords(data) {
  const records = {};
  let offset = 0;
  while (offset < data.length) {
    const space = data.indexOf(0x20, offset);
    const length = space === -1 ? NaN : Number(data.subarray(offset, space).toString('ascii'));
    if (!Number.isSafeInteger(length) || length <= 0 || offset + length > data.length) fail('UPDATE_ARCHIVE_INVALID', 'pax header');
    const record = data.subarray(space + 1, offset + length - 1).toString('utf8');
    const equals = record.indexOf('=');
    if (equals > 0) records[record.slice(0, equals)] = record.slice(equals + 1);
    offset += length;
  }
  return records;
}

function safeRelative(name, prefix) {
  if (name.includes('\0') || name.includes('\\')) fail('UPDATE_ARCHIVE_UNSAFE_PATH', name);
  const trimmed = name.replace(/\/+$/, '');
  if (trimmed === prefix) return '';
  if (!trimmed.startsWith(`${prefix}/`)) fail('UPDATE_ARCHIVE_UNSAFE_PATH', name);
  const parts = trimmed.slice(prefix.length + 1).split('/');
  if (parts.length > LIMITS.depth || parts.some(part => !part || part === '.' || part === '..' || Buffer.byteLength(part) > 255)) {
    fail('UPDATE_ARCHIVE_UNSAFE_PATH', name);
  }
  return parts.join('/');
}

// Returns the sorted top-level names that were written into `destination`.
function extractRelease(archive, destination, { prefix, forbiddenTopLevel = () => false, limits = LIMITS } = {}) {
  if (!/^[\w.-]+$/.test(String(prefix))) fail('UPDATE_ARCHIVE_INVALID', 'prefix');
  let tar;
  try {
    tar = zlib.gunzipSync(archive, { maxOutputLength: limits.unpackedBytes + BLOCK * 4 });
  } catch {
    fail('UPDATE_ARCHIVE_INVALID', 'gzip');
  }
  const root = path.resolve(destination);
  fs.mkdirSync(root, { recursive: true, mode: 0o755 });
  if (fs.readdirSync(root).length) fail('UPDATE_ARCHIVE_INVALID', 'destination is not empty');

  const seen = new Set();
  const topLevel = new Set();
  let unpacked = 0;
  let entries = 0;
  let pax = {};
  let longName = '';
  let offset = 0;
  let ended = false;
  while (offset + BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + BLOCK);
    offset += BLOCK;
    if (header.every(byte => byte === 0)) {
      ended = true;
      break;
    }
    if (!checksumMatches(header)) fail('UPDATE_ARCHIVE_INVALID', 'header checksum');
    const size = octal(header, 124, 12);
    const type = String.fromCharCode(header[156] || 0x30);
    const dataEnd = offset + size;
    if (dataEnd > tar.length) fail('UPDATE_ARCHIVE_INVALID', 'truncated');
    const data = tar.subarray(offset, dataEnd);
    offset += Math.ceil(size / BLOCK) * BLOCK;

    if (type === 'g') continue;
    if (type === 'x') {
      if (size > 64 * 1024) fail('UPDATE_ARCHIVE_INVALID', 'pax header');
      pax = paxRecords(data);
      continue;
    }
    if (type === 'L') {
      if (size > 4096) fail('UPDATE_ARCHIVE_INVALID', 'long name');
      longName = field(data, 0, data.length);
      continue;
    }
    const prefixField = field(header, 345, 155);
    const name = pax.path || longName || (prefixField ? `${prefixField}/${field(header, 0, 100)}` : field(header, 0, 100));
    pax = {};
    longName = '';
    if (type !== '0' && type !== '5') fail('UPDATE_ARCHIVE_UNSAFE_ENTRY', name);
    entries += 1;
    if (entries > limits.entries) fail('UPDATE_ARCHIVE_TOO_LARGE', 'entries');

    const relative = safeRelative(name, prefix);
    if (!relative) {
      if (type !== '5') fail('UPDATE_ARCHIVE_UNSAFE_ENTRY', name);
      continue;
    }
    if (seen.has(relative)) fail('UPDATE_ARCHIVE_UNSAFE_ENTRY', `duplicate ${relative}`);
    seen.add(relative);
    const top = relative.split('/')[0];
    if (forbiddenTopLevel(top)) fail('UPDATE_ARCHIVE_PROTECTED_PATH', top);
    topLevel.add(top);

    const target = path.resolve(root, relative);
    if (!target.startsWith(root + path.sep)) fail('UPDATE_ARCHIVE_UNSAFE_PATH', name);
    if (type === '5') {
      fs.mkdirSync(target, { recursive: true, mode: 0o755 });
      continue;
    }
    if (size > limits.fileBytes) fail('UPDATE_ARCHIVE_TOO_LARGE', relative);
    unpacked += size;
    if (unpacked > limits.unpackedBytes) fail('UPDATE_ARCHIVE_TOO_LARGE', 'total size');
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o755 });
    const mode = octal(header, 100, 8) & 0o111 ? 0o755 : 0o644;
    // wx refuses to replace anything already at the path, including a link.
    fs.writeFileSync(target, data, { flag: 'wx', mode });
  }
  if (!ended) fail('UPDATE_ARCHIVE_INVALID', 'missing end of archive');
  if (!topLevel.size) fail('UPDATE_ARCHIVE_INVALID', 'empty archive');
  return [...topLevel].sort();
}

module.exports = { LIMITS, extractRelease };
