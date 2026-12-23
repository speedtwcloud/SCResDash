// Admin dialogs: user servers, suspensions, bans and redeem code editing.

import { icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { waitForSwal, dialog, confirmDialog, notify } from './dialogs.js';
import { refreshBootstrap, api } from './api.js';
import { number, formatMib } from './format.js';
import { adminTable } from './admin-common.js';
import { adminDataDialog } from './admin-servers.js';
import { render } from './router.js';

export function rowPayload(row) {
  return Object.fromEntries(Array.from(row.querySelectorAll('input, select, textarea')).map((input) => [input.name, input.value]));
}

export async function postAndRefresh(path, body, successMessage, control, onSuccess) {
  if (control) control.disabled = true;
  try {
    await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
    onSuccess?.();
    notify(successMessage);
    await refreshBootstrap();
    await render();
  } catch (error) {
    if (error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
  } finally {
    if (control) control.disabled = false;
  }
}

function swalInput(label, name, value = '', type = 'number', attrs = '') {
  return `<label>${escapeHtml(label)}<input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value ?? '')}" ${attrs} /></label>`;
}

export async function showAdminUserServers(identity) {
  const title = t('admin.users.servers');
  await adminDataDialog(title, () => api(`/api/admin/users/${encodeURIComponent(identity)}`), ({ user, servers }) => `
    <p class="admin-surface-meta">${escapeHtml(t('admin.users.serversTitle', { name: user.discord_name }))} · ${escapeHtml(t('admin.users.serverCount', { count: number(servers.length) }))}</p>
    ${adminTable(title, ['admin.servers.columns.name', 'resources.cpu', 'resources.ram', 'resources.disk'], servers, server => [
      `<div class="server-name-cell"><span class="table-server-icon">${icon('server')}</span><div><strong>${escapeHtml(server.name)}</strong>
        <small>${escapeHtml(server.identifier || server.uuid || '-')}</small></div></div>`,
      `${number(server.cpu)}%`, formatMib(server.ram), formatMib(server.disk),
    ], { empty: t('admin.users.noServers'), numeric: [1, 2, 3] })}`);
}

export async function adminFormDialog({ title, html, formId, action, submit, size = 'form', icon: symbol, setup }) {
  const swal = await waitForSwal();
  if (!swal) {
    notify(t('status.error'), 'error');
    return { isConfirmed: false };
  }
  return dialog({
    titleText: title,
    html,
    icon: symbol,
    customClass: { popup: `speedcloud-modal admin-modal-${size}` },
    showCancelButton: true,
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !swal?.isLoading(),
    allowEscapeKey: () => !swal?.isLoading(),
    confirmButtonText: action,
    didOpen: popup => {
      const form = popup.querySelector('form');
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (!swal.isLoading()) swal.clickConfirm();
      });
      setup?.(form, popup);
    },
    preConfirm: async () => {
      const form = document.getElementById(formId);
      if (!form?.reportValidity()) return false;
      const close = swal.getCloseButton();
      if (close) close.disabled = true;
      try {
        return await submit(new FormData(form));
      } catch (error) {
        if (error.message !== 'AUTH_REQUIRED') swal.showValidationMessage(escapeHtml(error.message));
        return false;
      } finally {
        if (close) close.disabled = false;
      }
    },
  });
}

export async function showAdminBanDialog(identity, isBanned) {
  const data = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  if (isBanned) {
    const confirmed = await confirmDialog(t('admin.users.unbanConfirmTitle'), t('admin.users.unbanConfirmBody', { name: data.user.discord_name }), t('admin.users.unban'));
    if (!confirmed.isConfirmed) return;
    await api(`/api/admin/users/${encodeURIComponent(identity)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ ban: false }),
    });
    notify(t('admin.users.unbanned'));
    render();
    return;
  }

  const result = await adminFormDialog({
    icon: 'warning',
    title: t('admin.users.banTitle', { name: data.user.discord_name }),
    formId: 'admin-ban-form',
    action: t('admin.users.ban'),
    html: `
      <form id="admin-ban-form" class="swal-form-grid single">
        ${swalInput(t('admin.users.banReason'), 'ban_reason', '', 'text', `placeholder="${t('admin.users.banReasonPlaceholder')}" required`)}
        <label>${t('admin.users.banDuration')}<select data-ban-duration>
          <option value="until">${t('admin.users.banUntil')}</option>
          <option value="permanent">${t('admin.users.banPermanent')}</option>
        </select></label>
        ${swalInput(t('admin.users.banExpiry'), 'ban_expiry', '', 'datetime-local', 'required')}
      </form>
    `,
    setup: form => {
      const duration = form.querySelector('[data-ban-duration]');
      const expiry = form.elements.ban_expiry;
      duration.addEventListener('change', () => {
        const permanent = duration.value === 'permanent';
        expiry.disabled = permanent;
        expiry.closest('label').hidden = permanent;
      });
    },
    submit: form => api(`/api/admin/users/${encodeURIComponent(identity)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ ban: true, ...Object.fromEntries(form) }),
    }),
  });
  if (!result.isConfirmed) return;
  notify(t('admin.users.banned'));
  render();
}

