// Translations: the t() helper, resource names and locale loading.

import { state, escapeHtml } from './core.js';
import { theme } from './theme.js';

// The server versions this module by its own content and the locale files, so locale requests reuse that version.
const localeVersion = new URL(import.meta.url).searchParams.get('v') || '';
const localeBundleCache = new Map();

export function t(key, vars = {}) {
  const themeMessages = theme?.messages;
  const themeFallback = themeMessages?.['en-US']?.[key];
  const localized = state.localeExtension
    ? state.localeOverrides?.[key] ?? themeMessages?.[state.lang]?.[key] ?? themeFallback
    : themeMessages?.[state.lang]?.[key];
  const value = localized ?? state.locale[key] ?? themeFallback ?? key;
  return value.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name] ?? '') : token
  );
}

export function hasLocaleKey(key) {
  return Object.hasOwn(state.locale, key) || Object.hasOwn(theme?.messages?.[state.lang] || {}, key) ||
    Object.hasOwn(theme?.messages?.['en-US'] || {}, key);
}

export function translated(key, fallback, vars = {}) {
  return hasLocaleKey(key) ? t(key, vars) : fallback;
}

const resourceLocaleKeys = {
  cpu: 'upgrade.resource.cpu',
  ram: 'upgrade.resource.ram',
  memory: 'upgrade.resource.ram',
  disk: 'upgrade.resource.disk',
  max_server: 'upgrade.resource.max_server',
  server: 'upgrade.resource.max_server',
  servers: 'upgrade.resource.max_server',
  additional_port: 'upgrade.resource.additional_port',
  port: 'upgrade.resource.additional_port',
  ports: 'upgrade.resource.additional_port',
  backup: 'upgrade.resource.backup',
  backups: 'upgrade.resource.backup',
  databases: 'upgrade.resource.databases',
  database: 'upgrade.resource.databases',
  coin: 'common.coin',
  coins: 'common.coin',
  '代幣': 'common.coin',
  '記憶體': 'upgrade.resource.ram',
  RAM: 'upgrade.resource.ram',
  '硬碟': 'upgrade.resource.disk',
  DISK: 'upgrade.resource.disk',
  '伺服器': 'upgrade.resource.max_server',
  '伺服器數量': 'upgrade.resource.max_server',
  '端口': 'upgrade.resource.additional_port',
  '備份': 'upgrade.resource.backup',
  '資料庫': 'upgrade.resource.databases',
};

function stripResourceUnit(label) {
  return String(label || '').replace(/\s*\([^)]+\)\s*$/u, '');
}

export function resourceLabel(resource, withUnit = true) {
  const raw = String(resource || '').trim();
  const key = resourceLocaleKeys[raw] || resourceLocaleKeys[raw.toLowerCase()];
  const label = key ? t(key) : raw;
  return withUnit ? label : stripResourceUnit(label);
}

export async function loadLocale(lang) {
  const candidates = [...new Set([lang, 'zh-TW', 'en-US'])];
  for (const candidate of candidates) {
    const attempts = candidate === lang ? 2 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const bundle = await loadLocaleBundle(candidate);
      if (!bundle.complete) continue;
      state.locale = bundle.data;
      state.lang = candidate;
      state.localeExtension = state.bootstrap?.languages?.find(item => item.code === candidate)?.extension;
      state.localeOverrides = bundle.overrides;
      document.documentElement.lang = bundle.manifest?.locale || candidate;
      document.documentElement.dir = bundle.manifest?.direction || 'ltr';
      localStorage.setItem('dash.language', candidate);
      return;
    }
  }
  // Keep an already loaded language usable if a later language switch fails.
  const error = new Error(translated('errors.localeUnavailable', state.lang === 'en-US' ? 'Interface text could not be loaded. Please try again.' : '暫時無法載入介面文字，請再試一次。'));
  error.code = 'LOCALE_UNAVAILABLE';
  throw error;
}

