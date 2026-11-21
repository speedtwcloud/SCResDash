const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-panel-env-'));
const envModule = path.resolve(__dirname, '../src/env.js');
const knownNames = [...fs.readFileSync(envModule, 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)].map((match) => match[1]);

after(() => {
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
  fs.rmSync(directory, { recursive: true, force: true });
});

function readEnv(values, fileText = '') {
  const environment = { ...process.env };
  for (const name of knownNames) delete environment[name];
  Object.assign(environment, values);
  fs.writeFileSync(path.join(directory, '.env'), fileText);
  return JSON.parse(execFileSync(process.execPath, ['-e', `const env = require(${JSON.stringify(envModule)}); process.stdout.write(JSON.stringify({ provider: env.panelProvider, panel: env.activePanel, link: env.links.panel, legacyObjects: Object.hasOwn(env, 'pelican') || Object.hasOwn(env, 'pterodactyl') }));`], {
    cwd: directory, env: environment, encoding: 'utf8', windowsHide: true,
  }));
}

test('both providers use common settings while only Pterodactyl consumes Location', () => {
  for (const provider of ['pelican', 'pterodactyl']) {
    const result = readEnv({ PANEL_PROVIDER: provider, PANEL_URL: 'https://common.example.test/',
      PANEL_APPLICATION_API_KEY: 'common-key', PANEL_SERVER_START_ON_COMPLETION: 'false', PANEL_DEFAULT_LOCATION_ID: '9' });
    assert.equal(result.provider, provider);
    assert.equal(result.panel.panelUrl, 'https://common.example.test');
    assert.equal(result.link, result.panel.panelUrl);
    assert.equal(result.panel.apiKey, 'common-key');
    assert.equal(result.panel.startOnCompletion, false);
    assert.equal(result.panel.defaultLocationId, provider === 'pterodactyl' ? 9 : undefined);
    assert.equal(result.legacyObjects, false);
  }
});

test('legacy settings remain readable as one provider group until the wizard replaces them', () => {
  const old = {
    PANEL_URL: 'https://old-ui-link.example.test',
    PTERODACTYL_PANEL_URL: 'https://old-ptero.example.test', PTERODACTYL_APPLICATION_API_KEY: 'old-ptero-key',
    PTERODACTYL_DEFAULT_LOCATION_ID: '7', PTERODACTYL_SERVER_START_ON_COMPLETION: 'false',
    PELICAN_PANEL_URL: 'https://old-pelican.example.test', PELICAN_APPLICATION_API_KEY: 'old-pelican-key',
    PELICAN_SERVER_START_ON_COMPLETION: 'false',
  };
  const ptero = readEnv({ ...old, PANEL_PROVIDER: 'pterodactyl' });
  assert.equal(ptero.panel.panelUrl, old.PTERODACTYL_PANEL_URL);
  assert.equal(ptero.panel.apiKey, 'old-ptero-key');
  assert.equal(ptero.panel.defaultLocationId, 7);
  assert.equal(ptero.panel.startOnCompletion, false);
  const pelican = readEnv({ ...old, PANEL_PROVIDER: 'pelican' });
  assert.equal(pelican.panel.panelUrl, old.PELICAN_PANEL_URL);
  assert.equal(pelican.panel.apiKey, 'old-pelican-key');
  assert.equal(pelican.panel.defaultLocationId, undefined);
});

test('explicit common fields never mix with legacy URL or keys, including an empty common key', () => {
  const old = { PANEL_PROVIDER: 'pelican', PELICAN_PANEL_URL: 'https://old.example.test', PELICAN_APPLICATION_API_KEY: 'old-key' };
  const configured = readEnv({ ...old, PANEL_URL: 'https://new.example.test', PANEL_APPLICATION_API_KEY: 'new-key' });
  assert.equal(configured.panel.panelUrl, 'https://new.example.test');
  assert.equal(configured.panel.apiKey, 'new-key');
  const empty = readEnv({ ...old, PANEL_URL: 'https://new.example.test', PANEL_APPLICATION_API_KEY: '' });
  assert.equal(empty.panel.apiKey, '');
  const noUrl = readEnv({ ...old, PANEL_APPLICATION_API_KEY: 'new-key' });
  assert.equal(noUrl.panel.panelUrl, '');
});

test('saved common .env settings load on restart and process overrides still take precedence', () => {
  const text = 'PANEL_PROVIDER=pelican\nPANEL_URL=https://saved.example.test\nPANEL_APPLICATION_API_KEY=saved-key\nPANEL_SERVER_START_ON_COMPLETION=false\n';
  assert.equal(readEnv({}, text).panel.apiKey, 'saved-key');
  const override = readEnv({ PANEL_URL: 'https://override.example.test', PANEL_APPLICATION_API_KEY: 'override-key' }, text);
  assert.equal(override.panel.panelUrl, 'https://override.example.test');
  assert.equal(override.panel.apiKey, 'override-key');
  assert.equal(override.panel.startOnCompletion, false);
});
