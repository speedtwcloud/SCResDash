const test = require('node:test');
const assert = require('node:assert/strict');
const { createRouter } = require('../src/lib/router');

const noop = () => {};

test('router matches method and path, and captures segments', () => {
  const router = createRouter([
    ['GET', '/api/servers', noop],
    ['POST', '/api/servers/:id/name', noop],
    [['GET', 'DELETE'], '/api/panel/initial-credentials', noop],
  ]);
  assert.equal(router.match('GET', '/api/servers').route.pattern, '/api/servers');
  assert.equal(router.match('POST', '/api/servers'), null);
  assert.equal(router.match('GET', '/api/servers/'), null);
  assert.deepEqual(router.match('POST', '/api/servers/a%20b/name').params, { id: 'a%20b' });
  assert.equal(router.match('POST', '/api/servers/a/b/name'), null);
  assert.ok(router.match('DELETE', '/api/panel/initial-credentials'));
  assert.equal(router.match('PUT', '/api/panel/initial-credentials'), null);
});

test('router limits segments to their pattern and keeps the first match', () => {
  const first = () => 'first';
  const router = createRouter([
    ['POST', '/api/servers/:id(\\d+)/:action(suspend|delete)', first],
    ['POST', '/api/servers/:id/:action', noop],
    ['DELETE', '/api/keys/:id([a-f0-9]{4})', noop],
  ]);
  const found = router.match('POST', '/api/servers/12/delete');
  assert.equal(found.route.handler, first);
  assert.deepEqual(found.params, { id: '12', action: 'delete' });
  assert.notEqual(router.match('POST', '/api/servers/12/deleted').route.handler, first);
  assert.notEqual(router.match('POST', '/api/servers/x1/delete').route.handler, first);
  assert.ok(router.match('DELETE', '/api/keys/ab12'));
  assert.equal(router.match('DELETE', '/api/keys/ab123'), null);
});

test('router treats the rest of a pattern literally and requires a handler', () => {
  const router = createRouter([['GET', '/api/v1.0/openapi.json', noop]]);
  assert.ok(router.match('GET', '/api/v1.0/openapi.json'));
  assert.equal(router.match('GET', '/api/v1x0/openapiXjson'), null);
  assert.throws(() => createRouter([['GET', '/api/x']]), /no handler/);
});
