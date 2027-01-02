// @ts-check
// Admin console building blocks: heads, tables, row actions, searchable lists and tabs.
//
// Built with html``: text parameters are escaped. Parameters documented as markup (actions,
// cells, links, content, toolbars) are inserted as they are, so pass html`` results there.

import { icon } from './core.js';
import { html, raw } from './html.js';
import { t } from './i18n.js';
import { localizedStatusInfo } from './messages.js';
import { notify } from './dialogs.js';
import { api } from './api.js';
import { number } from './format.js';
import { pageHead, adminFeedback } from './shell.js';
import { adminUpdateNotice } from './admin-update.js';
import { pluginText } from './admin-plugins.js';
import { findPageRoute } from './router.js';
import { redraw, turnTab } from './motion.js';

/** @typedef {import('./html.js').Markup} Markup */

export async function adminPage() {
  const data = await api('/api/admin');
  return html`
      ${adminHead(t('admin.title'), t('admin.subtitle'))}
      ${raw(adminUpdateNotice(data.update))}
      <section class="admin-metrics">
        ${data.cards
          .map(
            (card) => {
              const unit = t(`admin.metrics.${card.id}.unit`);
              return html`
              <article class="admin-metric panel">
                <span>${t(`admin.metrics.${card.id}.label`)}</span>
                <strong>${number(card.value)} ${unit}</strong>
                <small>${t('admin.metrics.today', { count: number(card.today), unit })}</small>
              </article>
            `;
            }
          )}
      </section>
      <div class="admin-route-groups">
        ${adminRouteGroup('admin.ui.operations', html`
          ${adminOption('/admin/servers', t('admin.options.servers.title'), t('admin.options.servers.description'), 'server')}
          ${adminOption('/admin/users', t('admin.options.users.title'), t('admin.options.users.description'), 'user')}
          ${adminOption('/admin/codes', t('admin.options.codes.title'), t('admin.options.codes.description'), 'gift')}
        `)}
        ${adminRouteGroup('admin.ui.system', html`
          ${adminOption('/admin/settings', t('admin.options.settings.title'), t('admin.options.settings.description'), 'settings')}
          ${adminOption('/admin/logs', t('admin.options.logs.title'), t('admin.options.logs.description'), 'history')}
        `)}
      </div>
  `;
}

export function adminLockedPage() {
  return html`
    ${pageHead(t('admin.title'), t('admin.subtitle'))}
    <div class="admin-table-panel">${adminFeedback('locked', t('admin.locked'))}</div>
  `;
}

export function adminBreadcrumb(path = location.pathname) {
  if (path === '/admin') return html`${t('community.adminSpace')}`;
  const parts = [];
  for (let current = path; current !== '/admin';) {
    const [url, label] = findPageRoute(current)?.parent || ['/admin', 'community.adminSpace'];
    parts.unshift(html`<a href="${url}" data-nav="${url}">${t(label)}</a>`);
    current = url;
  }
  return html`<span class="admin-breadcrumb" role="navigation" aria-label="${t('admin.ui.breadcrumb')}">${parts.map((part, index) => index ? [html`<span aria-hidden="true">/</span>`, part] : part)}</span>`;
}

/** @param {string} title @param {string} subtitle @param {Markup} [actions] */
export function adminHead(title, subtitle, actions = '') {
  return pageHead(title, subtitle, actions, adminBreadcrumb());
}

/** @param {string} parent @param {Markup} action */
export function adminPageActions(parent, action) {
  return html`<div class="admin-actions inline">${adminBack(parent)}${raw(action)}</div>`;
}

export function adminStatus(label, tone = 'neutral', detail = '') {
  return html`<span class="admin-status" data-tone="${tone}"${detail && html` title="${detail}"`}>${label}</span>`;
}

/** @param {string} labelKey @param {Markup} links */
export function adminRouteGroup(labelKey, links) {
  const label = t(labelKey);
  return html`<nav class="admin-route-group" aria-label="${label}">
    <h2>${label}</h2>
    ${raw(links)}
  </nav>`;
}

export function adminOption(path, title, detail, iconName) {
  return html`
    <a class="admin-route-link" href="${path}" data-nav="${path}">
      ${icon(iconName)}
      <span>
        <strong>${title}</strong>
        <small>${detail}</small>
      </span>
      ${icon('arrowRight')}
    </a>
  `;
}