export async function showAdminServerSuspendDialog(serverId, serverName) {
  const result = await adminFormDialog({
    icon: 'warning',
    title: t('admin.servers.suspend.title', { name: serverName || `#${serverId}` }),
    formId: 'admin-server-suspend-form',
    action: t('admin.servers.actions.suspend'),
    html: `
      <form id="admin-server-suspend-form" class="swal-form-grid single">
        ${swalInput(t('admin.servers.suspend.reason'), 'suspend_reason', '', 'text', `placeholder="${t('admin.servers.suspend.reasonPlaceholder')}" required`)}
        ${swalInput(t('admin.servers.suspend.expiry'), 'suspend_expiry', '', 'datetime-local')}
        <p class="muted">${t('admin.servers.suspend.permanentHint')}</p>
      </form>
    `,
    submit: form => api(`/api/admin/servers/${encodeURIComponent(serverId)}/suspend`, {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form)),
    }),
  });
  if (!result.isConfirmed) return;
  notify(t('admin.servers.suspended'));
  render();
}


/** 把儲存的 ISO 時間轉成 datetime-local 欄位使用的本地時間。 */
function localDateTimeValue(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = part => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const codeResourceRewards = [
  ['prize_cpu', () => `${t('resources.cpu')} (%)`], ['prize_ram', () => `${t('resources.ram')} (MB)`],
  ['prize_disk', () => `${t('resources.disk')} (MB)`], ['prize_databases', () => t('resources.databases')],
  ['prize_backup', () => t('resources.backup')], ['prize_port', () => t('resources.port')], ['prize_server', () => t('resources.server')],
];

/** 建立或編輯兌換碼。編輯時帶入原本設定，兌換碼本身不能改。 */
export async function showAdminCodeDialog(code = null) {
  const editing = Boolean(code);
  const reusable = code?.type === 'reusable';
  const resources = codeResourceRewards.filter(([name]) => Number(code?.[name]) > 0).length;
  const codeField = editing
    ? `<label class="full">${t('admin.codes.code')}
        <input name="code" value="${escapeHtml(code.code)}" disabled />
        <small>${t('admin.codes.codeFixed')}</small>
      </label>`
    : `<label class="full">${t('admin.codes.code')}
        <span class="inline-input">
          <input name="code" placeholder="${escapeHtml(t('admin.codes.codePlaceholder'))}" />
          <button type="button" data-random-code>${t('admin.codes.random')}</button>
        </span>
      </label>`;
  const result = await adminFormDialog({
    title: t(editing ? 'admin.codes.editTitle' : 'admin.codes.createTitle'),
    action: t(editing ? 'common.save' : 'admin.codes.create'), formId: 'admin-code-form', size: 'wide-form',
    html: `<form id="admin-code-form" class="admin-dialog-form">
      <fieldset class="admin-dialog-section"><legend>${t('admin.users.basic')}</legend>
        <div class="form-grid">
          ${codeField}
          <label>${t('admin.codes.type')}
            <select name="type">
              <option value="single" ${reusable ? '' : 'selected'}>${t('admin.codes.typeSingle')}</option>
              <option value="reusable" ${reusable ? 'selected' : ''}>${t('admin.codes.typeReusable')}</option>
            </select>
          </label>
          <label data-code-usage ${reusable ? '' : 'hidden'}>${t('admin.codes.maxUses')}
            <input name="max_uses" type="number" min="0" step="1" value="${escapeHtml(reusable ? code.max_uses : 1)}" ${reusable ? '' : 'disabled'} required />
            <small>${t('admin.codes.maxUsesHelp')}${editing ? ` ${escapeHtml(t('admin.codes.usedSoFar', { count: number(code.used_count) }))}` : ''}</small>
          </label>
        </div>
      </fieldset>
      <fieldset class="admin-dialog-section"><legend>${t('admin.codes.reward')}</legend>
        <div class="form-grid">
          ${swalInput(t('common.coin'), 'prize_coin', code?.prize_coin ?? 0)}
          <details class="admin-code-rewards full" ${resources ? 'open' : ''}><summary>${t('admin.codes.addResources')}<span data-code-resource-count>${resources ? ` (${number(resources)})` : ''}</span></summary>
            <div class="form-grid">
              ${codeResourceRewards.map(([name, label]) => swalInput(label(), name, code?.[name] ?? 0)).join('')}
            </div>
          </details>
        </div>
      </fieldset>
      <fieldset class="admin-dialog-section"><legend>${t('admin.codes.period')}</legend>
        <div class="form-grid">
          ${swalInput(t('admin.codes.startTime'), 'valid_from', localDateTimeValue(code?.valid_from), 'datetime-local')}
          ${swalInput(t('admin.codes.endTime'), 'valid_until', localDateTimeValue(code?.valid_until), 'datetime-local')}
        </div>
        <small>${t('admin.codes.periodHelp')}</small>
      </fieldset>
    </form>`,
    setup: form => {
      const type = form.elements.type;
      const uses = form.elements.max_uses;
      type.addEventListener('change', () => {
        uses.disabled = type.value !== 'reusable';
        uses.closest('[data-code-usage]').hidden = uses.disabled;
      });
      const rewards = form.querySelector('.admin-code-rewards');
      const count = rewards.querySelector('[data-code-resource-count]');
      rewards.addEventListener('invalid', () => { rewards.open = true; }, true);
      rewards.addEventListener('input', () => {
        const filled = [...rewards.querySelectorAll('input')].filter(field => Number(field.value) > 0).length;
        count.textContent = filled ? ` (${number(filled)})` : '';
      });
    },
    submit: form => api(editing ? `/api/admin/codes/${encodeURIComponent(code.code)}/update` : '/api/admin/codes',
      { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) }),
  });
  if (!result.isConfirmed) return;
  notify(t(editing ? 'admin.codes.updated' : 'admin.codes.created'));
  await render();
}
