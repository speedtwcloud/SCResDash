const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough, Writable } = require('node:stream');
const { createPrompts } = require('../scripts/panel-prompts');

function terminal() {
  const input = new PassThrough();
  input.isTTY = true;
  input.setRawMode = () => input;
  let rendered = '';
  const output = new Writable({ write(chunk, encoding, callback) { rendered += chunk.toString(); callback(); } });
  const prompts = createPrompts(input, output);
  return { input, prompts, get rendered() { return rendered; } };
}

test('terminal API key input and editing never echo the secret, and ordinary prompts still render', async () => {
  const session = terminal();
  try {
    const key = session.prompts.secret('Application API Key (hidden): ');
    session.input.write('secret-pasted-keyX\u007f\r');
    assert.equal(await key, 'secret-pasted-key');
    assert.match(session.rendered, /Application API Key \(hidden\):/);
    assert.doesNotMatch(session.rendered, /secret|pasted|keyX/);
    const confirm = session.prompts.ask('Apply? ');
    session.input.write('yes\r');
    assert.equal(await confirm, 'yes');
    assert.match(session.rendered, /Apply\?/);
    assert.match(session.rendered, /yes/);
  } finally { session.prompts.close(); session.input.destroy(); }
});

test('Ctrl+C and closed input cancel a hidden question without leaking typed characters', async () => {
  for (const closeInput of [false, true]) {
    const session = terminal();
    try {
      const question = session.prompts.secret('Key: ');
      session.input.write('never-render-this');
      if (closeInput) session.input.end(); else session.input.write('\u0003');
      await assert.rejects(question, /setup cancelled/);
      assert.throws(() => session.prompts.assertActive(), /setup cancelled/);
      assert.doesNotMatch(session.rendered, /never-render-this/);
    } finally { session.prompts.close(); session.input.destroy(); }
  }
});