export function adminBack(path = '/admin') {
  return html`<button class="button ghost" type="button" data-nav="${path}">${t('common.back')}</button>`;
}

export function badge(value, goodText = t('common.enabled'), badText = t('common.disabled')) {
  return adminStatus(value ? goodText : badText, value ? 'success' : 'neutral');
}

export function statusBadge(status) {
  const info = localizedStatusInfo(status || {}, status?.key || 'normal');
  const tone = { normal: 'success', banned: 'danger', suspended: 'warning', incomplete: 'warning', installing: 'info', pendingClaim: 'warning', panelMissing: 'danger', recreateFailed: 'danger', installFailed: 'danger' };
  return adminStatus(info.label, tone[info.key], info.detailText);
}

/**
 * @template T
 * @param {string} title
 * @param {string[]} columns locale keys of the column headings
 * @param {T[]} items
 * @param {(item: T) => Markup[]} cellsFor
 * @param {{ empty?: string, actions?: boolean, rowAttributes?: (item: T) => Markup, kind?: string, numeric?: number[] }} [options]
 */
export function adminTable(title, columns, items, cellsFor, { empty = t('common.none'), actions = false, rowAttributes, kind = '', numeric = [] } = {}) {
  if (!items.length) return adminFeedback('empty', empty);
  const labels = columns.map((key) => t(key));
  const cellClass = (index) => actions && index === labels.length - 1 ? html` class="admin-table-actions"` : numeric.includes(index) ? html` class="admin-numeric"` : '';
  // Cells and row attributes are markup.
  return html`
    <table class="admin-data-table" data-kind="${kind}" role="table" aria-label="${title}">
      <thead role="rowgroup"><tr role="row">
        ${labels.map((label, index) => html`<th scope="col" role="columnheader"${cellClass(index)}>${label}</th>`)}
      </tr></thead>
      <tbody role="rowgroup">
        ${items.map((item) => html`<tr role="row" ${raw(rowAttributes?.(item) || '')}>
          ${cellsFor(item).map((cell, index) => index === 0
            ? html`<th scope="row" role="rowheader">${raw(cell)}</th>`
            : html`<td role="cell"${cellClass(index)}><span class="admin-cell-label" aria-hidden="true">${labels[index]}</span>${raw(cell)}</td>`)}
        </tr>`)}
      </tbody>
    </table>
  `;
}

/** @param {Array<[string, Markup]>} values locale keys and markup */
export function adminTableDetails(values) {
  return html`<dl class="admin-cell-details">${values.map(([label, value]) => html`<div><dt>${t(label)}</dt><dd>${raw(value)}</dd></div>`)}</dl>`;
}

/**
 * 資料列操作的圖示鍵；提示文字與無障礙名稱寫出動作及對象。
 * danger 用於刪除、撤銷等破壞性操作；hint 取代提示文字，用來說明按鈕為何不可用。
 * @param {string} iconName @param {string} label @param {string} name @param {Markup} [attributes]
 * @param {{ danger?: boolean, hint?: string }} [options]
 */
export function adminIconAction(iconName, label, name, attributes = '', { danger = false, hint = '' } = {}) {
  const accessible = name ? t('admin.ui.actionFor', { action: label, name }) : label;
  // `attributes` is markup, such as html`data-code="${code}"`.
  return html`<button type="button" class="table-icon-button${danger && ' danger'}" title="${hint || label}" aria-label="${accessible}" ${raw(attributes)}>${icon(iconName)}</button>`;
}

/**
 * 刪除仍被伺服器使用的節點或 Egg 時停用按鈕，並在提示寫出原因。
 * @param {string} label @param {string} name @param {Markup} attributes @param {number} linkedCount
 */
export function adminDeleteAction(label, name, attributes, linkedCount) {
  const linked = linkedCount > 0;
  return adminIconAction('trash', label, name, html`${raw(attributes)}${linked && ' disabled'}`,
    { danger: true, hint: linked ? t('admin.ui.resourceLinked') : '' });
}

