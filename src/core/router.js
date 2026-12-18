// Hash 路由器：#/path?query —— 静态托管无需服务端重写
export function createRouter(routes, { onChange } = {}) {
  let current = { route: null, path: '/', params: {}, query: {} };

  function matchPath(pattern, path) {
    if (pattern === '*') return null;
    const pp = pattern.split('/').filter(Boolean);
    const sp = path.split('/').filter(Boolean);
    if (pp.length !== sp.length) return null;
    const params = {};
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(sp[i]);
      else if (pp[i] !== sp[i]) return null;
    }
    return params;
  }

  function parseHash() {
    const raw = (location.hash || '#/').replace(/^#/, '') || '/';
    const [pathPart, queryPart] = raw.split('?');
    const path = pathPart || '/';
    const query = Object.fromEntries(new URLSearchParams(queryPart || ''));
    for (const route of routes) {
      if (route.path === '*') continue;
      const params = matchPath(route.path, path);
      if (params) return { route, path, params, query };
    }
    const fallback = routes.find((r) => r.path === '*') || null;
    return { route: fallback, path, params: {}, query };
  }

  function resolve() {
    current = parseHash();
    if (onChange) onChange(current);
  }

  function navigate(path, query) {
    let target = '#' + path;
    if (query && Object.keys(query).length) {
      const usp = new URLSearchParams();
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') usp.set(k, v);
      });
      const qs = usp.toString();
      if (qs) target += '?' + qs;
    }
    if (location.hash === target) resolve();
    else location.hash = target;
  }

  function start() {
    window.addEventListener('hashchange', resolve);
    if (!location.hash) location.hash = '#/';
    resolve();
  }

  return {
    start,
    navigate,
    getCurrent: () => current,
    resolve
  };
}
