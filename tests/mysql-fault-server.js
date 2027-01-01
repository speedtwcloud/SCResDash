// A minimal MySQL server for mysql-reconnect.test.js. It answers every statement with one
// fixed result and hangs up exactly where a test asks it to. It runs in its own thread, so
// the test can control it with messages while Dash talks to it.
const net = require('node:net');
const { parentPort } = require('node:worker_threads');

const CAPABILITIES = 0x1 | 0x8 | 0x200 | 0x2000 | 0x8000 | 0x80000; // Protocol 4.1 with plugin authentication, no TLS.
const [QUIT, QUERY, PREPARE, EXECUTE] = [0x01, 0x03, 0x16, 0x17];
const LONGLONG = 8;
const VAR_STRING = 253;

const u8 = (value) => Buffer.from([value]);
const u16 = (value) => Buffer.from([value & 0xff, value >> 8]);
const u32 = (value) => { const bytes = Buffer.alloc(4); bytes.writeUInt32LE(value); return bytes; };
const text = (value) => Buffer.concat([u8(value.length), Buffer.from(value)]);
const ok = Buffer.from([0, 1, 1, 2, 0, 0, 0]); // One changed row, insert id 1.
const eof = Buffer.from([0xfe, 0, 0, 2, 0]);
const column = (name, type = LONGLONG) => Buffer.concat([...['def', '', '', '', name, name].map(text), u8(12), u16(type === LONGLONG ? 63 : 45), u32(20), u8(type), u16(0), u8(0), u16(0)]);
const one = { binary: Buffer.from([0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), text: text('1') };

const sockets = new Set();
const received = [];
let hangUpOn = null;
let mariadb = null; // The version to report. This MariaDB is too old to know innodb_snapshot_isolation.
let connections = 0;

function send(socket, sequence, ...payloads) {
  socket.write(Buffer.concat(payloads.flatMap((payload, index) =>
    [Buffer.from([payload.length & 0xff, payload.length >> 8, 0, sequence + index]), payload])));
}

const server = net.createServer((socket) => {
  const connection = ++connections;
  const prepared = [];
  let loggedIn = false;
  let pending = Buffer.alloc(0);
  sockets.add(socket);
  socket.on('error', () => {});
  socket.on('close', () => sockets.delete(socket));
  send(socket, 0, Buffer.concat([u8(10), Buffer.from('8.4.0-fault\0'), u32(connection), Buffer.alloc(8, 'a'), u8(0),
    u16(CAPABILITIES & 0xffff), u8(45), u16(2), u16(CAPABILITIES >>> 16), u8(21), Buffer.alloc(10),
    Buffer.alloc(12, 'b'), Buffer.from('\0mysql_native_password\0')]));

  // Records the statement as executed, then either answers it or drops the connection.
  function run(sql, format) {
    received.push({ connection, sql });
    if (hangUpOn && sql.includes(hangUpOn)) {
      hangUpOn = null;
      socket.destroy();
    } else if (mariadb && sql.includes('VERSION()')) {
      send(socket, 1, u8(1), column('version', VAR_STRING), eof, text(mariadb), eof);
    } else if (mariadb && sql.includes('innodb_snapshot_isolation')) {
      send(socket, 1, Buffer.concat([u8(0xff), u16(1193), Buffer.from("#HY000Unknown system variable 'innodb_snapshot_isolation'")]));
    } else if (sql.startsWith('SELECT')) {
      send(socket, 1, u8(1), column(sql.includes('GET_LOCK') ? 'acquired' : 'value'), eof, one[format], eof);
    } else send(socket, 1, ok);
  }

  function handle(payload) {
    if (!loggedIn) {
      loggedIn = true;
      return send(socket, 2, ok);
    }
    const sql = payload.toString('utf8', 1);
    if (payload[0] === QUIT) return socket.end();
    if (payload[0] === QUERY) return run(sql, 'text');
    if (payload[0] === EXECUTE) return run(prepared[payload.readUInt32LE(1) - 1], 'binary');
    if (payload[0] !== PREPARE) return undefined;
    const parameters = sql.split('?').length - 1;
    const id = prepared.push(sql);
    return send(socket, 1, Buffer.concat([u8(0), u32(id), u16(0), u16(parameters), u8(0), u16(0)]),
      ...(parameters ? [...Array(parameters).fill(column('?')), eof] : []));
  }

  socket.on('data', (data) => {
    pending = Buffer.concat([pending, data]);
    while (pending.length >= 4 && pending.length >= 4 + pending.readUIntLE(0, 3)) {
      const end = 4 + pending.readUIntLE(0, 3);
      const payload = pending.subarray(4, end);
      pending = pending.subarray(end);
      handle(payload);
    }
  });
});

const actions = {
  // MySQL restarted: every connection is closed while Dash is idle.
  restart: () => { for (const socket of sockets) socket.end(); },
  // MySQL closed an idle connection. Since 8.0.24 it sends an error packet first.
  expire: () => {
    const farewell = Buffer.concat([u8(0xff), u16(4031), Buffer.from('#HY000The client was disconnected by the server because of inactivity.')]);
    for (const socket of sockets) { send(socket, 0, farewell); socket.end(); }
  },
  hangUpOn: (value) => { hangUpOn = value; },
  mariadb: (value) => { mariadb = value; },
  received: () => received.splice(0),
  stop: () => { for (const socket of sockets) socket.destroy(); server.close(); },
};
parentPort.on('message', async ({ action, value }) => {
  const result = actions[action](value);
  // Let the closed connections reach the Dash side before the test goes on.
  if (action === 'restart' || action === 'expire') await new Promise((resolve) => setTimeout(resolve, 100));
  parentPort.postMessage({ result });
});
server.listen(0, '127.0.0.1', () => parentPort.postMessage({ port: server.address().port }));
