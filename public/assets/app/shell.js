// The page shell: sign-in, sidebar, resource strip, page heads, feedback and loading states.

import { root, state, icon, escapeHtml } from './core.js';
import { html, raw } from './html.js';
import { t } from './i18n.js';
import { dialog } from './dialogs.js';
import { number, formatMib, percent } from './format.js';
import { closeEggPickers } from './member.js';
import { adminCollections, selectAdminTab } from './admin-common.js';
import { adminNodeDrafts } from './admin-catalog.js';
import { syncAdminResourceForm, currentAdminEditForm, adminFormEdits, syncAdminDashboardForm } from './admin-users.js';
import { syncLoginRulesForm } from './admin-login-rules.js';
import { syncColorInput } from './events.js';
import { theme, renderThemeView, mountTheme, unmountTheme } from './theme.js';
import { drawPage } from './motion.js';

async function showAuthDialogIfNeeded() {
  const params = new URLSearchParams(location.search);
  const error = params.get('auth_error');
  if (!error) return;
  const key = location.search;
  if (state.lastAuthDialogKey === key) return;
  state.lastAuthDialogKey = key;
  const links = state.bootstrap.config.links;

  if (error === 'banned') {
    await dialog({
      icon: 'error',
      title: t('login.error.banned.title'),
      html: `${t('login.error.banned.reason')}: ${escapeHtml(params.get('reason') || '-')}<br />${t('login.error.banned.expiry')}: ${escapeHtml(params.get('expiry') || 'never')}`,
      confirmButtonText: t('common.confirm'),
    });
    return;
  }

  const invite = links.discord && links.discord !== '#' ? links.discord : '';
  const termsChannel = links.discordTermsChannel && links.discordTermsChannel !== '#' ? links.discordTermsChannel : '';
  const body = t(`login.error.${error}.${invite || !['not_in_discord', 'discord_join_failed', 'guild_required'].includes(error) ? 'body' : 'bodyNoInvite'}`);

  if (error === 'not_in_discord' || error === 'discord_join_failed') {
    const result = await dialog({
      icon: 'warning',
      title: t(`login.error.${error}.title`),
      text: body,
      showDenyButton: Boolean(invite),
      showCancelButton: true,
      confirmButtonText: t('login.join'),
      denyButtonText: t('login.inviteFallback'),
      cancelButtonText: t('common.later'),
    });
    if (result.isConfirmed) location.href = '/auth/discord';
    if (result.isDenied) location.href = invite;
    return;
  }

  // Dash adds nobody here: the visitor joins on their own, then signs in again.
  if (error === 'guild_required') {
    const result = await dialog({
      icon: 'info',
      title: t('login.error.guild_required.title'),
      text: body,
      showDenyButton: Boolean(invite),
      showCancelButton: true,
      confirmButtonText: t(invite ? 'login.openInvite' : 'login.signInAgain'),
      denyButtonText: t('login.joined'),
      cancelButtonText: t('common.later'),
    });
    if (result.isConfirmed) location.href = invite || '/auth/discord';
    if (result.isDenied) location.href = '/auth/discord';
    return;
  }

  if (error === 'terms') {
    const result = await dialog({
      icon: 'info',
      title: t('login.error.terms.title'),
      text: body,
      showDenyButton: Boolean(termsChannel),
      showCancelButton: true,
      confirmButtonText: t('login.retry'),
      denyButtonText: t('login.openTermsChannel'),
      cancelButtonText: t('common.later'),
    });
    if (result.isConfirmed) location.href = '/auth/discord';
    if (result.isDenied) location.href = termsChannel;
    return;
  }

  const title = t(`login.error.${error}.title`);
  await dialog({
    icon: 'error',
    title: title.includes('login.error') ? t('login.error.generic.title') : title,
    text: body.includes('login.error') ? t('login.error.generic.body') : body,
    confirmButtonText: t('common.confirm'),
  });
}

