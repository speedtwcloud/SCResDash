// @ts-check
// Admin server list, orphan servers and the admin log filters.

import { icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { localizeApiMessage, localizedStatusInfo } from './messages.js';
import { dialog } from './dialogs.js';
import { api } from './api.js';
import { number } from './format.js';
import { feedbackKind, adminFeedback, loadingState } from './shell.js';
import { currentFilters, filterValue, logTypeSelect } from './member.js';
import {
  adminHead, adminPageActions, adminStatus, statusBadge, adminTable, adminIconAction, adminIconLink,
  adminCollection,
} from './admin-common.js';

/** 節點與 Egg 的啟用／停用鍵：目前啟用時顯示暫停，停用時顯示播放。 */
export function adminActiveToggle(active, name, attribute) {
  return adminIconAction(active ? 'pause' : 'play', t(active ? 'common.disable' : 'common.enable'), name, `${attribute} data-active="${active ? '1' : '0'}"`);
}

function adminFilterInput(key, name, type = 'text') {
  const label = t(key);
  return `<label>${escapeHtml(label)}<input name="${name}" type="${type}" value="${filterValue(currentFilters(), name)}" /></label>`;
}

function adminServerFilterForm() {
  const selected = currentFilters().status || '';
  const options = [
    ['', 'admin.servers.filters.allStatus'], ['running', 'status.normal'], ['installing', 'status.installing'],
    ['install_failed', 'status.installFailed'],
    ['suspended', 'status.suspended'], ['pending_claim', 'status.pendingClaim'], ['panel_missing', 'status.panelMissing'],
  ];
  return `<form id="admin-server-filter-form" class="plugin-toolbar admin-filter-form">
    ${adminFilterInput('admin.servers.filters.keyword', 'q')}
    ${adminFilterInput('admin.servers.filters.owner', 'owner')}
    ${adminFilterInput('admin.servers.filters.node', 'node')}
    <label>${t('admin.servers.filters.status')}<select name="status">
      ${options.map(([value, label]) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${t(label)}</option>`).join('')}
    </select></label>
    <div class="admin-filter-actions">
      <button class="primary" type="submit">${t('admin.servers.filters.apply')}</button>
      <button type="button" data-admin-server-filter-clear>${t('admin.servers.filters.clear')}</button>
    </div>
  </form>`;
}

export function adminLogFilterForm() {
  const filters = currentFilters();
  return `<form id="log-filter-form" class="plugin-toolbar admin-filter-form">
    ${adminFilterInput('admin.logs.keyword', 'q')}
    ${adminFilterInput('admin.logs.actor', 'user')}
    <label>${t('admin.logs.type')}${logTypeSelect(filters.type || '', { admin: true })}</label>
    <div class="admin-filter-actions">
      <button class="primary" type="submit">${t('admin.logs.filter')}</button>
      <button type="button" data-log-filter-clear>${t('admin.logs.clear')}</button>
    </div>
    <details class="admin-filter-advanced" ${filters.from || filters.until ? 'open' : ''}>
      <summary>${t('admin.ui.advanced')}${icon('chevron')}</summary>
      <div class="form-grid">${adminFilterInput('admin.logs.from', 'from', 'datetime-local')}${adminFilterInput('admin.logs.until', 'until', 'datetime-local')}</div>
    </details>
  </form>`;
}

function adminServerStatusBlock(server) {
  const status = localizedStatusInfo(server.status || {}, server.status?.status || 'normal');
  return `<div class="server-status-stack">${statusBadge(server.status)}${status.detailHtml}</div>`;
}

function adminServerActions(server) {
  const suspended = server.status?.status === 'suspended' || Number(server.suspended) === 1;
  const disabled = server.status?.status === 'pending_claim';
  const changeStatus = t(suspended ? 'admin.servers.actions.unsuspend' : 'admin.servers.actions.suspend');
  return `
    <div class="table-actions">
      ${
        server.admin_url
          ? adminIconLink('external', t('admin.servers.actions.openPanel'), server.name, server.admin_url)
          : adminIconAction('external', t('admin.servers.actions.noPanelId'), '', 'disabled')
      }
      ${adminIconAction(suspended ? 'play' : 'pause', changeStatus, server.name,
        `data-admin-server-action="${suspended ? 'unsuspend' : 'suspend'}" data-admin-server-id="${server.id}" data-admin-server-name="${escapeHtml(server.name)}" ${disabled ? 'disabled' : ''}`)}
      ${adminIconAction('trash', t('admin.servers.actions.delete'), server.name, `data-admin-server-action="delete" data-admin-server-id="${server.id}"`, { danger: true })}
    </div>
  `;
}

function adminServerCells(server) {
  const ownerUrl = `/admin/users/${encodeURIComponent(server.owner_identity)}`;
  return [
    `<div class="server-name-cell">
      <span class="table-server-icon">${icon('server')}</span>
      <div><strong>${escapeHtml(server.name)}</strong><small>${escapeHtml(server.identifier || server.uuid || '-')} · #${escapeHtml(server.ptero_server_id || '-')}</small></div>
    </div>`,
    `<a class="log-actor" href="${ownerUrl}" data-nav="${ownerUrl}">${escapeHtml(server.owner_name || '-')}</a>
      <small class="table-note">${escapeHtml(server.owner_email || server.owner_discord_id || '-')}</small>`,
    `${escapeHtml(server.node_name || '-')}<small class="table-note">${escapeHtml(t('common.nodeId', { id: server.node_id || '-' }))}</small>`,
    adminServerStatusBlock(server),
    adminServerActions(server),
  ];
}


export async function adminServersPage() {
  const data = await api(`/api/admin/servers${location.search}`);
  const orphans = `<button class="primary" type="button" data-admin-orphan-servers>${icon('link')} ${t('admin.servers.orphans.button')}</button>`;
  const table = rows => adminTable(t('admin.servers.title'),
    ['admin.servers.columns.name', 'admin.servers.columns.owner', 'admin.servers.columns.node', 'admin.servers.columns.status', 'admin.servers.columns.actions'],
    rows, adminServerCells, { actions: true, kind: 'servers' });
  return `
    ${adminHead(t('admin.servers.title'), t('admin.servers.subtitle'), adminPageActions('/admin', orphans))}
    ${data.panelError ? `<div class="admin-table-panel admin-table-note" role="alert">${t('admin.servers.panelError', { message: escapeHtml(localizeApiMessage(data.panelError)) })}</div>` : ''}
    <section class="admin-table-panel">
      ${adminCollection('servers', data.servers, table, { toolbar: adminServerFilterForm(), empty: t('admin.servers.empty') })}
    </section>`;
}

export async function adminDataDialog(title, load, content, description = '', errorLabel = '') {
  await dialog({
    titleText: title,
    html: `${description ? `<p class="admin-form-note muted">${escapeHtml(description)}</p>` : ''}<div data-admin-dialog-content aria-busy="true">${loadingState('admin', { className: 'loading-compact' })}</div>`,
    confirmButtonText: t('common.done'),
    customClass: { popup: 'speedcloud-modal admin-modal-data' },
    didOpen: async popup => {
      const host = popup.querySelector('[data-admin-dialog-content]');
      try {
        const result = await load();
        if (host.isConnected) host.innerHTML = content(result);
      } catch (error) {
        const message = errorLabel ? t(errorLabel, { message: error.message }) : error.message;
        if (host.isConnected) host.innerHTML = adminFeedback(feedbackKind(error), message);
      } finally {
        host.removeAttribute('aria-busy');
      }
    },
  });
}

export async function showAdminOrphanServers() {
  const title = t('admin.servers.orphans.title');
  await adminDataDialog(title, () => api('/api/admin/servers/orphans'), ({ orphans, pterodactylConfigured }) => {
    if (!pterodactylConfigured) {
      return `<div class="admin-orphan-state"><p>${t('admin.servers.orphans.notConfigured')}</p>
        <a class="button" href="/admin/settings/panel" data-admin-orphan-settings>${t('admin.pterodactyl.title')}</a></div>`;
    }
    if (!orphans.length) return adminFeedback('empty', t('admin.servers.orphans.empty'));
    return `<p class="admin-surface-meta">${escapeHtml(t('admin.ui.resultCount', { count: number(orphans.length) }))}</p>
    ${adminTable(title, ['admin.servers.columns.name', 'admin.servers.columns.owner', 'admin.servers.columns.node', 'admin.servers.columns.actions'], orphans, server => [
      `${server.admin_url ? `<a href="${escapeHtml(server.admin_url)}" target="_blank" rel="noopener">${escapeHtml(server.name)}</a>` : `<strong>${escapeHtml(server.name)}</strong>`}
        <small class="table-note">${escapeHtml(server.identifier || server.uuid || '-')} · #${escapeHtml(server.ptero_server_id)}</small>`,
      `${adminStatus(t(server.matched_user ? 'admin.servers.orphans.found' : 'admin.servers.orphans.notFound'), server.matched_user ? 'success' : 'warning')}
       ${server.matched_user
         ? `<strong class="table-note">${escapeHtml(server.matched_user.discord_name)}</strong><small class="table-note"><bdi>${escapeHtml(server.matched_user.discord_id)}</bdi></small>`
         : `<small class="table-note">${escapeHtml(server.owner_last_name || t('admin.servers.orphans.unsetOwner'))}</small>`}`,
      escapeHtml(server.node_name || '-'),
      `<button class="primary" type="button" data-admin-claim-server="${escapeHtml(server.ptero_server_id)}" ${server.matched_user ? '' : 'disabled'}>${icon('check')} ${t('admin.servers.actions.claim')}</button>`,
    ], { actions: true, kind: 'orphans' })}`;
  }, t('admin.ui.orphanHelp'), 'admin.servers.orphans.loadError');
}