function versionedLocaleUrl(url) {
  if (!localeVersion) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${encodeURIComponent(localeVersion)}`;
}

function localeFilePath(file) {
  const normalized = String(file || '').replaceAll('\\', '/').trim();
  if (!normalized || normalized.startsWith('/') || normalized.includes('..') || !normalized.endsWith('.json')) return '';
  return normalized
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
}

async function fetchJsonOrNull(url) {
  try {
    const response = await fetch(versionedLocaleUrl(url), { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function loadLocaleBundle(lang, seen = new Set()) {
  if (seen.has(lang)) return { data: {}, manifest: null, complete: false };
  const extension = state.bootstrap?.languages?.find(item => item.code === lang)?.extension;
  if (extension) {
    const fallback = await loadLocaleBundle('en-US', new Set([...seen, lang]));
    const id = extension.split('/').map(encodeURIComponent).join('/');
    const bundle = await fetchJsonOrNull(`/_dash-language/${id}/${encodeURIComponent(lang)}.json`);
    if (!bundle?.messages || !fallback.complete) return { data: {}, manifest: null, complete: false };
    const messages = Object.fromEntries(Object.entries(bundle.messages).map(([key, value]) => [key, escapeHtml(value)]));
    return {
      data: { ...fallback.data, ...messages },
      overrides: messages,
      manifest: { locale: lang, direction: bundle.direction },
      complete: true,
    };
  }
  if (localeBundleCache.has(lang)) return localeBundleCache.get(lang);

  const loadPromise = (async () => {
    const nextSeen = new Set(seen);
    nextSeen.add(lang);
    const encoded = encodeURIComponent(lang);
    const manifest = await fetchJsonOrNull(`/locales/${encoded}/manifest.json`);
    if (!manifest || !Array.isArray(manifest.files) || !manifest.files.length) {
      const data = (await fetchJsonOrNull(`/locales/${encoded}.json`)) || {};
      return { data, manifest: null, complete: ['login.discord', 'nav.dashboard', 'dashboard.title'].every((key) => typeof data[key] === 'string') };
    }

    const fallbackPromise = manifest.fallback ? loadLocaleBundle(manifest.fallback, nextSeen) : Promise.resolve({ data: {} });
    // A cached pre-redesign manifest must not omit the new interface's translations.
    const requiredFiles = ['zh-TW', 'en-US'].includes(lang) ? [...new Set([...manifest.files, 'community.json', 'admin/settings/api.json', 'admin/settings/update.json'])] : manifest.files;
    const filePromises = requiredFiles.map(async (file) => {
      const safePath = localeFilePath(file);
      const data = safePath ? await fetchJsonOrNull(`/locales/${encoded}/${safePath}`) : null;
      return data && Object.values(data).every((value) => typeof value === 'string') ? data : null;
    });
    const [fallback, files] = await Promise.all([fallbackPromise, Promise.all(filePromises)]);
    const data = {
      ...fallback.data,
      'language.name': manifest.name || manifest.nativeName || manifest.code || lang,
      'language.nativeName': manifest.nativeName || manifest.name || manifest.code || lang,
      'language.direction': manifest.direction || 'ltr',
    };

    for (const fileData of files) if (fileData) Object.assign(data, fileData);
    const complete = files.every(Boolean) && ['login.discord', 'nav.dashboard', 'dashboard.title'].every((key) => typeof data[key] === 'string');
    return { data, manifest, complete };
  })();

  localeBundleCache.set(lang, loadPromise);
  try {
    const bundle = await loadPromise;
    if (!bundle.complete && localeBundleCache.get(lang) === loadPromise) localeBundleCache.delete(lang);
    return bundle;
  } catch {
    if (localeBundleCache.get(lang) === loadPromise) localeBundleCache.delete(lang);
    return { data: {}, manifest: null, complete: false };
  }
}

export function prefetchAvailableLocales() {
  if (state.localePrefetchDone || !state.bootstrap?.languages?.length) return;
  state.localePrefetchDone = true;
  window.setTimeout(() => {
    for (const lang of state.bootstrap.languages) {
      if (lang.code && lang.code !== state.lang) loadLocaleBundle(lang.code).catch(() => {});
    }
  }, 0);
}