// Dash writes the credit itself, so every theme shows it. A theme can mark another spot with [data-project-credit].
function placeProjectCredit(main) {
  let credit = root.querySelector('[data-project-credit]');
  if (!credit) {
    credit = document.createElement('footer');
    if (main) main.after(credit);
    else root.append(credit);
  }
  // The server adds this for a theme with its own credit; it is gone again when that theme fails.
  const own = document.querySelector('meta[name="dash-credit"]');
  const text = own ? own.content : t('community.poweredBy');
  const url = own ? own.dataset.url : 'https://github.com/speedtwcloud/SCResDash';
  // Inside the site the credit follows the site's name, unless that name is the credit's own.
  const site = main ? state.bootstrap.config.name || '' : '';
  const prefix = site && (own || site.trim().toLowerCase() !== 'scresdash') ? `${site} - ` : '';
  credit.classList.add('project-credit');
  credit.innerHTML = String(url
    ? html`${prefix}<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`
    : html`${prefix}<span>${text}</span>`);
}

export function renderLogin() {
  theme.cancelNavigation?.();
  theme.closeNavigation?.();
  unmountTheme();
  state.sidebarOpen = false;
  state.userDockOpen = false;
  state.languageMenuOpen = false;
  sidebarWasModal = false;
  sidebarReturnFocus = null;
  document.body.classList.remove('menu-open');
  delete root.dataset.shellKey;
  drawPage(() => {
    root.innerHTML = renderThemeView("renderLogin");
    placeProjectCredit();
    mountTheme();
  }, () => root);
  showAuthDialogIfNeeded();
}

export function resourceDefinitions(resources) {
  const used = resources.used;
  const total = resources.total;
  return [
    { key: 'cpu', icon: 'cpu', label: t('resources.cpuUsage'), used: used.cpu, total: total.cpu, value: number(used.cpu), unit: `/ ${number(total.cpu)}%`, color: 'blue' },
    { key: 'ram', icon: 'ram', label: t('resources.ram'), used: used.ram, total: total.ram, value: number(used.ram), unit: `/ ${formatMib(total.ram)}`, color: 'green' },
    { key: 'disk', icon: 'disk', label: t('resources.disk'), used: used.disk, total: total.disk, value: number(used.disk), unit: `/ ${formatMib(total.disk)}`, color: 'purple' },
    { key: 'port', icon: 'port', label: t('resources.port'), used: used.additional_port, total: total.additional_port, value: number(used.additional_port), unit: `/ ${number(total.additional_port)}`, color: 'cyan' },
    { key: 'backup', icon: 'backup', label: t('resources.backup'), used: used.backup, total: total.backup, value: number(used.backup), unit: `/ ${number(total.backup)}`, color: 'rose' },
    { key: 'database', icon: 'database', label: t('resources.databases'), used: used.databases, total: total.databases, value: number(used.databases), unit: `/ ${number(total.databases)}`, color: 'teal' },
    { key: 'server', icon: 'server', label: t('resources.serverCount'), used: used.server_count, total: total.max_server, value: number(used.server_count), unit: `/ ${number(total.max_server)}`, color: 'amber' },
  ];
}

export function resourceCard(item, index = 0) {
  const ratio = percent(item.used, item.total);
  return `
    <article class="metric-card metric-${item.color} ${index < 3 ? 'metric-primary' : 'metric-secondary'}" style="--delay:${index * 70}ms">
      <div class="metric-icon">${icon(item.icon)}</div>
      <div class="metric-content">
        <div class="metric-top">
          <span>${escapeHtml(item.label)}</span>
          <strong>${ratio}%</strong>
        </div>
        <div class="metric-value">
          <strong>${escapeHtml(item.value)}</strong>
          <span>${escapeHtml(item.unit)}</span>
        </div>
        <div class="meter" aria-hidden="true"><span style="width:${ratio}%"></span></div>
      </div>
    </article>
  `;
}

export function resourceStrip(resources = state.bootstrap.resources) {
  if (!resources) return '';
  return `<section class="resource-strip dashboard-metrics">${resourceDefinitions(resources).map(resourceCard).join('')}</section>`;
}

function shellKey() {
  const user = state.bootstrap?.user || {};
  const config = state.bootstrap?.config || {};
  return JSON.stringify({
    admin: Number(user.admin || 0),
    avatar: user.avatar_url || '',
    banner: config.banner || '',
    coin: Number(user.coin || 0),
    discordName: user.discord_name || '',
    ico: config.ico || '',
    language: state.lang,
    languages: state.bootstrap?.languages?.map(({ code, name }) => [code, name]),
    name: config.name || '',
    panel: config.links?.panel || '',
    sidebarBanner: config.sidebar_banner || '',
  });
}

