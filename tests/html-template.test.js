const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// The module runs in the browser and has no DOM references, so Node can load it as it is.
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'assets', 'app', 'html.js'), 'utf8');
const load = () => import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

test('html escapes inserted text and attribute values', async () => {
  const { html } = await load();
  const name = `<img src=x onerror="alert(1)"> & 'quote'`;
  assert.equal(String(html`<p title="${name}">${name}</p>`),
    '<p title="&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#039;quote&#039;">&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#039;quote&#039;</p>');
});

test('html inserts templates, raw markup and arrays as they are', async () => {
  const { html, raw } = await load();
  const item = (text) => html`<li>${text}</li>`;
  assert.equal(String(html`<ul>${['a', '<b>'].map(item)}</ul>${raw('<hr>')}`), '<ul><li>a</li><li>&lt;b&gt;</li></ul><hr>');
  assert.equal(String(html`${[['<i>', html`<i>`]]}`), '&lt;i&gt;<i>');
});

test('html leaves out null, undefined and false but keeps zero', async () => {
  const { html } = await load();
  const hidden = false;
  assert.equal(String(html`<p ${hidden && 'hidden'}>${null}${undefined}${0}</p>`), '<p >0</p>');
});

test('html results work where code expects a string', async () => {
  const { html, raw, SafeHtml, escapeHtml } = await load();
  const markup = html`<b>${'x'}</b>`;
  assert.ok(markup instanceof SafeHtml);
  assert.equal(`${markup}`, '<b>x</b>');
  assert.equal('' + markup, '<b>x</b>');
  assert.equal([markup, markup].join(''), '<b>x</b><b>x</b>');
  assert.equal(raw(markup), markup);
  assert.equal(String(raw(null)), '');
  assert.equal(escapeHtml(undefined), '');
});
