// Request routing for the dashboard API.
//
// A route is [method, pattern, handler]. `method` is one HTTP method or a list of
// them. In `pattern`, a `:name` segment captures one path segment into
// `params.name`; `:name(regex)` limits what that segment may be, for example
// `:id(\d+)`. Captured values are passed on as they appear in the URL, so a
// handler that accepts encoded text decodes it itself. Routes are tried in order.

const ESCAPE = /[.*+?^${}()|[\]\\]/g;

function compile(pattern) {
  const names = [];
  const source = pattern.split('/').map((part) => {
    const param = part.match(/^:(\w+)(?:\((.+)\))?$/);
    if (!param) return part.replace(ESCAPE, '\\$&');
    names.push(param[1]);
    return `((?:${param[2] || '[^/]+'}))`;
  }).join('/');
  return { regex: new RegExp(`^${source}$`), names };
}

function createRouter(routes) {
  const table = routes.map(([method, pattern, handler]) => {
    if (typeof handler !== 'function') throw new TypeError(`Route ${pattern} has no handler.`);
    return { methods: [method].flat(), pattern, handler, ...compile(pattern) };
  });
  return {
    routes: table,
    match(method, pathname) {
      for (const route of table) {
        if (!route.methods.includes(method)) continue;
        const found = route.regex.exec(pathname);
        if (found) return { route, params: Object.fromEntries(route.names.map((name, index) => [name, found[index + 1]])) };
      }
      return null;
    },
  };
}

module.exports = { createRouter };
