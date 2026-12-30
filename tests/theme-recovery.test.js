const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { registerHooks } = require('node:module');
const { fileURLToPath, pathToFileURL } = require('node:url');

let themes;
let unmounted;

before(async () => {
  // The browser modules are ES modules inside a CommonJS package.
  const app = pathToFileURL(path.join(__dirname, '../public/assets/app/')).href;
  registerHooks({ load: (url, context, next) => url.startsWith(app)
    ? { format: 'module', shortCircuit: true, source: fs.readFileSync(fileURLToPath(url), 'utf8') } : next(url, context) });
  // Only what the modules touch while a theme is loaded and replaced.
  const page = { dataset: {}, addEventListener() {} };
  globalThis.document = { getElementById: () => page, querySelector: () => page, querySelectorAll: () => [],
    addEventListener() {}, body: { dataset: {} } };
  globalThis.localStorage = { getItem: () => null };
  globalThis.window = {};
  themes = await import(`${app}theme.js`);
  const { state } = await import(`${app}core.js`);
  state.bootstrap = { config: null };
});

beforeEach((t) => {
  t.mock.method(console, 'warn', () => {});
  unmounted = 0;
});

function load(extension) {
  document.body.dataset.siteTheme = 'custom';
  window.SCResDashBaseTheme = () => ({ renderDashboard: () => 'SpeedCloud dashboard' });
  window.SCResDashTheme = () => ({ unmount: () => { unmounted += 1; }, ...extension });
  themes.loadTheme();
}

test('a theme that wraps the pages gets the path and the content', () => {
  load({ renderPage: (route, content) => `<div data-route="${route}">${content}</div>` });
  assert.equal(themes.renderThemeView('renderPage', '/logs', '<p>Logs</p>'), '<div data-route="/logs"><p>Logs</p></div>');
  assert.equal(document.body.dataset.siteTheme, 'custom');
});

test('a page wrapper that fails leaves the content on the page and hands over to SpeedCloud', () => {
  const broken = { throws: () => { throw new Error('broken'); }, 'returns nothing': () => undefined, 'returns blanks': () => '  ' };
  for (const [name, renderPage] of Object.entries(broken)) {
    unmounted = 0;
    load({ renderPage, renderDashboard: () => 'custom dashboard' });
    assert.equal(themes.renderThemeView('renderPage', '/logs', '<p>Logs</p>'), '<p>Logs</p>', name);
    assert.equal(document.body.dataset.siteTheme, 'default', name);
    assert.equal(unmounted, 1, name);
    assert.equal(themes.theme.renderPage, undefined, name);
    assert.equal(themes.renderThemeView('renderDashboard'), 'SpeedCloud dashboard', name);
  }
});

test('any other view that fails is drawn by SpeedCloud', () => {
  load({ renderDashboard: () => { throw new Error('broken'); } });
  assert.equal(themes.renderThemeView('renderDashboard'), 'SpeedCloud dashboard');
  assert.equal(document.body.dataset.siteTheme, 'default');
});