/** 連到外部頁面的列操作，外觀與 adminIconAction 相同。 */
export function adminIconLink(iconName, label, name, href) {
  const accessible = name ? t('admin.ui.actionFor', { action: label, name }) : label;
  return html`<a class="button table-icon-button" href="${href}" target="_blank" rel="noopener noreferrer" title="${label}" aria-label="${accessible}">${icon(iconName)}</a>`;
}

/**
 * 列操作選單。傳入資料列名稱時，螢幕閱讀器會聽到是哪一列的選單。
 * @param {Markup} actions @param {string} [name]
 */
export function adminMore(actions, name = '') {
  const label = name ? t('admin.plugins.moreFor', { name }) : t('admin.plugins.more');
  return html`<details class="admin-more">
    <summary title="${label}" aria-label="${label}">${icon('more')}</summary>
    <div class="admin-more-actions">${raw(actions)}</div>
  </details>`;
}

export const adminCollections = new Map();
export const adminListPreferences = new Map();
let adminCollectionId = 0;

export function adminListView(key) {
  if (!adminListPreferences.has(key)) adminListPreferences.set(key, { query: '', filters: {}, order: '', page: 1, size: 10 });
  return adminListPreferences.get(key);
}

/** Query string for a list the server searches and pages (users, codes). */
export function adminListQuery(view) {
  const params = new URLSearchParams();
  if (view.query.trim()) params.set('q', view.query.trim());
  for (const [name, value] of Object.entries(view.filters)) if (value) params.set(name, value);
  if (view.order) params.set('order', view.order);
  params.set('page', String(view.page));
  params.set('size', String(view.size));
  return params.toString();
}

function adminSelect(label, name, options, selected) {
  return html`<label>${label} <select data-admin-filter="${name}">${options.map(([key, text]) => html`<option value="${key}" ${key === selected && 'selected'}>${text}</option>`)}</select></label>`;
}

/**
 * @typedef {[name: string, label: string, values: Array<[string, string]>, match?: (item: any, value: string) => boolean]} AdminFilter
 * @typedef {{ query: string, filters: Record<string, string>, order: string, page: number, size: number }} AdminListView
 * @typedef {{ items: any[], total: number, page: number }} AdminListPage
 */

// `remote` loads one page from the server for the current view; without it the
// collection searches, filters and pages `records` in the browser.
/**
 * @param {string} key
 * @param {any[]} records
 * @param {(rows: any[]) => Markup} table
 * @param {{ searchable?: ((item: any) => unknown[]) | boolean, filters?: AdminFilter[], orders?: Array<[string, string, (a: any, b: any) => number]>,
 *   toolbar?: Markup, limited?: boolean, empty?: string, extraFilters?: string[], remote?: ((view: AdminListView) => Promise<AdminListPage>) | null,
 *   total?: number }} [options]
 */
export function adminCollection(key, records, table, { searchable, filters = [], orders = [], toolbar = '', limited = false, empty, extraFilters = [], remote = null, total = 0 } = {}) {
  const view = adminListView(key);
  for (const [name, , values] of filters) {
    if (!values.some(([value]) => value === view.filters[name])) delete view.filters[name];
  }
  const id = String(++adminCollectionId);
  const config = { records, table, view, searchable, filters, orders, limited, empty, extraFilters, remote, total, ticket: 0 };
  adminCollections.set(id, config);
  const controls = searchable || filters.length || orders.length;
  /** @param {AdminFilter} filter */
  const filterControl = ([name, label, values]) => adminSelect(label, name, [['', t('admin.plugins.all')], ...values], view.filters[name] || '');
  const orderControl = orders.length ? adminSelect(t('admin.plugins.sort'), 'order', [['', t('admin.ui.defaultOrder')], ...orders.map(([key, label]) => [key, label])], view.order) : '';
  // `toolbar` is markup.
  return html`<div data-admin-collection="${id}">
    ${controls ? html`<div class="plugin-toolbar admin-toolbar">
      ${searchable && html`<label class="plugin-search">${icon('search')}<span class="sr-only">${t('admin.ui.search')}</span><input type="search" data-admin-query placeholder="${t('admin.ui.search')}" value="${view.query}" /></label>`}
      ${filters.filter(([name]) => !extraFilters.includes(name)).map(filterControl)}
      ${extraFilters.length ? html`<details class="admin-filter-disclosure"><summary>${t('admin.ui.moreFilters')}<span data-admin-extra-count>${adminExtraFilterCount(config)}</span>${icon('chevron')}</summary>
        <div class="admin-filter-options">${filters.filter(([name]) => extraFilters.includes(name)).map(filterControl)}${orderControl}</div>
      </details>` : orderControl}
      ${raw(toolbar)}</div>` : raw(toolbar)}
    <div data-admin-results>${adminCollectionResults(config)}</div>
  </div>`;
}

