// The plugin and theme catalog.

import { root, state, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { dialog, notify } from './dialogs.js';
import { refreshBootstrap, api } from './api.js';
import { number } from './format.js';
import {
  adminHead, adminPageActions, adminStatus, adminBack, adminTable, adminMore, adminListPreferences,
  adminCollection, adminKeyValues, adminSiteSettingsGroup,
} from './admin-common.js';
import { render } from './router.js';

export function dashboardManagementPage() {
  return `${adminHead(t('admin.plugins.management'), t('admin.plugins.managementDescription'), adminBack('/admin/settings'))}
    ${adminSiteSettingsGroup()}`;
}

export function dashboardPluginCards() {
  return (state.bootstrap.pluginCards || []).map(card => `
    <section class="dashboard-panel plugin-dashboard-card">
      <h2>${escapeHtml(card.title)}</h2><p>${escapeHtml(card.body)}</p>
      ${card.url ? `<a class="button plugin-card-link" href="${escapeHtml(card.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(card.linkLabel)}${icon('external')}</a>` : ''}
    </section>`).join('');
}

const pluginCategories = ['all', 'plugin', 'theme', 'language'];
const pluginErrors = {
  PLUGIN_ARCHIVE_INVALID: 'invalidArchive', PLUGIN_IN_USE: 'inUse',
  'Request body is too large.': 'archiveTooLarge',
  PLUGIN_MANIFEST_INVALID: 'invalidManifest', PLUGIN_ASSET_INVALID: 'invalidAsset',
  PLUGIN_THEME_HOST_INSTALL: 'hostTheme', PLUGIN_INCOMPATIBLE: 'incompatible',
  PLUGIN_VERSION_EXISTS: 'duplicate', PLUGIN_ACTION_INVALID: 'invalidAction',
  PLUGIN_PACKAGE_UNAVAILABLE: 'unavailable', PLUGIN_LANGUAGE_CONFLICT: 'languageConflict',
  PLUGIN_STATE_INVALID: 'stateError', PLUGIN_BUSY: 'busy', PLUGIN_DEFAULT_FORCED: 'forcedDefault',
  PLUGIN_PATH_INVALID: 'pathInvalid',
};

export function pluginText(key, values) { return t(`admin.plugins.${key}`, values); }

export const pluginView = { catalog: null, category: 'all', pending: false };
const pluginStates = ['active', 'enabled', 'disabled', 'installed', 'available', 'incompatible', 'unavailable'];
const pluginIcons = { plugin: 'gift', theme: 'sun', language: 'globe' };
const pluginTones = { active: 'info', enabled: 'success', incompatible: 'danger', unavailable: 'danger' };

/** 伺服器回傳欄位時一併顯示，讓管理員知道 plugin.json 要改哪裡。 */
function pluginError(error) {
  const code = error.code || error.message;
  const message = pluginErrors[code] ? pluginText(pluginErrors[code]) : error.message;
  return error.field ? pluginText('fieldError', { message, field: error.field }) : message;
}

function pluginCategoryUrl(category) {
  const url = new URL(location.href);
  if (category === 'all') url.searchParams.delete('category');
  else url.searchParams.set('category', category);
  return url.pathname + url.search;
}

function pluginStatus(item) {
  if (item.unavailable) return 'unavailable';
  if (item.active) return 'active';
  if (!item.installed) return item.versions.some(option => option.compatible) ? 'available' : 'incompatible';
  if (item.category === 'theme') return 'installed';
  return item.enabled ? 'enabled' : 'disabled';
}

function pluginVersion(item) {
  return item.installed || item.versions[0]?.version;
}

function newerPluginVersion(version, current) {
  const [left, right] = [version, current].map(value => value.split('.').map(Number));
  return (left[0] - right[0] || left[1] - right[1] || left[2] - right[2]) > 0;
}

function pluginRequirement(item) {
  const required = pluginStatus(item) === 'incompatible' && item.versions.find(option => option.minDashVersion)?.minDashVersion;
  return required ? pluginText('requiresDash', { version: required }) : '';
}

/** 套件操作的資料屬性。版本操作會帶入目標版本，事件處理不必再從畫面推測。 */
function pluginActionAttributes(item, action, version = '', locked = '') {
  const reload = item.category === 'theme' && (item.active || action === 'activate');
  return [
    `data-plugin-action="${action}"`, `data-plugin-id="${escapeHtml(item.id)}"`,
    version ? `data-plugin-version="${escapeHtml(version)}"` : '', reload ? 'data-plugin-reload' : '',
    locked ? `data-plugin-locked title="${escapeHtml(locked)}"` : '', pluginView.pending || locked ? 'disabled' : '',
  ].filter(Boolean).join(' ');
}

/** 選單中的操作：圖示加文字。 */
function pluginAction(item, action, { label = action, version = '', className = '', iconName = '', locked = '' } = {}) {
  return `<button type="button" ${className ? `class="${className}" ` : ''}${pluginActionAttributes(item, action, version, locked)}>${iconName ? icon(iconName) : ''}${escapeHtml(pluginText(label, { version }))}</button>`;
}

const pluginActionIcons = { install: 'download', activate: 'check', enable: 'play', disable: 'pause' };

/** 依狀態排在選單最上面的主要操作：安裝、套用主題、啟用或停用，以及更新到最新版。 */
function pluginPrimaryActions(item, catalog) {
  const primary = action => pluginAction(item, action, { iconName: pluginActionIcons[action] });
  if (!item.installed) return item.latest ? [pluginAction(item, 'install', { version: item.latest, iconName: 'download' })] : [];
  const update = item.updateAvailable ? pluginAction(item, 'update', { label: 'updateTo', version: item.latest, iconName: 'arrowUp' }) : '';
  let toggle = '';
  if (item.category === 'theme') {
    const canApply = item.builtin ? catalog.configuredTheme !== item.id : !item.active && !item.unavailable && !catalog.forcedDefault;
    if (canApply) toggle = primary('activate');
  } else if (item.enabled) toggle = primary('disable');
  else if (!item.unavailable) toggle = primary('enable');
  return [update, toggle].filter(Boolean);
}

/** 外掛列的操作會隨狀態與版本增減，所以全部收在「⋯」選單，依主要、資訊、版本、移除分組。 */
function pluginMenu(item, catalog) {
  const versions = item.versions.filter(option => option.compatible && option.version !== item.installed &&
    !(option.version === item.latest && (!item.installed || item.updateAvailable))).map(option => {
    if (!item.installed) return pluginAction(item, 'install', { label: 'installVersion', version: option.version, iconName: 'download' });
    const newer = newerPluginVersion(option.version, item.installed);
    return pluginAction(item, 'update', { label: newer ? 'updateTo' : 'switchTo', version: option.version, iconName: newer ? 'arrowUp' : 'history' });
  });
  const locked = item.inUse ? pluginText('inUse') : '';
  const destructive = item.builtin ? [] : [
    item.installed ? pluginAction(item, 'uninstall', { iconName: 'close', locked }) : '',
    pluginAction(item, 'remove', { className: 'danger', iconName: 'trash', locked }),
  ].filter(Boolean);
  const details = `<button type="button" data-plugin-details="${escapeHtml(item.id)}">${icon('info')}${escapeHtml(pluginText('details'))}</button>`;
  return adminMore([pluginPrimaryActions(item, catalog), [details], versions, destructive].filter(group => group.length)
    .map(group => group.join('')).join('<span class="admin-more-divider" role="separator"></span>'), item.name);
}

function pluginCells(item, catalog) {
  const status = pluginStatus(item);
  const version = pluginVersion(item);
  return [
    `<div class="plugin-identity">
      <span class="plugin-package-icon">${icon(pluginIcons[item.category])}</span>
      <div class="plugin-package-copy">
        <span class="plugin-name"><strong>${escapeHtml(item.name)}</strong>${item.builtin ? `<span class="plugin-builtin">${pluginText('builtin')}</span>` : ''}</span>
        <small class="table-note">${pluginText(`kind.${item.category}`)} · <bdi>${escapeHtml(item.id)}</bdi></small>
        ${item.description ? `<small class="table-note plugin-description">${escapeHtml(item.description)}</small>` : ''}
      </div>
    </div>`,
    `<span class="plugin-version">${version ? escapeHtml(version) : '—'}</span>
      ${item.updateAvailable ? `<small class="table-note plugin-update-note">${icon('arrowUp')}${escapeHtml(pluginText('updateAvailable', { version: item.latest }))}</small>` : ''}
      ${pluginRequirement(item) ? `<small class="table-note">${escapeHtml(pluginRequirement(item))}</small>` : ''}`,
    adminStatus(pluginText(status), pluginTones[status], status === 'unavailable' ? pluginText('unavailableDetail') : ''),
    item.author ? escapeHtml(item.author) : '—',
    `<div class="table-actions">${pluginMenu(item, catalog)}</div>`,
  ];
}

/** 無法讀取的套件不會出現在清單，改在這裡列出路徑與原因，避免套件無聲消失。 */
function pluginIssues(issues = []) {
  if (!issues.length) return '';
  const reason = issue => {
    const message = pluginErrors[issue.error] ? pluginText(pluginErrors[issue.error]) : issue.error;
    const detail = issue.detail === 'ENOENT' ? pluginText('fileMissing') : issue.detail;
    return `${escapeHtml(message)}${issue.field ? ` <code>${escapeHtml(issue.field)}</code>` : ''}${detail ? `<small class="table-note">${escapeHtml(detail)}</small>` : ''}`;
  };
  return `<details class="admin-table-panel plugin-issues">
    <summary>${icon('ban')}${escapeHtml(pluginText('issuesTitle', { count: number(issues.length) }))}</summary>
    <p class="admin-table-note">${escapeHtml(pluginText('issuesHelp'))}</p>
    <ul>${issues.map(issue => `<li><code><bdi>packages/${escapeHtml(issue.id)}${issue.version ? `/${escapeHtml(issue.version)}` : ''}</bdi></code><span>${reason(issue)}</span></li>`).join('')}</ul>
  </details>`;
}

function pluginNotice(catalog) {
  let notice = '';
  if (catalog.forcedDefault) notice = 'forcedDefault';
  else if (catalog.activeTheme !== catalog.configuredTheme) notice = 'fallback';
  else if (document.body.dataset.siteTheme !== catalog.activeTheme) notice = 'preview';
  return notice ? `<p class="admin-surface-meta plugin-notice" role="status">${pluginText(notice)}</p>` : '';
}

function pluginHelp() {
  return `<details class="admin-help plugin-help">
    <summary>${pluginText('help.title')}</summary>
    <ul>${['upload', 'theme', 'recovery'].map(key => `<li>${escapeHtml(pluginText(`help.${key}`))}</li>`).join('')}</ul>
  </details>`;
}

/** 載入、錯誤與完成狀態共用同一個標頭和面板，切換時版面不跳動。 */
export function pluginPageLayout(content, actions = adminBack('/admin/settings'), before = '') {
  return `${adminHead(pluginText('title'), pluginText('subtitle'), actions)}${before}
    <section class="admin-table-panel plugin-catalog">${content}</section>`;
}

export async function pluginsPage() {
  const renderId = state.renderId;
  try {
    const catalog = await api('/api/admin/plugins');
    if (renderId !== state.renderId) return '';
    pluginView.catalog = catalog;
    const requested = new URLSearchParams(location.search).get('category');
    const category = pluginCategories.includes(requested) ? requested : 'all';
    const view = adminListPreferences.get('plugins');
    if (view && category !== pluginView.category) view.page = 1;
    pluginView.category = category;
    const counts = { all: catalog.items.length, plugin: 0, theme: 0, language: 0 };
    for (const item of catalog.items) counts[item.category]++;
    const compare = new Intl.Collator(state.lang, { numeric: true, sensitivity: 'base' }).compare;
    const byName = (a, b) => compare(a.name, b.name) || compare(a.id, b.id);
    const rows = catalog.items.filter(item => category === 'all' || item.category === category).sort(byName);
    const statuses = new Set(rows.map(pluginStatus));
    const table = visible => adminTable(pluginText('title'),
      ['admin.plugins.package', 'admin.plugins.version', 'admin.plugins.status', 'admin.plugins.author', 'admin.plugins.actions'],
      visible, item => pluginCells(item, catalog),
      { actions: true, kind: 'plugins', rowAttributes: item => `data-plugin-row="${escapeHtml(item.id)}"` });
    const upload = `<button class="primary" type="button" data-plugin-upload ${pluginView.pending ? 'disabled' : ''}>${icon('plus')} ${pluginText('importPackage')}</button>
      <input type="file" id="plugin-archive" aria-label="${pluginText('importPackage')}" accept=".zip,application/zip" hidden />`;
    const tabs = `<nav class="plugin-categories" aria-label="${pluginText('category')}">
      ${pluginCategories.map(key => {
        const url = escapeHtml(pluginCategoryUrl(key));
        return `<a class="admin-tab" href="${url}" data-nav="${url}" ${category === key ? 'aria-current="page"' : ''}>${pluginText(key)}<span class="plugin-count">${number(counts[key])}</span></a>`;
      }).join('')}
    </nav>`;
    return pluginPageLayout(`${tabs}${pluginNotice(catalog)}${pluginHelp()}
      <p class="admin-surface-meta" data-plugin-processing role="status" ${pluginView.pending ? '' : 'hidden'}>${pluginText('processing')}</p>
      ${adminCollection('plugins', rows, table, {
        searchable: item => [item.name, item.description, item.author, item.id, pluginVersion(item)],
        filters: [['status', pluginText('status'), pluginStates.filter(status => statuses.has(status)).map(status => [status, pluginText(status)]),
          (item, status) => pluginStatus(item) === status]],
        orders: [
          ['nameDesc', pluginText('sort.nameDesc'), (a, b) => byName(b, a)],
          ['author', pluginText('sort.author'), (a, b) => Number(!a.author) - Number(!b.author) || compare(a.author || '', b.author || '') || byName(a, b)],
          ['versionDesc', pluginText('sort.versionDesc'), (a, b) => compare(pluginVersion(b) || '', pluginVersion(a) || '') || byName(a, b)],
        ],
        empty: pluginText('empty'),
      })}`, adminPageActions('/admin/settings', upload), pluginIssues(catalog.issues));
  } catch (error) {
    if (renderId !== state.renderId || error.message === 'AUTH_REQUIRED') return '';
    return pluginPageLayout(`<div class="admin-table-empty"><p role="alert">${escapeHtml(pluginError(error))}</p>
      <button type="button" data-plugin-retry>${pluginText('retry')}</button></div>`);
  }
}

export async function showPluginDetails(item) {
  const versions = item.versions.map(({ version, compatible, minDashVersion }) => compatible ? version
    : `${version} (${minDashVersion ? pluginText('requiresDash', { version: minDashVersion }) : pluginText('incompatible')})`);
  const fields = [
    ['identifier', `<bdi>${escapeHtml(item.id)}</bdi>`], ['category', escapeHtml(pluginText(`kind.${item.category}`))],
    ['status', escapeHtml(pluginText(pluginStatus(item)))], ['version', escapeHtml(pluginVersion(item) || '—')],
    ['author', escapeHtml(item.author || '—')],
    ...(versions.length ? [['versions', escapeHtml(versions.join(', '))]] : []),
  ];
  await dialog({
    titleText: item.name,
    html: `${adminKeyValues(fields.map(([label, value]) => [pluginText(label), value]))}
      ${item.description ? `<p class="plugin-full-description">${escapeHtml(item.description)}</p>` : ''}`,
    confirmButtonText: t('common.done'),
  });
}

function setPluginProcessing(pending) {
  pluginView.pending = pending;
  const page = root.querySelector('.main');
  const status = page?.querySelector('[data-plugin-processing]');
  if (!status) return;
  status.hidden = !pending;
  for (const control of page.querySelectorAll('[data-plugin-action], [data-plugin-upload]')) {
    control.disabled = pending || control.hasAttribute('data-plugin-locked');
  }
}

/** 操作完成後把焦點留在同一列；上傳後移到新套件並短暫標示。 */
function focusPluginRow(id, highlight = false) {
  const row = id && root.querySelector(`[data-plugin-row="${CSS.escape(id)}"]`);
  const target = row?.querySelector('.table-actions > button:not(:disabled), .admin-more summary') || root.querySelector('[data-plugin-upload]');
  target?.focus({ preventScroll: !highlight });
  if (row && highlight) {
    row.dataset.pluginHighlight = '';
    setTimeout(() => delete row.dataset.pluginHighlight, 2400);
  }
}

export async function updatePlugin(request, control, reload = false) {
  if (pluginView.pending) return;
  setPluginProcessing(true);
  try {
    const result = await api('/api/admin/plugins', { method: 'POST', ...request });
    if (reload) {
      const url = new URL(location.href);
      url.searchParams.delete('theme');
      location.replace(url.href);
      return;
    }
    const imported = result.imported;
    if (imported && location.pathname === '/admin/settings/plugins') {
      adminListPreferences.delete('plugins');
      history.replaceState(null, '', pluginCategoryUrl(imported.category));
    }
    await refreshBootstrap();
    setPluginProcessing(false);
    await render();
    focusPluginRow(imported?.id || control.dataset.pluginId, Boolean(imported));
    const name = result.items?.find(item => item.id === imported?.id)?.name || imported?.id;
    notify(imported ? pluginText('uploadedNamed', { name, version: imported.version }) : pluginText('saved'));
  } catch (error) {
    if (error.message !== 'AUTH_REQUIRED') notify(pluginError(error), 'error');
  } finally {
    setPluginProcessing(false);
  }
}
