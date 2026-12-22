// Admin user list, user editing and unsaved-change protection for admin forms.

import { root, state, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { localizedStatusInfo } from './messages.js';
import { confirmDialog, notify } from './dialogs.js';
import { api } from './api.js';
import { formatDate, number, avatar } from './format.js';
import {
  adminBreadcrumb, adminHead, adminBack, statusBadge, adminTable, adminTableDetails, adminListView,
  adminListQuery, adminCollection, adminKeyValues, adminPanel,
} from './admin-common.js';
import { scheduleImagePreview } from './admin-settings.js';
import { dashboardSettingsSaving } from './events.js';
import { loginRulesForm, loginRulesEdits } from './admin-login-rules.js';

// A check this site does not require is stored as passed, so it says "not required" instead.
// A failed one was really checked and keeps saying so.
const guildLabel = (joined, requirements) => t(!joined ? 'admin.users.notJoined' : requirements.in_dc_server ? 'admin.users.joined' : 'admin.users.notRequired');
const termsLabel = (agreed, requirements) => t(!agreed ? 'admin.users.notAgreed' : requirements.agree_terms ? 'admin.users.agreed' : 'admin.users.notRequired');

export async function adminUsersPage() {
  const load = async (view) => {
    const data = await api(`/api/admin/users?${adminListQuery(view)}`);
    return { items: data.users, total: data.total, page: data.page, requirements: data.requirements };
  };
  const view = adminListView('users');
  const first = await load(view);
  view.page = first.page;
  const { requirements } = first;
  const filters = [
    ['status', t('admin.users.status'), ['normal', 'incomplete', 'banned'].map(key => [key, localizedStatusInfo({ key }, key).label])],
    ['role', t('admin.ui.role'), [['yes', t('admin.users.admin')], ['no', t('admin.ui.member')]]],
    ['guild', t('admin.users.guild'), [['yes', guildLabel(true, requirements)], ['no', guildLabel(false, requirements)]]],
    ['terms', t('admin.users.agreeTerms'), [['yes', termsLabel(true, requirements)], ['no', termsLabel(false, requirements)]]],
  ];
  const table = (rows) => adminTable(t('admin.users.title'),
    ['admin.users.name', 'admin.users.access', 'admin.users.status', 'admin.users.coin', 'admin.users.registeredAt', 'admin.users.actions'],
    rows, user => adminUserCells(user, requirements), { actions: true, kind: 'users', numeric: [3] });
  return `
    ${adminHead(t('admin.users.title'), t('admin.users.subtitle'), adminBack())}
    <section class="admin-table-panel">
      ${adminCollection('users', first.items, table, {
        remote: load, total: first.total, searchable: true, filters,
        extraFilters: ['role', 'guild', 'terms'],
        orders: [['name', t('admin.plugins.sort.name')], ['coins', t('admin.ui.coinOrder')]],
      })}
    </section>`;
}

function adminUserCells(user, requirements) {
  const url = `/admin/users/${encodeURIComponent(user.admin_identity)}`;
  return [
    `<div class="admin-identity">${avatar(user)}<div>
      <strong>${escapeHtml(user.discord_name)}</strong>
      <small class="table-note">${escapeHtml(user.email || '-')}</small>
      <small class="table-note"><bdi>${escapeHtml(user.discord_id)}</bdi> · ${t('admin.users.panelId')} <bdi>${escapeHtml(user.panel_id || '-')}</bdi></small>
      <small class="table-note admin-tablet-date">${formatDate(user.created_at)}</small>
    </div></div>`,
    adminTableDetails([
      ['admin.ui.role', user.admin ? t('admin.users.admin') : t('admin.ui.member')],
      ['admin.users.guild', guildLabel(user.in_dc_server, requirements)],
      ['admin.users.agreeTerms', termsLabel(user.agree_terms, requirements)],
    ]),
    statusBadge(user.status),
    number(user.coin),
    formatDate(user.created_at),
    `<a class="button" href="${url}" data-nav="${url}" title="${escapeHtml(t('admin.users.editTitle'))}" aria-label="${escapeHtml(t('admin.users.editAria', { name: user.discord_name }))}">${icon('pencil')} ${t('admin.users.edit')}</a>`,
  ];
}

const adminResources = [
  ['coin', 'common.coin', '', 'coin'],
  ['max_server', 'resources.serverCount', '', 'server', 'server_count'],
  ['cpu', 'resources.cpu', '%', 'cpu', 'cpu'],
  ['ram', 'resources.ram', 'MiB', 'ram', 'ram'],
  ['disk', 'resources.disk', 'MiB', 'disk', 'disk'],
  ['additional_port', 'resources.port', '', 'port', 'additional_port'],
  ['backup', 'resources.backup', '', 'backup', 'backup'],
  ['databases', 'resources.databases', '', 'database', 'databases'],
];

function adminUserResourcesForm(user, { total, used }) {
  return `<form id="admin-user-resources-form" data-identity="${escapeHtml(user.admin_identity)}" data-path="${escapeHtml(location.pathname + location.search)}">
    <p class="admin-form-note muted">${t('admin.users.quotaHelp')}</p>
    <div class="form-grid admin-resource-fields">
      ${adminResources.map(([name, label, unit, symbol, usedKey]) => {
        const allocated = usedKey ? used[usedKey] : 0;
        const help = usedKey ? t('admin.users.allocated', { value: [number(allocated), unit].filter(Boolean).join(' ') }) : t('admin.users.balance');
        return `<label>
          <span class="admin-resource-label">${icon(symbol)} ${escapeHtml(t(label))} ${unit ? `<small>${unit}</small>` : ''}</span>
          <input name="${name}" type="number" value="${escapeHtml(total[name])}" min="${Math.min(total[name], allocated)}" data-minimum="${allocated}" max="${Number.MAX_SAFE_INTEGER}" step="1" aria-describedby="admin-resource-${name}" required />
          <small id="admin-resource-${name}">${escapeHtml(help)}</small>
        </label>`;
      }).join('')}
    </div>
    <p class="admin-form-error" role="alert" data-admin-edit-error hidden></p>
    <footer class="admin-form-actions">
      <span class="muted" role="status" data-admin-edit-status></span>
      <button type="reset" class="ghost" disabled>${t('admin.users.discard')}</button>
      <button type="submit" class="primary" disabled>${t('admin.users.saveChanges')}</button>
    </footer>
  </form>`;
}

export async function adminUserEditPage(path) {
  const identity = decodeURIComponent(path.slice('/admin/users/'.length));
  const { user, resources, servers, requirements } = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  const own = String(user.discord_id) === String(state.bootstrap.user.discord_id);
  const status = localizedStatusInfo(user.status, user.status?.key);
  const basic = adminKeyValues([
    [t('admin.users.email'), escapeHtml(user.email || '-')],
    [t('admin.users.panelId'), escapeHtml(user.panel_id || '-')],
    [t('admin.users.language'), escapeHtml(user.language || '-')],
    [t('admin.ui.role'), escapeHtml(user.admin ? t('admin.users.admin') : t('admin.ui.member'))],
    [t('admin.users.guild'), escapeHtml(guildLabel(user.in_dc_server, requirements))],
    [t('admin.users.agreeTerms'), escapeHtml(termsLabel(user.agree_terms, requirements))],
    ...(status.detailHtml ? [[t('admin.users.status'), status.detailHtml]] : []),
    [t('admin.users.registeredAt'), formatDate(user.created_at)],
  ]);
  return `
    <header class="page-head admin-user-detail-head">
      <div>
        <div class="page-context">${adminBreadcrumb(path)}</div>
        <div class="admin-detail-title">${avatar(user)}<div>
          <h1 class="page-title">${t('admin.users.editTitle')}</h1>
          <p class="page-subtitle admin-user-byline"><strong>${escapeHtml(user.discord_name)}</strong><bdi>${escapeHtml(user.discord_id)}</bdi>${statusBadge(user.status)}</p>
        </div></div>
      </div>
      ${adminBack('/admin/users')}
    </header>
    <div class="admin-detail-grid admin-user-detail-grid">
      ${adminPanel(t('admin.users.resources'), adminUserResourcesForm(user, resources), 'cpu')}
      <details class="admin-section panel admin-user-account-details">
        <summary class="admin-section-title">${icon('user')} ${t('admin.users.accountDetails')}</summary>
        ${basic}
      </details>
    </div>
    ${adminPanel(t('admin.users.servers'), `<div class="admin-block-actions">
      <span class="muted">${escapeHtml(servers.length ? t('admin.users.serverCount', { count: number(servers.length) }) : t('admin.users.noServers'))}</span>
      ${servers.length ? `<button type="button" data-admin-user-servers="${escapeHtml(user.admin_identity)}">${icon('server')} ${t('admin.users.viewServers')}</button>` : ''}
    </div>`, 'server')}
    <section class="admin-section panel admin-danger-zone">
      <h2 class="admin-section-title">${icon('ban')}${t('admin.users.dangerZone')}</h2>
      <div class="admin-block-actions">
        <p class="muted">${t(own ? 'admin.users.selfProtection' : 'admin.users.dangerHelp')}</p>
        ${own ? '' : `<div class="admin-actions inline">
          <button type="button" data-admin-user-ban="${escapeHtml(user.admin_identity)}" data-banned="${user.status.key === 'banned' ? '1' : '0'}">
            ${user.status.key === 'banned' ? `${icon('play')} ${t('admin.users.unban')}` : `${icon('ban')} ${t('admin.users.ban')}`}
          </button>
          <button class="danger" type="button" data-admin-user-delete="${escapeHtml(user.admin_identity)}" data-user-name="${escapeHtml(user.discord_name)}" data-user-discord-id="${escapeHtml(user.discord_id)}">${icon('trash')} ${t('admin.users.delete')}</button>
        </div>`}
      </div>
    </section>`;
}

function adminResourceEdits(form) {
  return Object.fromEntries([...form.querySelectorAll('input[name]')].filter(field => field.valueAsNumber !== Number(field.defaultValue))
    .map(field => [field.name, field.value]));
}

export function syncAdminResourceForm(form) {
  const edits = adminResourceEdits(form);
  const changed = Object.keys(edits).length > 0;
  for (const field of form.querySelectorAll('input[data-minimum]')) {
    field.min = Object.hasOwn(edits, field.name) ? field.dataset.minimum : Math.min(Number(field.defaultValue), Number(field.dataset.minimum));
  }
  const pending = form.dataset.saving === 'true';
  form.querySelector('[type="submit"]').disabled = pending || !changed || ![...form.elements].every(field => field.validity.valid);
  form.querySelector('[type="reset"]').disabled = pending || !changed;
  const status = form.querySelector('[data-admin-edit-status]');
  const message = pending ? t('admin.ui.saving') : changed ? t('admin.users.unsaved') : '';
  if (status.textContent !== message) status.textContent = message;
}

export function adminEditForm() { return root.querySelector('#admin-user-resources-form'); }

export function currentAdminEditForm() {
  return adminEditForm() || root.querySelector('#admin-dashboard-settings-form') || loginRulesForm();
}

export function adminFormEdits(form) {
  if (form.id === 'admin-user-resources-form') return adminResourceEdits(form);
  if (form.id === 'admin-login-rules-form') return loginRulesEdits(form);
  return Object.fromEntries([...form.querySelectorAll('input[name]')]
    .filter(field => field.value !== field.defaultValue).map(field => [field.name, field.value]));
}

export function syncAdminDashboardForm(form) {
  const fields = Object.keys(adminFormEdits(form)).map(name => form.elements.namedItem(name));
  const pending = dashboardSettingsSaving;
  for (const field of form.querySelectorAll('[data-image-field]')) scheduleImagePreview(field);
  const actions = form.querySelector('.admin-settings-save');
  actions.hidden = !pending && !fields.length;
  for (const field of form.querySelectorAll('input, .admin-settings-save button')) field.disabled = pending;
  const feedback = form.querySelector('[data-admin-dashboard-save-status]');
  const message = pending ? t('admin.ui.saving') : fields.length ? t('admin.dashboardSettings.saveScope') : '';
  if (feedback.textContent !== message) feedback.textContent = message;
  for (const tab of form.querySelectorAll('[role="tab"]')) {
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    const dirty = fields.some(field => panel.contains(field));
    tab.dataset.dirty = String(dirty);
    if (dirty) tab.setAttribute('aria-label', t('admin.dashboardSettings.dirtyTab', { tab: tab.textContent.trim() }));
    else tab.removeAttribute('aria-label');
  }
  if (form.contains(document.activeElement)) revealDashboardField(document.activeElement);
}

export function revealDashboardField(field) {
  if (!field.matches('input')) return;
  const actions = field.form?.querySelector('.admin-settings-save:not([hidden])');
  if (actions && field.getBoundingClientRect().bottom > actions.getBoundingClientRect().top) {
    field.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
}

export async function confirmAdminEdits(form = currentAdminEditForm()) {
  if (!form || !Object.keys(adminFormEdits(form)).length) return true;
  if (form.dataset.saving === 'true' || dashboardSettingsSaving) return false;
  return (await confirmDialog(t('admin.users.unsaved'), t('admin.users.leaveConfirm'), t('admin.dashboardSettings.discard'))).isConfirmed;
}

export async function saveAdminResources(form) {
  if (form.dataset.saving === 'true' || !form.reportValidity()) return;
  const changes = adminResourceEdits(form);
  if (!Object.keys(changes).length) return;
  const errorBox = form.querySelector('[data-admin-edit-error]');
  errorBox.hidden = true;
  form.dataset.saving = 'true';
  syncAdminResourceForm(form);
  const fields = [...form.querySelectorAll('input[name]')];
  fields.forEach(field => { field.readOnly = true; });
  try {
    const data = await api(`/api/admin/users/${encodeURIComponent(form.dataset.identity)}/resources`, {
      method: 'POST', body: JSON.stringify(changes),
    });
    if (form.isConnected) {
      form.outerHTML = adminUserResourcesForm(data.user, data.resources);
      adminEditForm().querySelector('[data-admin-edit-status]').textContent = t('admin.users.resourceUpdated');
    }
    notify(t('admin.users.resourceUpdated'));
  } catch (error) {
    if (error.message !== 'AUTH_REQUIRED') {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    }
  } finally {
    delete form.dataset.saving;
    fields.forEach(field => { field.readOnly = false; });
    syncAdminResourceForm(form);
  }
}
