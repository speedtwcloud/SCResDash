// Requests to the browser API and in-app navigation.

import { root, state } from './core.js';
import { translated, loadLocale, prefetchAvailableLocales } from './i18n.js';
import { apiErrorVars, localizeApiMessage } from './messages.js';
import { applyDashboardConfig } from './branding.js';
import { syncShellState } from './shell.js';
import { confirmAdminEdits } from './admin-users.js';
import { render } from './router.js';

// Browsers word a dropped connection differently ("Failed to fetch", "Load failed"), so people get one translated message.
async function fetchOrOffline(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    // Before any language file loads, Chinese readers get Chinese and every other language English.
    const fallback = String(state.lang).startsWith('zh') ? '連不上伺服器，請檢查網路連線後再試一次。' : "Can't reach the server. Check your connection and try again.";
    throw Object.assign(new Error(translated('errors.network', fallback), { cause: error }), { kind: 'network' });
  }
}

export async function refreshBootstrap() {
  const response = await fetchOrOffline('/api/bootstrap', { cache: 'no-store' });
  state.bootstrap = await response.json();
  const preferredLanguage =
    state.bootstrap.user?.language ||
    localStorage.getItem('dash.language') ||
    state.bootstrap.config.default_language ||
    'zh-TW';
  const available = state.bootstrap.languages;
  const selected = available.find(item => item.code === preferredLanguage) ||
    available.find(item => item.code === state.bootstrap.config.default_language) ||
    available.find(item => item.code === 'zh-TW');
  const language = selected?.code || 'zh-TW';
  if (language !== state.lang || !Object.keys(state.locale).length ||
      selected?.extension !== state.localeExtension) {
    await loadLocale(language);
  }
  prefetchAvailableLocales();
  applyDashboardConfig(state.bootstrap.config);
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = options.method || 'GET';
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('x-csrf-token', state.bootstrap?.csrfToken || '');
  const requestOptions = { ...options, method, headers };
  if (method === 'GET') requestOptions.cache = 'no-store';
  const response = await fetchOrOffline(path, requestOptions);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    state.bootstrap.user = null;
    history.replaceState(null, '', '/auth/login');
    await render();
    throw new Error('AUTH_REQUIRED');
  }
  if (!response.ok) {
    throw Object.assign(new Error(localizeApiMessage(data.error || data.message || 'Request failed.', apiErrorVars(data))), {
      code: typeof data.error === 'string' ? data.error : undefined,
      field: typeof data.field === 'string' ? data.field : undefined,
      params: data.params && typeof data.params === 'object' ? data.params : undefined,
    });
  }
  return data;
}

export async function navigate(path) {
  const target = new URL(path, location.href);
  if (new URLSearchParams(location.search).get('theme') === 'default') target.searchParams.set('theme', 'default');
  const destination = target.pathname + target.search + target.hash;
  state.sidebarOpen = false;
  if (destination === location.pathname + location.search + location.hash) {
    syncShellState();
    return;
  }
  if (target.pathname !== location.pathname && !await confirmAdminEdits()) return;
  const openingAdminPage = target.pathname !== location.pathname && /^\/admin(?:\/|$)/.test(target.pathname);
  history.pushState(null, '', destination);
  await render();
  if (openingAdminPage && location.pathname === target.pathname) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    root.querySelector('.main.admin-console')?.focus({ preventScroll: true });
  }
}