export function syncShellState() {
  const sidebarElement = root.querySelector('.sidebar');
  const scrim = root.querySelector('.sidebar-scrim');
  const dockArea = root.querySelector('.sidebar-user-area');
  const dock = root.querySelector('.user-dock');
  const userToggle = root.querySelector('[data-user-toggle]');

  if (sidebarElement) sidebarElement.classList.toggle('open', state.sidebarOpen);
  if (scrim) scrim.classList.toggle('show', state.sidebarOpen);
  if (dockArea) dockArea.classList.toggle('expanded', state.userDockOpen);
  if (dock) dock.classList.toggle('expanded', state.userDockOpen);
  if (userToggle) userToggle.setAttribute('aria-expanded', state.userDockOpen ? 'true' : 'false');
  const dockActions = root.querySelector('.dock-actions');
  if (dockActions) dockActions.inert = !state.userDockOpen;
  const languagePopover = root.querySelector('.language-popover');
  if (languagePopover) languagePopover.inert = !state.languageMenuOpen;
  root.querySelector('.language-control')?.classList.toggle('open', state.languageMenuOpen);
  root.querySelector('[data-language-menu]')?.setAttribute('aria-expanded', String(state.languageMenuOpen));

  root.querySelectorAll('.sidebar-nav [data-nav]').forEach((item) => {
    const path = item.dataset.nav;
    const active =
      path === '/admin'
        ? location.pathname.startsWith('/admin')
        : path === '/dashboard'
          ? location.pathname === '/dashboard' || location.pathname.startsWith('/dashboard/')
          : location.pathname === path;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  root.querySelectorAll("[data-sidebar-toggle]").forEach(button => button.setAttribute("aria-expanded", String(state.sidebarOpen)));
  theme.syncNavigation?.();
  syncSidebarAccessibility();
}

let sidebarWasModal = false;
let sidebarReturnFocus = null;

function syncSidebarAccessibility() {
  const sidebarElement = root.querySelector('.sidebar');
  const content = root.querySelector('.app-content');
  const trigger = root.querySelector('[data-sidebar-toggle]');
  if (!sidebarElement || !content) return;
  const mobile = window.matchMedia('(max-width: 980px)').matches;
  const open = mobile && state.sidebarOpen;
  sidebarElement.inert = false;
  content.inert = open;
  const account = root.querySelector('.sidebar-user-area');
  if (account) account.inert = open;
  document.body.classList.toggle('menu-open', open);
  if (open) {
    sidebarElement.setAttribute('role', 'dialog');
    sidebarElement.setAttribute('aria-modal', 'true');
    if (!sidebarWasModal || !sidebarElement.contains(document.activeElement)) {
      if (!sidebarWasModal) sidebarReturnFocus = document.activeElement;
      (sidebarElement.querySelector('.orbit-selected') || sidebarElement).focus({ preventScroll: true });
    }
  } else {
    sidebarElement.removeAttribute('role');
    sidebarElement.removeAttribute('aria-modal');
    if (sidebarWasModal) {
      const target = sidebarReturnFocus?.isConnected ? sidebarReturnFocus : trigger;
      target?.focus({ preventScroll: true });
      sidebarReturnFocus = null;
    }
  }
  sidebarWasModal = open;
}

export function handleKeydown(event) {
  const tab = event.target.closest('[data-admin-tab]');
  if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault();
    const tabs = [...tab.parentElement.querySelectorAll('[data-admin-tab]')];
    const direction = (event.key === 'ArrowLeft' ? -1 : 1) * (document.dir === 'rtl' ? -1 : 1);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (tabs.indexOf(tab) + direction + tabs.length) % tabs.length;
    selectAdminTab(tabs[target], true);
    return;
  }
  if (event.key === 'Escape') {
    const actions = event.target.closest('.admin-more[open]');
    if (actions) {
      actions.open = false;
      actions.querySelector('summary')?.focus();
      return;
    }
  }
  if (theme.onKeydown?.(event)) return;
  if (event.key === 'Escape') {
    const openPicker = root.querySelector('[data-egg-picker].open, [data-node-picker].open');
    closeEggPickers();
    if (openPicker) {
      openPicker.querySelector('[data-egg-picker-toggle], [data-node-picker-toggle]')?.focus();
      return;
    }
    if (state.languageMenuOpen) {
      state.languageMenuOpen = false;
      root.querySelector('.language-control.open')?.classList.remove('open');
      root.querySelector('[data-language-menu]')?.setAttribute('aria-expanded', 'false');
      const popover = root.querySelector('.language-popover');
      if (popover) popover.inert = true;
      root.querySelector('[data-language-menu]')?.focus();
    } else if (state.userDockOpen) {
      state.userDockOpen = false;
      syncShellState();
      root.querySelector('[data-user-toggle]')?.focus({ preventScroll: true });
    } else if (state.sidebarOpen) {
      state.sidebarOpen = false;
      syncShellState();
      const selector = window.matchMedia('(max-width: 980px)').matches ? '.mobile-topbar [data-sidebar-toggle]' : '.sidebar [data-sidebar-toggle]';
      root.querySelector(selector)?.focus({ preventScroll: true });
    }
  }
  if (event.key !== 'Tab' || !sidebarWasModal) return;
  const sidebarElement = root.querySelector('.sidebar');
  if (!sidebarElement) return;
  const focusable = [...sidebarElement.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter((node) => !node.closest('[inert]') && node.tabIndex >= 0 && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first) { event.preventDefault(); sidebarElement.focus(); }
  else if (event.shiftKey && (document.activeElement === first || document.activeElement === sidebarElement)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

export function setShellContent(content, showResources) {
  drawPage(() => replaceShellContent(content, showResources), () => root.querySelector('.main'));
}

function replaceShellContent(content, showResources) {
  if (theme.renderPage) content = renderThemeView('renderPage', location.pathname, content);
  const key = shellKey();
  const main = root.querySelector('.app-shell .main');
  const currentEdit = currentAdminEditForm();
  const originalPath = currentEdit?.dataset.path;
  const draft = currentEdit && originalPath === location.pathname + location.search ? adminFormEdits(currentEdit) : null;

  if (!main || root.dataset.shellKey !== key) {
    unmountTheme();
    root.innerHTML = renderThemeView('renderShell', content, showResources);
    root.dataset.shellKey = key;
    placeProjectCredit(root.querySelector('.main'));
  } else {
    unmountTheme(main);
    main.innerHTML = `${showResources ? resourceStrip() : ''}${content}`;
  }

  syncShellState();
  const page = root.querySelector('.main');
  const isAdminConsole = /^\/admin(?:\/|$)/.test(location.pathname);
  if (page) {
    page.classList.toggle('admin-console', isAdminConsole);
    if (isAdminConsole) page.dataset.adminPath = location.pathname;
    else delete page.dataset.adminPath;
  }
  if (location.pathname !== '/admin/settings/panel/nodes') adminNodeDrafts.clear();
  const nextEdit = currentAdminEditForm();
  if (draft && nextEdit?.dataset.path === originalPath) {
    for (const [name, value] of Object.entries(draft)) {
      const field = nextEdit.elements.namedItem(name);
      if (field.type === 'checkbox') field.checked = value;
      else field.value = value;
      syncColorInput(field);
    }
    if (nextEdit.id === 'admin-user-resources-form') syncAdminResourceForm(nextEdit);
  }
  if (nextEdit?.id === 'admin-dashboard-settings-form') syncAdminDashboardForm(nextEdit);
  if (nextEdit?.id === 'admin-login-rules-form') syncLoginRulesForm(nextEdit);
  const activeCollections = new Set([...root.querySelectorAll('[data-admin-collection]')].map(el => el.dataset.adminCollection));
  for (const id of adminCollections.keys()) {
    if (!activeCollections.has(id)) adminCollections.delete(id);
  }
  mountTheme(page);
}

/**
 * @param {string} title @param {string} subtitle @param {import('./html.js').Markup} [actions]
 * @param {import('./html.js').Markup} [context] markup shown above the title
 */
export function pageHead(title, subtitle, actions = '', context = t(location.pathname.startsWith('/admin') ? 'community.adminSpace' : 'community.yourSpace')) {
  return html`
    <header class="page-head">
      <div>
        <span class="page-context">${raw(context)}</span>
        <h1 class="page-title">${title}</h1>
        <p class="page-subtitle">${subtitle}</p>
      </div>
      ${raw(actions)}
    </header>
  `;
}

const feedbackIcons = { empty: 'inbox', search: 'search', error: 'alert', offline: 'offline', locked: 'lock' };

export function feedbackKind(error) {
  return error?.kind === 'network' ? 'offline' : 'error';
}

// Member feedback uses the theme's illustration for each kind; themes without one get a tinted icon badge.
function feedbackArt(kind = 'empty') {
  const art = theme.feedbackArt?.(kind) || (kind === 'empty' ? theme.emptyArt?.() : '');
  return `<span class="feedback-visual" aria-hidden="true">${art || `<span class="feedback-badge">${icon(feedbackIcons[kind] || 'inbox')}</span>`}</span>`;
}

export function friendlyEmpty(title, detail, action = '', { kind = 'empty', className = '' } = {}) {
  const classes = ['friendly-empty', `feedback-${kind}`, className].filter(Boolean).join(' ');
  const role = kind === 'error' || kind === 'offline' ? ' role="alert"' : '';
  return `<div class="${classes}"${role}>${feedbackArt(kind)}${title ? `<strong>${escapeHtml(title)}</strong>` : ''}${detail ? `<p>${escapeHtml(detail)}</p>` : ''}${action}</div>`;
}

// Admin feedback stays compact: a status-toned icon, the message and any retry beside it.
/**
 * @param {string} kind @param {string} message
 * @param {{ title?: string, action?: import('./html.js').Markup, className?: string }} [options]
 */
export function adminFeedback(kind, message, { title = '', action = '', className = '' } = {}) {
  const classes = ['admin-table-empty', 'admin-feedback', `admin-feedback-${kind}`, className].filter(Boolean).join(' ');
  const role = kind === 'error' || kind === 'offline' ? html` role="alert"` : '';
  return html`<div class="${classes}"${role}>
    <span class="admin-feedback-icon" aria-hidden="true">${icon(feedbackIcons[kind] || 'inbox')}</span>
    <span class="admin-feedback-copy">${title && html`<strong>${title}</strong>`}<span>${message}</span></span>${raw(action)}
  </div>`;
}

export function pageRetryButton(zone = 'member') {
  return zone === 'admin'
    ? `<button type="button" data-page-retry>${icon('refresh')}${t('admin.plugins.retry')}</button>`
    : `<button type="button" class="ghost" data-page-retry>${icon('refresh')}${t('dashboard.retry')}</button>`;
}

// Member areas get the theme's illustrated loader; admin work keeps a compact progress line with row placeholders.
export function loadingState(zone = 'member', { title = t('common.loading'), hint = '', className = '' } = {}) {
  const classes = ['loading-state', `loading-${zone}`, className].filter(Boolean).join(' ');
  const copy = `<span class="loading-copy"><strong>${escapeHtml(title)}</strong>${hint ? `<small>${escapeHtml(hint)}</small>` : ''}</span>`;
  if (zone === 'admin') {
    return `<div class="${classes}" role="status" aria-live="polite">
      <span class="loading-progress" aria-hidden="true"></span>
      <span class="loading-heading"><span class="loading-spinner" aria-hidden="true"></span>${copy}</span>
      <span class="loading-skeleton" aria-hidden="true"><i></i><i></i><i></i></span>
    </div>`;
  }
  const art = theme.loadingArt?.() || '<span class="loading-dots"><i></i><i></i><i></i></span>';
  return `<div class="${classes}" role="status" aria-live="polite">
    <span class="loading-visual" aria-hidden="true">${art}</span>${copy}
  </div>`;
}

// Fade freshly loaded admin content in where the loader stood; member pages already rise in with their own panels.
// With GSAP every part comes in by itself.
export function revealLoadedContent() {
  const page = root.querySelector('.main');
  if (!page || document.documentElement.classList.contains('motion-on')) return;
  page.classList.remove('content-arrive');
  void page.offsetWidth;
  page.classList.add('content-arrive');
  clearTimeout(revealLoadedContent.timer);
  revealLoadedContent.timer = setTimeout(() => page.classList.remove('content-arrive'), 420);
}
