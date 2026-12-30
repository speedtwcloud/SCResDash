// The page route table and render().

import { root, state } from './core.js';
import { t } from './i18n.js';
import { refreshBootstrap } from './api.js';
import {
  renderLogin, syncShellState, setShellContent, feedbackKind, friendlyEmpty, adminFeedback, pageRetryButton,
  loadingState, revealLoadedContent,
} from './shell.js';
import {
  hydrateDashboardServers, dashboardPage, createPage, resourcesPage, redeemPage, serverDetailPage, logsPage,
} from './member.js';
import { adminPage, adminLockedPage, adminSettingsPage } from './admin-common.js';
import { adminUpdatePage } from './admin-update.js';
import { dashboardManagementPage, pluginPageLayout, pluginsPage } from './admin-plugins.js';
import {
  adminPterodactylPage, adminDiscordSettingsPage, hydrateDiscordCheck, adminApiSettingsPage, adminDashboardSettingsPage,
} from './admin-settings.js';
import { adminNodesPage, adminNestsPage } from './admin-catalog.js';
import { adminServersPage } from './admin-servers.js';
import { adminUsersPage, adminUserEditPage } from './admin-users.js';
import { adminCodesPage, adminLogsPage } from './admin-codes.js';
import { theme } from './theme.js';

// Every page of the dashboard, in one place. A route matches its exact `path`, or
// any path that starts with its `prefix`. `page` builds the content, `resources`
// keeps the resource strip beside it, `parent` is the admin breadcrumb step above
// it, `loading` replaces the default loading placeholder and `after` runs once the
// page is on screen.
const settingsParent = ['/admin/settings', 'admin.settings.title'];
const panelParent = ['/admin/settings/panel', 'admin.pterodactyl.title'];
const pageRoutes = [
  { path: '/dashboard', page: dashboardPage, after: renderId => hydrateDashboardServers(renderId) },
  { prefix: '/dashboard/servers/', page: serverDetailPage, resources: true },
  { path: '/servers/create', page: createPage, resources: true },
  { path: '/resources', page: resourcesPage, resources: true },
  { path: '/redeem', page: redeemPage },
  { path: '/logs', page: logsPage },
  { path: '/admin', page: adminPage },
  { path: '/admin/servers', page: adminServersPage },
  { path: '/admin/users', page: adminUsersPage },
  { prefix: '/admin/users/', page: adminUserEditPage, parent: ['/admin/users', 'admin.users.title'] },
  { path: '/admin/codes', page: adminCodesPage },
  { path: '/admin/logs', page: adminLogsPage },
  { path: '/admin/settings', page: adminSettingsPage, parent: ['/admin', 'community.adminSpace'] },
  { path: '/admin/settings/panel', page: adminPterodactylPage, parent: settingsParent },
  { path: '/admin/settings/panel/nodes', page: adminNodesPage, parent: panelParent },
  { path: '/admin/settings/panel/eggs', page: adminNestsPage, parent: panelParent },
  { path: '/admin/settings/api', page: adminApiSettingsPage, parent: settingsParent },
  { path: '/admin/settings/discord', page: adminDiscordSettingsPage, parent: settingsParent, after: () => hydrateDiscordCheck() },
  { path: '/admin/settings/dashboard', page: adminDashboardSettingsPage, parent: settingsParent },
  { path: '/admin/settings/dashboard-management', page: dashboardManagementPage, parent: settingsParent },
  { path: '/admin/settings/plugins', page: pluginsPage, parent: settingsParent, loading: () => pluginPageLayout(loadingState('admin')) },
  { path: '/admin/settings/update', page: adminUpdatePage, parent: settingsParent },
];

// Old addresses that still work: they are rewritten before the page loads.
const legacyPagePaths = {
  '/admin/settings/pterodactyl': '/admin/settings/panel',
  '/admin/settings/pterodactyl/nodes': '/admin/settings/panel/nodes',
  '/admin/settings/pterodactyl/nests': '/admin/settings/panel/eggs',
};

export function findPageRoute(path) {
  return pageRoutes.find(route => route.path ? route.path === path : path.startsWith(route.prefix));
}

async function pageContent(path, route = findPageRoute(path)) {
  if (/^\/admin(?:\/|$)/.test(path) && !state.bootstrap.user.admin) return adminLockedPage();
  return (route || pageRoutes[0]).page(path);
}

export async function render() {
  const renderId = ++state.renderId;
  if (!state.bootstrap) await refreshBootstrap();
  if (renderId !== state.renderId) return;
  if (location.pathname.startsWith('/auth/login')) {
    renderLogin();
    return;
  }
  if (!state.bootstrap.user) {
    history.replaceState(null, '', '/auth/login');
    renderLogin();
    return;
  }
  if (legacyPagePaths[location.pathname]) {
    history.replaceState(null, '', legacyPagePaths[location.pathname]);
  }
  if (!findPageRoute(location.pathname)) {
    history.replaceState(null, '', '/dashboard');
  }
  const path = location.pathname;
  if (path !== '/redeem') state.redeemed = null;
  const route = findPageRoute(path);
  const showResources = Boolean(route.resources);
  if (route.loading) {
    setShellContent(route.loading(), showResources);
  } else if (/^\/admin(?:\/|$)/.test(path) && root.querySelector('.main')?.dataset.adminPath !== path) {
    setShellContent(`<div class="admin-table-panel" aria-busy="true">${loadingState('admin')}</div>`, false);
  } else if (!root.querySelector('.app-shell')) {
    setShellContent(`<div class="loading-page" aria-busy="true">${loadingState('member')}</div>`, showResources);
  } else {
    syncShellState();
  }
  try {
    const content = await pageContent(path, route);
    if (renderId !== state.renderId || location.pathname !== path) return;
    const replacesLoader = Boolean(root.querySelector('.main .loading-state'));
    const drawnBy = theme;
    setShellContent(content, showResources);
    // The theme failed here and SpeedCloud took over. The content may still be the theme's, so draw the page again.
    if (theme !== drawnBy) return render();
    if (replacesLoader) revealLoadedContent();
    route.after?.(renderId);
  } catch (error) {
    if (renderId !== state.renderId) return;
    if (error.message !== 'AUTH_REQUIRED') {
      const kind = feedbackKind(error);
      const titleKey = kind === 'offline' ? 'offlineTitle' : 'errorTitle';
      setShellContent(path.startsWith('/admin')
        ? `<section class="admin-table-panel">${adminFeedback(kind, error.message, { title: t(`admin.feedback.${titleKey}`), action: pageRetryButton('admin') })}</section>`
        : `<div class="feedback-page">${friendlyEmpty(t(`feedback.${titleKey}`), error.message, pageRetryButton(), { kind })}</div>`, showResources);
    }
  }
}
