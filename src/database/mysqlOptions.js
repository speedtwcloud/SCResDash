const fs = require('node:fs');
const net = require('node:net');

const IPV6_LOOPBACK = new net.BlockList();
IPV6_LOOPBACK.addAddress('::1', 'ipv6');

// True only for addresses that never leave the host: localhost, 127.0.0.0/8 and ::1.
function isLoopbackHost(host) {
  let name = String(host ?? '').trim().toLowerCase();
  if (name.startsWith('[') && name.endsWith(']')) name = name.slice(1, -1);
  if (name === 'localhost') return true;
  if (net.isIPv4(name)) return name.startsWith('127.');
  if (net.isIPv6(name)) return IPV6_LOOPBACK.check(name, 'ipv6');
  return false;
}

// Every MySQL connection Dash opens (the site, db:init, the setup wizard and
// update migrations) is built from these options.
function mysqlConnectionOptions(config, readFile = fs.readFileSync) {
  const options = {
    host: config.host, port: config.port, user: config.user, password: config.password,
    charset: 'utf8mb4_bin', supportBigNumbers: true, decimalNumbers: true,
    connectTimeout: 5000, maxPreparedStatements: 128,
  };
  if (config.ssl) {
    options.ssl = { rejectUnauthorized: true, verifyIdentity: true, ...(config.caPath ? { ca: readFile(config.caPath) } : {}) };
  } else if (isLoopbackHost(config.host)) {
    // caching_sha2_password (the MySQL 8 default) needs the server's RSA key when its
    // login cache is cold: the first login and after every MySQL restart. mysql2 only
    // fetches that key when allowed, and on a loopback address there is no network path
    // that could swap it. Remote servers still need TLS.
    options.allowPublicKeyRetrieval = true;
  }
  return options;
}

module.exports = { isLoopbackHost, mysqlConnectionOptions };
