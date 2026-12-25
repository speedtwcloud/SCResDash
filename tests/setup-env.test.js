const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { main } = require('../scripts/setup-env');
const { categories, databaseDriver, databaseFields } = require('../scripts/env-settings');
const { parseEnv } = require('../src/envFile');

async function inTemporaryDirectory(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-setup-env-'));
  const previous = process.cwd();
  try {
    process.chdir(directory);
    await run();
  } finally {
    process.chdir(previous);
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function answers(values) {
  const questions = [];
  function next(label, secret) {
    questions.push({ label, secret });
    assert(values.length, `Unexpected question: ${label}`);
    const response = values.shift();
    return typeof response === 'function' ? response() : response;
  }
  return {
    questions,
    ask: (label) => next(label, false),
    secret: (label) => next(label, true),
    close() {},
  };
}

test('non-interactive initialization generates a persistent secret and keeps existing .env', async () => {
  await inTemporaryDirectory(async () => {
    await main(['--init']);
    const original = fs.readFileSync('.env', 'utf8');
    assert.match(parseEnv(original).SESSION_SECRET, /^[a-f0-9]{64}$/);
    await main(['--init']);
    assert.equal(fs.readFileSync('.env', 'utf8'), original);
    await main(['--init', '--force']);
    assert.notEqual(parseEnv(fs.readFileSync('.env', 'utf8')).SESSION_SECRET, parseEnv(original).SESSION_SECRET);
    assert.deepEqual(fs.readdirSync('.'), ['.env']);
  });
});

test('menu saves a validated Discord category with hidden prompts and preserves other settings', async () => {
  await inTemporaryDirectory(async () => {
    const unchanged = '# Custom comment\r\nAPP_URL=https://dash.example.test\r\nPANEL_PROVIDER=pelican\r\n' +
      'PANEL_APPLICATION_API_KEY=panel-key\r\nCUSTOM_KEY="untouched value"\r\n';
    fs.writeFileSync('.env', unchanged + 'DISCORD_CLIENT_SECRET=old-secret\r\nDISCORD_BOT_TOKEN=old-bot-token\r\nDISCORD_AUTO_JOIN=false\r\n');
    const prompts = answers(['2', 'invalid', '123456789012345678', 'new-secret', '', '', '', '-', 'maybe', 'n', '-', '', 'yes']);
    await main([], { prompts });
    const result = fs.readFileSync('.env', 'utf8');
    assert(result.startsWith(unchanged));
    assert(!/(?<!\r)\n/.test(result));
    const env = parseEnv(result);
    assert.equal(env.DISCORD_CLIENT_ID, '123456789012345678');
    assert.equal(env.DISCORD_CLIENT_SECRET, 'new-secret');
    assert.equal(env.DISCORD_BOT_TOKEN, '');
    assert.equal(env.DISCORD_REDIRECT_URI, undefined);
    // A dash returns a sign-in rule to automatic; an untouched one stays that way.
    assert.deepEqual([env.DISCORD_REQUIRE_GUILD, env.DISCORD_AUTO_JOIN, env.DISCORD_REQUIRE_ROLE], ['false', '', undefined]);
    assert.deepEqual(prompts.questions.filter(({ label }) => label.includes('for automatic')).map(({ label }) => label.match(/\((.+)\): $/)[1]), [
      'automatic', 'automatic', 'false', 'automatic',
    ]);
    assert(prompts.questions.some(({ label }) => label.includes('https://dash.example.test/auth/discord/callback')));
    assert.deepEqual(prompts.questions.filter(({ secret }) => secret).map(({ label }) => label), [
      'OAuth client secret (saved): ', 'Bot token (saved): ',
    ]);
    assert(!prompts.questions.some(({ label }) => /old-secret|new-secret|old-bot-token|panel-key/.test(label)));
  });
});

test('cancelled setup and a concurrent change leave .env intact', async () => {
  await inTemporaryDirectory(async () => {
    await main(['database'], { prompts: answers(['', 'other/site.sqlite', 'no']) });
    assert(!fs.existsSync('.env'));
    fs.writeFileSync('.env', 'DATABASE_PATH=data/site.sqlite\n');
    const concurrent = 'DATABASE_PATH=data/site.sqlite\nCUSTOM_KEY=added-during-setup\n';
    const prompts = answers(['', 'other/site.sqlite', () => { fs.writeFileSync('.env', concurrent); return 'yes'; }, 'yes']);
    await assert.rejects(main(['database'], { prompts }), /\.env changed during setup/);
    assert.equal(fs.readFileSync('.env', 'utf8'), concurrent);
    assert.deepEqual(fs.readdirSync('.'), ['.env']);
  });
});

test('the database wizard initializes SQLite only when requested', async () => {
  await inTemporaryDirectory(async () => {
    await main(['database'], { prompts: answers(['sqlite', 'site.sqlite', 'yes', '']) });
    const original = fs.readFileSync('.env', 'utf8');
    assert.equal(parseEnv(original).DATABASE_AUTO_INIT, 'false');
    assert(!fs.existsSync('site.sqlite'));
    await main(['database'], { prompts: answers(['', '', 'yes', 'yes']) });
    assert(fs.existsSync('site.sqlite'));
    assert.equal(fs.readFileSync('.env', 'utf8'), original);
  });
});

test('skipping MySQL initialization saves the connection with a hidden, exact password', async () => {
  await inTemporaryDirectory(async () => {
    const prompts = answers(['mysql', 'not-connected.example.invalid', '3307', 'restored_dash', 'dash', ' pass ! ', 'yes', '', '4', 'yes', 'no']);
    await main(['database'], { prompts });
    const env = parseEnv(fs.readFileSync('.env', 'utf8'));
    assert.equal(env.DATABASE_DRIVER, 'mysql');
    assert.equal(env.DATABASE_AUTO_INIT, 'false');
    assert.equal(env.MYSQL_DATABASE, 'restored_dash');
    assert.equal(env.MYSQL_PORT, '3307');
    assert.equal(env.MYSQL_TLS, 'true');
    assert.equal(env.MYSQL_POOL_SIZE, '4');
    assert.equal(env.MYSQL_PASSWORD, ' pass ! ');
    assert.equal(prompts.questions.find(({ secret }) => secret).label, 'Database password (hidden): ');
    assert.deepEqual(fs.readdirSync('.'), ['.env']);
  });
});

test('the wizard categories cover every current runtime setting outside the panel wizard', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8');
  const runtimeFields = [...new Set([...source.matchAll(/process\.env\.([A-Z_0-9]+)/g)].map((match) => match[1]))];
  const nonPanel = runtimeFields.filter((name) => !/^(PANEL|PTERODACTYL|PELICAN)_/.test(name));
  const wizardFields = Object.values(categories).flatMap(({ fields = [] }) => fields.map(({ key }) => key));
  assert.deepEqual(wizardFields.sort(), nonPanel.sort());
  const dbSource = fs.readFileSync(path.join(__dirname, '../src/database/config.js'), 'utf8');
  const dbRuntimeFields = [...new Set([...dbSource.matchAll(/values\.([A-Z_0-9]+)/g)].map((match) => match[1]))];
  const dbWizardFields = [databaseDriver, ...databaseFields.sqlite, ...databaseFields.mysql].map(({ key }) => key);
  assert.deepEqual(dbWizardFields.sort(), dbRuntimeFields.filter((key) => key !== 'DATABASE_AUTO_INIT').sort());
});
