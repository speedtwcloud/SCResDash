// SweetAlert2 dialogs, toasts and the panel account notices shown after sign-in.

import { state, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { api } from './api.js';

export function getSwal() {
  if (window.Swal && typeof window.Swal.fire === 'function') return window.Swal;
  if (window.Sweetalert2 && typeof window.Sweetalert2.fire === 'function') return window.Sweetalert2;
  if (window.SweetAlert2 && typeof window.SweetAlert2.fire === 'function') return window.SweetAlert2;
  return null;
}

function swalOptions(options) {
  return {
    buttonsStyling: false,
    reverseButtons: true,
    confirmButtonText: t('common.confirm'),
    cancelButtonText: t('common.cancel'),
    ...options,
    customClass: {
      popup: 'speedcloud-modal',
      title: 'speedcloud-title',
      htmlContainer: 'speedcloud-html',
      confirmButton: 'speedcloud-confirm',
      cancelButton: 'speedcloud-cancel',
      denyButton: 'speedcloud-deny',
      ...(options.customClass || {}),
    },
  };
}

export async function dialog(options) {
  const swal = getSwal();
  if (swal) {
    const config = swalOptions(options);
    if (/^\/admin(?:\/|$)/.test(location.pathname)) {
      config.customClass.popup += ' admin-modal';
      config.customClass.container = 'admin-modal-overlay';
      config.showCloseButton ??= true;
      config.closeButtonAriaLabel = t('admin.ui.close');
    }
    return swal.fire(config);
  }
  const text = options.text || String(options.html || '').replace(/<[^>]*>/g, ' ');
  const title = options.titleText || options.title || '';
  if (options.showCancelButton) return { isConfirmed: window.confirm(`${title}\n\n${text}`) };
  window.alert(`${title}\n\n${text}`);
  return { isConfirmed: true };
}

export async function confirmDialog(title, text, confirmButtonText = t('common.confirm'), danger = false) {
  return dialog({
    icon: 'warning',
    titleText: title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: t('common.cancel'),
    ...(danger ? { customClass: { popup: 'speedcloud-modal admin-confirm-danger' } } : {}),
  });
}

export async function showRootAdminProfileReview() {
  const userId = state.bootstrap?.user?.discord_id;
  const url = new URL(location.href);
  if (!userId || url.pathname !== '/dashboard' || url.searchParams.get('review-panel-profile') !== '1') return;

  url.searchParams.delete('review-panel-profile');
  history.replaceState(history.state, '', url);
  const { review } = await api('/api/panel/profile-review');
  if (!review || state.bootstrap?.user?.discord_id !== userId || location.pathname !== '/dashboard') return;

  // 依面板中的修改順序排列：外部 ID 須先於登入帳號更新。
  const fields = [
    review.externalId && {
      name: t('dashboard.rootAdminExternalIdName'),
      step: t('dashboard.rootAdminExternalIdStep'),
      hint: t('dashboard.rootAdminExternalIdHint'),
      value: String(review.externalId),
    },
    review.username && {
      name: t('dashboard.rootAdminUsernameName'),
      step: t('dashboard.rootAdminUsernameStep'),
      hint: review.externalId ? t('dashboard.rootAdminExternalIdFirst') : '',
      value: String(review.username),
    },
  ].filter(Boolean);
  const panelUrl = /^https?:\/\//i.test(review.panelUrl) ? review.panelUrl : '';
  const step = (title, hint, body) => `
    <li class="panel-review-step">
      <div class="panel-review-step-text"><strong>${escapeHtml(title)}</strong>${hint ? `<span>${escapeHtml(hint)}</span>` : ''}</div>
      ${body}
    </li>`;
  const copyLabel = (copied) => `${icon(copied ? 'check' : 'copy')}<span>${escapeHtml(t(copied ? 'dashboard.copied' : 'dashboard.copy'))}</span>`;
  await dialog({
    title: t('dashboard.rootAdminProfileTitle'),
    ...(getSwal() ? {
      html: `
        <p class="panel-review-lead"><span>${escapeHtml(t('dashboard.rootAdminProfileBody'))}</span> <span>${escapeHtml(t('dashboard.rootAdminProfileWhy'))}</span></p>
        <ol class="panel-review-steps">
          ${step(t('dashboard.rootAdminProfileOpenStep'), t('dashboard.rootAdminProfileOpenHint'), panelUrl
            ? `<a class="button primary panel-review-open" href="${escapeHtml(panelUrl)}" target="_blank" rel="noopener noreferrer" autofocus>${escapeHtml(t('dashboard.openPanel'))}${icon('external')}</a>`
            : '')}
          ${fields.map((field, index) => step(field.step, field.hint, `
            <div class="panel-review-value">
              <code>${escapeHtml(field.value)}</code>
              <button type="button" class="button ghost" data-panel-review-copy="${index}" aria-label="${escapeHtml(t('dashboard.copyValue', { label: field.name }))}">${copyLabel(false)}</button>
            </div>`)).join('')}
        </ol>
        <p class="panel-review-reminder">${escapeHtml(t('dashboard.rootAdminProfileReminder'))}</p>
        <p class="panel-review-status" role="status" data-panel-review-status></p>`,
      didOpen: (popup) => {
        const status = popup.querySelector('[data-panel-review-status]');
        const timers = new Map();
        popup.querySelectorAll('[data-panel-review-copy]').forEach((button) => {
          const field = fields[Number(button.dataset.panelReviewCopy)];
          button.addEventListener('click', async () => {
            clearTimeout(timers.get(button));
            try {
              await navigator.clipboard.writeText(field.value);
              button.classList.add('is-copied');
              button.innerHTML = copyLabel(true);
              status.classList.remove('is-visible');
              status.textContent = t('dashboard.valueCopied', { label: field.name });
              timers.set(button, setTimeout(() => {
                button.classList.remove('is-copied');
                button.innerHTML = copyLabel(false);
              }, 2000));
            } catch {
              const range = document.createRange();
              range.selectNodeContents(button.previousElementSibling);
              window.getSelection().removeAllRanges();
              window.getSelection().addRange(range);
              status.classList.add('is-visible');
              status.textContent = t('dashboard.valueCopyManually', { label: field.name });
            }
          });
        });
      },
      customClass: { popup: 'speedcloud-modal panel-review-modal', confirmButton: 'speedcloud-secondary' },
    } : {
      text: [
        t('dashboard.rootAdminProfileBody'),
        t('dashboard.rootAdminProfileWhy'),
        ...fields.map((field) => `${field.step}: ${field.value}`),
        panelUrl,
        t('dashboard.rootAdminProfileReminder'),
      ].filter(Boolean).join('\n'),
    }),
    confirmButtonText: t('dashboard.rootAdminProfileClose'),
  });
}

export async function showInitialPanelCredentials() {
  if (!state.bootstrap?.user || location.pathname.startsWith('/auth/')) return;
  const { credentials } = await api('/api/panel/initial-credentials');
  if (!credentials) return;
  const swal = getSwal();
  const acknowledge = () => api('/api/panel/initial-credentials', {
    method: 'DELETE',
    body: JSON.stringify({ id: credentials.id }),
  });
  const result = await dialog({
    title: t('dashboard.initialPasswordTitle'),
    ...(swal ? {
      html: `
        <p>${t('dashboard.initialPasswordBody')}</p>
        <div class="swal-form-grid single panel-credentials-details">
          <div><strong>${t('dashboard.panelUsername')}</strong><span class="swal-password">${escapeHtml(credentials.username)}</span></div>
          <div><strong>${t('dashboard.email')}</strong><span class="swal-password">${escapeHtml(credentials.email)}</span></div>
          <label for="initial-panel-password">${t('dashboard.initialPasswordLabel')}
            <textarea id="initial-panel-password" rows="2" readonly autocomplete="off" spellcheck="false">${escapeHtml(credentials.password)}</textarea>
          </label>
          <button type="button" class="button ghost" data-copy-panel-password>${t('dashboard.copyPassword')}</button>
          <span role="status" data-panel-password-status></span>
        </div>
        <p>${t('dashboard.initialPasswordHint')}</p>`,
    } : {
      text: `${t('dashboard.initialPasswordBody')}\n${t('dashboard.panelUsername')}: ${credentials.username}\n${t('dashboard.email')}: ${credentials.email}\n${t('dashboard.initialPasswordLabel')}: ${credentials.password}\n\n${t('dashboard.initialPasswordHint')}`,
    }),
    confirmButtonText: t('dashboard.passwordSaved'),
    focusConfirm: false,
    allowOutsideClick: false,
    allowEscapeKey: false,
    showLoaderOnConfirm: true,
    didOpen: (popup) => {
      popup.querySelector('[data-copy-panel-password]').addEventListener('click', async () => {
        const status = popup.querySelector('[data-panel-password-status]');
        try {
          await navigator.clipboard.writeText(credentials.password);
          status.textContent = t('dashboard.passwordCopied');
        } catch {
          const field = popup.querySelector('#initial-panel-password');
          field.focus();
          field.select();
          status.textContent = t('dashboard.passwordCopyManually');
        }
      });
    },
    preConfirm: async () => {
      try {
        await acknowledge();
        return true;
      } catch {
        swal.showValidationMessage(t('dashboard.passwordSaveFailed'));
        return false;
      }
    },
  });
  if (result.isConfirmed && !swal) await acknowledge();
}

function fallbackToast(message, type = 'success') {
  const host = document.getElementById('toast-host');
  if (!host) return;
  const item = document.createElement('div');
  item.className = `toast ${type === 'error' ? 'error' : ''}`;
  item.textContent = message;
  host.appendChild(item);
  setTimeout(() => item.remove(), 4200);
}

export function notify(message, type = 'success') {
  const swal = getSwal();
  if (swal) {
    swal.fire(
      swalOptions({
        toast: true,
        position: 'top-end',
        icon: type,
        titleText: message,
        showConfirmButton: false,
        timer: 2600,
        timerProgressBar: true,
      })
    );
    return;
  }
  fallbackToast(message, type);
}
