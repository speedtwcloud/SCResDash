const { Writable } = require('node:stream');
const readline = require('node:readline/promises');

// Readline owns editing/backspace; its output is muted for the entire secret
// question, including redraws, so typed and pasted keys never reach the terminal.
function createPrompts(input = process.stdin, output = process.stdout, cancelled = 'Panel setup cancelled.') {
  let muted = false;
  const terminalOutput = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) output.write(chunk, encoding);
      callback();
    },
  });
  terminalOutput.isTTY = true;
  terminalOutput.columns = output.columns || 80;
  const rl = readline.createInterface({ input, output: terminalOutput, terminal: true, historySize: 0 });
  const abort = new AbortController();
  const cancel = () => abort.abort();
  rl.on('SIGINT', cancel);
  rl.on('close', cancel);
  const question = async (label, secret = false) => {
    if (abort.signal.aborted) throw new Error(cancelled);
    if (secret) { output.write(label); muted = true; }
    try { return await rl.question(secret ? '' : label, { signal: abort.signal }); } catch {
      if (!secret) output.write('\n');
      throw new Error(cancelled);
    } finally {
      if (secret) { muted = false; output.write('\n'); }
    }
  };
  return {
    signal: abort.signal,
    ask: (label) => question(label),
    secret: (label) => question(label, true),
    assertActive: () => { if (abort.signal.aborted) throw new Error(cancelled); },
    close: () => rl.close(),
  };
}

module.exports = { createPrompts };