function adminExtraFilterCount({ extraFilters, view }) {
  const count = extraFilters.filter(name => view.filters[name]).length + Number(Boolean(view.order));
  return count ? ` (${number(count)})` : '';
}

function adminCollectionResults({ records, table, view, searchable, filters, orders, limited, empty, remote, total: remoteTotal }) {
  let visible;
  let total;
  let filtered;
  if (remote) {
    visible = records;
    total = remoteTotal;
    filtered = Boolean(view.query.trim() || Object.values(view.filters).some(Boolean));
  } else {
    const query = view.query.trim().toLocaleLowerCase();
    const items = records.filter((item) => (!query || typeof searchable !== 'function' || searchable(item).some((value) =>
      String(value ?? '').toLocaleLowerCase().includes(query))) && filters.every(([key, , , match]) =>
      !view.filters[key] || match(item, view.filters[key])));
    const compare = orders.find(([key]) => key === view.order)?.[2];
    if (compare) items.sort(compare);
    view.page = Math.max(1, Math.min(view.page, Math.max(1, Math.ceil(items.length / view.size))));
    visible = items.slice((view.page - 1) * view.size, view.page * view.size);
    total = items.length;
    filtered = records.length > 0;
  }
  const pages = Math.max(1, Math.ceil(total / view.size));
  const start = (view.page - 1) * view.size;
  // `table` returns markup.
  return html`${visible.length ? raw(table(visible)) : filtered ? adminFeedback('search', t('admin.ui.noResults')) : adminFeedback('empty', empty || t('common.none'))}
    <footer class="plugin-pagination">
      <span role="status" tabindex="-1" data-admin-range>${t(limited ? 'admin.ui.loadedRange' : 'admin.ui.range', {
        first: number(visible.length ? start + 1 : 0), last: number(start + visible.length), total: number(total),
      })}</span>
      <div class="plugin-page-controls">
        ${adminSelect(t('admin.plugins.pageSize'), 'size', [10, 25, 50, 100].map(size => [String(size), number(size)]), String(view.size))}
        <button class="ghost" type="button" data-admin-page="-1" ${view.page === 1 && 'disabled'}>${pluginText('previous')}</button>
        <button class="ghost" type="button" data-admin-page="1" ${view.page === pages && 'disabled'}>${pluginText('next')}</button>
      </div>
    </footer>`;
}

export function updateAdminCollection(control, update, focus = '') {
  const container = control.closest('[data-admin-collection]');
  const config = adminCollections.get(container?.dataset.adminCollection);
  if (!config) return;
  update(config.view);
  if (config.remote) {
    // Typing waits for a pause; selects and page buttons load at once.
    loadAdminCollection(container, config, focus, 'adminQuery' in control.dataset ? 300 : 0);
    return;
  }
  renderAdminCollection(container, config, focus);
}

function renderAdminCollection(container, config, focus) {
  const results = container.querySelector('[data-admin-results]');
  const shown = config.shown ?? 1;
  redraw(results, () => { results.innerHTML = adminCollectionResults(config); }, Math.sign(config.view.page - shown));
  config.shown = config.view.page;
  const extraCount = container.querySelector('[data-admin-extra-count]');
  if (extraCount) extraCount.textContent = adminExtraFilterCount(config);
  if (focus) (results.querySelector(focus + ':not(:disabled)') || results.querySelector('[data-admin-range]'))?.focus({ preventScroll: true });
}

