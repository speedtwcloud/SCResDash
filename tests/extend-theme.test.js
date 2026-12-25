const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// The module has no imports or DOM references, so Node can load it as it is.
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'assets', 'app', 'extend-theme.js'), 'utf8');
const load = () => import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const base = () => ({
  messages: { 'zh-TW': { hero: '原本', footer: '頁尾' }, 'en-US': { hero: 'Original' } },
  renderLogin: () => 'base login', renderShell: () => 'base shell',
  openNavigation: () => 'base menu', onKeydown: () => true,
  brandAsset: (resolved) => '/base' + resolved,
});

test('a theme that changes one slogan keeps every other part of the base', async () => {
  const { extendTheme } = await load();
  const original = base();
  const theme = extendTheme(original, { messages: { 'zh-TW': { hero: '改過' }, 'ja-JP': { hero: '変更' } } });
  assert.deepEqual(theme.messages, { 'zh-TW': { hero: '改過', footer: '頁尾' }, 'en-US': { hero: 'Original' }, 'ja-JP': { hero: '変更' } });
  assert.equal(theme.renderLogin(), 'base login');
  assert.equal(theme.openNavigation(), 'base menu');
  assert.equal(theme.brandAsset('/logo.svg'), '/base/logo.svg');
  assert.deepEqual(original.messages, base().messages);
});

test('a theme replaces one brand image and leaves the others to the base', async () => {
  const { extendTheme } = await load();
  const theme = extendTheme(base(), { brandAsset: (resolved, role) => role === 'mascot' ? '/mine.svg' : undefined });
  assert.equal(theme.brandAsset('/logo.svg', 'mascot'), '/mine.svg');
  assert.equal(theme.brandAsset('/logo.svg', 'icon'), '/base/logo.svg');
});

test('the base menu hooks stay with the base shell', async () => {
  const { extendTheme } = await load();
  const theme = extendTheme(base(), { renderShell: () => 'own shell', openNavigation: () => 'own menu' });
  assert.equal(theme.renderShell(), 'own shell');
  assert.equal(theme.openNavigation(), 'own menu');
  assert.equal(theme.onKeydown, undefined);
  assert.equal(theme.renderLogin(), 'base login');
});

test('mount and unmount run for the base and the theme', async () => {
  const { extendTheme } = await load();
  const calls = [];
  const theme = extendTheme({ ...base(), mount: (scope) => calls.push(['base', scope]) }, { mount: (scope) => calls.push(['theme', scope]) });
  theme.mount('main');
  theme.unmount('main');
  assert.deepEqual(calls, [['base', 'main'], ['theme', 'main']]);
});
