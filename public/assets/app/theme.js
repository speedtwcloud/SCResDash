// Theme loading, the interface handed to themes, and recovery when a theme fails.

import { root, state, navItems, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { clampPercent, brandImage, refreshBrandImages, communityLink, applyDashboardConfig } from './branding.js';
import { navigate } from './api.js';
import { greeting, formatShortDate, number, avatar } from './format.js';
import { resourceDefinitions, resourceCard, resourceStrip, syncShellState, pageHead } from './shell.js';
import { dashboardServerLoading, logList } from './member.js';

export let theme;
let defaultTheme;

// The interface handed to themes. Built once every module has loaded.
const themeContext = () => Object.freeze({
  root, state, t, icon, escapeHtml, clampPercent, brandImage, refreshBrandImages, communityLink, navItems,
  avatar, greeting, number, resourceStrip, resourceDefinitions, resourceCard, dashboardServerLoading,
  formatShortDate, pageHead, logList, navigate, syncShellState,
});

function recoverTheme(error) {
  console.warn('SCResDash theme fallback', error);
  document.querySelectorAll('[data-theme-asset]').forEach(asset => asset.remove());
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  // Not in the served page, so it carries no content hash; the server revalidates it within an hour.
  style.href = '/assets/default-theme.css';
  document.head.appendChild(style);
  document.body.dataset.siteTheme = '_recovery';
  return defaultTheme;
}

function createTheme(context) {
  if (!document.querySelector('[data-theme-entry]')) return defaultTheme;
  try {
    const extension = window.SCResDashTheme(context);
    if (!extension || typeof extension !== 'object') throw new Error('Invalid theme entry.');
    return { ...defaultTheme, ...extension };
  } catch (error) {
    return recoverTheme(error);
  }
}

// The entry module calls this after every module has loaded, so theme factories can use the whole interface.
export function loadTheme() {
  const context = themeContext();
  defaultTheme = window.SCResDashDefaultTheme(context);
  theme = createTheme(context);
}

export function renderThemeView(name, ...args) {
  try {
    const html = theme[name](...args);
    if (typeof html !== 'string' || !html.trim()) throw new Error('Theme returned no markup for ' + name);
    return html;
  } catch (error) {
    if (theme === defaultTheme) throw error;
    try { theme.unmount?.(root); } catch { /* Continue with recovery. */ }
    theme = recoverTheme(error);
    delete root.dataset.shellKey;
    applyDashboardConfig(state.bootstrap?.config);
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

