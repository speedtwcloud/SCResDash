#!/usr/bin/env node
// Publisher tool for signed releases. The private key never belongs in this
// repository, a release asset or a CI secret that other people can read.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const signature = require('../src/services/update/signature');
const trust = require('../src/services/update/trust.json');

const ROOT = path.resolve(__dirname, '..');
const { extractRelease } = require('../src/services/update/tarball');
const usage = `Usage:
  npm run release:keygen -- [--out <folder>]
      Create an Ed25519 signing key outside this repository (default: ~/.scresdash)
      and print the public key to add to src/services/update/trust.json.
  npm run release:sign -- <dist/vX.Y.Z/dash.tar.gz> [--version X.Y.Z] --key <private-key.pem>
      Write <archive>.sig and <archive>.sha256 next to the archive. Upload all three files to the release.
  npm run release:verify -- <dist/vX.Y.Z/dash.tar.gz> [--version X.Y.Z] [--sig <file>]
      Check a signature against the keys trusted by this checkout, and <archive>.sha256 when it is present.

A passphrase can be given with SCRESDASH_RELEASE_KEY_PASSPHRASE instead of the prompt.`;

function option(args, name) {
  const index = args.indexOf(name);
  return index === -1 ? '' : args[index + 1] || '';
}

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function askHidden(question) {
  if (process.env.SCRESDASH_RELEASE_KEY_PASSPHRASE !== undefined) return Promise.resolve(process.env.SCRESDASH_RELEASE_KEY_PASSPHRASE);
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (text) => { if (!muted) process.stdout.write(text); };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    muted = true;
  });
}

function describeArchive(file, args) {
  const name = path.basename(file);
  if (name !== 'dash.tar.gz') throw new Error('The archive must be named dash.tar.gz.');
  const archive = fs.readFileSync(file);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scresdash-release-'));
  try {
    extractRelease(archive, directory);
    const { name: packageName, version } = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
    if (packageName !== require('../package.json').name) throw new Error('Invalid release package name.');
    if (!signature.isReleaseVersion(version)) {
      throw new Error('Invalid package.json version. Use X.Y.Z with 1–6 digits per component and no leading zeros.');
    }
    if (args.includes('--version') && option(args, '--version') !== version) {
      throw new Error('The requested version does not match package.json.');
    }
    return { file: name, version, sha256: crypto.createHash('sha256').update(archive).digest('hex') };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

// The line sha256sum -c expects, so a site can check its download before unpacking it.
const checksumLine = (details) => `${details.sha256}  ${details.file}\n`;

async function keygen(args) {
  const folder = path.resolve(option(args, '--out') || path.join(os.homedir(), '.scresdash'));
  if (inside(ROOT, folder)) throw new Error('Keep the private key outside this repository. Choose another --out folder.');
  const file = path.join(folder, 'scresdash-release.key');
  if (fs.existsSync(file)) throw new Error(`${file} already exists. Move it away first if you really want a new key.`);
  const passphrase = await askHidden('Passphrase for the private key (recommended; empty for none): ');
  if (passphrase && await askHidden('Repeat the passphrase: ') !== passphrase) throw new Error('The passphrases do not match.');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8', ...(passphrase ? { cipher: 'aes-256-cbc', passphrase } : {}) });
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, pem, { flag: 'wx', mode: 0o600 });
  console.log(`Private key: ${file}`);
  console.log('Back it up offline (for example in a password manager). Never commit or upload it.');
  console.log(`Key ID:      ${signature.keyId(publicKey)}`);
  console.log(`Public key:  ${signature.rawPublicKey(publicKey)}`);
  console.log('Send only the public key. In src/services/update/trust.json, "publicKeys" gets:');
  console.log(`  { "publisher": "<your GitHub name>", "key": "${signature.rawPublicKey(publicKey)}" }`);
}

// 發版前應依 docs/development/PUBLISHING.md 讓 OpenWiki 涵蓋這個版本之前的提交。簽署時只提醒、不阻擋：
// 這時標籤與 Release 可能已經建立，而 wiki 本來就不在發布封包內。
async function warnIfWikiBehind(version) {
  try {
    const wikiStatus = require('./wiki-status');
    const report = await wikiStatus.analyze({ root: ROOT, ref: `v${version}^`, openwiki: await wikiStatus.loadOpenWiki(ROOT) });
    if (report.state === 'synced') return;
    const detail = report.reasons[0] || `${report.files.length} changed files since ${report.baseline.commit.slice(0, 7)}`;
    console.warn(`WARNING: OpenWiki did not cover the commits before v${version} (${detail}). Update it as docs/development/PUBLISHING.md describes; signing continues.`);
  } catch (error) {
    console.warn(`WARNING: could not check OpenWiki before v${version}: ${error.message}`);
  }
}

async function sign(args) {
  const archive = args.find(arg => !arg.startsWith('--') && arg !== option(args, '--version') && arg !== option(args, '--key'));
  const keyFile = option(args, '--key');
  if (!archive || !keyFile) throw new Error(usage);
  if (inside(ROOT, path.resolve(keyFile))) throw new Error('The private key is inside this repository. Move it out before signing.');
  const details = describeArchive(archive, args);
  await warnIfWikiBehind(details.version);
  const pem = fs.readFileSync(keyFile, 'utf8');
  const encrypted = pem.includes('ENCRYPTED PRIVATE KEY');
  const privateKey = crypto.createPrivateKey(encrypted ? { key: pem, passphrase: await askHidden('Passphrase: ') } : pem);
  const signed = signature.signRelease({ ...details, privateKey });
  const output = `${archive}.sig`;
  fs.writeFileSync(output, `${JSON.stringify(signed, null, 2)}\n`);
  fs.writeFileSync(`${archive}.sha256`, checksumLine(details));
  const trusted = signature.trustedKeys(trust.publicKeys);
  console.log(`Signed ${details.file} (v${details.version}, sha256 ${details.sha256})`);
  console.log(`Signature: ${output} (key ${signed.keyId})`);
  console.log(`Checksum:  ${archive}.sha256`);
  if (!trusted.has(signed.keyId)) console.warn('WARNING: this key is not in src/services/update/trust.json, so sites will reject the signature.');
}

function verify(args) {
  const archive = args.find(arg => !arg.startsWith('--') && arg !== option(args, '--version') && arg !== option(args, '--sig'));
  if (!archive) throw new Error(usage);
  const details = describeArchive(archive, args);
  const keys = signature.trustedKeys([...trust.publicKeys, ...String(process.env.DASH_UPDATE_PUBLIC_KEYS || '').split(',').map(key => key.trim()).filter(Boolean)]);
  const keyId = signature.verifyRelease({ ...details, signatureFile: fs.readFileSync(option(args, '--sig') || `${archive}.sig`), keys });
  const checksumFile = `${archive}.sha256`;
  if (fs.existsSync(checksumFile) && fs.readFileSync(checksumFile, 'utf8') !== checksumLine(details)) {
    throw new Error(`${checksumFile} does not match the archive. Sign the archive again before uploading.`);
  }
  console.log(`OK: ${details.file} v${details.version} is signed by trusted key ${keyId}`);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'keygen') return keygen(args);
  if (command === 'sign') return sign(args);
  if (command === 'verify') return verify(args);
  console.log(usage);
  if (command && command !== '--help' && command !== '-h') process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
