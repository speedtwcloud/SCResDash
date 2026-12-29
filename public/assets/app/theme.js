// Theme loading, the interface handed to themes, and recovery when a theme fails.

import { root, state, navItems, icon, escapeHtml } from './core.js';
import { SafeHtml } from './html.js';
import { extendTheme } from './extend-theme.js';
import { t } from './i18n.js';
import { clampPercent, brandImage, brandLockup, refreshBrandImages, communityLink, applyDashboardConfig } from './branding.js';
import { navigate } from './api.js';
import { greeting, formatShortDate, number, avatar } from './format.js';
import { resourceDefinitions, resourceCard, resourceStrip, syncShellState, pageHead } from './shell.js';
import { dashboardServerLoading, logList, redeemReceipt } from './member.js';

/** @type {Record<string, any>} */
export let theme = {};
// SpeedCloud, the built-in theme: the base of every other theme, and what the page returns to when one fails.
let baseTheme;
let navigationAttached = false;

// The interface handed to themes. Built once every module has loaded.
// Themes get markup as plain strings, as before html`` templates existed.
const themeContext = () => Object.freeze({
  root, state, t, icon: (name) => String(icon(name)), escapeHtml, clampPercent, brandImage, brandLockup, refreshBrandImages, communityLink, navItems,
  avatar, greeting, number, resourceStrip, resourceDefinitions, resourceCard, dashboardServerLoading,
  formatShortDate, pageHead: (title, subtitle, actions, context) => String(pageHead(title, subtitle, actions, context)), logList, redeemReceipt, navigate, syncShellState,
});

function recoverTheme(error) {
  console.warn('SCResDash theme fallback', error);
  document.querySelectorAll('[data-theme-asset]').forEach(asset => asset.remove());
  // SpeedCloud's own styles are served switched off when a theme sets "baseStyles": false.
  document.querySelectorAll('[data-theme-base]').forEach(style => { style.disabled = false; });
  document.body.dataset.siteTheme = 'default';
  return baseTheme;
}

function createTheme(context) {
  if (!document.querySelector('[data-theme-entry]')) return baseTheme;
  try {
    const extension = window.SCResDashTheme(context);
    if (!extension || typeof extension !== 'object') throw new Error('Invalid theme entry.');
    return extendTheme(baseTheme, extension);
  } catch (error) {
    return recoverTheme(error);
  }
}

// The entry module calls this after every module has loaded, so theme factories can use the whole interface.
export function loadTheme() {
  // The script did not arrive, for example because the connection dropped. No translations are loaded yet.
  if (!window.SCResDashBaseTheme) {
    throw new Error(state.lang.startsWith('zh') ? '暫時無法載入介面，請再試一次。' : 'The interface could not be loaded. Please try again.');
  }
  const context = themeContext();
  baseTheme = window.SCResDashBaseTheme(context);
  theme = createTheme(context);
}

export function attachNavigation() {
  navigationAttached = true;
  theme.attachNavigation?.();
}

export function renderThemeView(name, ...values) {
  const args = values.map(value => value instanceof SafeHtml ? String(value) : value);
  try {
    const html = theme[name](...args);
    if (typeof html !== 'string' || !html.trim()) throw new Error('Theme returned no markup for ' + name);
    return html;
  } catch (error) {
    if (theme === baseTheme) throw error;
    const attached = theme.attachNavigation;
    try { theme.unmount?.(root); } catch { /* Continue with recovery. */ }
    theme = recoverTheme(error);
    if (navigationAttached && attached !== theme.attachNavigation) theme.attachNavigation?.();
    delete root.dataset.shellKey;
    applyDashboardConfig(state.bootstrap?.config);
    // SpeedCloud has no renderPage: it shows the page content as it is.
    if (name === 'renderPage' && !theme.renderPage) return args[1];
    return theme[name](...args);
  }
}

export function mountTheme(scope = root) {
  refreshBrandImages();
  theme.mount?.(scope);
}

export function unmountTheme(scope = root) {
  theme.unmount?.(scope);
}

