// Isolated manual UI preview. Run with: node tests/preview.js
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
process.chdir(path.resolve(__dirname, '..'));
for (const [, name] of fs.readFileSync('src/env.js', 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name] = '';
Object.assign(process.env, {
  NODE_ENV: 'development', PORT: '3110', APP_URL: 'http://localhost:3110',
  DATABASE_PATH: path.resolve('tmp/api-qa/preview.sqlite'), ALLOW_DEV_LOGIN: 'true',
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
});
const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, options) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Preview blocked an external request.');
  return nativeFetch(input, options);
};
const db = require('../src/db');
db.init();
db.upsertUserFromDiscord({ discord_id: '000000000000000001', discord_name: 'API Preview Admin', email: 'preview@example.test', avatar_url: '' }, { inDiscord: true, agreeTerms: true });
db.updateUserAdmin('000000000000000001', true);
db.close();
const createServer = http.createServer;
http.createServer = (...args) => {
  const server = createServer(...args);
  const listen = server.listen;
  server.listen = (port, callback) => listen.call(server, port, '127.0.0.1', callback);
  return server;
};
require('../src/server');
