// Runs the first-time setup with the answers of setup.test.js instead of a terminal. An answer
// belongs to the first question that contains its text, so a question about a port that happens to
// be taken on this computer does not shift the others. Prints every question as "? …".
const fs = require('node:fs');
const answers = JSON.parse(process.env.SETUP_TEST_ANSWERS);
const { main } = require('../scripts/setup');

function answer(question, hidden) {
  console.log(`${hidden ? '?*' : '?'} ${question}`);
  const next = answers.findIndex(([text]) => question.includes(text));
  if (next === -1) throw new Error(`Unexpected question: ${question}`);
  // `change` is what somebody does in Discord or the panel before answering.
  const [[, value, change]] = answers.splice(next, 1);
  if (value === null) throw new Error('Setup stopped.');
  const file = process.env.SETUP_TEST_STATE;
  if (change) fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...change }));
  return value;
}

main([], { prompts: { ask: async (text) => answer(text, false), secret: async (text) => answer(text, true), close() {} } }).then(() => {
  const missed = answers.map(([text]) => text).filter((text) => text !== '3000');
  if (missed.length) throw new Error(`Never asked: ${missed.join(', ')}`);
}).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