function loadAdminCollection(container, config, focus, delay) {
  const ticket = ++config.ticket;
  clearTimeout(config.timer);
  config.timer = setTimeout(async () => {
    const results = container.querySelector('[data-admin-results]');
    results.setAttribute('aria-busy', 'true');
    try {
      const page = await config.remote(config.view);
      // A newer search or page change has already replaced this request.
      if (ticket !== config.ticket || !container.isConnected) return;
      config.records = page.items;
      config.total = page.total;
      config.view.page = page.page;
      renderAdminCollection(container, config, focus);
    } catch (error) {
      if (ticket === config.ticket && error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
    } finally {
      if (ticket === config.ticket) results.removeAttribute('aria-busy');
    }
  }, delay);
}

/** @param {string} id @param {Array<[string, string, Markup]>} entries */
export function adminTabs(id, entries) {
  const active = entries.some(([key]) => key === adminTabPreferences.get(id)) ? adminTabPreferences.get(id) : entries[0][0];
  // Each entry is [key, label, panel markup].
  return html`<div class="admin-tab-set" data-admin-tabs="${id}">
    <div class="plugin-categories" role="tablist" aria-label="${t('admin.ui.sections')}">
      ${entries.map(([key, label]) => html`<button class="admin-tab" id="${id}-tab-${key}" role="tab" aria-controls="${id}-panel-${key}" type="button" data-admin-tab="${key}" aria-selected="${String(active === key)}" ${active !== key && html`tabindex="-1"`}>${label}</button>`)}
    </div>
    ${entries.map(([key, , panel]) => html`<section id="${id}-panel-${key}" role="tabpanel" aria-labelledby="${id}-tab-${key}" data-admin-tab-panel="${key}" ${active !== key && 'hidden'}>${raw(panel)}</section>`)}
  </div>`;
}

const adminTabPreferences = new Map();

export function selectAdminTab(button, focus = false) {
  const tabs = button.closest('[data-admin-tabs]');
  const key = button.dataset.adminTab;
  adminTabPreferences.set(tabs.dataset.adminTabs, key);
  turnTab(tabs, button, () => {
    tabs.querySelectorAll('[data-admin-tab]').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab === button));
      tab.tabIndex = tab === button ? 0 : -1;
    });
    tabs.querySelectorAll('[data-admin-tab-panel]').forEach(panel => { panel.hidden = panel.dataset.adminTabPanel !== key; });
  });
  if (focus) button.focus();
}

/** @param {Array<[string, Markup]>} entries */
export function adminKeyValues(entries) {
  // Values are markup.
  return html`<dl class="info-list compact admin-key-values">${entries.map(([label, value]) =>
    html`<div><dt>${label}</dt><dd>${raw(value)}</dd></div>`)}</dl>`;
}

/** @param {string} title @param {Markup} content @param {string} [iconName] */
export function adminPanel(title, content, iconName = '') {
  return html`<section class="admin-section panel"><h2 class="admin-section-title">${iconName && icon(iconName)}${title}</h2>${raw(content)}</section>`;
}

export function adminLongText(value, title) {
  return html`<button class="admin-expand-text" type="button" data-admin-text="${value}" data-admin-text-title="${title}">${value}</button>`;
}

export function adminCopy(value, label = t('admin.ui.copy')) {
  return html`<button class="ghost table-icon-button" type="button" data-admin-copy="${value}" title="${label}" aria-label="${label}">${icon('copy')}</button>`;
}

export async function adminSettingsPage() {
  return html`
    ${adminHead(t('admin.settings.title'), t('admin.settings.subtitle'), adminBack())}
    <div class="admin-route-groups">
      ${adminRouteGroup('admin.settings.integrations', html`
        ${adminOption('/admin/settings/panel', t('admin.settings.pterodactyl.title'), t('admin.settings.pterodactyl.description'), 'server')}
        ${adminOption('/admin/settings/api', t('admin.api.title'), t('admin.api.subtitle'), 'link')}
        ${adminOption('/admin/settings/discord', t('admin.settings.discord.title'), t('admin.settings.discord.description'), 'discord')}
      `)}
      ${adminSiteSettingsGroup()}
    </div>
  `;
}

export function adminSiteSettingsGroup() {
  return adminRouteGroup('admin.settings.site', html`
    ${adminOption('/admin/settings/dashboard', t('admin.settings.dashboard.title'), t('admin.settings.dashboard.description'), 'settings')}
    ${adminOption('/admin/settings/plugins', t('admin.plugins.title'), t('admin.plugins.subtitle'), 'gift')}
    ${adminOption('/admin/settings/update', t('admin.update.title'), t('admin.update.optionDescription'), 'download')}
  `);
}
