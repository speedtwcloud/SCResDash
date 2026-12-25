// Theme loading, the interface handed to themes, and recovery when a theme fails.

import { root, state, navItems, icon, escapeHtml } from './core.js';
import { SafeHtml } from './html.js';
import { extendTheme } from './extend-theme.js';
import { t } from './i18n.js';
import { clampPercent, brandImage, brandLockup, refreshBrandImages, communityLink, applyDashboardConfig } from './branding.js';
import { navigate } from './api.js';
import { greeting, formatShortDate, number, avatar } from './format.js';
import { resourceDefinitions, resourceCard, resourceStrip, syncShellState, pageHead } from './shell.js';
import { dashboardServerLoading, logList } from './member.js';

export let theme;
// The plain layout that keeps the site usable when a theme fails. Themes do not build on it.
let rescueTheme;

// The interface handed to themes. Built once every module has loaded.
// Themes get markup as plain strings, as before html`` templates existed.
const themeContext = () => Object.freeze({
  root, state, t, icon: (name) => String(icon(name)), escapeHtml, clampPercent, brandImage, brandLockup, refreshBrandImages, communityLink, navItems,
  avatar, greeting, number, resourceStrip, resourceDefinitions, resourceCard, dashboardServerLoading,
  formatShortDate, pageHead: (title, subtitle, actions, context) => String(pageHead(title, subtitle, actions, context)), logList, navigate, syncShellState,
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
  return rescueTheme;
}

function createTheme(context) {
  // Every page except the rescue one is served with SpeedCloud, followed by the selected theme's own script.
  if (!document.querySelector('[data-theme-base]')) return rescueTheme;
  try {
    const base = window.SCResDashBaseTheme(context);
    if (!document.querySelector('[data-theme-entry]')) return base;
    const extension = window.SCResDashTheme(context);
    if (!extension || typeof extension !== 'object') throw new Error('Invalid theme entry.');
    return extendTheme(base, extension);
  } catch (error) {
    return recoverTheme(error);
  }
}

// The entry module calls this after every module has loaded, so theme factories can use the whole interface.
export function loadTheme() {
  const context = themeContext();
  rescueTheme = window.SCResDashDefaultTheme(context);
  theme = createTheme(context);
}

export function renderThemeView(name, ...values) {
  const args = values.map(value => value instanceof SafeHtml ? String(value) : value);
  try {
    const html = theme[name](...args);
    if (typeof html !== 'string' || !html.trim()) throw new Error('Theme returned no markup for ' + name);
    return html;
  } catch (error) {
    if (theme === rescueTheme) throw error;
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

